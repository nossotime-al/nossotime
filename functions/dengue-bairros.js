/*
 * Varredura 23/12: dengue e chikungunya em Maceió por distrito sanitário e os bairros com mais casos por habitante, do
 * boletim epidemiológico das arboviroses da Secretaria Municipal de Saúde (PDF em maceio.al.gov.br).
 * A Prefeitura abre uma página por ano; o robô procura a do ano atual e, se ainda não houver, usa a do ano anterior.
 * O PDF é baixado, lido e apagado (robô de arquivos). Trava: a soma dos distritos tem que bater com o total de casos.
 * Outra cidade que publicar boletim parecido entra em CIDADES (regra do dono: clonar o cliente trocando só o lugar).
 */
const { sem, br, umaVez, pegar } = require('./painel-oficial')
const { baixarLerApagar, pedacosDoPdf } = require('./robo-arquivos')

const CIDADES = {
  2704302: { nome: 'Maceió', pagina: (ano) => `https://maceio.al.gov.br/p/sms/diretoria-de-vigilancia-em-saude-boletins-epidemiologicos---arboviroses-semanal-anual-${ano}` },
}
/** O Governo do Estado vê o boletim da capital. */
const doLugar = (lugar) => CIDADES[lugar.codigo] || (lugar.tipo === 'estado' ? Object.entries(CIDADES).filter(([c]) => c.startsWith(String(lugar.codigo).slice(0, 2))).map(([, v]) => v)[0] : null) || null

/** Boletim completo mais novo da página (o maior número de semana; os infográficos só de uma doença ficam de fora). */
function acharBoletim(html) {
  const l = [...String(html).matchAll(/href="([^"]+\.pdf)"/gi)].map((m) => ({ url: m[1], se: Number((m[1].match(/boletim-ate-(?:a-)?se-(\d{1,2})\.pdf$/i) || [])[1]) })).filter((x) => x.se).sort((a, b) => b.se - a.se)
  return l[0] || null
}
/** Linhas do PDF, uma coluna de cada vez (o boletim tem duas colunas por página). */
function linhasPorColuna(ps) {
  const out = []
  for (const pag of [...new Set(ps.map((p) => p.pagina))]) for (const lado of [0, 1]) {
    const y = new Map()
    for (const p of ps) if (p.pagina === pag && (p.x >= 297 ? 1 : 0) === lado) { const k = Math.round(p.y / 4); y.set(k, [...(y.get(k) || []), p]) }
    for (const k of [...y.keys()].sort((a, b) => b - a)) out.push(y.get(k).sort((a, b) => a.x - b.x).map((p) => p.s).join(' '))
  }
  return out
}
const numero = (t) => Number(String(t).replace(/\./g, '').replace(',', '.'))

/** Texto da página na ordem em que se lê (linhas inteiras), para o cabeçalho. */
const linhasInteiras = (ps, pagina) => { const y = new Map(); for (const p of ps) if (p.pagina === pagina) { const k = Math.round(p.y / 4); y.set(k, [...(y.get(k) || []), p]) } return [...y.keys()].sort((a, b) => b - a).map((k) => y.get(k).sort((a, b) => a.x - b.x).map((p) => p.s).join(' ')).join(' ') }
/** Gráfico de barras por distrito: a etiqueta "7º" e o número na mesma altura, à direita dela, logo abaixo do título. */
function distritosDoGrafico(ps, doenca, total) {
  for (const pagina of [...new Set(ps.map((p) => p.pagina))]) for (const lado of [0, 1]) {
    const q = ps.filter((p) => p.pagina === pagina && (p.x >= 297 ? 1 : 0) === lado)
    const cab = q.filter((p) => /^Distrito$/.test(p.s) || /Distrito Sanit/.test(p.s)).find((d) => q.some((p) => sem(p.s).includes(doenca) && Math.abs(p.y - d.y) < 14))
    if (!cab) continue
    const out = []
    for (const e of q.filter((p) => /^[1-8]\s?º$/.test(p.s) && p.y < cab.y && p.y > cab.y - 140)) {
      const n = q.find((p) => p.x > e.x + 20 && Math.abs(p.y - e.y) < 3 && /^[\d.]+$/.test(p.s))
      if (n) out.push({ nome: `${e.s[0]}º distrito`, n: numero(n.s) })
    }
    const soma = out.reduce((t, x) => t + x.n, 0)
    // trava: a soma tem que bater com o total (o que falta é caso sem endereço); gráfico cortado não entra
    if (out.length >= 6 && soma <= total && soma >= total * 0.85) return out.sort((a, b) => b.n - a.n)
  }
  return null
}

