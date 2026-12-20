/*
 * Mapa da gestão, Agricultura (20/12): calendário de plantio com risco climático, o Zoneamento Agrícola de Risco
 * Climático (ZARC) do Ministério da Agricultura. A "Tábua de risco" de cada safra é um CSV aberto no portal de dados
 * do ministério (CKAN em dados.agricultura.gov.br, conjunto tabua-de-risco-zoneamento-agricola-de-risco-climatico):
 * uma linha por cultura x ciclo x solo x manejo x cidade, com 36 colunas dec1..dec36 (os decêndios do ano) que dizem
 * o risco de perder a lavoura plantando naquele decêndio (20%, 30%, 40%; vazio/0 = plantio não indicado).
 * O arquivo do Brasil inteiro é grande: é lido em fluxo e só as linhas do estado entram na conta.
 * É o calendário que o banco usa para dar crédito rural e o Proagro: plantar fora dele tira o seguro.
 */
const { StringDecoder } = require('string_decoder')

const API = 'https://dados.agricultura.gov.br/api/3/action/package_show?id=tabua-de-risco-zoneamento-agricola-de-risco-climatico'
const PAGINA = 'https://dados.agricultura.gov.br/dataset/tabua-de-risco-zoneamento-agricola-de-risco-climatico'
const LEITURA = 1 // muda quando a leitura muda: força ler o arquivo de novo
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const cab = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }

/** Recursos do conjunto → o arquivo da safra mais nova que já começou (ou começa no ano que vem). */
function escolherSafra(recursos, hoje = new Date()) {
  const ano = hoje.getUTCFullYear()
  const lista = (recursos || []).map((r) => {
    const m = `${r.name || ''} ${r.url || ''}`.match(/(20\d\d)\D{1,3}(20\d\d)/)
    return m && /\.csv/i.test(r.url || '') ? { ini: Number(m[1]), fim: Number(m[2]), url: r.url, nome: r.name || '', atualizado: r.last_modified || r.metadata_modified || null } : null
  }).filter((x) => x && x.ini <= ano)
  lista.sort((a, b) => b.ini - a.ini || String(b.atualizado || '').localeCompare(String(a.atualizado || '')))
  return lista[0] || null
}

