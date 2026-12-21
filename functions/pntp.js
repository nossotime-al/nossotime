/*
 * Mapa da gestão, Contas e controle (20/12): ranking de transparência, o Programa Nacional de Transparência Pública
 * (PNTP) da Atricon e dos tribunais de contas. A Atricon publica um zip por ciclo (dados abertos, CDN
 * cdn.atricon.org.br/{AAAA}/{MM}/dados_pntp_{ciclo}.zip, ~300 MB) com a planilha avaliacoes_pntp_{ciclo}.xlsx
 * (uma linha por órgão: índice, nível, site) e as respostas por estado. A página que lista os zips tem trava contra
 * robô; o arquivo no CDN não. O robô procura o zip pelo padrão do endereço (mês de publicação de trás para a frente),
 * lê só o índice do zip e baixa só a planilha (~1,5 MB comprimida) com pedidos por faixa (Range).
 * Compara a prefeitura com as do estado e com as capitais, e o governo com os outros estados.
 */
const zlib = require('zlib')
const { lerIndice } = require('./enem')
const { lerAba } = require('./educacao-aprendizagem')
const { CAPITAIS } = require('./impostos-comparados')

const CDN = 'https://cdn.atricon.org.br'
const SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
// capital de cada estado (o nome sozinho não basta: há Campo Grande em AL e em MS)
const CAPITAL_DA_UF = Object.fromEntries(Object.entries(CAPITAIS).map(([cod, nome]) => [SIGLA[String(cod).slice(0, 2)], nome]))
const cab = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// A planilha vem com o texto em UTF-8 lido como Mac Roman ("Macei√≥"): desfaz.
const MAC = 'ÄÅÇÉÑÖÜáàâäãåçéèêëíìîïñóòôöõúùûü†°¢£§•¶ß®©™´¨≠ÆØ∞±≤≥¥µ∂∑∏π∫ªºΩæø¿¡¬√ƒ≈∆«»… ÀÃÕŒœ–—“”‘’÷◊ÿŸ⁄€‹›ﬁﬂ‡·‚„‰ÂÊÁËÈÍÎÏÌÓÔÒÚÛÙıˆ˜¯˘˙˚¸˝˛ˇ'
const BYTE = new Map([...MAC].map((c, i) => [c, 0x80 + i]))
function conserta(s) {
  const t = String(s ?? '')
  if (!/[√∫Ã]/.test(t)) return t
  const bytes = []
  for (const c of t) { const cp = c.codePointAt(0); if (cp < 0x80) bytes.push(cp); else if (BYTE.has(c)) bytes.push(BYTE.get(c)); else return t }
  const u = Buffer.from(bytes).toString('utf8')
  return u.includes('\uFFFD') ? t : u
}

async function cabeca(url, buscar) {
  const r = await buscar(url, { method: 'HEAD', signal: AbortSignal.timeout(30000), headers: cab }).catch(() => null)
  return r && r.ok ? Number(r.headers.get('content-length')) || 0 : 0
}
async function faixa(url, ini, fim, buscar) {
  for (let t = 1; ; t++) {
    const r = await buscar(url, { signal: AbortSignal.timeout(120000), headers: { ...cab, Range: `bytes=${ini}-${fim}` } }).catch((x) => ({ ok: false, status: String(x.message || x) }))
    if (r.ok) return Buffer.from(await r.arrayBuffer())
    if (t >= 3) throw new Error(`o arquivo da Atricon respondeu ${r.status}`)
    await new Promise((ok) => setTimeout(ok, 3000 * t))
  }
}

