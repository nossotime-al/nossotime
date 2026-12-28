/*
 * Mapa da gestão, Meio ambiente e Agricultura (20/12): focos de queimada pelo INPE (Programa Queimadas, arquivos
 * abertos em dataserver-coids.inpe.br/queimadas/queimadas/focos/csv/, sem chave). Conta só o satélite de referência
 * (AQUA, passagem da tarde, "AQUA_M-T"), o mesmo que o INPE usa para comparar anos.
 *   - anos fechados: anual/Brasil_sat_ref/focos_br_ref_{ano}.zip (só o satélite de referência; colunas data_pas,
 *     estado, municipio por NOME);
 *   - ano corrente: mensal/Brasil/focos_mensal_br_{AAAAMM}.csv (todos os satélites; filtra AQUA_M-T; municipio_id,
 *     estado_id do IBGE). O mês corrente é refeito a cada coleta;
 *     os meses fechados ficam guardados (cada arquivo tem até ~90 MB e é lido em fluxo, sem gravar em disco).
 * Prefeitura: a cidade. Governo: o estado e as cidades com mais focos no ano.
 */
const { StringDecoder } = require('string_decoder')
const { emLote, umaPorLote, linhasQueServem } = require('./lote')

const BASE = 'https://dataserver-coids.inpe.br/queimadas/queimadas/focos/csv'
const LINK = 'https://terrabrasilis.dpi.inpe.br/queimadas/situacao-atual/'
const REF = 'AQUA_M-T'
const ANOS = 10
const NOVOS_MESES_POR_VEZ = 12
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const UF_NOME = { 11: 'RONDONIA', 12: 'ACRE', 13: 'AMAZONAS', 14: 'RORAIMA', 15: 'PARA', 16: 'AMAPA', 17: 'TOCANTINS', 21: 'MARANHAO', 22: 'PIAUI', 23: 'CEARA',
  24: 'RIO GRANDE DO NORTE', 25: 'PARAIBA', 26: 'PERNAMBUCO', 27: 'ALAGOAS', 28: 'SERGIPE', 29: 'BAHIA', 31: 'MINAS GERAIS', 32: 'ESPIRITO SANTO', 33: 'RIO DE JANEIRO',
  35: 'SAO PAULO', 41: 'PARANA', 42: 'SANTA CATARINA', 43: 'RIO GRANDE DO SUL', 50: 'MATO GROSSO DO SUL', 51: 'MATO GROSSO', 52: 'GOIAS', 53: 'DISTRITO FEDERAL' }
const sem = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())

/** Linhas de um texto em pedaços (fluxo), já separadas em colunas pelo cabeçalho. */
async function* linhasCsv(pedacos) {
  const dec = new StringDecoder('utf8')
  let resto = '', cab = null
  const fazer = function* (texto) {
    for (const l of texto.split('\n')) {
      const s = l.replace(/\r$/, '')
      if (!s) continue
      const c = s.split(',').map((x) => x.trim())
      if (!cab) { cab = c; continue }
      const o = {}
      cab.forEach((k, i) => { o[k] = c[i] })
      yield o
    }
  }
  for await (const p of pedacos) {
    resto += dec.write(p)
    const i = resto.lastIndexOf('\n')
    if (i < 0) continue
    yield* fazer(resto.slice(0, i)); resto = resto.slice(i + 1)
  }
  yield* fazer(resto + dec.end())
}

/** Contador de um período: { n, meses: [12], dias: { MMDD: n }, cidades: { chave: n } }. */
const novo = () => ({ n: 0, todos: 0, meses: Array(12).fill(0), dias: {}, cidades: {} })
function contar(c, data, cidade) {
  const m = Number(data.slice(5, 7)) - 1, d = data.slice(5, 7) + data.slice(8, 10)
  if (!(m >= 0 && m < 12)) return
  c.n++; c.meses[m]++; c.dias[d] = (c.dias[d] || 0) + 1
  if (cidade) c.cidades[cidade] = (c.cidades[cidade] || 0) + 1
}

