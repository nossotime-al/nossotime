/*
 * IDSC-BR (Índice de Desenvolvimento Sustentável das Cidades, Instituto Cidades Sustentáveis / SDSN / Cebrap), 20/12.
 * Dono 20/12 ("Claro que quero"): não há planilha aberta para baixar. O painel oficial (idsc.cidadessustentaveis.org.br)
 * traz a base inteira da edição dentro da própria página (5.570 cidades, 100 indicadores, ODS e as edições anteriores),
 * compactada. O robô baixa a página, abre essa base e guarda só a cidade ou o estado do cliente. Nada de trava a furar:
 * é a mesma página que qualquer pessoa abre.
 * Cidade: nota, nível, posição no Brasil, no estado e entre as capitais, nota de cada ODS (com a edição anterior),
 *   indicadores por cor (verde = meta atingida ... vermelho = grandes desafios) e a série das edições.
 * Estado: o IDSC é só de cidades; o painel mostra a média das cidades do estado, a posição entre os 27, os níveis,
 *   as melhores e as piores cidades e os ODS mais fracos.
 */
const zlib = require('zlib')
const SITE = 'https://idsc.cidadessustentaveis.org.br/'
const CAPITAIS = [1200401, 2704302, 1600303, 1302603, 2927408, 2304400, 5300108, 3205309, 5208707, 2111300, 5103403, 5002704, 3106200,
  1501402, 2507507, 4106902, 2611606, 2211001, 3304557, 2408102, 4314902, 1100205, 1400100, 4205407, 3550308, 2800308, 1721000]
const NIVEIS = [[80, 'Muito alto'], [60, 'Alto'], [50, 'Médio'], [40, 'Baixo'], [-1, 'Muito baixo']]
const nivel = (v) => (v == null || !Number.isFinite(v) ? null : NIVEIS.find(([m]) => v >= m)[1])
const COR = { g: 'meta atingida', y: 'desafios', o: 'desafios significativos', r: 'grandes desafios' }
const media = (xs) => { const v = xs.filter((x) => x != null && Number.isFinite(x)); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null }

