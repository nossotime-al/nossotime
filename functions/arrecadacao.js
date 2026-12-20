/*
 * Mapa da gestão, Arrecadação própria (20/12): impostos do próprio ente mês a mês, pelo RREO Anexo 03 (Receita Corrente
 * Líquida) do Siconfi (apidatalake.tesouro.gov.br, sem chave). O anexo traz os últimos 12 meses de cada imposto
 * (colunas <MR-11> ... <MR>), o total dos 12 meses e a previsão do ano.
 * Prefeitura: IPTU, ISS, ITBI e outras taxas. Governo: ICMS, IPVA, ITCD e outras taxas.
 * Compara os 12 meses com os 12 meses do mesmo bimestre do ano anterior e calcula por habitante.
 */
const API = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/rreo'
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
// Impostos pelo código da conta (o nome muda pouco, o código não)
const IMPOSTOS = {
  municipio: [['iptu', 'IPTU', /^IPTULiquido/], ['iss', 'ISS', /^ISSLiquido/], ['itbi', 'ITBI', /^ITBILiquido/], ['outros', 'Outras taxas e impostos', /^OutrasReceitasTributarias$/]],
  estado: [['icms', 'ICMS', /^ICMSLiquido/], ['ipva', 'IPVA', /^IPVALiquido/], ['itcd', 'ITCD (herança e doação)', /^ITCDLiquido/], ['outros', 'Outras taxas e impostos', /^OutrasReceitasTributarias$/]],
}
const TOTAL = /^ReceitaTributariaLiquida/

async function anexo(ente, ano, periodo, buscar) {
  const q = new URLSearchParams({ an_exercicio: String(ano), nr_periodo: String(periodo), co_tipo_demonstrativo: 'RREO', no_anexo: 'RREO-Anexo 03', id_ente: String(ente) })
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}?${q}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Siconfi respondeu ${r.status}`)
      const j = await r.json()
      return Array.isArray(j.items) ? j.items : []
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** Itens do anexo → { chave: { nome, meses: [12 valores, do mais velho ao mais novo], total12, previsao } }. */
function lerAnexo(itens, tipo, ultimoMes) {
  const lista = [...IMPOSTOS[tipo], ['total', 'Total de impostos, taxas e contribuições', TOTAL]]
  const saida = {}
  for (const [k, nome, re] of lista) {
    const meus = itens.filter((x) => re.test(String(x.cod_conta || '')))
    if (!meus.length) continue
    const col = (c) => { const x = meus.find((m) => m.coluna === c); return x ? Number(x.valor) || 0 : null }
    const meses = []
    for (let i = 11; i >= 0; i--) {
      const v = col(i ? `<MR-${i}>` : '<MR>')
      const d = new Date(Date.UTC(ultimoMes.ano, ultimoMes.mes - 1 - i, 1))
      meses.push({ mes: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`, valor: v })
    }
    saida[k] = { nome, meses, total12: col('TOTAL (ÚLTIMOS 12 MESES)'), previsao: Number((meus.find((m) => /^PREVIS/.test(m.coluna)) || {}).valor) || null }
  }
  if (!saida.total) throw new Error('O Anexo 03 do RREO mudou (sem o total de impostos)')
  return saida
}

async function populacao(lugar, buscar) {
  try {
    const nivel = lugar.tipo === 'estado' ? 'n3' : 'n6'
    const cod = lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : lugar.codigo
    const r = await buscar(`https://apisidra.ibge.gov.br/values/t/6579/${nivel}/${cod}/v/9324/p/last/f/n`, { signal: AbortSignal.timeout(30000) })
    return r.ok ? Number((await r.json())[1]?.V) || null : null
  } catch { return null }
}

async function coletarArrecadacao(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const tipo = lugar.tipo === 'estado' ? 'estado' : 'municipio'
  const ente = tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  let achado = null
  for (const ano of [hoje.getFullYear(), hoje.getFullYear() - 1]) {
    for (let p = 6; p >= 1 && !achado; p--) {
      if (ano === hoje.getFullYear() && p * 2 > hoje.getMonth() + 1) continue // bimestre que ainda não acabou
      const itens = await anexo(ente, ano, p, buscar)
      if (itens.length) achado = { ano, periodo: p, itens }
    }
    if (achado) break
  }
  if (!achado) throw new Error('O Siconfi ainda não tem o RREO (Anexo 03) deste ente')
  const ultimoMes = { ano: achado.ano, mes: achado.periodo * 2 }
  const atual = lerAnexo(achado.itens, tipo, ultimoMes)
  let antes = null
  try { const it = await anexo(ente, achado.ano - 1, achado.periodo, buscar); if (it.length) antes = lerAnexo(it, tipo, { ano: achado.ano - 1, mes: ultimoMes.mes }) } catch { antes = null }
  const pop = await populacao(lugar, buscar)
  const impostos = IMPOSTOS[tipo].filter(([k]) => atual[k]).map(([k]) => {
    const a = atual[k], b = antes && antes[k]
    return { id: k, nome: a.nome, total12: a.total12, previsao: a.previsao, meses: a.meses,
      ano_anterior: b ? b.total12 : null, variacao: b && b.total12 ? Math.round(((a.total12 - b.total12) / b.total12) * 1000) / 10 : null,
      por_habitante: pop && a.total12 != null ? Math.round(a.total12 / pop) : null }
  })
  const t = atual.total, tb = antes && antes.total
  const rotuloMes = `${MESES[ultimoMes.mes - 1]} de ${ultimoMes.ano}`
  return {
    valor: t.total12, unidade: 'reais em impostos próprios nos últimos 12 meses', fonte: 'Siconfi (Tesouro Nacional) · RREO Anexo 03', local: tipo === 'estado' ? 'estado' : 'cidade',
    ano: achado.ano, bimestre: achado.periodo, ate_mes: rotuloMes,
    total12: t.total12, total_ano_anterior: tb ? tb.total12 : null, variacao: tb && tb.total12 ? Math.round(((t.total12 - tb.total12) / tb.total12) * 1000) / 10 : null,
    por_habitante: pop ? Math.round(t.total12 / pop) : null, populacao: pop, impostos,
    periodo_rotulo: `12 meses até ${rotuloMes} (RREO do ${achado.periodo}º bimestre de ${achado.ano}) · ${lugar.nome}`,
    aviso: 'Valores do demonstrativo da Receita Corrente Líquida que o próprio ente manda ao Tesouro a cada bimestre (sem a parte que vai para o FUNDEB e para as cidades). A comparação é com os 12 meses até o mesmo mês do ano anterior; a inflação não foi descontada.',
  }
}

module.exports = { coletarArrecadacao, lerAnexo, IMPOSTOS }
