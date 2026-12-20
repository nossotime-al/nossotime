/*
 * Mapa da gestão, Meio ambiente (dono 20/12): cobertura do solo e desmatamento por cidade (MapBiomas, Coleção 11).
 * O MapBiomas publica na página de estatísticas (brasil.mapbiomas.org/estatisticas) duas planilhas por cidade:
 *  - cobertura e uso da terra de 1985 até o último ano (zip no Google Drive, ~78 MB, aba COVERAGE_11);
 *  - desmatamento anual (perda de vegetação nativa primária e secundária), xlsx no próprio site (~32 MB).
 * Os links mudam a cada coleção: o robô lê a página e acha os dois. Baixa pelo robô de arquivos (baixa, lê e apaga)
 * e lê a aba só nas linhas do estado do cliente (a aba inteira tem 170 MB de XML). Só áreas em hectares.
 */
const AdmZip = require('adm-zip')
const { baixarLerApagar } = require('./robo-arquivos')

const PAGINA = 'https://brasil.mapbiomas.org/estatisticas/'
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const xml = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&').replace(/&#0?38;/g, '&')
const ha = (v) => Math.round(v || 0)

/** Os dois links da página: cobertura por cidade (Drive) e desmatamento anual por cidade (xlsx). */
function linksDaPagina(html) {
  const s = xml(html)
  const desm = (s.match(/https:\/\/brasil\.mapbiomas\.org\/wp-content\/uploads\/[^"'\s]*DEFORESTATION-ANNUAL-MUNICIPALITY[^"'\s]*\.xlsx/i) || [])[0] || null
  // a cobertura por cidade vem num link do Drive logo depois do rótulo de "Municípios" na linha de cobertura
  let cob = null
  const re = /drive\.google\.com\/(?:uc\?id=|file\/d\/)([\w-]{20,})/g
  let m
  while ((m = re.exec(s))) {
    const antes = sem(s.slice(Math.max(0, m.index - 1500), m.index).replace(/<[^>]+>/g, ' '))
    if (/munic/.test(antes.slice(-400)) && /(cobertura|coverage)/.test(antes) && !/(idade|age|frequ|queimad|fire|fogo)/.test(antes.slice(-400))) { cob = m[1]; break }
  }
  return { desmatamento: desm, cobertura: cob ? `https://drive.usercontent.google.com/download?id=${cob}&export=download&confirm=t` : null }
}

/** Linhas de uma aba só do estado: lê o XML da aba, mas só monta a linha quando a coluna do estado bate. */
function linhasDoEstado(xlsx, aba, nomeEstado) {
  const z = new AdmZip(xlsx)
  const livro = z.getEntry('xl/workbook.xml').getData().toString('utf8')
  const rels = z.getEntry('xl/_rels/workbook.xml.rels').getData().toString('utf8')
  let alvo = null
  for (const m of livro.matchAll(/<sheet\b[^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)) {
    if (!aba.test(xml(m[1]))) continue
    const rel = rels.match(new RegExp(`Id="${m[2]}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[2]}"`))
    if (rel) alvo = rel[1].replace(/^\/?(xl\/)?/, 'xl/')
  }
  if (!alvo) throw new Error(`a planilha do MapBiomas não tem a aba ${aba}`)
  const ss = z.getEntry('xl/sharedStrings.xml')
  const textos = ss ? [...ss.getData().toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))) : []
  const alvoEstado = sem(nomeEstado)
  const idxEstado = textos.findIndex((t) => sem(t) === alvoEstado)
  const folha = z.getEntry(alvo).getData().toString('latin1') // o XML da aba é ASCII; latin1 evita dobrar a memória
  const colNum = (ref) => { let n = 0; for (const c of ref) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1 }
  const montar = (corpo) => {
    const linha = []
    for (const c of corpo.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tipo = (c[2].match(/t="(\w+)"/) || [])[1]
      const v = ((c[3] || '').match(/<v>([\s\S]*?)<\/v>/) || [])[1]
      const is = ((c[3] || '').match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]
      linha[colNum(c[1])] = tipo === 's' ? textos[Number(v)] : tipo === 'inlineStr' ? xml(is || '') : v != null ? v : ''
    }
    return linha
  }
  let cab = null, colEstado = -1
  const out = []
  const marca = idxEstado >= 0 ? `<v>${idxEstado}</v>` : null
  let i = 0
  while (true) {
    const a = folha.indexOf('<row', i)
    if (a < 0) break
    const b = folha.indexOf('</row>', a)
    if (b < 0) break
    i = b + 6
    const corpo = folha.slice(a, b)
    if (!cab) { cab = montar(corpo).map((x) => sem(x)); colEstado = cab.findIndex((x) => x === 'state'); continue }
    if (marca && !corpo.includes(marca)) continue // atalho: a linha nem cita o estado
    const l = montar(corpo)
    if (sem(l[colEstado]) === alvoEstado) out.push(Object.fromEntries(cab.map((k, j) => [k, l[j]])))
  }
  if (!cab || colEstado < 0) throw new Error('a planilha do MapBiomas mudou: sem a coluna do estado')
  return out
}

const anosDe = (l) => Object.keys(l).filter((k) => /^y\d{4}$/.test(k)).map((k) => Number(k.slice(1))).sort((a, b) => a - b)
const PT = { 'forest formation': 'Floresta', mangrove: 'Mangue', 'savanna formation': 'Formação savânica', 'wooded sandbank vegetation': 'Restinga arbórea', 'herbaceous sandbank vegetation': 'Restinga herbácea',
  wetland: 'Área úmida', 'grassland formation': 'Campo', pasture: 'Pastagem', 'sugar cane': 'Cana-de-açúcar', soybean: 'Soja', 'other temporary crops': 'Outras lavouras temporárias', 'mosaic of uses': 'Mosaico de usos',
  'urban area': 'Área urbana', 'forest plantation': 'Silvicultura', 'beach, dune and sand spot': 'Praia e duna', 'river, lake and ocean': 'Rio, lagoa e mar', aquaculture: 'Aquicultura', mining: 'Mineração',
  'other non vegetated areas': 'Outras áreas sem vegetação', 'hypersaline tidal flat': 'Apicum', coffee: 'Café', citrus: 'Citros', 'other perennial crops': 'Outras lavouras perenes', 'rocky outcrop': 'Afloramento rochoso' }
const nomeClasse = (l) => { const t = sem(String(l.class_level_4 || l.class_level_2 || '').replace(/^[\d.]+\s*/, '')); return PT[t] || String(l.class_level_4 || '').replace(/^[\d.]+\s*/, '') }

/** Cobertura de um conjunto de linhas (uma cidade ou o estado todo): área por classe no último ano e série de natural, urbano e agro. */
function resumirCobertura(linhas) {
  if (!linhas.length) return null
  const anos = anosDe(linhas[0])
  const ult = anos[anos.length - 1]
  const somaAno = (filtro, ano) => linhas.filter(filtro).reduce((s, l) => s + (Number(l[`y${ano}`]) || 0), 0)
  const natural = (l) => /^natural$/i.test(String(l.class_level_0)) && !/water/i.test(String(l.class_level_1))
  const urbano = (l) => /urban/i.test(String(l.class_level_2))
  const agro = (l) => /farming/i.test(String(l.class_level_1))
  const total = somaAno(() => true, ult)
  const classes = {}
  for (const l of linhas) { const k = nomeClasse(l); classes[k] = (classes[k] || 0) + (Number(l[`y${ult}`]) || 0) }
  const marcos = anos.filter((a) => a === anos[0] || a % 5 === 0 || a >= ult - 1)
  return {
    ano: ult, primeiro_ano: anos[0], area_ha: ha(total),
    natural_ha: ha(somaAno(natural, ult)), natural_pct: total ? Math.round((somaAno(natural, ult) / total) * 1000) / 10 : null,
    natural_inicio_ha: ha(somaAno(natural, anos[0])), urbano_ha: ha(somaAno(urbano, ult)), urbano_inicio_ha: ha(somaAno(urbano, anos[0])), agro_ha: ha(somaAno(agro, ult)),
    classes: Object.entries(classes).map(([nome, v]) => ({ nome, ha: ha(v), pct: total ? Math.round((v / total) * 1000) / 10 : 0 })).filter((x) => x.ha > 0).sort((a, b) => b.ha - a.ha).slice(0, 12),
    serie: marcos.map((a) => ({ ano: a, natural: ha(somaAno(natural, a)), urbano: ha(somaAno(urbano, a)), agro: ha(somaAno(agro, a)) })),
  }
}

/** Desmatamento anual (perda de vegetação nativa) de um conjunto de linhas: últimos 10 anos, primária e secundária. */
function resumirDesmatamento(linhas) {
  if (!linhas.length) return null
  const anos = anosDe(linhas[0])
  const ult = anos[anos.length - 1]
  const prim = (l) => /prim/i.test(String(l.transition_class_name))
  const ano = (a) => {
    const p = linhas.filter(prim).reduce((s, l) => s + (Number(l[`y${a}`]) || 0), 0)
    const t = linhas.reduce((s, l) => s + (Number(l[`y${a}`]) || 0), 0)
    return { ano: a, total: Math.round(t * 10) / 10, primaria: Math.round(p * 10) / 10, secundaria: Math.round((t - p) * 10) / 10 }
  }
  const serie = anos.filter((a) => a > ult - 10).map(ano)
  const porClasse = {}
  for (const l of linhas) { const k = nomeClasse(l); porClasse[k] = (porClasse[k] || 0) + (Number(l[`y${ult}`]) || 0) }
  return { ano: ult, ...ano(ult), anterior: ano(ult - 1), serie, soma_10_anos: Math.round(serie.reduce((s, x) => s + x.total, 0)),
    classes: Object.entries(porClasse).map(([nome, v]) => ({ nome, ha: Math.round(v * 10) / 10 })).filter((x) => x.ha > 0).sort((a, b) => b.ha - a.ha).slice(0, 6) }
}

const lidos = new Map() // um download serve os clientes da rodada
function umaVez(k, f) {
  if (!lidos.has(k)) { lidos.set(k, f().catch((x) => { lidos.delete(k); throw x })); setTimeout(() => lidos.delete(k), 30 * 60e3).unref() }
  return lidos.get(k)
}

async function coletarMapbiomas(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const estado = String(lugar.estado_nome || NOMES_UF[String(lugar.uf).toUpperCase()] || '')
  if (!estado) throw new Error('estado sem nome')
  const r = await buscar(PAGINA, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`a página de estatísticas do MapBiomas respondeu ${r.status}`)
  const links = linksDaPagina(await r.text())
  if (!links.cobertura && !links.desmatamento) throw new Error('a página do MapBiomas não mostrou as planilhas por cidade')
  const [cob, desm] = await Promise.all([
    links.cobertura ? umaVez(`c|${links.cobertura}|${estado}`, () => baixarLerApagar({ fonte: 'mapbiomas_cobertura', url: links.cobertura, buscar, tentativas: 4,
      ler: (buf) => { const z = new AdmZip(buf); const e = z.getEntries().find((x) => /\.xlsx$/i.test(x.entryName)); return linhasDoEstado(e ? e.getData() : buf, /^COVERAGE/i, estado) },
      resumo: (l) => `${l.length} linhas de cobertura de ${estado}` })) : null,
    links.desmatamento ? umaVez(`d|${links.desmatamento}|${estado}`, () => baixarLerApagar({ fonte: 'mapbiomas_desmatamento', url: links.desmatamento, buscar, tentativas: 4,
      ler: (buf) => linhasDoEstado(buf, /^ANNUAL_DEFORESTATION/i, estado), resumo: (l) => `${l.length} linhas de desmatamento de ${estado}` })) : null,
  ])
  const codigo = String(lugar.codigo || '').slice(0, 7)
  const daCidade = (lista) => (lista || []).filter((l) => String(l.geocode || '').slice(0, 6) === codigo.slice(0, 6))
  const cidade = lugar.tipo === 'municipio' ? { cobertura: resumirCobertura(daCidade(cob)), desmatamento: resumirDesmatamento(daCidade(desm)) } : null
  if (cidade && !cidade.cobertura && !cidade.desmatamento) throw new Error('o MapBiomas não trouxe esta cidade')
  // cidades do estado que mais desmataram no último ano
  const porCidade = {}
  for (const l of desm || []) { const k = String(l.geocode); (porCidade[k] ||= { codigo: k, nome: l.municipality, linhas: [] }).linhas.push(l) }
  const ranking = Object.values(porCidade).map((c) => ({ codigo: c.codigo, nome: c.nome, ...resumirDesmatamento(c.linhas) })).map(({ codigo, nome, ano, total }) => ({ codigo, nome, ano, total }))
    .sort((a, b) => b.total - a.total)
  if (cidade && cidade.desmatamento) cidade.desmatamento.posicao = ranking.findIndex((x) => x.codigo.slice(0, 6) === codigo.slice(0, 6)) + 1 || null
  const uf = { cobertura: resumirCobertura(cob || []), desmatamento: resumirDesmatamento(desm || []) }
  const ano = (cidade && cidade.cobertura && cidade.cobertura.ano) || (uf.cobertura && uf.cobertura.ano) || (uf.desmatamento && uf.desmatamento.ano)
  return {
    estado: uf, cidade, cidades_desmatamento: ranking.slice(0, 10), cidades_estado: ranking.length,
    periodo_rotulo: `${ano} (Coleção 11, mapas de satélite de 1985 a ${ano})`, fonte: 'MapBiomas, Coleção 11 (cobertura e desmatamento por município)',
    aviso: 'Áreas estimadas por imagens de satélite (pixel de 30 m). Desmatamento = perda de vegetação nativa (primária: nunca tinha sido desmatada; secundária: vegetação que tinha voltado).',
  }
}
const NOMES_UF = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul',
  RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }

module.exports = { coletarMapbiomas, linksDaPagina, linhasDoEstado, resumirCobertura, resumirDesmatamento }
