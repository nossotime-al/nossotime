/*
 * Mapa da gestão, Saúde (21/12): internações e mortes por síndrome respiratória aguda grave (SRAG), SIVEP-Gripe do
 * Ministério da Saúde. Os arquivos do ano ficam no portal de dados abertos da Saúde (API CKAN; recusa máquina fora do
 * Brasil): o robô roda em São Paulo e acha o arquivo do ano pelo próprio portal, como o SISAGUA.
 * Conta por residência (SG_UF / CO_MUN_RES): casos, mortes (EVOLUCAO 2), vírus (CLASSI_FIN: 1 influenza, 2 outro vírus,
 * 3 outro agente, 4 não especificado, 5 covid), faixa de idade e semana epidemiológica (SEM_PRI). Só contagens.
 */
const readline = require('readline')
const BUSCA = 'https://dadosabertos.saude.gov.br/api/3/action/package_search?rows=50&q='
const SITE = 'https://dadosabertos.saude.gov.br'
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const CLASSES = { 1: 'Influenza (gripe)', 2: 'Outro vírus respiratório (VSR e outros)', 3: 'Outro agente', 4: 'Não especificado', 5: 'Covid-19' }
const LEITURA = 1

async function pagina(u) {
  const r = await fetch(u.startsWith('http') ? u : SITE + u, { signal: AbortSignal.timeout(60000) }).catch(() => null)
  return r && r.ok ? r.text() : null
}
const anoDe = (t) => Number((String(t || '').match(/(20\d{2})/) || [])[1]) || 0
const ehArquivo = (u) => /\.(csv|zip)(\?|$)/i.test(u || '')

