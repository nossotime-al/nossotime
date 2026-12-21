/*
 * ENEM por escola (mapa da gestão, Educação, 20/12). O INEP não publica mais o "ENEM por Escola" pronto, mas os
 * microdados do ENEM (download.inep.gov.br/microdados/microdados_enem_{ano}.zip, ~1 GB) trazem o arquivo
 * RESULTADOS_{ano}.csv com o código INEP da escola de quem concluiu o ensino médio (CO_ESCOLA), a rede, a cidade da
 * escola e as 5 notas. Conferido 20/12 com a edição 2025 (arquivo de 15/09/2026).
 *
 * Como lê sem estourar memória nem disco:
 *  - lê só o índice do zip (fim do arquivo) e baixa só o pedaço do RESULTADOS (~490 MB compactado), em fluxo para o disco;
 *  - o INEP compacta com Deflate64, que o Node não abre: monta um zip de uma entrada só e passa pelo 7z do sistema
 *    (o job de São Paulo instala p7zip), que devolve o CSV em fluxo; nada do Brasil inteiro fica na memória;
 *  - guarda só contagens e médias: nenhum dado de participante.
 * Média da escola = média das 5 notas (4 provas + redação) de quem fez os dois dias. Escola com menos de 10
 * participantes não entra na lista (regra que o INEP usava no ENEM por Escola).
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const https = require('https')
const tls = require('tls')
const readline = require('readline')
const { spawn, execFileSync } = require('child_process')

const BASE = 'https://download.inep.gov.br/microdados'
const MIN_ESCOLA = 10
const REDES = { 1: 'Federal', 2: 'Estadual', 3: 'Municipal', 4: 'Privada' }
const AREAS = ['cn', 'ch', 'lc', 'mt', 'red']

/* ------------------------------------------------------------------ rede (cadeia do certificado do INEP completada) */
let agente
async function agenteInep() {
  if (agente) return agente
  const pems = await require('./rede').completarCadeia('download.inep.gov.br').catch(() => [])
  const extra = process.env.NODE_EXTRA_CA_CERTS ? [fs.readFileSync(process.env.NODE_EXTRA_CA_CERTS, 'utf8')] : []
  const a = new https.Agent({ ca: [...tls.rootCertificates, ...extra, ...pems], keepAlive: true })
  // 21/12: sem o intermediário não guarda o agente (a próxima tentativa busca de novo)
  if (pems.length || extra.length) agente = a
  return a
}
/** Pedido com Range. Devolve a resposta (stream) ou lança. */
async function pedaco(url, ini, fim, { tentativas = 3 } = {}) {
  for (let t = 1; ; t++) {
    const agent = await agenteInep()
    try {
      return await new Promise((ok, falha) => {
        const req = https.get(url, { agent, timeout: 120000, headers: { Range: `bytes=${ini}-${fim}`, 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } }, (r) => {
          if (r.statusCode === 404) { r.resume(); return falha(Object.assign(new Error('não existe'), { code: 404 })) }
          if (r.statusCode !== 206 && r.statusCode !== 200) { r.resume(); return falha(new Error(`INEP respondeu ${r.statusCode}`)) }
          ok(r)
        })
        req.on('timeout', () => req.destroy(new Error('o INEP demorou demais')))
        req.on('error', falha)
      })
    } catch (x) {
      if (x.code === 404 || t >= tentativas) throw x.code && /CERT|SIGNATURE|ISSUER/.test(x.code) ? new Error(`certificado do INEP sem o intermediário (${x.code})`) : x
      if (x.code && /CERT|SIGNATURE|ISSUER/.test(x.code)) agente = null
      await new Promise((ok) => setTimeout(ok, 5000 * t))
    }
  }
}
async function bytes(url, ini, fim) {
  const r = await pedaco(url, ini, fim)
  const partes = []
  for await (const d of r) partes.push(d)
  const total = Number(String(r.headers['content-range'] || '').split('/')[1]) || null
  return { buf: Buffer.concat(partes), total, data: r.headers['last-modified'] || '' }
}