function lerBoletim(ps) {
  const capa = linhasInteiras(ps, 1), todas = linhasPorColuna(ps), corrido = todas.join(' ').replace(/\s+/g, ' ')
  const ano = Number((capa.match(/Boletim Epidemiol[oó]gico.{0,60}?\/\s?(20\d{2})/i) || [])[1])
  const se = Number((capa.match(/\(SE\)\s*1\s*A\s*(\d{1,2})/i) || corrido.match(/1ª A (\d{1,2})ª SEMANA/i) || [])[1])
  // tabelas por faixa de idade: "Total 2.772 26 2.746 0" (dengue) e "Total 896 9 887 0" (chikungunya)
  const totais = todas.map((l) => l.match(/^total ([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)$/i)).filter(Boolean).map((m) => m.slice(1).map(numero))
  const [dg, ck] = totais
  if (!ano || !se || !dg || dg[1] + dg[2] !== dg[0]) throw new Error('O boletim de dengue de Maceió mudou de formato. O último dado bom continua.')
  const antes = corrido.replace(/\s*([.\-])\s*/g, '$1').match(/mesmo per[ií]odo de (20\d\d) registraram-se ([\d.]+)/i)
  // "Entre os bairros destacam-se: Centro (1459,11/100 mil hab.), Pitanguinha (887,76/100 mil hab) e Santo Amaro (...)"
  const destaques = [...corrido.matchAll(/bairros destacam-se:(.{0,260})/gi)].map((m) => [...m[1].matchAll(/([A-ZÀ-Ú][\p{L} ]+?)\s*\(([\d.]+,\d+)/gu)].slice(0, 3).map((x) => ({ nome: x[1].trim(), n: Math.round(numero(x[2])) })))
  return { ano, se, dengue: dg[0], graves: dg[1], chik: ck ? ck[0] : null, antes: antes && Number(antes[1]) === ano - 1 ? numero(antes[2]) : null,
    distDengue: distritosDoGrafico(ps, 'dengue', dg[0]), distChik: ck ? distritosDoGrafico(ps, 'chikungunya', ck[0]) : null, destaques }
}

// página de ano que ainda não existe: o site da Prefeitura não responde 404, ele redireciona para ela mesma sem parar
let paginaHtml = async (url) => {
  const r = await pegar(url, { buscar: async (u, op) => { const x = await fetch(u, { ...op, redirect: 'manual' }); return x.status >= 300 && x.status < 400 ? { ok: true, text: async () => '' } : x } })
  return r.text()
}
let lerPdf = (url) => baixarLerApagar({ fonte: 'dengue_bairros', url, ler: async (buf) => lerBoletim(await pedacosDoPdf(buf)), resumo: (d) => `dengue ${d.dengue}, chikungunya ${d.chik}` })
function _paraTeste({ pagina, pdf } = {}) { if (pagina) paginaHtml = pagina; if (pdf) lerPdf = pdf }

function resumir(d, cidade) {
  const blocos = [{ kpis: [{ v: br(d.dengue), r: `casos prováveis de dengue${d.antes ? ` (${br(d.antes)} no mesmo período do ano anterior)` : ''}` }, ...(d.chik ? [{ v: br(d.chik), r: 'casos prováveis de chikungunya' }] : []), ...(d.graves != null ? [{ v: br(d.graves), r: 'casos graves de dengue' }] : [])] }]
  if (d.distDengue) blocos.push({ titulo: 'DENGUE POR DISTRITO SANITÁRIO', barras: d.distDengue })
  if (d.destaques[0]?.length) blocos.push({ titulo: 'BAIRROS COM MAIS DENGUE POR HABITANTE', nota: 'Casos por 100 mil moradores. O boletim só traz os três primeiros.', barras: d.destaques[0] })
  if (d.distChik) blocos.push({ titulo: 'CHIKUNGUNYA POR DISTRITO SANITÁRIO', barras: d.distChik })
  if (d.destaques[1]?.length) blocos.push({ titulo: 'BAIRROS COM MAIS CHIKUNGUNYA POR HABITANTE', nota: 'Casos por 100 mil moradores.', barras: d.destaques[1] })
  return blocos
}
async function coletarDengueBairros(lugar, { agora = new Date() } = {}) {
  const c = doLugar(lugar)
  if (!c) return { valor: null, so_outro: true, aviso: 'A Prefeitura desta cidade ainda não tem boletim de dengue por distrito que o robô saiba ler.', fonte: 'Secretaria Municipal de Saúde' }
  let b = null, pagina = null
  for (const ano of [agora.getFullYear(), agora.getFullYear() - 1]) {
    pagina = c.pagina(ano)
    try { b = acharBoletim(await paginaHtml(pagina)) } catch (x) { if (!/respondeu 404/.test(x.message)) throw x }
    if (b) break
  }
  if (!b) throw new Error(`Não achei boletim de arboviroses de ${c.nome}`)
  const d = await umaVez(`dengue ${b.url}`, () => lerPdf(b.url))
  return {
    valor: d.dengue, unidade: 'casos prováveis de dengue', ano: d.ano, boletim_url: b.url, fonte: `Boletim das arboviroses · Secretaria de Saúde de ${c.nome}`, link: pagina,
    periodo_rotulo: `semanas 1 a ${d.se} de ${d.ano}${lugar.tipo === 'estado' ? `, só ${c.nome}` : ''}`, blocos: resumir(d, c),
    aviso: d.ano < agora.getFullYear() ? `É o último boletim por distrito que a Prefeitura publicou (semana ${d.se} de ${d.ano}). O robô procura um novo toda semana.` : 'Casos prováveis: os confirmados e os que ainda estão em investigação. O número muda enquanto a Secretaria revisa.',
  }
}
module.exports = { coletarDengueBairros, acharBoletim, lerBoletim, resumir, _paraTeste }
