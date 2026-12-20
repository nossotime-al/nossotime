/*
 * Mapa da gestão, Contas e controle (20/12): Índice Firjan de Gestão Fiscal (IFGF), nota de 0 a 1 de cada prefeitura
 * em autonomia, gastos com pessoal, liquidez e investimento, com ranking no estado e no país, de 2013 até o último ano.
 * A Firjan publica um JSON único com todas as cidades (~45 MB) e muda o endereço a cada edição: o robô lê o endereço na
 * página de consulta e guarda o arquivo na memória só durante a coleta (um download serve todos os clientes da rodada).
 * Prefeitura: a cidade, ano a ano. Governo: as cidades do estado no último ano (média, melhores e piores).
 */
const BASE = 'https://portal.firjan.com.br'
const CONSULTA = `${BASE}/ifgf/consulta-ao-indice/consulta-ao-indice-grafico.htm?UF=AL&cidade=2704302&indice=geral&ano=2024`
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const PARTES = [['autonomia', '2ValorAutonomia', 'RankingNacionalAutonomia'], ['pessoal', '3ValorPessoal', 'RankingNacionalPessoal'], ['liquidez', '4ValorLiquidez', 'RankingNacionalLiquidez'], ['investimento', '5ValorInvestimento', 'RankingNacionalInvestimento']]
/** Conceito da Firjan: A (0,8 a 1) excelência, B (0,6 a 0,8) boa, C (0,4 a 0,6) dificuldade, D (menos de 0,4) crítica. */
const conceito = (v) => (v == null ? null : v >= 0.8 ? 'A · excelência' : v >= 0.6 ? 'B · boa gestão' : v >= 0.4 ? 'C · em dificuldade' : 'D · crítica')

/** Endereço do JSON ativo (a linha comentada com // é edição velha). */
function acharJson(html) {
  const ativos = String(html).split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n')
  const m = [...ativos.matchAll(/url:\s*'([^']*dados-\d{4}(?:-final)?\.json)'/g)].map((x) => x[1])
  const melhor = m.find((u) => /-final\.json$/.test(u)) || m[0]
  return melhor ? (melhor.startsWith('http') ? melhor : BASE + melhor) : null
}

let cache = null // { url, linhas, em }
async function linhasFirjan(buscar) {
  const r = await buscar(CONSULTA, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`A página do IFGF respondeu ${r.status}`)
  const url = acharJson(await r.text())
  if (!url) throw new Error('Não achei o arquivo de dados na página do IFGF')
  if (cache && cache.url === url && Date.now() - cache.em < 3 * 3600e3) return cache
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const j = await (await buscar(url, { signal: AbortSignal.timeout(300000) })).json()
      const linhas = Array.isArray(j) ? j : j.rows
      if (!Array.isArray(linhas) || linhas.length < 1000) throw new Error('arquivo do IFGF veio incompleto')
      // só o que a tela usa (o arquivo tem 5 mil cidades x 12 anos)
      cache = { url, em: Date.now(), linhas: linhas.map((x) => ({ ano: Number(x.Ano), id: String(x.IdCidade), uf: x.UF, nome: x['Município'], ifgf: num(x['1ValorIFGF']), est: num(x.RankingEstadualIFGF), nac: num(x.RankingNacionalIFGF),
        ...Object.fromEntries(PARTES.flatMap(([k, v, rk]) => [[k, num(x[v])], [k + '_nac', num(x[rk])]])) })) }
      return cache
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 5000)) }
  }
  throw erro
}

async function coletarIfgf(lugar, { buscar = fetch } = {}) {
  const { linhas, url } = await linhasFirjan(buscar)
  const ultimo = Math.max(...linhas.map((x) => x.ano))
  const base = { fonte: 'Firjan · Índice Firjan de Gestão Fiscal (IFGF)', link: `${BASE}/ifgf/`, arquivo: url, ano: ultimo,
    aviso: 'Nota de 0 a 1 feita pela Firjan com as contas que a própria prefeitura entregou ao Tesouro: autonomia (se a receita local paga a estrutura), gastos com pessoal, liquidez (dinheiro em caixa para as contas do ano) e investimento. A: 0,8 a 1; B: 0,6 a 0,8; C: 0,4 a 0,6; D: abaixo de 0,4.' }
  if (lugar.tipo === 'estado') {
    const uf = String(lugar.uf || '').toUpperCase()
    const doAno = linhas.filter((x) => x.uf === uf && x.ano === ultimo && x.ifgf != null).sort((a, b) => b.ifgf - a.ifgf)
    if (!doAno.length) throw new Error('O IFGF não trouxe as cidades deste estado')
    const media = Math.round((doAno.reduce((s, x) => s + x.ifgf, 0) / doAno.length) * 10000) / 10000
    const faixas = ['A', 'B', 'C', 'D'].map((c) => ({ conceito: c, n: doAno.filter((x) => conceito(x.ifgf)[0] === c).length }))
    const pick = (x) => ({ nome: x.nome, ifgf: x.ifgf, nac: x.nac, conceito: conceito(x.ifgf) })
    return { ...base, valor: media, unidade: 'IFGF médio das cidades do estado', local: 'estado', media, conceito: conceito(media), cidades: doAno.length, faixas,
      melhores: doAno.slice(0, 10).map(pick), piores: doAno.slice(-10).reverse().map(pick), periodo_rotulo: `IFGF ${ultimo + 1} (contas de ${ultimo}) · cidades de ${lugar.nome}` }
  }
  const id = String(lugar.codigo).slice(0, 6)
  const serie = linhas.filter((x) => x.id === id).sort((a, b) => a.ano - b.ano)
  const a = serie[serie.length - 1]
  if (!a) throw new Error('A cidade não está no IFGF (não entregou as contas?)')
  const ant = serie[serie.length - 2]
  return {
    ...base, valor: a.ifgf, unidade: 'IFGF (0 a 1)', local: 'cidade', ano: a.ano, ifgf: a.ifgf, conceito: conceito(a.ifgf), ifgf_ant: ant?.ifgf ?? null,
    ranking_estadual: a.est, ranking_nacional: a.nac,
    partes: PARTES.map(([k]) => ({ parte: k, valor: a[k], conceito: conceito(a[k]), ranking_nacional: a[k + '_nac'] })),
    serie: serie.map((x) => ({ ano: x.ano, ifgf: x.ifgf })),
    periodo_rotulo: `IFGF ${a.ano + 1} (contas de ${a.ano}) · ${lugar.nome}`,
  }
}

module.exports = { coletarIfgf, acharJson, conceito }
