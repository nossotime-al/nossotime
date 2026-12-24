/*
 * 23/12 (terceira leva): estoque de remédios que a rede pública informa ao Ministério da Saúde (BNAFAR, posição de estoque,
 * portal de dados abertos). O portal recusa máquina fora do Brasil: roda só em São Paulo. O arquivo é do país inteiro: lê em
 * fluxo e guarda só o lugar. As colunas são achadas pelo nome; se o formato não for reconhecido, a falha registra o cabeçalho
 * (mesmo jeito do SISAGUA), em vez de mostrar número errado.
 */
const readline = require('readline')
const { MESES, sem, br, titulo, maiores, umaVez, pegar } = require('./painel-oficial')

const SITE = 'https://dadosabertos.saude.gov.br', CONJUNTO = 'bnafar-posicao-de-estoque'
const dataDoNome = (t) => { const m = String(t || '').match(/(\d{2})[-_/.](\d{2})[-_/.](20\d{2})/); if (m) return `${m[3]}-${m[2]}-${m[1]}`; const n = String(t || '').match(/(20\d{2})[-_/.]?(\d{2})(?:[-_/.]?(\d{2}))?/); return n && Number(n[2]) <= 12 ? `${n[1]}-${n[2]}-${n[3] || '01'}` : '' }