/* ------------------------------------------------------------------ índice do zip */
/** Acha a entrada RESULTADOS no índice (central directory) a partir do fim do arquivo. */
function lerIndice(fimDoZip, inicioDoFim) {
  const i = fimDoZip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]))
  if (i < 0) throw new Error('o zip do ENEM veio sem índice')
  let tam = fimDoZip.readUInt32LE(i + 12), ini = fimDoZip.readUInt32LE(i + 16)
  if (ini === 0xffffffff) { // zip64: o localizador fica logo antes
    const l = fimDoZip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x06, 0x06]))
    if (l < 0) throw new Error('o zip do ENEM mudou de formato')
    tam = Number(fimDoZip.readBigUInt64LE(l + 40)); ini = Number(fimDoZip.readBigUInt64LE(l + 48))
  }
  const rel = ini - inicioDoFim
  if (rel < 0) return { precisa: { ini, tam } }
  return { entradas: entradas(fimDoZip.subarray(rel, rel + tam)) }
}
function entradas(cd) {
  const out = []
  for (let p = 0; p + 46 <= cd.length && cd.readUInt32LE(p) === 0x02014b50;) {
    const nLen = cd.readUInt16LE(p + 28), eLen = cd.readUInt16LE(p + 30), cLen = cd.readUInt16LE(p + 32)
    const nome = cd.subarray(p + 46, p + 46 + nLen).toString('latin1')
    let comp = cd.readUInt32LE(p + 20), orig = cd.readUInt32LE(p + 24), off = cd.readUInt32LE(p + 42)
    const extra = cd.subarray(p + 46 + nLen, p + 46 + nLen + eLen)
    for (let e = 0; e + 4 <= extra.length;) {
      const id = extra.readUInt16LE(e), sz = extra.readUInt16LE(e + 2)
      if (id === 1) { let q = e + 4; if (orig === 0xffffffff) { orig = Number(extra.readBigUInt64LE(q)); q += 8 } if (comp === 0xffffffff) { comp = Number(extra.readBigUInt64LE(q)); q += 8 } if (off === 0xffffffff) off = Number(extra.readBigUInt64LE(q)) }
      e += 4 + sz
    }
    out.push({ nome, comp, orig, off, metodo: cd.readUInt16LE(p + 10), central: Buffer.from(cd.subarray(p, p + 46 + nLen + eLen + cLen)), nLen })
    p += 46 + nLen + eLen + cLen
  }
  return out
}

/** Zip de uma entrada só: cabeçalho local + dados (já no disco) + índice apontando para o começo + fim. */
function fechoDoZip(e, tamanhoLocal) {
  const c = Buffer.from(e.central)
  if (c.readUInt32LE(42) === 0xffffffff) throw new Error('o zip do ENEM mudou de formato (posição grande)')
  c.writeUInt32LE(0, 42)
  const fim = Buffer.alloc(22)
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 8); fim.writeUInt16LE(1, 10)
  fim.writeUInt32LE(c.length, 12); fim.writeUInt32LE(tamanhoLocal, 16)
  return Buffer.concat([c, fim])
}

const p7 = () => ['7z', '7za'].find((c) => { try { execFileSync(c, ['i'], { stdio: 'ignore' }); return true } catch { return false } })

/** Último ano publicado: { ano, url, total, data, entrada }. */
async function acharEdicao(agora = new Date()) {
  for (let ano = agora.getFullYear(); ano >= agora.getFullYear() - 3; ano--) {
    const url = `${BASE}/microdados_enem_${ano}.zip`
    let fim
    try { fim = await bytes(url, 0, 0) } catch (x) { if (x.code === 404) continue; throw x }
    const total = fim.total
    if (!total) throw new Error('o INEP não disse o tamanho do arquivo do ENEM')
    const ini = Math.max(0, total - 256 * 1024)
    const rabo = await bytes(url, ini, total - 1)
    let r = lerIndice(rabo.buf, ini)
    if (r.precisa) r = { entradas: entradas((await bytes(url, r.precisa.ini, r.precisa.ini + r.precisa.tam - 1)).buf) }
    const entrada = r.entradas.find((e) => /\/RESULTADOS_\d{4}\.csv$/i.test(e.nome))
    if (!entrada) throw new Error(`o zip do ENEM ${ano} veio sem o arquivo RESULTADOS`)
    return { ano, url, total, data: rabo.data, entrada }
  }
  throw new Error('nenhum arquivo de microdados do ENEM achado nos últimos 4 anos')
}