/** Abre a base que vem dentro da página (PAYLOAD_B64, gzip). Erro claro se a página mudou. */
function abrirBase(html) {
  const m = String(html).match(/PAYLOAD_B64\s*=\s*["']([A-Za-z0-9+/=]+)["']/)
  if (!m) throw new Error('a página do IDSC-BR mudou: a base da edição não está mais dentro dela')
  const d = JSON.parse(zlib.gunzipSync(Buffer.from(m[1], 'base64')).toString('utf8'))
  if (!d || !d.base || !Array.isArray(d.base.cid) || d.base.cid.length < 5000) throw new Error('base do IDSC-BR veio incompleta')
  // o mapa (malha) é só desenho: sai logo para não ocupar memória
  delete d.malha; delete d.malhaUF
  return d
}

const cidadeDe = (c) => ({ codigo: String(c[0]), nome: c[1], uf: c[2], populacao: c[3], idsc: c[4], posicao: c[5], nivel: nivel(c[4]) })

/** Indicadores da cidade: "valor~ano~cor" na ordem de base.ind. */
function indicadores(d, i) {
  const ind = d.base.ind
  const anos = d.base.meta && d.base.meta.anos ? d.base.meta.anos : []
  const partes = String(d.val[i] || '').split(';')
  return ind.map((x, k) => {
    const [v, a, cor] = String(partes[k] || '').split('~')
    return { ods: x.ods, nome: x.n, unidade: x.u || '', valor: v === '' || v == null ? null : Number(v), ano: a ? anos[a.charCodeAt(0) - 65] ?? null : null, cor: cor || null, meta: x.alvo ?? null }
  })
}

function resumirCidade(d, i) {
  const b = d.base
  const c = b.cid[i]
  const eds = b.edicoes || []
  const daUf = b.cid.filter((x) => x[2] === c[2]).sort((a, z) => z[4] - a[4])
  const caps = b.cid.filter((x) => CAPITAIS.includes(x[0])).sort((a, z) => z[4] - a[4])
  const serOds = String(d.serOds[i] || '').split(';').map((s) => s.split(',').map((v) => (v === '' ? null : Number(v))))
  const ods = b.ods.map((o, k) => {
    const serie = serOds[k] || []
    const antes = serie.length >= 2 ? serie[serie.length - 2] : null
    return { n: o.n, nome: o.label, nota: c[7][k] ?? null, nivel: nivel(c[7][k]), anterior: antes, edicao_anterior: eds.length >= 2 ? eds[eds.length - 2] : null }
  })
  const inds = indicadores(d, i)
  const contagem = { g: 0, y: 0, o: 0, r: 0, sem: 0 }
  for (const x of inds) contagem[x.valor == null || !x.cor ? 'sem' : x.cor] = (contagem[x.valor == null || !x.cor ? 'sem' : x.cor] || 0) + 1
  const historico = String(d.hist[i] || '').split(';').filter(Boolean).map((r) => { const [ano, nota, pos] = r.split(','); return { edicao: Number(ano), idsc: Number(nota), posicao: Number(pos) } })
  return {
    ...cidadeDe(c),
    de: b.cid.length,
    posicao_uf: daUf.findIndex((x) => x[0] === c[0]) + 1,
    cidades_uf: daUf.length,
    posicao_capitais: CAPITAIS.includes(c[0]) ? caps.findIndex((x) => x[0] === c[0]) + 1 : null,
    capitais: caps.length,
    sem_dado: c[6] || 0,
    ods,
    contagem,
    grandes_desafios: inds.filter((x) => x.cor === 'r' && x.valor != null).map((x) => ({ ods: x.ods, nome: x.nome, valor: x.valor, unidade: x.unidade, ano: x.ano, meta: x.meta })),
    metas_atingidas: inds.filter((x) => x.cor === 'g' && x.valor != null).map((x) => ({ ods: x.ods, nome: x.nome, valor: x.valor, unidade: x.unidade, ano: x.ano })),
    historico,
    capitais_ranking: caps.map((x, k) => ({ posicao: k + 1, ...cidadeDe(x) })),
  }
}

function resumirEstado(d, uf) {
  const b = d.base
  const daUf = b.cid.filter((x) => x[2] === uf).sort((a, z) => z[4] - a[4])
  if (!daUf.length) throw new Error(`IDSC-BR sem cidades de ${uf}`)
  const porUf = {}
  for (const x of b.cid) (porUf[x[2]] ||= []).push(x[4])
  const ranking = Object.entries(porUf).map(([u, v]) => ({ uf: u, media: media(v) })).sort((a, z) => z.media - a.media)
  const niveis = {}
  for (const x of daUf) { const n = nivel(x[4]); if (n) niveis[n] = (niveis[n] || 0) + 1 }
  const ods = b.ods.map((o, k) => ({ n: o.n, nome: o.label, media: media(daUf.map((x) => x[7][k])) }))
  const capital = daUf.find((x) => CAPITAIS.includes(x[0]))
  return {
    uf,
    cidades: daUf.length,
    media: media(daUf.map((x) => x[4])),
    media_brasil: media(b.cid.map((x) => x[4])),
    posicao_uf: ranking.findIndex((r) => r.uf === uf) + 1,
    ufs: ranking.length,
    ranking_ufs: ranking,
    niveis,
    melhores: daUf.slice(0, 5).map(cidadeDe),
    piores: daUf.slice(-5).reverse().map(cidadeDe),
    capital: capital ? { ...cidadeDe(capital), posicao_uf: daUf.indexOf(capital) + 1 } : null,
    ods,
    ods_mais_fracos: [...ods].filter((o) => o.media != null).sort((a, z) => a.media - z.media).slice(0, 3),
  }
}

function resumir(d, lugar) {
  const b = d.base
  const edicao = (b.meta && b.meta.edicao) || null
  const anos = (b.meta && b.meta.anos) || []
  const comum = {
    edicao,
    escala: '0 a 100 (quanto maior, mais perto das metas dos ODS da ONU)',
    periodo_rotulo: `IDSC-BR ${edicao}${anos.length ? ` (indicadores de ${anos[0]} a ${anos[anos.length - 1]})` : ''}`,
    fonte: (b.meta && b.meta.fonte) || 'IDSC-BR, Instituto Cidades Sustentáveis',
    link: SITE,
  }
  if (lugar.tipo === 'municipio') {
    const i = b.cid.findIndex((x) => String(x[0]) === String(lugar.codigo))
    if (i < 0) throw new Error(`IDSC-BR sem a cidade ${lugar.codigo}`)
    return { ...comum, cidade: resumirCidade(d, i), estado: null }
  }
  return { ...comum, cidade: null, estado: resumirEstado(d, lugar.uf) }
}

let cache = null // { em, d }: as duas instituições usam a mesma base na rodada
async function coletarIdsc(lugar, { buscar = fetch } = {}) {
  if (!lugar || (!lugar.codigo && !lugar.uf)) throw new Error('lugar sem código')
  if (!cache || Date.now() - cache.em > 3 * 3600e3) {
    const r = await buscar(SITE, { signal: AbortSignal.timeout(180000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } })
    if (!r.ok) throw new Error(`página do IDSC-BR respondeu ${r.status}`)
    cache = { em: Date.now(), d: abrirBase(await r.text()) }
  }
  return resumir(cache.d, lugar)
}

module.exports = { coletarIdsc, abrirBase, resumir, nivel, CAPITAIS, _limparCache: () => { cache = null } }
