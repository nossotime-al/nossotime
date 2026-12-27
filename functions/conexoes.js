/*
 * Central de conexões (dono 22/12, desenho C · Mesa por órgão). Nos dois sentidos:
 *  - SAÍDA: o Time ADM dá a um órgão (Governo, Tribunal, Câmara, outro cliente) uma chave para LER dados do Nosso Time.
 *    A chave aparece uma vez só, no Time ADM. O servidor guarda só a impressão (sha256) em conexoes_chaves/{impressao}.
 *    Cada chave vale para clientes e tipos de dado escolhidos, só leitura, com validade e limite de leituras por dia.
 *    "Cortar" desliga na hora. Toda leitura fica contada em conexoes_registro/{id}/{dia}. Dados pessoais nunca saem.
 *  - ENTRADA: o Time ADM guarda a chave que um órgão deu ao Nosso Time (conexoes_segredos, ninguém lê pelo app)
 *    e o servidor busca os dados sozinho de tempos em tempos (conexoesBuscar, chamada pela rotina de hora em hora).
 *    Dono 27/12: uma entrada vale para vários clientes, e cada cliente diz em qual página do painel o dado entra (destinos).
 *    A resposta inteira fica em .../conexoes/{id} (só o Time ADM e o Gabinete leem). O quadro da página, sem dado pessoal,
 *    vai para .../dados_recebidos/{cliente}/{id} (contas em conexoes-paginas.js). API pública, sem chave, também vale.
 *    Se o sistema deles recusar, o dono recebe aviso no WhatsApp e a conexão fica vermelha.
 *
 * Funções HTTP (São Paulo, para os sistemas do governo que só abrem do Brasil):
 *  - conexoesAdm    (crachá do Time ADM): criar, cortar, reativar, renovar, permissoes, novaChave, apagar,
 *                   guardarEntrada, trocarChaveEntrada, buscar, mudarEntrada, paginas.
 *  - apiNossoTime   (pública, só com chave): GET ?dado=plano&cliente=semed-maceio. Sem dado: o que a chave pode ver.
 *  - conexoesBuscar (privada, só a conta do robô): busca as entradas que já estão na hora.
 * Banco: conexoes (dono e equipe leem; só o servidor grava), conexoes_registro e conexoes_eventos (idem),
 * conexoes_chaves, conexoes_privado e conexoes_segredos (ninguém lê nem grava pelo app).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')
const dns = require('dns')
const net = require('net')
const https = require('https')
const { NOVA, PAGINAS, paginasDe, temLugar, enderecoDe, montarQuadro, paraBanco } = require('./conexoes-paginas')

const DONO = 'bene.jr84@gmail.com'
const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site']
const TIPOS = ['plano', 'comandos', 'vistorias', 'chamados', 'indicadores', 'reunioes']
const NOME_TIPO = { plano: 'Plano da gestão', comandos: 'Comandos e prazos', vistorias: 'Vistorias', chamados: 'Chamados', indicadores: 'Indicadores públicos', reunioes: 'Reuniões' }
const DIAS = [30, 90, 365]
const LIMITES = [300, 500, 2000, 10000]
const A_CADA = [1, 2, 6, 24]
const SEM_CHAVE = 'nenhum' // API pública (dono 27/12)
const CABECALHOS = ['Authorization', 'X-API-Key', 'apikey', 'chave-api-dados', SEM_CHAVE]
const MAX_DESTINOS = 40 // clientes por entrada
const MAX_ITENS = 2000
const MAX_RESPOSTA = 5 * 1024 * 1024 // 5 MB lidos do sistema deles
const MAX_GUARDADO = 2 * 1024 * 1024 // 2 MB guardados no banco por conexão
const AVISO_BARRADAS = 20 // tentativas com chave errada do mesmo lugar no mesmo dia que geram aviso

const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const txt = (x, n) => (typeof x === 'string' ? x.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n) : '')
const impressao = (t) => crypto.createHash('sha256').update(String(t)).digest('hex')
/** Chave nova: nt_live_ + 32 caracteres (192 bits aleatórios). */
const novaChave = () => 'nt_live_' + crypto.randomBytes(24).toString('base64url')
const chaveValida = (k) => typeof k === 'string' && /^nt_live_[A-Za-z0-9_-]{32}$/.test(k)
/** Dia de Maceió (AAAA-MM-DD). */
const diaDe = (ms = Date.now()) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10)
const slug = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
/** Mesma regra do Time ADM (src/lib.ts instituicaoDe). */
const instituicaoDe = (c) => (c.instituicao ? c.instituicao : c.id === 'semed-maceio' ? 'prefeitura-maceio' : c.prefeitura ? slug(c.prefeitura) : c.id)

