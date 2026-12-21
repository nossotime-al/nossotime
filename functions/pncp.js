/*
 * Compras e contratos do cliente no PNCP, o Portal Nacional de Contratações Públicas (sugestão 24, dono escolheu a opção A, 14/12).
 * API pública de consulta, sem chave: https://pncp.gov.br/api/consulta (manual em pncp.gov.br/api/consulta/swagger-ui).
 *
 * O que entra (regra do dono 12/12: "não quero saber de outras informações a não ser dos clientes"):
 *  - só órgãos do próprio cliente: na prefeitura, esfera municipal e poder executivo (a Câmara fica de fora);
 *    no governo, esfera estadual e poder executivo. Órgão federal ou de outra esfera que fica na cidade não entra.
 *  - compras abertas: as que estão recebendo propostas agora (/v1/contratacoes/proposta);
 *  - contratos: os publicados nos últimos 12 meses por cada CNPJ do cliente (/v1/contratos?cnpjOrgao=...).
 *    Os CNPJs são o do ente (Tesouro, /entes do Siconfi) mais os fundos e autarquias achados nas compras.
 *    Os CNPJs achados ficam guardados (cnpjs) e a rodada seguinte já começa com eles.
 *
 * Robô que separa por secretaria: cada contrato e cada compra vai para a unidade que publicou (unidadeOrgao.nomeUnidade);
 * quando a unidade é genérica (ex.: "Prefeitura Municipal de ..."), vale o nome do órgão (ex.: Fundo Municipal de Saúde).
 * A área de cada secretaria (saude, educacao, ...) sai do nome, igual a areaDoOrgao da tela: o secretário vê só a dele.
 *
 * Travas contra erro (regra do Bloco 1: o último dado bom nunca é apagado):
 *  - nada do cliente achado (nem CNPJ, nem compra, nem contrato): a fonte falha e o dado antigo fica;
 *  - contratos vieram mas todos com valor zero: o formato mudou, a fonte falha e o dado antigo fica;
 *  - prazo próprio (padrão 6 minutos): passou, para e grava o que já tem, marcado "parcial".
 */
const BASE = 'https://pncp.gov.br/api/consulta'
// 15/12: com 250 ms o PNCP respondeu 429 (limite de requisições) para Maceió e Alagoas na mesma hora.
// Agora começa em 400 ms e, a cada 429, dobra o intervalo (até 3 s) e espera o tempo que o PNCP pedir.
const ESPACO_MS = 400
let espaco = ESPACO_MS
const PRAZO_PADRAO = 6 * 60e3
const PAGINA = 50
const MODALIDADES = { 1: 'Leilão eletrônico', 2: 'Diálogo competitivo', 3: 'Concurso', 4: 'Concorrência eletrônica', 5: 'Concorrência presencial', 6: 'Pregão eletrônico', 7: 'Pregão presencial',
  8: 'Dispensa', 9: 'Inexigibilidade', 10: 'Manifestação de interesse', 11: 'Pré-qualificação', 12: 'Credenciamento', 13: 'Leilão presencial' }
// ordem de procura quando a API pede a modalidade: as mais usadas pelas prefeituras primeiro
const ORDEM_MODALIDADES = [6, 8, 9, 4, 12, 7, 5, 1, 13, 3, 2, 10, 11]

let buscar = (url, op) => fetch(url, op)
let esperaReal = (ms) => new Promise((ok) => setTimeout(ok, ms))
let ultima = 0
/** Só para os testes: troca a internet e o relógio por versões falsas. */
function _paraTeste({ fetch: f, espera: e } = {}) { if (f) buscar = f; if (e) esperaReal = e; ultima = 0; espaco = ESPACO_MS }
async function vez() {
  const agora = Date.now()
  const esperar = Math.max(0, ultima + espaco - agora)
  ultima = agora + esperar
  if (esperar) await esperaReal(esperar)
}

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase()).trim()
const so14 = (c) => String(c || '').replace(/\D/g, '')
const chave = (t) => sem(t).replace(/ /g, '-').slice(0, 60) || 'outros'
function valor(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const t = String(v || '').replace(/[^\d,.-]/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : 0
}
/** "2026-03-05T10:00:00" ou "2026-03-05" → "2026-03-05"; qualquer outra coisa → "" */
const diaIso = (t) => { const m = String(t || '').match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : '' }
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '')
const curto = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }

/** GET na API. 204 (sem conteúdo) vira lista vazia. Erro 4xx não repete; 5xx e rede repetem 2 vezes.
 *  429 (limite de requisições): espera o que o PNCP pedir (ou 20 s, 40 s...), deixa os pedidos mais espaçados e tenta até 5 vezes. */