/** Zip mais novo: tenta o endereço guardado e depois o padrão {ano}/{mês}, do mês atual para trás. */
async function acharZip(buscar = fetch, { agora = new Date(), conhecido = null, ciclos = null } = {}) {
  const ano = agora.getUTCFullYear()
  let tentar = []
  for (const ciclo of ciclos || [ano, ano - 1]) {
    for (let k = 0; k < 15; k++) {
      const d = new Date(Date.UTC(ano, agora.getUTCMonth() - k, 1))
      tentar.push({ ciclo, url: `${CDN}/${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/dados_pntp_${ciclo}.zip` })
    }
  }
  // já achado antes: só procura ciclo mais novo que ele; se não houver, fica com ele (ou volta a procurar se sumiu)
  if (conhecido && conhecido.url) tentar = [...tentar.filter((t) => t.ciclo > conhecido.ciclo), conhecido, ...tentar.filter((t) => t.ciclo <= conhecido.ciclo)]
  for (const t of tentar) {
    const tam = await cabeca(t.url, buscar)
    if (tam > 1000) return { ...t, tamanho: tam }
  }
  throw new Error('não achei o arquivo de dados abertos do PNTP no endereço da Atricon')
}

/** Só a planilha de avaliações de dentro do zip, com pedidos por faixa. */
async function planilha(z, buscar = fetch) {
  const ini = Math.max(0, z.tamanho - 400000)
  const fimDoZip = await faixa(z.url, ini, z.tamanho - 1, buscar)
  let idx = lerIndice(fimDoZip, ini)
  if (idx.precisa) idx = { entradas: require('./enem').entradas(await faixa(z.url, idx.precisa.ini, idx.precisa.ini + idx.precisa.tam - 1, buscar)) }
  const e = idx.entradas.find((x) => /avaliacoes_pntp_\d{4}\.xlsx$/i.test(x.nome))
  if (!e) throw new Error('o zip do PNTP veio sem a planilha de avaliações')
  const local = await faixa(z.url, e.off, e.off + 30 + 1024 + e.comp, buscar)
  const n = local.readUInt16LE(26), x = local.readUInt16LE(28)
  const dados = local.subarray(30 + n + x, 30 + n + x + e.comp)
  return e.metodo === 8 ? zlib.inflateRawSync(dados) : dados
}

/** Linhas da planilha → órgãos. Função pura (testável). */
function orgaos(linhas) {
  const cabeca = (linhas[0] || []).map((c) => sem(c))
  const i = (k) => cabeca.indexOf(k)
  const ix = { nome: i('nome'), uf: i('uf'), poder: i('poder'), esfera: i('esfera'), indice: i('indice_final'), nivel: i('nivel_final'), ano: i('ano_exercicio') }
  if (ix.nome < 0 || ix.indice < 0 || ix.uf < 0) throw new Error('a planilha do PNTP mudou de formato')
  return linhas.slice(1).filter((l) => l && l[ix.nome]).map((l) => ({
    nome: conserta(l[ix.nome]).trim(), uf: String(l[ix.uf] || '').trim().toUpperCase(), poder: conserta(l[ix.poder]).trim(), esfera: conserta(l[ix.esfera]).trim(),
    indice: Number(l[ix.indice]) || 0, nivel: conserta(l[ix.nivel]).trim(), ano: Number(l[ix.ano]) || null,
  }))
}

const nomeDaPrefeitura = (o) => sem(o.nome).replace(/^prefeitura (municipal )?(de |do |da |dos |das )?/, '')
const ehPrefeitura = (o) => o.poder === 'Executivo' && o.esfera === 'Municipal' && /^prefeitura/.test(sem(o.nome))
const ehGoverno = (o) => o.poder === 'Executivo' && (o.esfera === 'Estadual' || o.esfera === 'Distrital')
const ficha = (o) => (o ? { nome: o.nome, indice: o.indice, nivel: o.nivel } : null)
const posicao = (lista, o) => (o ? lista.findIndex((x) => x === o) + 1 : null)
const desc = (a, b) => b.indice - a.indice