/* ------------------------------------------------------------------ endereço do sistema deles (nunca rede interna) */
function ipPrivado(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number)
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224
  }
  if (net.isIPv6(ip)) {
    const x = ip.toLowerCase()
    if (x.startsWith('::ffff:')) return ipPrivado(x.slice(7))
    return x === '::' || x === '::1' || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || x.startsWith('ff')
  }
  return true
}
/** Só https, porta padrão, nome de domínio público (sem IP direto, sem usuário e senha no endereço). */
function conferirEndereco(u) {
  let x
  try { x = new URL(String(u || '').trim()) } catch { throw erro(400, 'O endereço do sistema não é válido.') }
  if (x.protocol !== 'https:') throw erro(400, 'O endereço tem que começar com https://')
  if (x.username || x.password) throw erro(400, 'Tire usuário e senha do endereço. A chave vai no campo próprio.')
  if (x.port && x.port !== '443') throw erro(400, 'Use o endereço normal do sistema, sem porta.')
  const h = x.hostname.toLowerCase()
  if (net.isIP(h.replace(/^\[|\]$/g, '')) || !h.includes('.') || /(^|\.)(local|internal|localhost|lan|intranet)$/.test(h) || h.endsWith('.google.internal')) throw erro(400, 'Use o endereço público do sistema (com o nome do site).')
  if (x.href.length > 600) throw erro(400, 'Endereço comprido demais.')
  return x
}
/** Na hora de ligar, confere o IP de verdade (vale também para redirecionamento e DNS que muda). */
function lookupSeguro(host, opts, cb) {
  dns.lookup(host, { all: true }, (e, l) => {
    if (e) return cb(e)
    const bom = (l || []).find((a) => !ipPrivado(a.address))
    if (!bom || (l || []).some((a) => ipPrivado(a.address))) return cb(erro(400, 'Esse endereço aponta para uma rede interna e foi barrado.'))
    if (opts && opts.all) return cb(null, [bom])
    cb(null, bom.address, bom.family)
  })
}
/** GET no sistema deles com a chave no cabeçalho escolhido. Até 3 redirecionamentos (sempre https público), 25 s, 5 MB. */
function buscarUrl(url, cabecalho, chave, voltas = 0) {
  const u = conferirEndereco(url)
  const headers = { Accept: 'application/json', 'User-Agent': 'NossoTime-Conexoes/1.0' }
  if (chave) headers[cabecalho] = cabecalho === 'Authorization' && !/^(Bearer|Basic|Token) /i.test(chave) ? 'Bearer ' + chave : chave
  return new Promise((ok, falha) => {
    const r = https.request(u, { method: 'GET', headers, lookup: lookupSeguro, timeout: 25000 }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume()
        if (voltas >= 3) return falha(erro(502, 'O sistema deles redirecionou vezes demais.'))
        const prox = new URL(res.headers.location, u)
        // a chave só vai junto se continuar no mesmo site
        return buscarUrl(prox.href, cabecalho, prox.hostname === u.hostname ? chave : '', voltas + 1).then(ok, falha)
      }
      let n = 0; const partes = []
      res.on('data', (d) => { n += d.length; if (n > MAX_RESPOSTA) { r.destroy(erro(413, 'A resposta do sistema deles passou de 5 MB.')) } else partes.push(d) })
      res.on('end', () => ok({ status: res.statusCode, corpo: Buffer.concat(partes).toString('utf8'), tipo: String(res.headers['content-type'] || '') }))
      res.on('error', falha)
    })
    r.on('timeout', () => r.destroy(erro(504, 'O sistema deles não respondeu em 25 segundos.')))
    r.on('error', (e) => falha(e.codigo ? e : erro(502, 'Não deu para falar com o sistema deles (' + (e.code || 'erro de rede') + ').')))
    r.end()
  })
}
/** Conta registros de uma resposta JSON (lista na raiz ou a primeira lista dentro). */
function contar(j) {
  if (Array.isArray(j)) return j.length
  if (j && typeof j === 'object') for (const v of Object.values(j)) if (Array.isArray(v)) return v.length
  return j == null ? 0 : 1
}