async function api(caminho, params) {
  const u = new URL(BASE + caminho)
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') u.searchParams.set(k, String(v))
  let erro
  for (let i = 0, limite = 3; i < limite; i++) {
    await vez()
    try {
      const r = await buscar(u.toString(), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.status === 204) return { data: [], totalPaginas: 0 }
      if (r.status === 429) {
        limite = 5
        espaco = Math.min(3000, espaco * 2)
        const pede = Number(r.headers && r.headers.get && r.headers.get('retry-after'))
        erro = Object.assign(new Error(`PNCP respondeu 429 (limite de requisições) em ${caminho}`), { status: 429 })
        await esperaReal(Math.min(90e3, pede > 0 ? pede * 1000 : 20e3 * (i + 1)))
        continue
      }
      if (r.status >= 400 && r.status < 500) {
        const corpo = await r.text().catch(() => '')
        throw Object.assign(new Error(`PNCP respondeu ${r.status} em ${caminho}: ${curto(corpo, 160)}`), { status: r.status, final: true })
      }
      if (!r.ok) throw new Error(`PNCP respondeu ${r.status} em ${caminho}`)
      const txt = await r.text()
      if (!txt.trim()) return { data: [], totalPaginas: 0 }
      const j = JSON.parse(txt)
      return Array.isArray(j) ? { data: j, totalPaginas: 1 } : { ...j, data: Array.isArray(j.data) ? j.data : [] }
    } catch (x) {
      // 21/12: "fetch failed" sozinho não diz nada; junta o motivo da rede (ex.: ECONNRESET, UND_ERR_CONNECT_TIMEOUT)
      const motivo = x && x.cause && (x.cause.code || x.cause.message)
      erro = motivo && !String(x.message).includes(motivo) ? Object.assign(new Error(`${x.message} (${motivo}) em ${caminho}`), { status: x.status, final: x.final }) : x
      if (x.final) throw x
      await esperaReal(1500 * (i + 1))
    }
  }
  throw erro
}

/** O órgão é do próprio cliente? Prefeitura: municipal e executivo. Governo: estadual e executivo. */
function doCliente(orgao, lugar) {
  const esfera = String((orgao && orgao.esferaId) || '').toUpperCase()
  const poder = String((orgao && orgao.poderId) || '').toUpperCase()
  if (poder && poder !== 'E') return false // Câmara, Assembleia, Tribunal
  if (lugar.tipo === 'estado') return esfera === 'E' || (!esfera && /\bestado\b|estadual|governo/.test(sem(orgao && orgao.razaoSocial)))
  return esfera === 'M' || (!esfera && /municip|prefeitura/.test(sem(orgao && orgao.razaoSocial)))
}
/** A unidade/órgão está no lugar do cliente? (cidade pelo código IBGE; estado pela UF) */
function noLugar(unidade, lugar) {
  if (!unidade) return true
  if (lugar.tipo === 'estado') return !unidade.ufSigla || String(unidade.ufSigla).toUpperCase() === lugar.uf
  const cod = String(unidade.codigoIbge || unidade.codigoIBGE || '')
  return !cod || cod === String(lugar.codigo)
}

/** Área de quem está logado, pelo nome do órgão: IGUAL a areaDoOrgao de src/telas/DadosTela.tsx (trava confere). */
function areaDoOrgao(nome = '') {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/trabalho|emprego|desenvolvimento econ/.test(n)) return 'trabalho'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}
/** Área da unidade que publicou no PNCP: a mesma régua, mais nomes que só aparecem nas unidades (hospital, escola, trânsito). */
function areaDe(nome) {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa|hospital/.test(n)) return 'saude'
  if (/educa|semed|seduc|ensino|escola/.test(n)) return 'educacao'
  if (/assist|social|semas|cidadania/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade|transito/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban|limpeza/.test(n)) return 'urbanismo'
  return null
}
/** Unidade genérica ("Prefeitura Municipal de X", "Município de X", "Governo do Estado"): não diz a secretaria. */
const generica = (n) => !n || /^(prefeitura|municipio|governo do estado|estado de|poder executivo|unidade (unica|padrao|principal)|unica|sede|\d+$)/.test(sem(n))
/** Robô que separa por secretaria: nome da unidade que publicou; se genérico, o nome do órgão (fundo, autarquia). */
function secretariaDe(item) {
  const un = item.unidadeOrgao && item.unidadeOrgao.nomeUnidade
  const org = item.orgaoEntidade && item.orgaoEntidade.razaoSocial
  const nome = !generica(un) ? un : org
  const limpo = titulo(nome || 'Outros órgãos')
  return { chave: chave(limpo), nome: curto(limpo, 90), area: areaDe(`${un || ''} ${org || ''}`) }
}

