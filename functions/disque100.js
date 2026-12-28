/*
 * Mapa da gestão, Assistência e direitos (20/12): denúncias de violação de direitos humanos no Disque 100, pelos dados
 * abertos do Ministério dos Direitos Humanos. A página www.gov.br/mdh/.../dados-abertos/disque100 lista uma página por
 * publicação (semestre ou trimestre); cada uma redireciona para o CSV em dadosabertos.mdh.gov.br (centenas de MB,
 * ";", uma linha por violação, várias linhas por denúncia com o mesmo "hash").
 * O arquivo é lido em fluxo, sem ir para o disco, e só as linhas da UF entram na conta. Publicação já lida fica guardada
 * na própria fonte (cache): na próxima rodada só o arquivo novo é baixado.
 * Nada que identifique a vítima ou o suspeito é guardado: só contagens.
 */
const { StringDecoder } = require('string_decoder')
const { emLote, umaPorLote, linhasQueServem } = require('./lote')

const PAGINA = 'https://www.gov.br/mdh/pt-br/acesso-a-informacao/dados-abertos/disque100'
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const ORD = { primeiro: 1, segundo: 2, terceiro: 3, quarto: 4 }
const QUANTAS = 4 // publicações lidas (cobre o ano anterior inteiro para comparar o mesmo período)

/** "disque100-terceiro-trimestre-2026" → { ano, chave, rotulo }; semestre 1 ≈ meses 1-6, trimestre 3 = 7-9. */
function publicacaoDoNome(slug) {
  const m = String(slug).match(/(primeiro|segundo|terceiro|quarto)-(semestre|trimestre)(?:-de)?-(\d{4})/)
  if (!m) return null
  const ano = Number(m[3]), n = ORD[m[1]], tri = m[2] === 'trimestre'
  const fim = tri ? n * 3 : n * 6
  return { slug, ano, chave: ano * 100 + fim, rotulo: `${m[1]} ${m[2]} de ${ano}` }
}