/** O arquivo mais novo do conjunto: pela API do portal ou, sem ela, pela página. */
async function acharArquivo() {
  const lista = []
  const j = await pegar(`${SITE}/api/3/action/package_show?id=${CONJUNTO}`, { ms: 60e3, tentativas: 2 }).then((r) => r.json()).catch((x) => { console.log(`[remedios] API do portal: ${x.message}`); return null })
  for (const r of (j && j.result && j.result.resources) || []) if (/\.(csv|zip)(\?|$)/i.test(r.url || '')) lista.push({ url: r.url, dia: dataDoNome(r.name) || dataDoNome(r.url), em: r.last_modified || r.created || '' })
  if (!lista.length) {
    const html = await (await pegar(`${SITE}/dataset/${CONJUNTO}`, { ms: 60e3 })).text(), { arquivoDaPagina } = require('./pni')
    const paginas = [...new Set([...html.matchAll(/href="(\/dataset\/[^"]+\/resource\/[a-z0-9-]+)"/gi)].map((m) => m[1]))]
    for (const p of paginas) { const dia = dataDoNome(html.slice(html.indexOf(p), html.indexOf(p) + 500)), url = arquivoDaPagina(await (await pegar(SITE + p, { ms: 60e3 })).text()); if (url) lista.push({ url, dia: dia || dataDoNome(url), em: '' }) }
    if (!lista.length) throw new Error(`o portal da Saúde não mostrou o arquivo de estoque de remédios (${paginas.length} páginas de arquivo)`)
  }
  return lista.sort((a, b) => (b.dia + b.em).localeCompare(a.dia + a.em))[0]
}
let achar = acharArquivo
let linhasDe = async function* (url) { const s = await require('./pni').fluxoCsv({ url }); yield* readline.createInterface({ input: s.setEncoding('latin1'), crlfDelay: Infinity }) }
function _paraTeste({ linhas, arquivo } = {}) { if (linhas) linhasDe = linhas; if (arquivo) achar = arquivo }

const COLUNAS = {
  uf: [/^sg_uf$/, /^uf$/, /sigla.*uf/, /^(sg_)?uf_/], ibge: [/ibge/, /^co(d|digo)?_municipio/], cnes: [/^co(d|digo)?_cnes/, /cnes/], unidade: [/^no_(fantasia|estabelecimento|unidade)/, /nome.*(fantasia|estabelecimento|unidade)/, /^(ds|no)_.*estabelecimento/],
  remedio: [/^(ds|no|de)_(produto|medicamento|catmat)/, /descricao.*(produto|medicamento|catmat)/, /nome.*(produto|medicamento)/, /^(produto|medicamento)$/], qtd: [/^(qt|qtd|qtde|quantidade)_?.*(estoque|item|itens|produto)?/], validade: [/validade/], lote: [/lote/], dia: [/dt_posicao/, /data.*posicao/, /posicao/],
}
const dia = (t) => { const s = String(t || '').trim(), a = s.match(/^(20\d{2})[-/]?(\d{2})[-/]?(\d{2})/), b = s.match(/^(\d{2})[-/.](\d{2})[-/.](20\d{2}|\d{2}(?!\d))/); return a ? `${a[1]}-${a[2]}-${a[3]}` : b ? `${b[3].padStart(4, '20')}-${b[2]}-${b[1]}` : '' }
const numero = (t) => Number(/,\d+$/.test(t) ? String(t).replace(/\./g, '').replace(',', '.') : t) || 0
function cortar(l, sep) { if (!l.includes('"')) return l.split(sep); const o = []; let c = '', q = false; for (const x of l) { if (x === '"') q = !q; else if (x === sep && !q) { o.push(c); c = '' } else c += x } o.push(c); return o }

/** O arquivo de 24/12 veio em Latin-1; se um dia vier em UTF-8, também lê certo. A linha chega sempre em latin1 (um byte por letra). */
const utf8 = new TextDecoder('utf-8', { fatal: true })
const acentos = (t) => { if (!/[\x80-\xff]/.test(t)) return t; try { return utf8.decode(Buffer.from(t, 'latin1')) } catch { return t } }

/** Lê o arquivo uma vez para o estado inteiro: [{ ibge, cnes, unidade, remedio, qtd, validade, dia }] */
async function lerEstado(url, uf) {
  let sep = ';', k = null; const out = []
  for await (const l of linhasDe(url)) {
    if (!k) {
      sep = (l.match(/;/g) || []).length >= (l.match(/,/g) || []).length ? ';' : ','
      const cab = cortar(l.replace(/^(\uFEFF|\u00EF\u00BB\u00BF)/, ''), sep).map((c) => sem(c).replace(/ /g, '_'))
      k = Object.fromEntries(Object.entries(COLUNAS).map(([c, res]) => { for (const re of res) { const i = cab.findIndex((x) => re.test(x)); if (i >= 0) return [c, i] } return [c, -1] }))
      console.log(`[remedios] cabeçalho: ${cab.join(' | ').slice(0, 1500)} · usadas ${JSON.stringify(k)}`)
      if (k.ibge < 0 || k.remedio < 0 || k.qtd < 0) throw new Error(`as colunas do estoque de remédios não foram reconhecidas; cabeçalho: ${cab.join(' | ').slice(0, 1500)}`)
      continue
    }
    const c = cortar(l, sep), ibge = String(c[k.ibge] || '').trim()
    if (!ibge.startsWith(uf)) continue
    const v = (n) => (k[n] >= 0 ? acentos(String(c[k[n]] || '')).trim() : '')
    if (!out.length) console.log(`[remedios] exemplo: posição ${v('dia') || '(vazia)'} · validade ${v('validade')} · lote ${v('lote')} · ${v('remedio')}`)
    out.push({ ibge: ibge.slice(0, 6), cnes: v('cnes'), unidade: v('unidade'), remedio: v('remedio'), qtd: numero(v('qtd')), validade: dia(v('validade')), lote: v('lote'), dia: dia(v('dia')) })
  }
  return out
}

/** Só a posição mais nova de cada unidade, cada lote uma vez, e sem unidade que parou de informar há mais de 60 dias. */
const PARADA = 60
function ultimaPosicao(l) {
  const id = (x) => x.cnes || x.unidade, novo = new Map()
  for (const x of l) if (x.dia > (novo.get(id(x)) || '')) novo.set(id(x), x.dia)
  const topo = [...novo.values()].sort().pop()
  const corte = topo ? new Date(Date.parse(`${topo}T12:00:00Z`) - PARADA * 864e5).toISOString().slice(0, 10) : ''
  const vale = l.filter((x) => { const d = novo.get(id(x)) || ''; return x.dia === d && (!corte || d >= corte) })
  return [...new Map(vale.map((x) => [`${id(x)}|${sem(x.remedio)}|${x.lote}|${x.validade}`, x])).values()]
}

function resumir(todas, lugar, arq) {
  const bruto = lugar.tipo === 'estado' ? todas : todas.filter((x) => x.ibge === String(lugar.codigo).slice(0, 6)), meu = ultimaPosicao(bruto)
  // para conferir no registro de São Paulo: quantas linhas, quantos dias diferentes e as maiores quantidades digitadas
  if (bruto.length) console.log(`[remedios] ${lugar.nome}: ${bruto.length} linhas, ${meu.length} lotes na última posição, dias ${[...new Set(bruto.map((x) => x.dia))].sort().filter((_, i, l) => i < 2 || i > l.length - 4).join(' ')}, maiores ${[...meu].sort((a, b) => b.qtd - a.qtd).slice(0, 4).map((x) => `${x.remedio.slice(0, 30)}=${x.qtd}`).join('; ')}`)
  if (!meu.length) return { valor: null, so_outro: true, fonte: 'BNAFAR · Ministério da Saúde', aviso: `${lugar.nome} não aparece no arquivo de estoque que o Ministério da Saúde publicou${arq.dia ? ` (posição de ${arq.dia.split('-').reverse().join('/')})` : ''}. A rede precisa mandar o estoque para a base nacional.` }
  const posicao = meu.reduce((m, x) => (x.dia > m ? x.dia : m), '') || arq.dia, [a, m, d] = (posicao || '--').split('-')
  const mais = (dias) => { const x = new Date(`${posicao}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + dias); return x.toISOString().slice(0, 10) }
  const comValidade = posicao ? meu.filter((x) => x.validade && x.qtd > 0) : [], limite = posicao && mais(90)
  const vencidos = comValidade.filter((x) => x.validade < posicao), vencendo = comValidade.filter((x) => x.validade >= posicao && x.validade <= limite)
  const remedios = new Set(meu.filter((x) => x.qtd > 0).map((x) => sem(x.remedio))), unidades = new Set(meu.map((x) => x.cnes || x.unidade)), nome = (x) => titulo(x.remedio).slice(0, 70)
  const emQuantas = [...new Map(meu.filter((x) => x.qtd > 0).map((x) => [`${x.cnes || x.unidade}|${sem(x.remedio)}`, x])).values()]
  return {
    valor: remedios.size, unidade: 'remédios diferentes em estoque', ano: Number(a) || null, fonte: 'BNAFAR · Ministério da Saúde', link: `${SITE}/dataset/${CONJUNTO}`, periodo_rotulo: posicao ? `posição de ${Number(d)} de ${MESES[Number(m) - 1]} de ${a}` : 'posição sem data no arquivo',
    blocos: [
      { kpis: [{ v: br(remedios.size), r: 'remédios diferentes em estoque' }, { v: br(unidades.size), r: 'unidades informaram estoque' }, ...(comValidade.length ? [{ v: br(vencendo.length), r: 'lotes vencem em 90 dias', ruim: vencendo.length > 0 }, { v: br(vencidos.length), r: 'lotes vencidos ainda na lista', ruim: vencidos.length > 0 }] : [])] },
      { titulo: 'O QUE MAIS VENCE EM 90 DIAS', nota: 'Número de lotes de cada remédio.', barras: maiores(vencendo, nome, () => 1, 12) },
      { titulo: 'UNIDADES COM MAIS LOTES VENCIDOS NA LISTA', barras: maiores(vencidos.filter((x) => x.unidade), (x) => titulo(x.unidade), () => 1, 12) },
      { titulo: 'REMÉDIOS PRESENTES EM MAIS UNIDADES', nota: 'Número de unidades com o remédio em estoque.', barras: maiores(emQuantas, nome, () => 1, 12) },
      { titulo: 'UNIDADES COM MAIS TIPOS DE REMÉDIO', barras: maiores([...new Map(meu.filter((x) => x.qtd > 0 && x.unidade).map((x) => [`${x.unidade}|${sem(x.remedio)}`, x])).values()], (x) => titulo(x.unidade), () => 1, 12) },
    ].filter((b) => b.kpis || b.barras.length),
    aviso: 'A tela conta lotes, e não a quantidade de comprimidos, porque há quantidades digitadas errado na base nacional. Lote vencido pode ser só baixa que a unidade não deu. É a fotografia do dia da posição, do jeito que a rede informou à base nacional. Não é o estoque de hoje: confirme na farmácia antes de cobrar.',
  }
}
async function coletarRemediosEstoque(lugar) {
  const uf = String(lugar.codigo).slice(0, 2), arq = await umaVez('remedios arquivo', achar)
  return resumir(await umaVez(`remedios ${arq.url} ${uf}`, () => lerEstado(arq.url, uf)), lugar, arq)
}
module.exports = { coletarRemediosEstoque, resumir, lerEstado, dataDoNome, _paraTeste }