/** Link da página oficial, montado do número de controle ("CNPJ-2-000123/2026"); só aceita o formato do PNCP. */
function linkPncp(numero, tipo) {
  const m = String(numero || '').match(/^(\d{14})-(\d)-0*(\d{1,9})\/(\d{4})$/)
  if (!m) return ''
  return `https://pncp.gov.br/app/${tipo === 'contrato' ? 'contratos' : 'editais'}/${m[1]}/${m[4]}/${m[3]}`
}

/** Contrato da API → item guardado (só o que a tela usa). */
function contratoDe(c) {
  const s = secretariaDe(c)
  return {
    id: String(c.numeroControlePNCP || ''),
    sec: s.chave, sec_nome: s.nome, area: s.area,
    objeto: curto(c.objetoContrato || c.informacaoComplementar || '', 300),
    fornecedor: curto(titulo(c.nomeRazaoSocialFornecedor || ''), 120),
    valor: valor(c.valorGlobal) || valor(c.valorInicial),
    assinado: diaIso(c.dataAssinatura || c.dataVigenciaInicio),
    fim: diaIso(c.dataVigenciaFim),
    tipo: curto((c.tipoContrato && c.tipoContrato.nome) || '', 60),
    link: linkPncp(c.numeroControlePNCP, 'contrato'),
    // 21/12 (mapa da gestão, contratos de obra): categoria do PNCP "Obras" ou "Serviços de Engenharia", ou obra no cadastro de
    // investimentos (CIPI)
    ...(ehObra(c) ? { obra: true } : {}),
  }
}
function ehObra(c) {
  const cat = sem(c && c.categoriaProcesso && c.categoriaProcesso.nome)
  return /\bobras?\b|engenharia/.test(cat) || !!(c && c.identificadorCipi)
}
/** Compra (contratação) da API → item guardado. */
function compraDe(p) {
  const s = secretariaDe(p)
  return {
    id: String(p.numeroControlePNCP || ''),
    sec: s.chave, sec_nome: s.nome, area: s.area,
    objeto: curto(p.objetoCompra || '', 300),
    modalidade: curto(p.modalidadeNome || MODALIDADES[p.modalidadeId] || '', 60),
    estimado: valor(p.valorTotalEstimado),
    propostas_ate: diaIso(p.dataEncerramentoProposta),
    situacao: curto(p.situacaoCompraNome || '', 60),
    link: linkPncp(p.numeroControlePNCP, 'compra'),
  }
}

/** Todas as páginas de uma consulta (para no prazo). */
async function todas(caminho, params, ate, maxPaginas = 40) {
  const out = []
  for (let pagina = 1; pagina <= maxPaginas; pagina++) {
    if (Date.now() > ate) return { itens: out, parcial: true }
    const r = await api(caminho, { ...params, pagina, tamanhoPagina: PAGINA })
    out.push(...r.data)
    const total = Number(r.totalPaginas) || 0
    if (!r.data.length || pagina >= total || r.data.length < PAGINA && !total) break
  }
  return { itens: out, parcial: false }
}

/** Compras recebendo propostas agora, no lugar do cliente. Se a API pedir a modalidade, procura uma por uma. */
async function comprasAbertas(lugar, hoje, ate) {
  const filtro = lugar.tipo === 'estado' ? { uf: lugar.uf } : { codigoMunicipioIbge: lugar.codigo }
  const dataFinal = ymd(new Date(hoje.getTime() + 120 * 864e5))
  try {
    return await todas('/v1/contratacoes/proposta', { dataFinal, ...filtro }, ate, 20)
  } catch (x) {
    if (x.status !== 400 && x.status !== 422) throw x
  }
  const itens = []
  let parcial = false
  for (const m of ORDEM_MODALIDADES) {
    const r = await todas('/v1/contratacoes/proposta', { dataFinal, codigoModalidadeContratacao: m, ...filtro }, ate, 10)
    itens.push(...r.itens)
    if (r.parcial) { parcial = true; break }
  }
  return { itens, parcial }
}