/** Arquivos de SRAG (hospitalizados) por ano, do mais novo para o mais velho. */
async function arquivos() {
  const r = await fetch(BUSCA + encodeURIComponent('srag'), { signal: AbortSignal.timeout(60000) }).catch(() => null)
  const j = r && r.ok ? await r.json().catch(() => null) : null
  const out = []
  if (j && j.result) {
    for (const p of j.result.results || []) {
      if (!/srag/.test(sem(p.title || p.name)) || /sindrome gripal|\bsg\b/.test(sem(p.title))) continue
      for (const x of p.resources || []) {
        const ano = anoDe(x.name) || anoDe(x.url)
        if (ano && ehArquivo(x.url) && !/dicionario|ficha/.test(sem(x.name))) out.push({ ano, url: x.url, alterado: x.last_modified || x.metadata_modified || '' })
      }
    }
  }
  if (!out.length) out.push(...(await arquivosPelasPaginas()))
  if (!out.length) throw new Error('o portal da Saúde não listou os arquivos de SRAG')
  // por ano, o mais recente (o portal deixa versões com datas no nome)
  const porAno = new Map()
  // os outros arquivos do mesmo ano ficam de reserva (link velho do portal volta erro XML do S3)
  for (const a of out.sort((x, y) => String(y.alterado || y.url).localeCompare(String(x.alterado || x.url)))) {
    if (!porAno.has(a.ano)) porAno.set(a.ano, { ...a, reservas: [] })
    else if (porAno.get(a.ano).url !== a.url) porAno.get(a.ano).reservas.push(a)
  }
  return [...porAno.values()].sort((a, b) => b.ano - a.ano)
}
async function arquivosPelasPaginas() {
  const busca = await pagina(`/dataset/?q=${encodeURIComponent('srag')}`)
  if (!busca) return []
  const conjuntos = [...new Set([...busca.matchAll(/href="(\/dataset\/[a-z0-9-]+)"/gi)].map((m) => m[1]))].filter((c) => /srag/.test(c))
  const { arquivoDaPagina } = require('./pni')
  const out = []
  for (const c of conjuntos) {
    const html = await pagina(c)
    if (!html) continue
    for (const rp of new Set([...html.matchAll(/href="(\/dataset\/[^"]+\/resource\/[a-z0-9-]+)"/gi)].map((m) => m[1]))) {
      const i = html.indexOf(rp)
      const trecho = html.slice(i, i + 600)
      if (/dicion|ficha/.test(sem(trecho))) continue
      const ano = anoDe(trecho) || anoDe(rp)
      if (!ano) continue
      const url = arquivoDaPagina(await pagina(rp))
      if (url) out.push({ ano, url, alterado: '' })
    }
  }
  return out
}

function campos(linha, sep) {
  if (!linha.includes('"')) return linha.split(sep)
  const out = []; let cur = '', q = false
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]
    if (ch === '"') { if (q && linha[i + 1] === '"') { cur += '"'; i++ } else q = !q }
    else if (ch === sep && !q) { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}

/** Conta os casos do estado (uf = sigla) e de cada cidade (CO_MUN_RES, 6 números). */
async function contar(linhas, uf) {
  let ix = null, sep = ';', lidas = 0
  const zero = () => ({ casos: 0, obitos: 0, classes: {}, idades: { ate4: 0, de5a59: 0, mais60: 0 }, semanas: {} })
  const estado = zero(), cidades = {}
  for await (const bruta of linhas) {
    const linha = bruta.replace(/^\uFEFF/, '')
    if (!ix) {
      if (/^\s*</.test(linha)) throw new Error('link quebrado: o portal devolveu uma página de erro em vez do arquivo')
      sep = (linha.match(/;/g) || []).length >= (linha.match(/,/g) || []).length ? ';' : ','
      const h = campos(linha, sep).map((x) => x.replace(/"/g, '').trim().toUpperCase())
      const p = (n) => h.indexOf(n)
      ix = { uf: p('SG_UF'), mun: p('CO_MUN_RES'), sem: p('SEM_PRI'), evol: p('EVOLUCAO'), classe: p('CLASSI_FIN'), idade: p('NU_IDADE_N'), tipoIdade: p('TP_IDADE') }
      if (ix.uf < 0 || ix.mun < 0 || ix.sem < 0) throw new Error(`colunas do SRAG não reconhecidas: ${h.slice(0, 12).join(' | ')}`)
      continue
    }
    const c = campos(linha, sep)
    if (String(c[ix.uf] || '').replace(/"/g, '').trim().toUpperCase() !== uf) continue
    lidas++
    const mun = String(c[ix.mun] || '').replace(/\D/g, '').slice(0, 6)
    const s = Number(String(c[ix.sem] || '').replace(/\D/g, ''))
    const obito = String(c[ix.evol] || '').replace(/\D/g, '') === '2'
    const classe = Number(String(c[ix.classe] || '').replace(/\D/g, '')) || 4
    let idade = Number(String(c[ix.idade] || '').replace(/[^\d]/g, ''))
    const tipo = String(c[ix.tipoIdade] || '').replace(/\D/g, '')
    if (tipo && tipo !== '3') idade = 0 // 1 dias, 2 meses
    for (const t of [estado, mun ? (cidades[mun] ||= zero()) : null]) {
      if (!t) continue
      t.casos++
      if (obito) t.obitos++
      const cl = (t.classes[classe] ||= [0, 0]); cl[0]++; if (obito) cl[1]++
      if (Number.isFinite(idade)) t.idades[idade < 5 ? 'ate4' : idade < 60 ? 'de5a59' : 'mais60']++
      if (s >= 1 && s <= 53) { const w = (t.semanas[s] ||= [0, 0]); w[0]++; if (obito) w[1]++ }
    }
  }
  if (!ix) throw new Error('o arquivo de SRAG veio vazio')
  return { lidas, estado, cidades }
}

function resumo(t, ateSemana) {
  if (!t) return null
  const ate = (obj) => Object.entries(obj).filter(([s]) => Number(s) <= ateSemana).reduce((n, [, v]) => [n[0] + v[0], n[1] + v[1]], [0, 0])
  return {
    casos: t.casos, obitos: t.obitos, letalidade: t.casos ? Math.round((1000 * t.obitos) / t.casos) / 10 : null,
    classes: Object.entries(t.classes).map(([k, v]) => ({ classe: CLASSES[k] || 'Não especificado', casos: v[0], obitos: v[1] })).sort((a, b) => b.casos - a.casos),
    idades: t.idades,
    semanas: Object.entries(t.semanas).map(([s, v]) => ({ semana: Number(s), casos: v[0], obitos: v[1] })).sort((a, b) => a.semana - b.semana),
    ate_semana: ate(t.semanas),
  }
}

let linhasDe = async function* (url) { const s = await require('./pni').fluxoCsv({ url }); yield* readline.createInterface({ input: s.setEncoding('latin1'), crlfDelay: Infinity }) }
let arquivosDe = arquivos
function _paraTeste({ linhas, lista } = {}) { if (linhas) linhasDe = linhas; if (lista) arquivosDe = lista }
const lidos = new Map()
/** Lê o arquivo do ano; se o link estiver quebrado, tenta os outros do mesmo ano. Devolve { t, a } com o que deu certo. */
async function lerAno(a, uf) {
  let erro = null
  for (const c of [a, ...(a.reservas || [])]) {
    try { return { t: await lerUmaVez(c, uf), a: c } } catch (x) { erro = erro || new Error(`${x.message} (${String(c.url).replace(/^https?:\/\//, '').slice(0, 90)})`) }
  }
  throw erro
}
function lerUmaVez(a, uf) {
  const k = `${a.url}|${a.alterado}|${uf}`
  if (!lidos.has(k)) { lidos.set(k, contar(linhasDe(a.url), uf)); setTimeout(() => lidos.delete(k), 30 * 60e3).unref() }
  return lidos.get(k).catch((x) => { lidos.delete(k); throw x })
}

async function coletarSrag(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const lista = await arquivosDe()
  const atual = lista[0]
  const chave = `${atual.url}|${atual.alterado}`
  if (antigo && antigo.arquivo === chave && antigo.leitura === LEITURA && antigo.local) return { ...antigo }
  const { t } = await lerAno(atual, lugar.uf)
  if (!t.lidas) throw new Error(`o arquivo de SRAG de ${atual.ano} não tem casos de ${lugar.uf}`)
  const ultima = Math.max(0, ...Object.keys(t.estado.semanas).map(Number))
  // ano anterior até a mesma semana (se o arquivo existir); falha aqui não derruba o ano atual
  let antes = null
  const ant = lista.find((a) => a.ano === atual.ano - 1)
  if (ant) {
    const reaproveita = antigo && antigo.antes && antigo.antes.arquivo === `${ant.url}|${ant.alterado}` && antigo.antes.ate === ultima
    if (reaproveita) antes = antigo.antes
    else {
      const tA = await lerAno(ant, lugar.uf).then((x) => x.t).catch(() => null)
      if (tA) {
        const cod = String(lugar.codigo || '').slice(0, 6)
        const alvo = lugar.tipo === 'municipio' ? tA.cidades[cod] : tA.estado
        const r = resumo(alvo, ultima)
        if (r) antes = { ano: ant.ano, ate: ultima, arquivo: `${ant.url}|${ant.alterado}`, casos: r.ate_semana[0], obitos: r.ate_semana[1] }
      }
    }
  }
  const cod = String(lugar.codigo || '').slice(0, 6)
  const local = lugar.tipo === 'municipio' ? resumo(t.cidades[cod] || { casos: 0, obitos: 0, classes: {}, idades: { ate4: 0, de5a59: 0, mais60: 0 }, semanas: {} }, ultima) : resumo(t.estado, ultima)
  const nomes = await fetch(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${lugar.uf}/municipios`, { signal: AbortSignal.timeout(30000) })
    .then((r) => (r.ok ? r.json() : [])).then((l) => new Map(l.map((m) => [String(m.id).slice(0, 6), m.nome]))).catch(() => new Map())
  const cidadesTop = Object.entries(t.cidades).map(([c, v]) => ({ cod: c, nome: nomes.get(c) || c, casos: v.casos, obitos: v.obitos })).sort((a, b) => b.casos - a.casos).slice(0, 10)
  return {
    valor: local.casos, unidade: 'casos', ano: atual.ano, ultima_semana: ultima, arquivo: chave, leitura: LEITURA,
    fonte: 'Ministério da Saúde, SIVEP-Gripe (SRAG hospitalizados)', periodo_rotulo: `${atual.ano}, semanas 1 a ${ultima}`,
    rotulo: `Síndrome respiratória grave em ${lugar.nome}`,
    local, estado: lugar.tipo === 'municipio' ? { casos: t.estado.casos, obitos: t.estado.obitos } : null,
    cidades_top: cidadesTop, antes,
    aviso: 'As últimas semanas ainda recebem fichas: os números delas sobem nas próximas atualizações.',
  }
}

module.exports = { lerAno, coletarSrag, contar, resumo, arquivos, campos, CLASSES, _paraTeste }