/** Linha do arquivo anual (só satélite de referência) é deste lugar? Cidade pelo nome, estado pelo nome. */
function doLugarAnual(l, lugar) {
  if (sem(l.estado) !== UF_NOME[String(lugar.codigo).slice(0, 2)]) return false
  return lugar.tipo === 'estado' || sem(l.municipio) === sem(lugar.nome)
}
/** Linha do arquivo mensal (todos os satélites) é do satélite de referência e deste lugar? Pelo código do IBGE. */
function doLugarMensal(l, lugar, { todos = false } = {}) {
  if (!todos && l.satelite !== REF) return false
  if (lugar.tipo === 'estado') return String(l.estado_id) === String(lugar.codigo).slice(0, 2)
  return String(l.municipio_id) === String(lugar.codigo)
}

async function baixar(url, buscar, ms = 600000) {
  let erro = null
  for (let i = 0; i < 4; i++) {
    try {
      const r = await buscar(url, { signal: AbortSignal.timeout(ms) })
      if (r.status === 404) return null
      if (!r.ok) throw new Error(`INPE respondeu ${r.status}`)
      return r
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 3000 * (i + 1)))
  }
  throw erro
}

async function anoFechado(ano, lugar, buscar) {
  // 28/12: no lote dos municípios o mesmo arquivo serve a todos (lote.js)
  const buf = await umaPorLote(`queimadas ${ano}`, async () => { const r = await baixar(`${BASE}/anual/Brasil_sat_ref/focos_br_ref_${ano}.zip`, buscar); return r && Buffer.from(await r.arrayBuffer()) })
  if (!buf) return null
  const yauzl = require('yauzl')
  const { z, en } = await new Promise((ok, erro) => yauzl.fromBuffer(buf, { lazyEntries: true }, (e, z) => {
    if (e) return erro(e)
    z.on('entry', (x) => (/\.csv$/i.test(x.fileName) ? ok({ z, en: x }) : z.readEntry()))
    z.on('end', () => erro(new Error('O arquivo anual do INPE veio sem planilha')))
    z.readEntry()
  }))
  const fluxo = await new Promise((ok, erro) => z.openReadStream(en, (e, s) => (e ? erro(e) : ok(s))))
  const c = novo()
  for await (const l of linhasCsv(fluxo)) if (doLugarAnual(l, lugar)) contar(c, String(l.data_pas || ''), lugar.tipo === 'estado' ? sem(l.municipio) : null)
  z.close()
  return c
}

async function mesCorrente(aaaamm, lugar, buscar) {
  const abrir = () => baixar(`${BASE}/mensal/Brasil/focos_mensal_br_${aaaamm}.csv`, buscar), uf = UF_NOME[String(lugar.codigo).slice(0, 2)]
  const corpo = emLote() ? await umaPorLote(`queimadas ${aaaamm} ${uf}`, async () => { const r = await abrir(); return r && linhasQueServem(r.body, (l) => sem(l).includes(uf)) }).then((b) => b && [b]) : await abrir().then((r) => r && r.body)
  if (!corpo) return null
  const c = novo()
  for await (const l of linhasCsv(corpo)) {
    if (!doLugarMensal(l, lugar, { todos: true })) continue
    c.todos++
    if (l.satelite === REF) contar(c, String(l.data_hora_gmt || ''), lugar.tipo === 'estado' ? String(l.municipio || '').trim().toUpperCase() : null)
  }
  return c
}

/** Até o dia MMDD (inclusive) de um contador. */
const ateODia = (c, mmdd) => Object.entries(c.dias || {}).reduce((n, [d, v]) => n + (d <= mmdd ? v : 0), 0)
// o banco não guarda lista vazia: mês guardado sem foco, ou de cidade (sem a lista "cidades"), volta sem esses campos
function juntar(lista) {
  const c = novo()
  for (const x of lista) {
    c.n += x.n; c.todos += x.todos || 0
    for (const [i, v] of (x.meses || []).entries()) c.meses[i] += v
    for (const [d, v] of Object.entries(x.dias || {})) c.dias[d] = (c.dias[d] || 0) + v
    for (const [k, v] of Object.entries(x.cidades || {})) c.cidades[k] = (c.cidades[k] || 0) + v
  }
  return c
}