/** Resumo. Função pura (testável). */
function resumir(lista, { uf, cidade = null, anterior = null }) {
  const prefsUf = lista.filter((o) => o.uf === uf && ehPrefeitura(o)).sort(desc)
  const governos = lista.filter(ehGoverno).sort(desc)
  const ehCapital = (o) => CAPITAL_DA_UF[o.uf] && nomeDaPrefeitura(o) === sem(CAPITAL_DA_UF[o.uf])
  const prefsCap = lista.filter((o) => ehPrefeitura(o) && ehCapital(o)).sort(desc)
  const cidadeCapital = cidade && CAPITAL_DA_UF[uf] && sem(CAPITAL_DA_UF[uf]) === sem(cidade)
  const niveis = {}
  for (const o of prefsUf) niveis[o.nivel || 'Sem nível'] = (niveis[o.nivel || 'Sem nível'] || 0) + 1
  const gov = governos.find((o) => o.uf === uf)
  const pref = cidade ? prefsUf.find((o) => nomeDaPrefeitura(o) === sem(cidade)) : null
  const ant = (o) => { if (!o || !anterior) return null; const a = anterior.find((x) => x.uf === o.uf && x.poder === o.poder && x.esfera === o.esfera && sem(x.nome) === sem(o.nome)); return a ? a.indice : null }
  // outros órgãos do mesmo lugar (Câmara, Tribunal de Justiça, Ministério Público...)
  const outros = cidade
    ? lista.filter((o) => o.uf === uf && o.esfera === 'Municipal' && o !== pref && new RegExp(`\\b(de|do|da) ${sem(cidade).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`).test(sem(o.nome)))
    : lista.filter((o) => o.uf === uf && o.esfera === 'Estadual' && o !== gov && !/estatais|consorcio/.test(sem(o.poder)))
  return {
    governo: gov ? { ...ficha(gov), anterior: ant(gov), posicao: posicao(governos, gov), de: governos.length } : null,
    prefeitura: pref ? { ...ficha(pref), anterior: ant(pref), posicao_estado: posicao(prefsUf, pref), de_estado: prefsUf.length, posicao_capitais: cidadeCapital ? posicao(prefsCap, pref) : null, de_capitais: prefsCap.length } : null,
    prefeituras_estado: { avaliadas: prefsUf.length, media: prefsUf.length ? Math.round((prefsUf.reduce((t, o) => t + o.indice, 0) / prefsUf.length) * 100) / 100 : null, niveis: Object.entries(niveis).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n), melhores: prefsUf.slice(0, 5).map(ficha), piores: prefsUf.slice(-5).reverse().map(ficha) },
    capitais: cidadeCapital ? prefsCap.map(ficha) : null,
    governos: !cidade ? governos.map((o) => ({ ...ficha(o), uf: o.uf })) : null,
    outros: outros.sort(desc).map(ficha),
  }
}

let cache = null
async function coletarPntp(lugar, { buscar = fetch, antigo } = {}) {
  const uf = String((lugar && lugar.uf) || '').toUpperCase()
  if (!uf) throw new Error('lugar sem estado')
  const z = await acharZip(buscar, { conhecido: antigo && antigo.arquivo ? { url: antigo.arquivo, ciclo: antigo.ciclo } : null })
  if (!cache || cache.url !== z.url) {
    const atual = orgaos(lerAba(await planilha(z, buscar)))
    if (atual.length < 1000) throw new Error(`a planilha do PNTP veio com só ${atual.length} órgãos`)
    // ciclo anterior, para comparar (mesmo padrão de endereço)
    let anterior = null
    try { anterior = orgaos(lerAba(await planilha(await acharZip(buscar, { ciclos: [z.ciclo - 1] }), buscar))) } catch { /* sem comparação */ }
    cache = { url: z.url, atual, anterior }
  }
  const r = resumir(cache.atual, { uf, cidade: lugar.tipo === 'municipio' ? lugar.nome : null, anterior: cache.anterior })
  const alvo = r.prefeitura || r.governo
  return {
    ...r, ciclo: z.ciclo, arquivo: z.url,
    valor: alvo ? alvo.indice : null, unidade: 'índice de transparência (0 a 100)',
    periodo_rotulo: `ciclo ${z.ciclo} do PNTP`,
    fonte: 'Atricon e tribunais de contas, Programa Nacional de Transparência Pública (PNTP), dados abertos',
    aviso: 'Índice de 0 a 100 dado pelos tribunais de contas ao portal de transparência de cada órgão. Níveis: Diamante, Ouro e Prata (com selo), Elevado, Intermediário, Básico, Inicial e Inexistente.',
  }
}

module.exports = { coletarPntp, orgaos, resumir, conserta, acharZip }