/** Linhas do RESULTADOS em fluxo (baixa só a entrada para o disco, 7z abre, apaga no fim). */
async function* linhasReal(ed) {
  const z = p7()
  if (!z) throw new Error('falta o programa 7z na coleta para abrir o arquivo do ENEM (Deflate64)')
  const e = ed.entrada
  const cab = (await bytes(ed.url, e.off, e.off + 29)).buf
  const local = 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28)
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'enem-'))
  const arq = path.join(pasta, 'r.zip')
  try {
    // baixa cabeçalho local + dados, retomando de onde parou se a conexão cair
    const fimDados = e.off + local + e.comp - 1
    const out = fs.createWriteStream(arq)
    let feito = 0
    for (let t = 0; e.off + feito <= fimDados; t++) {
      if (t > 20) throw new Error('o download do ENEM caiu vezes demais')
      try {
        const r = await pedaco(ed.url, e.off + feito, fimDados)
        for await (const d of r) { feito += d.length; if (!out.write(d)) await new Promise((ok) => out.once('drain', ok)) }
      } catch (x) { if (x.code === 404) throw x; await new Promise((ok) => setTimeout(ok, 3000)) }
    }
    out.write(fechoDoZip(e, local + e.comp))
    await new Promise((ok, falha) => out.end((x) => (x ? falha(x) : ok())))
    const p = spawn(z, ['e', '-so', arq], { stdio: ['ignore', 'pipe', 'ignore'] })
    const fim = new Promise((ok) => p.on('close', ok))
    const rl = readline.createInterface({ input: p.stdout.setEncoding('latin1'), crlfDelay: Infinity })
    for await (const l of rl) yield l
    const codigo = await fim
    if (codigo) throw new Error(`o arquivo do ENEM veio quebrado (7z saiu com ${codigo})`)
  } finally { fs.rmSync(pasta, { recursive: true, force: true }) }
}
let linhasDe = linhasReal
let edicaoDe = acharEdicao
let nomesDe = async (lugar) => {
  const t = await require('./inep').indicador('rend', 'escolas', lugar).catch(() => null)
  const m = new Map()
  for (const o of (t && t.linhas) || []) {
    const cod = String(o.CO_ENTIDADE || o.ID_ESCOLA || ''), nome = o.NO_ENTIDADE || o.NO_ESCOLA
    if (cod && nome) m.set(cod, String(nome).trim())
  }
  return m
}
function _paraTeste({ linhas, edicao, nomes } = {}) { if (linhas) linhasDe = linhas; if (edicao) edicaoDe = edicao; if (nomes) nomesDe = nomes }

/* ------------------------------------------------------------------ contas */
const novo = () => ({ n: 0, soma: [0, 0, 0, 0, 0], inscritos: 0, red1000: 0 })
function somar(a, notas) { a.n++; for (let i = 0; i < 5; i++) a.soma[i] += notas[i]; if (notas[4] >= 1000) a.red1000++ }
const r1 = (v) => Math.round(v * 10) / 10
function media(a) {
  if (!a || !a.n) return null
  const areas = Object.fromEntries(AREAS.map((k, i) => [k, r1(a.soma[i] / a.n)]))
  return { participantes: a.n, inscritos: a.inscritos, media: r1(a.soma.reduce((x, y) => x + y, 0) / 5 / a.n), ...areas, redacao_1000: a.red1000 }
}

/** Lê o CSV (cabeçalho na 1ª linha) e soma Brasil, estados, cidades, redes e escolas do estado do cliente. */
async function contar(linhas, uf) {
  let idx = null
  const brasil = novo(), estados = {}, cidades = {}, escolas = {}, redesUf = {}, redesCidade = {}
  for await (const l of linhas) {
    const c = l.split(';')
    if (!idx) {
      idx = Object.fromEntries(c.map((n, i) => [n.trim().replace(/^"|"$/g, ''), i]))
      for (const k of ['CO_ESCOLA', 'CO_MUNICIPIO_ESC', 'SG_UF_ESC', 'TP_DEPENDENCIA_ADM_ESC', 'NU_NOTA_CN', 'NU_NOTA_CH', 'NU_NOTA_LC', 'NU_NOTA_MT', 'NU_NOTA_REDACAO', 'TP_PRESENCA_CN', 'TP_PRESENCA_MT']) {
        if (!(k in idx)) throw new Error(`as colunas do ENEM mudaram (falta ${k})`)
      }
      continue
    }
    const esc = c[idx.CO_ESCOLA]
    if (!esc) continue // só quem concluiu o ensino médio informa a escola
    const u = c[idx.SG_UF_ESC], mun = c[idx.CO_MUNICIPIO_ESC], rede = c[idx.TP_DEPENDENCIA_ADM_ESC]
    const daqui = u === uf
    const grupos = [brasil, (estados[u] ||= novo())]
    if (daqui) {
      grupos.push((cidades[mun] ||= Object.assign(novo(), { nome: c[idx.NO_MUNICIPIO_ESC] || mun })))
      grupos.push((redesUf[rede] ||= novo()), ((redesCidade[mun] ||= {})[rede] ||= novo()))
      grupos.push((escolas[esc] ||= Object.assign(novo(), { rede, mun })))
    }
    for (const g of grupos) g.inscritos++
    const pres = c[idx.TP_PRESENCA_CN] === '1' && c[idx.TP_PRESENCA_CH] === '1' && c[idx.TP_PRESENCA_LC] === '1' && c[idx.TP_PRESENCA_MT] === '1'
    if (!pres) continue
    const notas = ['NU_NOTA_CN', 'NU_NOTA_CH', 'NU_NOTA_LC', 'NU_NOTA_MT', 'NU_NOTA_REDACAO'].map((k) => Number(c[idx[k]]))
    if (notas.some((v) => !Number.isFinite(v) || c[idx.NU_NOTA_REDACAO] === '')) continue
    for (const g of grupos) somar(g, notas)
  }
  if (!idx) throw new Error('o arquivo do ENEM veio vazio')
  if (brasil.n < 1000) throw new Error(`o arquivo do ENEM veio pela metade (${brasil.n} participantes com nota)`)
  return { brasil, estados, cidades, escolas, redesUf, redesCidade }
}