/* ------------------------------------------------------------------ quem pode usar o Time ADM */
async function equipeOk(db, u) {
  if (!u || u.espelho) return false
  if (u.email === DONO && u.email_verified === true) return true
  return (await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true
}
const quem = (u) => (u.email || u.uid || '').slice(0, 120)

async function evento(db, id, texto, tipo = 'adm', extra = {}) {
  await db.ref(`conexoes_eventos/${id}`).push({ em: Date.now(), texto: txt(texto, 200), tipo, ...extra })
}

/** Confere as permissões { clienteId: { tipo: true } } contra os clientes que existem. */
async function conferirPermissoes(db, p) {
  if (!p || typeof p !== 'object') throw erro(400, 'Escolha pelo menos um cliente e um tipo de dado.')
  const clientes = (await db.ref('timeadm/clientes').get()).val() || {}
  const limpo = {}
  for (const [cid, tipos] of Object.entries(p)) {
    if (!idOk(cid) || !clientes[cid]) throw erro(400, 'Um dos clientes escolhidos não existe mais.')
    const t = {}
    for (const [k, v] of Object.entries(tipos || {})) { if (!TIPOS.includes(k)) throw erro(400, 'Tipo de dado desconhecido.'); if (v === true) t[k] = true }
    if (Object.keys(t).length) limpo[cid] = t
  }
  if (!Object.keys(limpo).length) throw erro(400, 'Escolha pelo menos um cliente e um tipo de dado.')
  if (Object.keys(limpo).length > 60) throw erro(400, 'Clientes demais numa chave só.')
  return limpo
}
async function lerConexao(db, id, sentido) {
  if (!idOk(id)) throw erro(400, 'Conexão inválida.')
  const c = (await db.ref(`conexoes/${id}`).get()).val()
  if (!c) throw erro(404, 'Essa conexão não existe mais.')
  if (sentido && c.sentido !== sentido) throw erro(400, 'Pedido inválido para esta conexão.')
  return c
}

/* ------------------------------------------------------------------ ações do Time ADM */
async function criar(db, u, b) {
  const orgao = txt(b.orgao, 80); const sub = txt(b.sub, 80)
  if (orgao.length < 2) throw erro(400, 'Escreva o nome do órgão.')
  const dias = Number(b.dias); const limite = Number(b.limite)
  if (!DIAS.includes(dias)) throw erro(400, 'Escolha por quanto tempo a chave vale.')
  if (!LIMITES.includes(limite)) throw erro(400, 'Escolha o limite de leituras por dia.')
  const permissoes = await conferirPermissoes(db, b.permissoes)
  const id = db.ref('conexoes').push().key
  const chave = novaChave(); const imp = impressao(chave)
  const agora = Date.now()
  await db.ref().update({
    [`conexoes/${id}`]: { sentido: 'sai', orgao, sub, estado: 'ativa', criado_em: agora, criado_por: quem(u), prefixo: chave.slice(0, 12), permissoes, vale_ate: agora + dias * 864e5, limite_dia: limite, total: 0 },
    [`conexoes_chaves/${imp}`]: id,
    [`conexoes_privado/${id}/impressao`]: imp,
  })
  await evento(db, id, `Chave criada por ${quem(u)}, vale ${dias} dias`)
  return { ok: true, id, chave } // a chave sai só nesta resposta; não fica em lugar nenhum
}
async function cortar(db, u, id) {
  const c = await lerConexao(db, id)
  if (c.estado === 'cortada') return { ok: true }
  await db.ref(`conexoes/${id}`).update({ estado: 'cortada', cortada_em: Date.now() })
  await evento(db, id, `${c.sentido === 'sai' ? 'Cortada' : 'Desligada'} por ${quem(u)}`)
  return { ok: true }
}
async function reativar(db, u, id) {
  const c = await lerConexao(db, id)
  if (c.sentido === 'sai' && (c.vale_ate || 0) < Date.now()) throw erro(400, 'A chave já venceu. Renove o prazo para ela voltar.')
  await db.ref(`conexoes/${id}`).update({ estado: 'ativa', cortada_em: null })
  await evento(db, id, `Ligada de novo por ${quem(u)}`)
  return { ok: true }
}
async function renovar(db, u, id, dias) {
  await lerConexao(db, id, 'sai')
  if (!DIAS.includes(Number(dias))) throw erro(400, 'Escolha por quanto tempo renovar.')
  const vale = Date.now() + Number(dias) * 864e5
  await db.ref(`conexoes/${id}`).update({ vale_ate: vale })
  await evento(db, id, `Renovada por ${dias} dias por ${quem(u)}`)
  return { ok: true, vale_ate: vale }
}
async function mudarPermissoes(db, u, id, p, limite) {
  await lerConexao(db, id, 'sai')
  const permissoes = await conferirPermissoes(db, p)
  const mud = { permissoes }
  if (limite != null) { if (!LIMITES.includes(Number(limite))) throw erro(400, 'Limite inválido.'); mud.limite_dia = Number(limite) }
  await db.ref(`conexoes/${id}`).update(mud)
  await evento(db, id, `O que pode ver mudou, por ${quem(u)}`)
  return { ok: true }
}
async function trocarChave(db, u, id) {
  await lerConexao(db, id, 'sai')
  const velha = (await db.ref(`conexoes_privado/${id}/impressao`).get()).val()
  const chave = novaChave(); const imp = impressao(chave)
  const mud = { [`conexoes_chaves/${imp}`]: id, [`conexoes_privado/${id}/impressao`]: imp, [`conexoes/${id}/prefixo`]: chave.slice(0, 12) }
  if (velha) mud[`conexoes_chaves/${velha}`] = null
  await db.ref().update(mud)
  await evento(db, id, `Chave trocada por ${quem(u)}; a antiga parou na hora`)
  return { ok: true, chave }
}
async function apagar(db, u, id) {
  const c = await lerConexao(db, id)
  if (c.estado !== 'cortada') throw erro(400, 'Corte a conexão antes de apagar.')
  const velha = (await db.ref(`conexoes_privado/${id}/impressao`).get()).val()
  const mud = { [`conexoes/${id}`]: null, [`conexoes_privado/${id}`]: null, [`conexoes_segredos/${id}`]: null, [`conexoes_registro/${id}`]: null }
  if (velha) mud[`conexoes_chaves/${velha}`] = null
  // apagou a entrada: o quadro sai das páginas e a resposta guardada também
  if (c.sentido === 'entra') Object.assign(mud, tirarDe(id, Object.values(destinosDe(c)), []))
  await db.ref().update(mud)
  await evento(db, id, `Apagada por ${quem(u)}`)
  return { ok: true }
}

/* ---- entrada */
async function clienteDe(db, cid) {
  if (!idOk(cid)) throw erro(400, 'Escolha o cliente onde os dados vão entrar.')
  const c = (await db.ref(`timeadm/clientes/${cid}`).get()).val()
  if (!c) throw erro(400, 'Esse cliente não existe mais.')
  return { ...c, id: cid }
}
/** Para onde vai: { cliente: { pagina, titulo, nome, inst } }. Entrada de antes de 27/12 tem um cliente só e nenhuma página. */
function destinosDe(c) {
  if (c.destinos) return Object.fromEntries(Object.entries(c.destinos).map(([cid, d]) => [cid, { ...d, cliente: cid }]))
  return c.cliente ? { [c.cliente]: { cliente: c.cliente, nome: c.cliente_nome || '', pagina: '', inst: '' } } : {}
}
/** Confere cliente por cliente: existe, e a página escolhida é uma das que o painel dele tem (ou uma página nova). */
async function conferirDestinos(db, p, traz) {
  const l = Object.entries(p && typeof p === 'object' ? p : {})
  if (!l.length) throw erro(400, 'Escolha pelo menos um cliente para receber o dado.')
  if (l.length > MAX_DESTINOS) throw erro(400, `Escolha até ${MAX_DESTINOS} clientes por conexão.`)
  const limpo = {}
  for (const [cid, d] of l) {
    const cli = await clienteDe(db, cid)
    const pagina = String((d && d.pagina) || '')
    if (!pagina) throw erro(400, `Escolha a página do painel de ${txt(cli.nome, 80)}.`)
    if (pagina !== NOVA && !paginasDe(cli).includes(pagina)) throw erro(400, `O painel de ${txt(cli.nome, 80)} não tem essa página.`)
    limpo[cid] = { pagina, nome: txt(cli.nome, 80), inst: instituicaoDe(cli), ...(pagina === NOVA ? { titulo: txt(d.titulo, 60) || txt(traz, 60) || 'Dados recebidos' } : {}) }
  }
  return limpo
}
/** O que sai do banco quando clientes deixam de receber (a resposta inteira só sai se ninguém mais da instituição recebe). */
function tirarDe(id, saem, ficam) {
  const m = {}
  for (const d of saem) {
    if (!d.inst) continue
    m[`instituicoes_extensoes/${d.inst}/dados_recebidos/${d.cliente}/${id}`] = null
    if (!ficam.some((x) => x.inst === d.inst)) m[`instituicoes_extensoes/${d.inst}/conexoes/${id}`] = null
  }
  return m
}
/** O primeiro cliente continua em cliente e cliente_nome (a tela de antes lê daí). */
const primeiro = (destinos) => { const [cid, d] = Object.entries(destinos)[0]; return { cliente: cid, cliente_nome: d.nome } }
/** Endereço com {ibge} ou {uf}: é conferido com um lugar de exemplo e guardado como foi escrito. */
function conferirModelo(u) {
  const x = String(u || '').trim()
  if (temLugar(x)) return { host: conferirEndereco(enderecoDe(x, '2704302')).hostname, url: x }
  const y = conferirEndereco(x)
  return { host: y.hostname, url: y.href }
}
/** As páginas de cada cliente, para o Time ADM perguntar onde o dado entra. */
async function paginas(db) {
  const clientes = (await db.ref('timeadm/clientes').get()).val() || {}
  return { paginas: PAGINAS.paginas.map(({ id, nome, assunto }) => ({ id, nome, assunto })), por_cliente: Object.fromEntries(Object.entries(clientes).map(([cid, c]) => [cid, paginasDe(c)])) }
}
async function guardarEntrada(db, u, b) {
  const orgao = txt(b.orgao, 80); const sub = txt(b.sub, 80); const traz = txt(b.traz, 80)
  if (orgao.length < 2) throw erro(400, 'Escreva o nome do órgão.')
  const url = conferirModelo(b.url)
  const cab = CABECALHOS.includes(b.cabecalho) ? b.cabecalho : 'Authorization'
  const chave = cab === SEM_CHAVE ? '' : txt(b.chave, 2000)
  if (!chave && cab !== SEM_CHAVE) throw erro(400, 'Cole a chave que o órgão te deu.')
  const aCada = Number(b.a_cada_h); if (!A_CADA.includes(aCada)) throw erro(400, 'Escolha de quanto em quanto tempo buscar.')
  // o Time ADM de antes de 27/12 manda um cliente só, sem página
  const destinos = b.destinos ? await conferirDestinos(db, b.destinos, traz) : null
  const cli = destinos ? null : await clienteDe(db, b.cliente)
  const dele = destinos ? { ...primeiro(destinos), destinos } : { cliente: cli.id, cliente_nome: txt(cli.nome, 80) }
  const id = db.ref('conexoes').push().key
  await db.ref().update({
    [`conexoes/${id}`]: { sentido: 'entra', orgao, sub, traz: traz || 'Dados', estado: 'ativa', criado_em: Date.now(), criado_por: quem(u), host: url.host, ...dele, a_cada_h: aCada, cabecalho: cab, proxima: 0 },
    [`conexoes_segredos/${id}`]: { url: url.url, chave },
  })
  await evento(db, id, chave ? `Chave do órgão guardada por ${quem(u)}` : `Conexão sem chave criada por ${quem(u)}`)
  const r = await buscarEntrada(db, id, { manual: true })
  return { ok: true, id, ...r }
}
async function mudarEntrada(db, u, id, b) {
  const c = await lerConexao(db, id, 'entra')
  const mud = {}; const seg = {}; let tira = {}
  if (b.url) { const x = conferirModelo(b.url); seg.url = x.url; mud.host = x.host }
  if (b.chave) seg.chave = txt(b.chave, 2000)
  if (b.cabecalho) { if (!CABECALHOS.includes(b.cabecalho)) throw erro(400, 'Forma de mandar a chave inválida.'); mud.cabecalho = b.cabecalho }
  if (b.a_cada_h) { if (!A_CADA.includes(Number(b.a_cada_h))) throw erro(400, 'Intervalo inválido.'); mud.a_cada_h = Number(b.a_cada_h); if (c.ultima_busca) mud.proxima = c.ultima_busca + mud.a_cada_h * 3600e3 }
  if (b.destinos) {
    const novos = await conferirDestinos(db, b.destinos, c.traz)
    tira = tirarDe(id, Object.values(destinosDe(c)).filter((d) => !novos[d.cliente]), Object.values(novos))
    Object.assign(mud, { destinos: novos }, primeiro(novos))
  } else if (b.cliente) {
    // tela antiga trocando o cliente: a escolha de páginas recomeça
    const cli = await clienteDe(db, b.cliente); Object.assign(mud, { cliente: cli.id, cliente_nome: txt(cli.nome, 80), destinos: null })
    tira = tirarDe(id, Object.values(destinosDe(c)), [])
  }
  if (Object.keys(mud).length) await db.ref(`conexoes/${id}`).update(mud)
  if (Object.keys(tira).length) await db.ref().update(tira)
  if (Object.keys(seg).length) await db.ref(`conexoes_segredos/${id}`).update(seg)
  await evento(db, id, `${seg.chave ? 'Chave do órgão trocada' : b.destinos ? 'Clientes e páginas mudados' : 'Ajustes mudados'} por ${quem(u)}`)
  return { ok: true, ...(seg.chave || seg.url || b.destinos ? await buscarEntrada(db, id, { manual: true }) : {}) }
}
/** Uma ida ao sistema deles: a resposta já lida, ou o motivo escrito para gente. */
async function buscarJson(url, c, chave) {
  const semChave = c.cabecalho === SEM_CHAVE
  const r = await buscarUrl(url, c.cabecalho || 'Authorization', semChave ? '' : chave)
  if (r.status === 401 || r.status === 403) throw erro(r.status, semChave ? 'O sistema deles pede uma chave.' : 'O sistema deles recusou a chave.')
  if (r.status === 429) throw erro(429, 'O sistema deles pediu para buscar com menos frequência.')
  if (r.status < 200 || r.status >= 300) throw erro(502, `O sistema deles respondeu com erro ${r.status}.`)
  try { return JSON.parse(r.corpo) } catch { throw erro(502, 'O sistema deles não mandou os dados no formato JSON.') }
}
const trazidos = (n) => `${n} ${n === 1 ? 'registro trazido' : 'registros trazidos'}`
/** Busca agora uma entrada, guarda a resposta em cada instituição e o quadro na página de cada cliente. */
async function buscarEntrada(db, id, { manual = false, buscar = buscarJson } = {}) {
  const c = await lerConexao(db, id, 'entra')
  if (c.estado !== 'ativa' && !manual) return { ok: false, pulou: true }
  const seg = (await db.ref(`conexoes_segredos/${id}`).get()).val()
  const agora = Date.now()
  const prox = agora + (c.a_cada_h || 6) * 3600e3
  // cada endereço é buscado uma vez só, mesmo que vários clientes recebam o mesmo dado
  const idas = new Map()
  const feitos = await Promise.all(Object.values(destinosDe(c)).map(async (d) => {
    try {
      if (!seg || !seg.url) throw erro(400, 'Falta o endereço do sistema.')
      const cli = await clienteDe(db, d.cliente); const inst = instituicaoDe(cli)
      const codigo = temLugar(seg.url) ? cli.ibge_codigo || ((await db.ref(`instituicoes_extensoes/${inst}/indicadores/lugar`).get()).val() || {}).codigo : ''
      const url = enderecoDe(seg.url, codigo)
      if (!url) throw erro(400, 'Falta o código IBGE no cadastro deste cliente.')
      if (!idas.has(url)) idas.set(url, buscar(url, c, seg.chave))
      const j = await idas.get(url)
      return { ...d, inst, url, j, n: contar(j), ok: true }
    } catch (e) {
      // o registro de erros só leva id e mensagem sem quebra de linha (alerta de log do GitHub, 22/12)
      if (!e.codigo) console.error('conexoes busca falhou:', String(e.message).replace(/[\r\n]+/g, ' ').slice(0, 300))
      return { ...d, ok: false, motivo: e.codigo ? e.message : 'Não deu para buscar agora.' }
    }
  }))
  // durante a busca a conexão pode ter sido apagada ou mudado de clientes: só grava para quem ainda recebe
  const ja = (await db.ref(`conexoes/${id}`).get()).val()
  if (!ja) return { ok: false, pulou: true, resultado: 'Essa conexão não existe mais.', registros: 0 }
  const valem = destinosDe(ja); const m = {}; const guardadas = new Set()
  for (const d of feitos) {
    const v = valem[d.cliente]
    if (!v) continue
    if (ja.destinos) Object.assign(m, { [`conexoes/${id}/destinos/${d.cliente}/em`]: agora, [`conexoes/${id}/destinos/${d.cliente}/ok`]: d.ok, [`conexoes/${id}/destinos/${d.cliente}/resultado`]: d.ok ? trazidos(d.n) : d.motivo })
    if (!d.ok) continue
    const raiz = `instituicoes_extensoes/${d.inst}`; const base = { orgao: c.orgao, traz: c.traz || 'Dados', em: agora }
    if (!guardadas.has(d.inst)) {
      guardadas.add(d.inst)
      const inteira = db.ref(`${raiz}/conexoes/${id}`); const cabe = JSON.stringify(d.j).length <= MAX_GUARDADO
      // resposta que o banco não aceita (grupos dentro de grupos demais) fica sem a cópia inteira; o quadro da página segue
      await inteira.set({ ...base, registros: d.n, ...(cabe ? { dados: paraBanco(d.j) } : { grande_demais: true }) }).catch(() => inteira.set({ ...base, registros: d.n, grande_demais: true }))
    }
    if (v.pagina) {
      const q = montarQuadro(d.j)
      m[`${raiz}/dados_recebidos/${d.cliente}/${id}`] = { ...base, a_cada_h: ja.a_cada_h || 6, pagina: v.pagina, ...(v.titulo ? { titulo: v.titulo } : {}), cliente_nome: v.nome, total: q.total, ...(q.colunas.length ? { colunas: q.colunas, linhas: q.linhas } : {}), ...(q.tirou ? { tirou: q.tirou } : {}) }
    }
  }
  const ruins = feitos.filter((d) => !d.ok); const ok = feitos.length > 0 && !ruins.length
  const n = [...new Map(feitos.filter((d) => d.ok).map((d) => [d.url, d.n])).values()].reduce((a, b) => a + b, 0)
  const msg = ok ? trazidos(n) : !feitos.length ? 'Escolha um cliente para receber o dado.'
    : ruins.length === feitos.length && new Set(ruins.map((d) => d.motivo)).size === 1 ? ruins[0].motivo
      : `Falhou em ${ruins.length} de ${feitos.length} clientes. ${ruins[0].nome || ruins[0].cliente}: ${ruins[0].motivo}`
  if (Object.keys(m).length) await db.ref().update(m)
  const antes = c.busca_ok
  await db.ref(`conexoes/${id}`).update({ ultima_busca: agora, busca_ok: ok, ultimo_resultado: msg, registros: feitos.some((d) => d.ok) ? n : (c.registros ?? 0), proxima: prox, ...(ok ? { erro_desde: null } : { erro_desde: c.erro_desde || agora }) })
  await db.ref(`conexoes_registro/${id}/${diaDe(agora)}/buscas`).transaction((x) => {
    const v = x || { n: 0, erros: 0 }
    return { n: v.n + 1, erros: v.erros + (ok ? 0 : 1), primeiro: v.primeiro || agora, ultimo: agora, ultimo_resultado: msg }
  })
  if (!ok && antes !== false) {
    await evento(db, id, `Busca falhou: ${msg}`, 'erro')
    try { await require('./dono-aviso').avisarDono(`Conexão com ${c.orgao} parou`, `${msg} O Nosso Time tenta de novo sozinho. Veja em Time ADM, Conexões.`, 'conexoes') } catch (e) { console.error('aviso', e.message) }
  } else if (ok && antes === false) await evento(db, id, `Voltou a trazer dados: ${msg}`, 'ok')
  return { ok, resultado: msg, registros: n }
}
/** Rotina: todas as entradas ativas que já passaram da hora. */
async function buscarTodas(db) {
  const todas = (await db.ref('conexoes').orderByChild('sentido').equalTo('entra').get()).val() || {}
  const agora = Date.now(); let feitas = 0; let erros = 0
  for (const [id, c] of Object.entries(todas)) {
    if (c.estado !== 'ativa' || (c.proxima || 0) > agora + 5 * 60e3) continue
    const r = await buscarEntrada(db, id).catch(() => ({ ok: false }))
    feitas++; if (!r.ok) erros++
  }
  return { feitas, erros }
}

/* ------------------------------------------------------------------ o que sai (sem dados pessoais) */
const lista = (x) => (Array.isArray(x) ? x : Object.entries(x || {}).map(([id, v]) => (v && typeof v === 'object' ? { id, ...v } : null))).filter(Boolean)
const ate = (l, campo) => l.sort((a, b) => (b[campo] || 0) - (a[campo] || 0)).slice(0, MAX_ITENS)
const num = (x) => (typeof x === 'number' && isFinite(x) ? x : undefined)
function pctItem(i) {
  if (i.status === 'resolvido') return 100
  if (!i.formato || i.formato === 'simples') return 0
  if (i.responsavel) return Math.max(0, Math.min(100, Number(i.progresso) || 0))
  const ps = Object.values(i.participantes || {})
  return ps.length ? Math.round((ps.filter((p) => p && p.concluiu).length / ps.length) * 100) : 0
}
const itemPublico = (i) => ({ id: i.id, titulo: txt(i.titulo, 200), tipo: i.tipo || 'comando', status: i.status, nivel: i.nivel, criado_em: num(i.criado_em), prazo: num(i.prazo), atualizado_em: num(i.atualizado_em), progresso: pctItem(i) })
const MAPAS = {
  async comandos(db, inst, org) {
    const it = lista((await db.ref(`instituicoes/${inst}/orgaos/${org}/itens`).get()).val())
    return ate(it.filter((i) => i.status !== 'excluido').map(itemPublico), 'criado_em')
  },
  async plano(db, inst, org) {
    const [pl, it] = await Promise.all([db.ref(`instituicoes/${inst}/orgaos/${org}/planos`).get(), db.ref(`instituicoes/${inst}/orgaos/${org}/itens`).get()])
    const itens = it.val() || {}
    return lista(pl.val()).filter((p) => p.estado === 'valendo').map((p) => ({
      id: p.id, objetivo: txt(p.objetivo, 300), prazo: num(p.prazo), aprovado_em: num(p.aprovado_em),
      programas: Object.values(p.programas || {}).sort((a, b) => (a.ordem || 0) - (b.ordem || 0)).map((g) => ({
        nome: txt(g.nome, 160),
        projetos: Object.keys(g.itens || {}).filter((k) => itens[k]).map((k) => itemPublico({ ...itens[k], id: k })),
      })),
      dados_publicos: Object.values(p.dados || {}).map((d) => ({ nome: txt(d.nome, 120), resumo: txt(d.resumo, 160) })),
    }))
  },
  async reunioes(db, inst, org) {
    const r = lista((await db.ref(`instituicoes/${inst}/orgaos/${org}/reunioes`).get()).val())
    return ate(r.map((x) => ({ id: x.id, assunto: txt(x.assunto, 200), quando: num(x.quando), status: x.status, convidados: Object.keys(x.convidados || {}).length })), 'quando')
  },
  async vistorias(db, inst, org) {
    const [i, un] = await Promise.all([db.ref(`orgaos/${org}/inspecoes`).get(), db.ref(`orgaos/${org}/unidades`).get().catch(() => null)])
    const u = (un && un.val()) || {}
    return lista(i.val()).map((v) => {
      const rooms = Array.isArray(v.rooms) ? v.rooms : Object.values(v.rooms || {})
      return { id: v.id, unidade: txt((u[String(v.unit_id)] || {}).name || '', 160), dia: txt(v.inspected_on, 20), status: v.status,
        ambientes: rooms.length, pessimos: rooms.filter((x) => x && x.situacao === 'Péssimo').length, regulares: rooms.filter((x) => x && x.situacao === 'Regular').length,
        nivel: v.summary && v.summary.nivel, problemas: num(v.summary && v.summary.problemas) }
    }).sort((a, b) => String(b.dia).localeCompare(String(a.dia))).slice(0, MAX_ITENS)
  },
  async chamados(db, inst, org) {
    const c = lista((await db.ref(`orgaos/${org}/chamados`).get()).val())
    return ate(c.map((x) => ({ id: x.id, unidade: txt(x.unidade_nome, 160), ambiente: txt(x.ambiente, 80), categoria: txt(x.categoria_problema, 80), prioridade: x.prioridade, status: x.status,
      aberto_em: num(x.aberto_em), prazo: num(x.prazo), resolvido_em: num(x.resolvido_em) })), 'aberto_em')
  },
  async indicadores(db, inst) {
    const i = (await db.ref(`instituicoes_extensoes/${inst}/indicadores`).get()).val() || {}
    return Object.entries(i).map(([fonte, v]) => ({ fonte, ...(v && typeof v === 'object' ? v : { valor: v }) })).slice(0, 300)
  },
}

/* ------------------------------------------------------------------ API pública (só com chave) */
async function barrar(db, req) {
  const ip = String(req.get('X-Forwarded-For') || req.ip || '').split(',')[0].trim()
  const ref = db.ref(`conexoes_barradas/${diaDe()}/${impressao('ip:' + ip).slice(0, 24)}`)
  const r = await ref.transaction((x) => ({ n: ((x && x.n) || 0) + 1, ultimo: Date.now() })).catch(() => null)
  const n = r && r.snapshot.val() ? r.snapshot.val().n : 0
  if (n === AVISO_BARRADAS) {
    try { await require('./dono-aviso').avisarDono('Chave errada tentando ler o Nosso Time', `${n} tentativas hoje do mesmo lugar, todas barradas. Nada foi lido.`, 'conexoes') } catch { /* */ }
  }
}
async function api(req, res) {
  res.set('Access-Control-Allow-Origin', '*')
  res.set('Access-Control-Allow-Headers', 'Authorization, X-Chave')
  res.set('Access-Control-Allow-Methods', 'GET')
  res.set('Cache-Control', 'no-store')
  res.set('X-Content-Type-Options', 'nosniff')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'GET') return res.status(405).json({ erro: 'Use GET.' })
  const db = admin.database()
  try {
    const k = String(req.get('X-Chave') || (req.get('Authorization') || '').replace(/^Bearer\s+/i, '')).trim()
    if (!chaveValida(k)) { await barrar(db, req); return res.status(401).json({ erro: 'Chave inválida.' }) }
    const id = (await db.ref(`conexoes_chaves/${impressao(k)}`).get()).val()
    const c = id && (await db.ref(`conexoes/${id}`).get()).val()
    if (!c || c.sentido !== 'sai') { await barrar(db, req); return res.status(401).json({ erro: 'Chave inválida.' }) }
    if (c.estado !== 'ativa') return res.status(403).json({ erro: 'Esta chave foi cortada.' })
    if ((c.vale_ate || 0) < Date.now()) return res.status(403).json({ erro: 'Esta chave venceu.' })
    const clientes = (await db.ref('timeadm/clientes').get()).val() || {}
    const dado = String(req.query.dado || ''); const cid = String(req.query.cliente || '')
    if (!dado) {
      return res.json({ orgao: c.orgao, vale_ate: c.vale_ate, limite_dia: c.limite_dia,
        clientes: Object.entries(c.permissoes || {}).filter(([x]) => clientes[x]).map(([x, t]) => ({ id: x, nome: clientes[x].nome, dados: Object.keys(t).map((d) => ({ id: d, nome: NOME_TIPO[d] })) })),
        como_usar: 'GET ?cliente=ID&dado=TIPO com a chave no cabeçalho Authorization: Bearer CHAVE' })
    }
    if (!TIPOS.includes(dado) || !idOk(cid)) return res.status(400).json({ erro: 'Peça um cliente e um dado da lista (chame sem parâmetros para ver a lista).' })
    if (!(c.permissoes && c.permissoes[cid] && c.permissoes[cid][dado] === true) || !clientes[cid]) return res.status(403).json({ erro: 'Esta chave não pode ver isso.' })
    // limite do dia (conta antes de ler; passou do limite, para)
    const dia = diaDe()
    let passou = false
    await db.ref(`conexoes/${id}/uso/${dia}`).transaction((x) => { const v = x || 0; if (v >= (c.limite_dia || 0)) { passou = true; return } return v + 1 })
    if (passou) return res.status(429).json({ erro: 'O limite de leituras de hoje acabou. Volta amanhã.' })
    const cli = { ...clientes[cid], id: cid }
    const itens = await MAPAS[dado](db, instituicaoDe(cli), cid)
    const agora = Date.now()
    await Promise.all([
      db.ref(`conexoes_registro/${id}/${dia}/${dado}__${cid}`).transaction((x) => ({ n: ((x && x.n) || 0) + 1, primeiro: (x && x.primeiro) || agora, ultimo: agora, dado, cliente: cid })),
      db.ref(`conexoes/${id}`).update({ ultimo_acesso: agora }),
      db.ref(`conexoes/${id}/total`).transaction((x) => (x || 0) + 1),
    ])
    return res.json({ orgao_que_le: c.orgao, cliente: { id: cid, nome: cli.nome }, dado: { id: dado, nome: NOME_TIPO[dado] }, gerado_em: agora, quantidade: itens.length, itens })
  } catch (e) {
    console.error('apiNossoTime', e.message)
    return res.status(500).json({ erro: 'Não deu para responder agora. Tente de novo em instantes.' })
  }
}