async function acharArquivo(buscar = fetch) {
  let recursos = []
  try {
    const r = await buscar(API, { signal: AbortSignal.timeout(60000), headers: { ...cab, Accept: 'application/json' } })
    if (r.ok) recursos = ((await r.json()).result || {}).resources || []
  } catch { /* cai para a página */ }
  if (!recursos.length) {
    const r = await buscar(PAGINA, { signal: AbortSignal.timeout(60000), headers: cab })
    if (!r.ok) throw new Error(`o portal de dados da Agricultura respondeu ${r.status}`)
    const html = await r.text()
    recursos = [...new Set([...html.matchAll(/https?:\/\/dados\.agricultura\.gov\.br\/dataset\/[^"'\s]+?\.csv/gi)].map((x) => x[0]))].map((url) => ({ url, name: url }))
  }
  const s = escolherSafra(recursos)
  if (!s) throw new Error('o portal da Agricultura não listou a tábua de risco do ZARC')
  return s
}

/** Valor do decêndio → risco em % (20, 30, 40) ou 0 (não indicado). */
function risco(v) {
  const n = Number(String(v || '').replace(',', '.').trim())
  if (!n || n < 0) return 0
  if (n <= 3) return [0, 20, 30, 40][Math.round(n)] // algumas tábuas usam 1/2/3 para 20/30/40%
  return Math.round(n)
}

/** "1-3 do mês" de cada decêndio: dec 1 = 1º decêndio de janeiro ... dec 36 = 3º de dezembro. */
const nomeDec = (d) => `${['1º', '2º', '3º'][(d - 1) % 3]} dec. de ${MESES[Math.floor((d - 1) / 3)]}`

/** Lista de decêndios com risco ≤ limite → faixas legíveis ("1º dec. de abr a 3º dec. de jun"). */
function janelas(decs, limite = 20) {
  const ok = decs.map((r) => r > 0 && r <= limite)
  const faixas = []
  for (let i = 0; i < 36; i++) {
    if (!ok[i] || (i > 0 && ok[i - 1])) continue
    let j = i
    while (j + 1 < 36 && ok[j + 1]) j++
    faixas.push(i === j ? nomeDec(i + 1) : `${nomeDec(i + 1)} a ${nomeDec(j + 1)}`)
  }
  return faixas
}

/** Lê o CSV em fluxo; guarda, por cultura e manejo, o menor risco de cada decêndio (o melhor solo e ciclo). */
async function lerFluxo(pedacos, uf, cidade, codUf = cidade ? cidade.slice(0, 2) : '') {
  let dec = null
  let resto = '', ix = null, sep = ';'
  const daCidade = {}, doEstado = {}, municipios = {}, portarias = new Set(), vistos = new Set()
  let linhas = 0
  const linha = (l) => {
    const s = l.replace(/\r$/, '').replace(/^\uFEFF|^ï»¿/, '')
    if (!s) return
    if (!ix) {
      sep = (s.match(/;/g) || []).length >= (s.match(/,/g) || []).length ? ';' : ','
      const nomes = s.split(sep).map((k) => sem(k.replace(/"/g, '')))
      ix = Object.fromEntries(nomes.map((k, i) => [k, i]))
      ix.decs = Array.from({ length: 36 }, (_, i) => ix[`dec${i + 1}`])
      return
    }
    const c = s.split(sep).map((x) => x.replace(/^"|"$/g, ''))
    const geo = String(c[ix.geocodigo] || '').trim()
    const ufLinha = String(c[ix.uf] || '').trim().toUpperCase()
    if (ufLinha !== uf && (!codUf || geo.slice(0, 2) !== codUf)) return
    linhas++
    const cultura = String(c[ix.nome_cultura] || '').trim()
    if (!cultura) return
    const manejo = String(c[ix.nome_outros_manejos] || c[ix.cod_outros_manejos] || '').trim() || 'Sequeiro'
    const decs = ix.decs.map((i) => (i == null ? 0 : risco(c[i])))
    const nomeMun = String(c[ix.municipio] || '').trim()
    const k = `${cultura}|${manejo}`
    if (c[ix.portaria]) portarias.add(String(c[ix.portaria]).trim())
    // cidade do cliente: menor risco de cada decêndio entre solos e ciclos
    if (cidade && geo.slice(0, 7) === cidade) {
      const a = daCidade[k] = daCidade[k] || { cultura, manejo, decs: Array(36).fill(0), portaria: String(c[ix.portaria] || '').trim() }
      decs.forEach((r, i) => { if (r && (!a.decs[i] || r < a.decs[i])) a.decs[i] = r })
    }
    // estado: em quantas cidades a cultura tem algum decêndio indicado (por manejo)
    if (decs.some(Boolean)) {
      municipios[geo] = nomeMun
      const vk = `${k}|${geo}`
      if (!vistos.has(vk)) {
        vistos.add(vk)
        const e = doEstado[k] = doEstado[k] || { cultura, manejo, cidades: 0, cidades20: 0, porDec: Array(36).fill(0) }
        e.cidades++
        e._geo = e._geo || {}
        e._geo[geo] = decs.slice()
      } else {
        const g = doEstado[k]._geo[geo]
        decs.forEach((r, i) => { if (r && (!g[i] || r < g[i])) g[i] = r })
      }
    }
  }
  for await (const p of pedacos) {
    const b = Buffer.from(p)
    // o arquivo pode vir em UTF-8 ou latin-1: decide pelo primeiro pedaço
    if (!dec) dec = new StringDecoder(/[^\x00-\x7f]/.test(b.toString('latin1')) && !b.subarray(0, Math.max(0, b.length - 4)).toString('utf8').includes('\uFFFD') ? 'utf8' : 'latin1')
    resto += dec.write(b)
    let i
    while ((i = resto.indexOf('\n')) >= 0) { linha(resto.slice(0, i)); resto = resto.slice(i + 1) }
  }
  linha(resto + (dec ? dec.end() : ''))
  if (!ix || ix.nome_cultura == null || ix.geocodigo == null || ix.decs.some((x) => x == null)) {
    throw new Error(`a tábua de risco do ZARC veio sem as colunas esperadas (cabeçalho: ${ix ? Object.keys(ix).slice(0, 12).join(', ') : 'vazio'})`)
  }
  for (const e of Object.values(doEstado)) {
    for (const g of Object.values(e._geo)) {
      if (g.some((r) => r && r <= 20)) e.cidades20++
      g.forEach((r, i) => { if (r && r <= 20) e.porDec[i]++ })
    }
    delete e._geo
  }
  return { daCidade, doEstado, municipios: Object.keys(municipios).length, portarias: [...portarias], linhas }
}

/** Resumo para a tela. Função pura (testável). */
function resumir(lido, safra) {
  const ordem = (a, b) => a.cultura.localeCompare(b.cultura, 'pt-BR') || a.manejo.localeCompare(b.manejo, 'pt-BR')
  const cidade = Object.values(lido.daCidade).sort(ordem).map((a) => ({
    cultura: a.cultura, manejo: a.manejo, portaria: a.portaria,
    // um caractere por decêndio: 2 = risco 20%, 3 = 30%, 4 = 40%, - = não indicado
    decs: a.decs.map((r) => (r ? String(Math.min(9, Math.round(r / 10))) : '-')).join(''),
    janelas20: janelas(a.decs, 20), janelas40: janelas(a.decs, 40),
  }))
  const estado = Object.values(lido.doEstado).sort((a, b) => b.cidades - a.cidades || ordem(a, b)).map((e) => ({
    cultura: e.cultura, manejo: e.manejo, cidades: e.cidades, cidades20: e.cidades20,
    melhor: e.porDec.some(Boolean) ? nomeDec(e.porDec.indexOf(Math.max(...e.porDec)) + 1) : null,
  }))
  return {
    safra: `${safra.ini}/${safra.fim}`,
    estado: { culturas: new Set(estado.map((e) => e.cultura)).size, cidades: lido.municipios, lista: estado, portarias: lido.portarias.length },
    cidade: lido.daCidade && Object.keys(lido.daCidade).length ? { culturas: new Set(cidade.map((c) => c.cultura)).size, lista: cidade } : null,
  }
}

async function coletarZarc(lugar, { buscar = fetch, antigo } = {}) {
  if (!lugar || !lugar.codigo) throw new Error('lugar sem código IBGE')
  const uf = String(lugar.codigo).slice(0, 2)
  const sigla = String(lugar.uf || '').toUpperCase()
  const cidade = lugar.tipo === 'estado' ? null : String(lugar.codigo).slice(0, 7)
  const safra = await acharArquivo(buscar)
  // a tábua da safra só muda quando sai portaria nova: mesmo arquivo e mesma leitura → reaproveita
  if (antigo && antigo.arquivo === safra.url && antigo.leitura === LEITURA && antigo.lugar_codigo === String(lugar.codigo) && antigo.estado && antigo.arquivo_atualizado === safra.atualizado) {
    const { erro, coletado_em, tentativa_em, ...resto } = antigo
    return resto
  }
  const r = await buscar(safra.url, { signal: AbortSignal.timeout(40 * 60000), headers: cab })
  if (!r.ok || !r.body) throw new Error(`a tábua de risco do ZARC respondeu ${r.status}`)
  const lido = await lerFluxo(r.body, sigla, cidade, uf)
  // códigos da UF: a coluna UF traz a sigla; o geocódigo começa pelo código numérico (27 = AL)
  if (!lido.linhas) throw new Error(`a tábua de risco do ZARC ${safra.ini}/${safra.fim} não trouxe linhas do estado`)
  console.log(`zarc: safra ${safra.ini}/${safra.fim}, ${lido.linhas} linhas do estado, ${Object.keys(lido.daCidade).length} culturas na cidade`)
  const res = resumir(lido, safra)
  return {
    ...res,
    valor: res.cidade ? res.cidade.culturas : res.estado.culturas,
    unidade: 'culturas com calendário',
    arquivo: safra.url, arquivo_atualizado: safra.atualizado, leitura: LEITURA, lugar_codigo: String(lugar.codigo),
    periodo_rotulo: `safra ${res.safra}`,
    fonte: 'Ministério da Agricultura, Zoneamento Agrícola de Risco Climático (Tábua de risco)',
    aviso: 'O risco é a chance de perder a lavoura por falta ou excesso de chuva plantando naquele decêndio (o melhor solo e ciclo da cultura). Plantar fora do calendário tira o Proagro e o seguro rural com subsídio.',
  }
}

module.exports = { coletarZarc, escolherSafra, lerFluxo, resumir, janelas, risco, nomeDec }