/** As publicações mais novas listadas na página. */
function acharPublicacoes(html, quantas = QUANTAS) {
  const slugs = [...new Set([...String(html).matchAll(/dados-abertos\/disque100\/([a-z0-9-]+)"/g)].map((x) => x[1]))]
  return slugs.map(publicacaoDoNome).filter(Boolean).sort((a, b) => b.chave - a.chave).slice(0, quantas)
}

const nivel = (v, n) => String(v || '').split('>').slice(0, n).map((s) => s.trim()).filter(Boolean).join(' > ')
const vazio = (v) => !v || /^NULL$/i.test(v)
function novoAcc() { return { denuncias: new Set(), violacoes: 0, meses: {}, grupos: {}, tipos: {}, cenarios: {}, relacoes: {}, generos: {}, cidades: {} } }
// A chave vai para o banco (cache): sem . # $ / [ ] que o Firebase recusa.
const chave = (k) => String(k).replace(/[.#$/[\]]/g, ' ').replace(/\s+/g, ' ').trim()
const soma = (o, k, n = 1) => { if (!vazio(k)) { const c = chave(k); o[c] = (o[c] || 0) + n } }

/** Lê o CSV em fluxo e conta as denúncias da UF (e da cidade, quando há código). */
async function lerFluxo(pedacos, uf, codigoCidade) {
  const acc = novoAcc()
  const vistos = new Set()
  const dec = new StringDecoder('utf8')
  let resto = '', ix = null
  const linha = (l) => {
    const s = l.replace(/\r$/, '').replace(/^\uFEFF/, '')
    if (!s) return
    const c = s.split(';')
    if (!ix) { ix = Object.fromEntries(c.map((k, i) => [k.trim(), i])); return }
    if (c[ix.UF] !== uf) return
    const mun = String(c[ix['Município']] || '')
    const cod = mun.split('|')[0].trim()
    const nomeMun = (mun.split('|')[1] || '').trim()
    if (cod) { const k = `${c[ix.hash]}|${cod}`; if (!vistos.has(k)) { vistos.add(k); acc.cidades[cod] = acc.cidades[cod] || { nome: nomeMun, denuncias: 0 }; acc.cidades[cod].denuncias++ } }
    if (codigoCidade && cod !== codigoCidade) return
    acc.violacoes++
    soma(acc.tipos, nivel(c[ix.violacao], 2))
    const h = c[ix.hash]
    if (acc.denuncias.has(h)) return
    acc.denuncias.add(h)
    const mes = String(c[ix.Data_de_cadastro] || '').slice(0, 7).replace('-', '')
    if (/^\d{6}$/.test(mes)) acc.meses[mes] = (acc.meses[mes] || 0) + 1
    soma(acc.grupos, c[ix['Grupo_vulnerável']])
    soma(acc.cenarios, c[ix['Cenário_da_violação']])
    soma(acc.relacoes, c[ix['Relação_vítima_suspeito']])
    soma(acc.generos, c[ix['Gênero_da_vítima']])
  }
  for await (const p of pedacos) {
    resto += dec.write(p)
    let i
    while ((i = resto.indexOf('\n')) >= 0) { linha(resto.slice(0, i)); resto = resto.slice(i + 1) }
  }
  linha(resto + dec.end())
  if (!ix || ix.UF == null || ix.hash == null) throw new Error('O arquivo do Disque 100 veio sem as colunas esperadas (o formato pode ter mudado)')
  const { denuncias, ...resto2 } = acc
  return { ...resto2, total: denuncias.size }
}

/** Junta as publicações (já reduzidas) num resumo. Função pura (testável). */
function resumir(pubs, lugar) {
  const juntar = (campo) => { const o = {}; for (const p of pubs) for (const [k, v] of Object.entries(p[campo] || {})) o[k] = (o[k] || 0) + v; return o }
  // "VIOLÊNCIA CONTRA PESSOA IDOSA" → "Violência contra pessoa idosa" (siglas como LGBTQIA+ ficam)
  const frase = (t) => String(t).toLowerCase().replace(/lgbtqia\+/g, 'LGBTQIA+').replace(/(^|> )(\p{L})/gu, (x, a, b) => a + b.toUpperCase())
  const top = (o, k = 8) => Object.entries(o).map(([nome, total]) => ({ nome: frase(nome), total })).sort((a, b) => b.total - a.total).slice(0, k)
  const meses = juntar('meses')
  const ms = Object.keys(meses).sort()
  const ult = ms[ms.length - 1]
  const ano = ult ? Number(ult.slice(0, 4)) : null, mes = ult ? Number(ult.slice(4)) : null
  const noAno = ms.filter((m) => Number(m.slice(0, 4)) === ano).reduce((s, m) => s + meses[m], 0)
  const mesesAnt = ms.filter((m) => Number(m.slice(0, 4)) === ano - 1 && Number(m.slice(4)) <= mes)
  const mesesAno = ms.filter((m) => Number(m.slice(0, 4)) === ano)
  // Só compara se o ano anterior tem os mesmos meses (as publicações antigas podem não cobrir tudo).
  const comparavel = mesesAnt.length && mesesAnt.length === mesesAno.length
  const antes = comparavel ? mesesAnt.reduce((s, m) => s + meses[m], 0) : null
  const cidades = {}
  for (const p of pubs) for (const [k, v] of Object.entries(p.cidades || {})) { cidades[k] = cidades[k] || { codigo: k, nome: v.nome, denuncias: 0 }; cidades[k].denuncias += v.denuncias }
  const ranking = Object.values(cidades).sort((a, b) => b.denuncias - a.denuncias)
  const pos = lugar.tipo === 'estado' ? -1 : ranking.findIndex((c) => c.codigo === String(lugar.codigo).slice(0, 7))
  return {
    ano, ate_mes: mes,
    denuncias_ano: noAno,
    denuncias_mesmo_periodo_anterior: antes,
    variacao: antes ? Math.round(((noAno - antes) / antes) * 1000) / 10 : null,
    meses: ms.slice(-15).map((m) => ({ mes: m, denuncias: meses[m] })),
    grupos: top(juntar('grupos')),
    tipos: top(juntar('tipos'), 10),
    cenarios: top(juntar('cenarios'), 6),
    relacoes: top(juntar('relacoes'), 6),
    generos: top(juntar('generos'), 4),
    cidades: ranking.map(({ codigo, ...c }) => ({ ...c, nome: c.nome.toLowerCase().replace(/(^|\s)(\p{L})/gu, (x, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos)\s/g, (x) => x.toLowerCase()) })),
    posicao_no_estado: pos < 0 ? null : pos + 1,
    publicacoes: pubs.map((p) => p.rotulo),
  }
}

async function abrirTexto(url, buscar) {
  for (let i = 0; i < 4; i++) {
    const r = await buscar(url, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } }).catch(() => null)
    if (r && r.ok) return r.text()
    await new Promise((ok) => setTimeout(ok, 2000))
  }
  throw new Error('A página do Disque 100 não abriu')
}

/** Endereço do CSV: a página da publicação redireciona para ele (ou traz o endereço no corpo). */
async function enderecoDoCsv(slug, buscar) {
  const r = await buscar(`${PAGINA}/${slug}`, { redirect: 'manual', signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } })
  const loc = r.headers.get('location')
  if (loc && /\.csv/i.test(loc)) return loc
  const t = await r.text().catch(() => '')
  const m = t.match(/https?:\/\/[^\s"'<>]+\.csv/i)
  if (!m) throw new Error(`A publicação ${slug} do Disque 100 não trouxe o arquivo`)
  return m[0]
}

async function coletarDisque100(lugar, { buscar = fetch, antigo } = {}) {
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)] || lugar.uf
  const cidade = lugar.tipo === 'estado' ? null : String(lugar.codigo).slice(0, 7)
  const pubs = acharPublicacoes(await abrirTexto(PAGINA, buscar))
  if (!pubs.length) throw new Error('A página do Disque 100 não listou publicações')
  const cache = (antigo && antigo.lugar_codigo === String(lugar.codigo) && antigo.cache) || {}
  const novoCache = {}
  const lidas = []
  for (const p of pubs) {
    if (cache[p.slug]) { novoCache[p.slug] = cache[p.slug]; lidas.push({ ...cache[p.slug], rotulo: p.rotulo }); continue }
    const abrir = async () => {
      const url = await enderecoDoCsv(p.slug, buscar)
      const r = await buscar(url, { signal: AbortSignal.timeout(40 * 60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } })
      if (!r.ok || !r.body) throw new Error(`O arquivo do Disque 100 respondeu ${r.status}`)
      return r.body
    }
    // 28/12: para os municípios, as linhas do estado ficam na memória e servem a todos (o arquivo tem mais de 1 GB)
    const corpo = emLote() ? [await umaPorLote(`${p.slug} ${uf}`, async () => linhasQueServem(await abrir(), (l) => l.includes(`;${uf};`)))] : await abrir()
    const acc = await lerFluxo(corpo, uf, cidade)
    novoCache[p.slug] = acc
    lidas.push({ ...acc, rotulo: p.rotulo })
  }
  const res = resumir(lidas, lugar)
  return {
    ...res,
    valor: res.denuncias_ano,
    unidade: 'denúncias',
    lugar_codigo: String(lugar.codigo),
    cache: novoCache,
    fonte: 'Disque 100, Ministério dos Direitos Humanos (dados abertos)',
    periodo_rotulo: res.ano ? `janeiro a ${['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][res.ate_mes]} de ${res.ano}` : '',
  }
}

module.exports = { coletarDisque100, publicacaoDoNome, acharPublicacoes, lerFluxo, resumir }