/* ------------------------------------------------------------------ HTTP */
async function adm(req, res) {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const db = admin.database()
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no Time ADM.' })
    if (!(await equipeOk(db, u))) return res.status(403).json({ erro: 'Só a equipe do Time ADM mexe nas conexões.' })
    const b = req.body || {}
    switch (b.acao) {
      case 'criar': return res.json(await criar(db, u, b))
      case 'cortar': return res.json(await cortar(db, u, b.id))
      case 'reativar': return res.json(await reativar(db, u, b.id))
      case 'renovar': return res.json(await renovar(db, u, b.id, b.dias))
      case 'permissoes': return res.json(await mudarPermissoes(db, u, b.id, b.permissoes, b.limite))
      case 'novaChave': return res.json(await trocarChave(db, u, b.id))
      case 'apagar': return res.json(await apagar(db, u, b.id))
      case 'guardarEntrada': return res.json(await guardarEntrada(db, u, b))
      case 'mudarEntrada': return res.json(await mudarEntrada(db, u, b.id, b))
      case 'paginas': return res.json(await paginas(db))
      case 'buscar': return res.json(await buscarEntrada(db, b.id, { manual: true }))
      default: return res.status(400).json({ erro: 'Pedido inválido.' })
    }
  } catch (e) {
    if (!e.codigo) console.error('conexoesAdm', e.message)
    return res.status(e.codigo && e.codigo < 600 ? e.codigo : 500).json({ erro: e.codigo ? e.message : 'Não deu agora. Tente de novo em instantes.' })
  }
}
/** Chamada pela rotina de hora em hora (gcp/rotina.sh). Publicada sem acesso público: só a conta do robô chama. */
async function buscarHttp(req, res) {
  try { res.json(await buscarTodas(admin.database())) } catch (e) { console.error('conexoesBuscar', e.message); res.status(500).json({ erro: 'falhou' }) }
}

functions.http('conexoesAdm', adm)
functions.http('apiNossoTime', api)
functions.http('conexoesBuscar', buscarHttp)

module.exports = { ipPrivado, conferirEndereco, chaveValida, novaChave, impressao, diaDe, contar, instituicaoDe, itemPublico, pctItem, MAPAS, TIPOS, buscarTodas, buscarEntrada, guardarEntrada, mudarEntrada, apagar, paginas }