async function coletarQueimadas(lugar, { buscar = fetch, antigo, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const ano = hoje.getFullYear(), mesHoje = hoje.getMonth() + 1
  const guardados = (antigo && antigo.lugar_codigo === String(lugar.codigo) && antigo.cache) || { anos: {}, meses: {} }
  const cache = { anos: { ...guardados.anos }, meses: { ...guardados.meses } }
  // anos fechados (o arquivo do ano anterior sai em fevereiro; antes disso, soma os meses guardados)
  for (let a = ano - ANOS; a < ano; a++) {
    if (cache.anos[a]) continue
    const c = await anoFechado(a, lugar, buscar)
    if (c) cache.anos[a] = c
  }
  // meses do ano corrente: fechados uma vez só, o corrente sempre
  let novos = 0, faltando = 0
  const doAno = []
  for (let m = 1; m <= mesHoje; m++) {
    const k = `${ano}${String(m).padStart(2, '0')}`
    if (m < mesHoje && cache.meses[k]) { doAno.push(cache.meses[k]); continue }
    if (m < mesHoje && novos >= NOVOS_MESES_POR_VEZ) { faltando++; continue }
    const c = await mesCorrente(k, lugar, buscar)
    if (!c) continue
    if (m < mesHoje) { cache.meses[k] = c; novos++ }
    doAno.push(c)
  }
  // os meses guardados de anos passados só servem enquanto o arquivo anual não sai
  for (const k of Object.keys(cache.meses)) if (Number(k.slice(0, 4)) < ano - 1 || cache.anos[k.slice(0, 4)]) delete cache.meses[k]
  if (!cache.anos[ano - 1]) {
    const meses = Object.entries(cache.meses).filter(([k]) => k.startsWith(String(ano - 1))).map(([, v]) => v)
    if (meses.length === 12) cache.anos[ano - 1] = juntar(meses)
  }
  const atual = juntar(doAno)
  const anos = Object.keys(cache.anos).map(Number).sort((a, b) => a - b)
  if (!anos.length && !doAno.length) throw new Error('O INPE não trouxe os arquivos de focos de queimada')
  const ontem = new Date(hoje.getTime() - 86400000)
  const mmdd = String(ontem.getMonth() + 1).padStart(2, '0') + String(ontem.getDate()).padStart(2, '0')
  const antes = cache.anos[ano - 1] || null
  const mesmo = antes ? ateODia(antes, mmdd) : null
  const media = anos.length ? Math.round(anos.reduce((n, a) => n + cache.anos[a].n, 0) / anos.length) : null
  const pior = anos.length ? anos.reduce((p, a) => (cache.anos[a].n > cache.anos[p].n ? a : p), anos[0]) : null
  const ate = `${ontem.getDate()} de ${MESES[ontem.getMonth()]}`
  return {
    valor: atual.n, unidade: 'focos de queimada no ano (satélite de referência)', ano, fonte: 'INPE · Programa Queimadas (satélite de referência AQUA)', link: LINK, local: estado ? 'estado' : 'cidade',
    lugar_codigo: String(lugar.codigo), ate, total: atual.n, todos_satelites: atual.todos, por_mes: atual.meses.slice(0, mesHoje).map((n, i) => ({ mes: MESES[i], n })),
    mesmo_periodo_anterior: mesmo, variacao: mesmo && !faltando ? Math.round(((atual.n - mesmo) / mesmo) * 1000) / 10 : null,
    media_anos: media, pior_ano: pior, pior_ano_focos: pior != null ? cache.anos[pior].n : null,
    serie: anos.map((a) => ({ ano: a, n: cache.anos[a].n })),
    cidades: estado ? Object.entries(atual.cidades).map(([nome, n]) => ({ nome: titulo(nome), n })).sort((a, b) => b.n - a.n).slice(0, 15) : undefined,
    meses_faltando: faltando || undefined,
    cache: { anos: cache.anos, meses: cache.meses },
    periodo_rotulo: `1º de janeiro a ${ate} de ${ano}${faltando ? ` (ainda faltam ${faltando} mês(es) para ler)` : ''} · ${lugar.nome}`,
    aviso: 'Foco é um ponto de calor visto pelo satélite (uma queimada grande pode dar vários focos). Para comparar anos, o INPE usa um só satélite, o de referência (AQUA, de tarde): por isso o número é menor que a soma de todos os satélites.',
  }
}

module.exports = { coletarQueimadas, linhasCsv, doLugarAnual, doLugarMensal, ateODia, juntar, contar, novo }