const porRede = (obj) => Object.entries(obj || {}).filter(([k]) => REDES[k]).map(([k, a]) => ({ rede: REDES[k], ...media(a) })).filter((x) => x.participantes)

function resumir(t, lugar, { ano, nomes = new Map(), antigo } = {}) {
  const uf = lugar.uf
  const cod = String(lugar.codigo || '')
  const ehCidade = lugar.tipo === 'municipio'
  const ufs = Object.entries(t.estados).map(([u, a]) => ({ uf: u, ...media(a) })).filter((x) => x.participantes).sort((a, b) => b.media - a.media)
  const posUf = ufs.findIndex((x) => x.uf === uf) + 1
  const cids = Object.entries(t.cidades).map(([c, a]) => ({ codigo: c, nome: a.nome, ...media(a) })).filter((x) => x.participantes >= MIN_ESCOLA).sort((a, b) => b.media - a.media)
  const posCid = cids.findIndex((x) => x.codigo === cod) + 1
  const escolaDe = ([c, a]) => ({ codigo_inep: c, nome: nomes.get(c) || `Escola ${c}`, rede: REDES[a.rede] || '', cidade: (t.cidades[a.mun] || {}).nome || '', ...media(a) })
  let lista = Object.entries(t.escolas).filter(([, a]) => a.n >= MIN_ESCOLA)
  if (ehCidade) lista = lista.filter(([, a]) => a.mun === cod)
  const escolas = lista.map(escolaDe).sort((a, b) => b.media - a.media)
  const redeCliente = ehCidade ? 'Municipal' : 'Estadual'
  const daRede = escolas.filter((e) => e.rede === redeCliente)
  const estado = { ...media(t.estados[uf]), posicao: posUf || null, estados: ufs.length, por_rede: porRede(t.redesUf) }
  const cidade = ehCidade && t.cidades[cod] ? { nome: t.cidades[cod].nome, ...media(t.cidades[cod]), posicao: posCid || null, cidades: cids.length, por_rede: porRede(t.redesCidade[cod]) } : null
  const ponto = { ano, cidade: cidade ? cidade.media : null, estado: estado.media, brasil: media(t.brasil).media }
  const serie = [...((antigo && antigo.serie) || []).filter((s) => s.ano !== ano), ponto].sort((a, b) => a.ano - b.ano).slice(-6)
  return {
    ano, brasil: media(t.brasil), estado, cidade,
    estados_ranking: ufs.map(({ uf: u, media: m, participantes }) => ({ uf: u, media: m, participantes })),
    cidades_uf: cids.slice(0, 30).map(({ codigo, nome, media: m, participantes }) => ({ codigo, nome, media: m, participantes })),
    escolas: ehCidade ? escolas.slice(0, 250) : [...escolas.slice(0, 25), ...escolas.slice(-25)].filter((e, i, a) => a.findIndex((x) => x.codigo_inep === e.codigo_inep) === i),
    total_escolas: escolas.length,
    rede_cliente: { rede: redeCliente, escolas: daRede.length, melhores: daRede.slice(0, 10), piores: daRede.slice(-10).reverse() },
    serie,
    periodo_rotulo: `ENEM ${ano} (concluintes do ensino médio, pela escola)`,
    fonte: 'INEP, microdados do ENEM (resultados por escola)',
  }
}

const lidos = new Map()
async function coletarEnem(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const ed = await edicaoDe()
  const chave = `${ed.ano}|${ed.total}|${ed.data}`
  if (antigo && antigo.arquivo === chave && antigo.ano === ed.ano && antigo.estado) return { ...antigo } // mesmo arquivo: nada a baixar
  // prefeitura e governo do mesmo estado usam a mesma leitura (um download só por rodada)
  const k = `${chave}|${lugar.uf}`
  if (!lidos.has(k)) { lidos.set(k, Promise.all([contar(linhasDe(ed), lugar.uf), nomesDe(lugar)])); setTimeout(() => lidos.delete(k), 30 * 60e3).unref() }
  const [t, nomes] = await lidos.get(k).catch((x) => { lidos.delete(k); throw x })
  return { ...resumir(t, lugar, { ano: ed.ano, nomes, antigo }), arquivo: chave }
}

module.exports = { coletarEnem, contar, resumir, lerIndice, entradas, fechoDoZip, acharEdicao, _paraTeste, MIN_ESCOLA }