/** Contratos publicados de um CNPJ nos últimos 12 meses, mês a mês (o PNCP limita o intervalo de datas). */
async function contratosDoCnpj(cnpj, hoje, ate) {
  const itens = []
  for (let m = 0; m < 12; m++) {
    const fim = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 0))
    const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1))
    const r = await todas('/v1/contratos', { dataInicial: ymd(ini), dataFinal: ymd(m === 0 ? hoje : fim), cnpjOrgao: cnpj }, ate)
    itens.push(...r.itens)
    if (r.parcial) return { itens, parcial: true }
  }
  return { itens, parcial: false }
}

/**
 * Coleta do PNCP para um cliente.
 * @param lugar { tipo: 'municipio'|'estado', codigo, nome, uf }
 * @param opcoes { cnpjEnte (CNPJ do ente no Tesouro), antigo (último dado gravado), prazoMs, agora }
 */
async function coletarPncp(lugar, { cnpjEnte = '', antigo = null, prazoMs = PRAZO_PADRAO, agora = Date.now() } = {}) {
  const ate = Date.now() + prazoMs
  const hoje = new Date(agora)
  const dia = hoje.toISOString().slice(0, 10)
  let parcial = false

  // 1) compras abertas no lugar, só do cliente
  const abertas = await comprasAbertas(lugar, hoje, ate)
  parcial = parcial || abertas.parcial
  const orgaos = new Map()
  const esferaDoCliente = lugar.tipo === 'estado' ? 'E' : 'M'
  const guardarOrgao = (o) => { const c = so14(o && o.cnpj); if (c.length === 14 && !orgaos.has(c)) orgaos.set(c, { nome: curto(titulo(o.razaoSocial || ''), 120), esfera: String(o.esferaId || esferaDoCliente).toUpperCase() }) }
  const vistasC = new Set()
  const compras = []
  for (const p of abertas.itens) {
    if (!p || !doCliente(p.orgaoEntidade, lugar) || !noLugar(p.unidadeOrgao, lugar)) continue
    guardarOrgao(p.orgaoEntidade)
    const c = compraDe(p)
    if (!c.id || vistasC.has(c.id)) continue
    if (c.propostas_ate && c.propostas_ate < dia) continue
    vistasC.add(c.id)
    compras.push(c)
  }
  compras.sort((a, b) => (a.propostas_ate || '9999').localeCompare(b.propostas_ate || '9999'))

  // 2) CNPJs do cliente: o do ente, os guardados das rodadas anteriores e os achados nas compras
  const cnpjs = new Map()
  if (so14(cnpjEnte).length === 14) cnpjs.set(so14(cnpjEnte), { nome: lugar.tipo === 'estado' ? `Governo do Estado de ${lugar.nome}` : `Prefeitura de ${lugar.nome}`, esfera: esferaDoCliente })
  for (const o of (antigo && Array.isArray(antigo.cnpjs) ? antigo.cnpjs : [])) {
    if (o && so14(o.cnpj).length === 14 && !cnpjs.has(so14(o.cnpj)) && (!o.esfera || o.esfera === esferaDoCliente)) cnpjs.set(so14(o.cnpj), { nome: String(o.nome || ''), esfera: esferaDoCliente })
  }
  for (const [c, o] of orgaos) if (!cnpjs.has(c)) cnpjs.set(c, o)
  if (!cnpjs.size && !compras.length) throw new Error(`Não achei ${lugar.tipo === 'estado' ? 'o Governo' : 'a Prefeitura'} no PNCP (nenhum CNPJ e nenhuma compra aberta). O último dado bom continua.`)

  // 3) contratos de cada CNPJ, só os do cliente. Os que ficaram de fora na rodada passada (prazo) vão primeiro.
  const pendentes = new Set((antigo && Array.isArray(antigo.pendentes) ? antigo.pendentes : []).map(so14))
  const ordem = [...cnpjs.keys()].sort((a, b) => Number(pendentes.has(b)) - Number(pendentes.has(a)))
  const feitos = new Set()
  const vistos = new Map()
  const lidos = []
  for (const cnpj of ordem) {
    if (Date.now() > ate) { parcial = true; break }
    let r
    try { r = await contratosDoCnpj(cnpj, hoje, ate) } catch (x) {
      // 15/12: PNCP segue no limite mesmo esperando: fica com o que já leu (o resto vai primeiro na próxima rodada);
      // se ainda não leu nenhum contrato, falha e o último dado bom continua
      if (x.status !== 429 || !vistos.size) throw x
      parcial = true
      break
    }
    if (!r.parcial) feitos.add(cnpj)
    lidos.push(...r.itens)
    for (const c of r.itens) {
      if (!c || !doCliente(c.orgaoEntidade, lugar)) continue
      const dono = cnpjs.get(cnpj)
      if (dono && c.orgaoEntidade && c.orgaoEntidade.esferaId) dono.esfera = String(c.orgaoEntidade.esferaId).toUpperCase()
      const item = contratoDe(c)
      if (!item.id) continue
      const ja = vistos.get(item.id)
      // retificação: fica a versão mais nova (a que vem depois no PNCP tem número de retificação maior)
      if (!ja || (Number(c.numeroRetificacao) || 0) >= (ja.ret || 0)) vistos.set(item.id, { ...item, ret: Number(c.numeroRetificacao) || 0 })
    }
    if (r.parcial) { parcial = true; break }
  }
  if (lidos.length && lidos.every((c) => !valor(c && c.valorGlobal) && !valor(c && c.valorInicial))) throw new Error('O PNCP mudou o formato dos contratos (valores vieram vazios). O último dado bom continua.')
  const contratos = [...vistos.values()].map(({ ret: _r, ...c }) => c).sort((a, b) => b.valor - a.valor)
  const antes = antigo && antigo.total ? Number(antigo.total.quantos) || 0 : 0
  if (!contratos.length && !compras.length && antes > 0 && !parcial) throw new Error(`O PNCP voltou vazio para ${lugar.nome}, mas antes havia ${antes} contratos. O último dado bom continua.`)

  // 4) separar por secretaria
  const em60 = new Date(agora + 60 * 864e5).toISOString().slice(0, 10)
  const vence = (c) => c.fim && c.fim >= dia && c.fim <= em60
  const secretarias = {}
  for (const c of contratos) {
    const s = (secretarias[c.sec] ||= { nome: c.sec_nome, area: c.area || null, total: 0, quantos: 0, vencem_60: 0, contratos: [] })
    s.total += c.valor; s.quantos++
    if (vence(c)) s.vencem_60++
    if (c.obra) { s.obras = (s.obras || 0) + 1; s.obras_total = (s.obras_total || 0) + c.valor }
    // as obras entram na lista mesmo depois das 60 maiores (aba Obras da tela)
    if (s.contratos.length < 60 || (c.obra && s.contratos.length < 120)) s.contratos.push(c)
  }
  for (const c of compras) if (!secretarias[c.sec]) secretarias[c.sec] = { nome: c.sec_nome, area: c.area || null, total: 0, quantos: 0, vencem_60: 0, contratos: [] }
  for (const s of Object.values(secretarias)) s.contratos = s.contratos.map(({ sec: _s, sec_nome: _n, area: _a, ...c }) => c)

  const total = contratos.reduce((n, c) => n + c.valor, 0)
  const out = {
    valor: total, unidade: 'R$', fonte: 'Portal Nacional de Contratações Públicas (PNCP)',
    rotulo: `Contratos de ${lugar.nome} nos últimos 12 meses`, dia,
    total: { valor: total, quantos: contratos.length, vencem_60: contratos.filter(vence).length },
    secretarias,
    compras: compras.slice(0, 100),
    cnpjs: [...cnpjs].slice(0, 80).map(([cnpj, o]) => ({ cnpj, nome: o.nome, esfera: o.esfera })),
    ...(parcial ? { parcial: true, aviso: 'O PNCP demorou; parte dos contratos fica para a próxima rodada.', pendentes: ordem.filter((c) => !feitos.has(c)).slice(0, 80) } : {}),
  }
  return JSON.parse(JSON.stringify(out)) // tira os undefined (o banco não aceita)
}

/** Secretário (regra do dono: "o secretário vê só a pasta dele"): só as secretarias e compras da área. Topo (area null) vê tudo. */
function recortar(v, area) {
  if (!area || !v || typeof v !== 'object' || !v.secretarias) return v
  const secretarias = Object.fromEntries(Object.entries(v.secretarias).filter(([, s]) => s && s.area === area))
  const ss = Object.values(secretarias)
  const total = { valor: ss.reduce((n, s) => n + (Number(s.total) || 0), 0), quantos: ss.reduce((n, s) => n + (Number(s.quantos) || 0), 0), vencem_60: ss.reduce((n, s) => n + (Number(s.vencem_60) || 0), 0) }
  const { cnpjs: _c, pendentes: _p, ...resto } = v
  return { ...resto, secretarias, compras: (Array.isArray(v.compras) ? v.compras : []).filter((c) => c && c.area === area), total, valor: total.valor, recorte: `só a pasta (${area})` }
}

module.exports = { ehObra, coletarPncp, recortar, areaDoOrgao, doCliente, noLugar, areaDe, secretariaDe, linkPncp, contratoDe, compraDe, generica, valor, _paraTeste, MODALIDADES }
