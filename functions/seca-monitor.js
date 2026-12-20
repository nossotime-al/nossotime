/*
 * Mapa da gestão, Defesa civil e Agricultura (20/12): seca do mês pelo Monitor de Secas (ANA). API pública usada pelo
 * próprio site (apimsbr.ana.gov.br/rpc/v1/dados-tabulares-monitor?tipo_area=1&area={código IBGE da UF}): para cada mês,
 * a parte do estado (em centésimos de %) em cada categoria, ACUMULADA: S0 = seca fraca ou pior, S1 = moderada ou pior,
 * S2 = grave ou pior, S3 = extrema ou pior, S4 = excepcional. E o resumo do mês, por região.
 * O Monitor mede por estado (não por cidade): a Prefeitura vê o resultado do seu estado, dito assim na tela.
 */
const API = 'https://apimsbr.ana.gov.br/rpc/v1/dados-tabulares-monitor'
const LINK = 'https://monitordesecas.ana.gov.br/'
const NOMES = { S0: 'Seca fraca', S1: 'Seca moderada', S2: 'Seca grave', S3: 'Seca extrema', S4: 'Seca excepcional' }
const REGIAO = { 1: 'Norte', 2: 'Nordeste', 3: 'Sudeste', 4: 'Sul', 5: 'Centro-Oeste' }
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Um mês: { ano, mes, pct: { S0..S4 } (acumulado, em %), pior: categoria mais forte presente, so: % só em cada faixa }. */
function lerMes(x) {
  const m = x && x.mapa
  if (!m || !m.ano || !m.mes || !Array.isArray(x.areas)) return null
  const pct = {}
  for (const a of x.areas) if (NOMES[a.categoria] && pct[a.categoria] == null) pct[a.categoria] = Math.round(Number(a.area) || 0) / 100
  for (const k of Object.keys(NOMES)) if (pct[k] == null) pct[k] = 0
  const pior = ['S4', 'S3', 'S2', 'S1', 'S0'].find((k) => pct[k] > 0) || null
  const ord = ['S0', 'S1', 'S2', 'S3', 'S4']
  const so = Object.fromEntries(ord.map((k, i) => [k, Math.round((pct[k] - (pct[ord[i + 1]] || 0)) * 100) / 100]))
  return { ano: Number(m.ano), mes: Number(m.mes), final: m.final !== false, pct, so, sem_seca: Math.round((100 - pct.S0) * 100) / 100, pior, sumario: m.sumario || '' }
}
/** Parágrafo do resumo da região do estado ("Na Região Nordeste, ..."). */
function trechoDaRegiao(sumario, uf) {
  const reg = REGIAO[String(uf).charAt(0)]
  if (!reg) return null
  const partes = String(sumario).replace(/<\/p>/gi, '\n').replace(/<[^>]+>/g, '').split('\n').map((t) => t.trim()).filter(Boolean)
  return partes.find((t) => new RegExp(`Regi[aã]o ${reg}\\b`, 'i').test(t)) || null
}

async function coletarSeca(lugar, { buscar = fetch } = {}) {
  const uf = String(lugar.codigo).slice(0, 2)
  let j = null, erro = null
  for (let i = 0; i < 3 && !j; i++) {
    try {
      const r = await buscar(`${API}?tipo_area=1&area=${uf}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Monitor de Secas respondeu ${r.status}`)
      j = await r.json()
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i)) }
  }
  if (!j) throw erro
  const lista = j && j.data && j.data.list
  if (!Array.isArray(lista)) throw new Error('O Monitor de Secas mudou o formato (sem data.list)')
  const meses = lista.map(lerMes).filter(Boolean).sort((a, b) => b.ano - a.ano || b.mes - a.mes)
  if (!meses.length) throw new Error(`O Monitor de Secas não tem meses para o estado ${uf}`)
  const ult = meses[0]
  const ano_passado = meses.find((m) => m.ano === ult.ano - 1 && m.mes === ult.mes) || null
  const nomeMes = `${MESES[ult.mes - 1]} de ${ult.ano}`
  const { sumario, ...atual } = ult
  return {
    valor: ult.pct.S1, unidade: '% do estado com seca moderada ou pior', fonte: 'ANA · Monitor de Secas', link: LINK,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade', estadual: lugar.tipo !== 'estado',
    mes: nomeMes, atual, pior_nome: ult.pior ? NOMES[ult.pior] : 'Sem seca',
    ano_passado: ano_passado ? { mes: `${MESES[ano_passado.mes - 1]} de ${ano_passado.ano}`, pct: ano_passado.pct } : null,
    serie: meses.slice(0, 24).reverse().map((m) => ({ ano: m.ano, mes: m.mes, S0: m.pct.S0, S1: m.pct.S1, S2: m.pct.S2, S3: m.pct.S3, S4: m.pct.S4 })),
    resumo_regiao: trechoDaRegiao(sumario, uf),
    periodo_rotulo: `${nomeMes} · ${lugar.tipo === 'estado' ? lugar.nome : `estado de ${lugar.uf} (o Monitor mede por estado)`}`,
    aviso: 'O Monitor de Secas mostra quanto do território do estado está em cada grau de seca. As faixas somam de cima para baixo: quem está em seca grave também conta em moderada e fraca.',
  }
}

module.exports = { coletarSeca, lerMes, trechoDaRegiao, NOMES }
