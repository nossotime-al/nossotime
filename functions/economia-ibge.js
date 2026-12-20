/*
 * Mapa da gestão, Economia (20/12), pelo SIDRA do IBGE (sem chave):
 *  - Empresas e salário (Cadastro Central de Empresas, CEMPRE): 9509 (total, 3 anos) e 9510 (por setor da CNAE).
 *    Empresas atuantes, pessoas ocupadas, assalariados e salário médio mensal em reais e em salários mínimos.
 *  - Desemprego do trimestre (PNAD Contínua, 4099): taxa de desocupação e subutilização; capital (Maceió) e estado,
 *    comparadas com o Nordeste e o Brasil.
 */
const SIDRA = 'https://apisidra.ibge.gov.br/values'
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const onde = (lugar) => (lugar.tipo === 'estado' ? `/n3/${String(lugar.codigo).slice(0, 2)}` : `/n6/${lugar.codigo}`)
const setor = (t) => String(t || '').replace(/^[A-Z]\s+/, '').trim()

async function sidra(caminho, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${SIDRA}${caminho}/f/a`, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`IBGE respondeu ${r.status}`)
      const j = await r.json()
      if (!Array.isArray(j)) throw new Error('IBGE devolveu formato estranho')
      return j.slice(1)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

const CAMPOS = { 367: 'empresas', 707: 'ocupados', 708: 'assalariados', 10143: 'salario', 1606: 'salario_minimos' }
/** Linhas do SIDRA → { chave: { ano: { empresas, ocupados, ... } } } (chave = D4N quando tem setor, senão 'total'). */
function juntar(linhas) {
  const o = {}
  for (const x of linhas) {
    const c = CAMPOS[x.D2C]
    const v = num(x.V)
    if (!c || v == null) continue
    ;((o[x.D4N ? setor(x.D4N) : 'total'] ??= {})[Number(x.D3C)] ??= {})[c] = v
  }
  return o
}

async function coletarEmpresas(lugar, { buscar = fetch } = {}) {
  const aqui = onde(lugar)
  const tot = juntar(await sidra(`/t/9509${aqui}/v/367,707,708,10143,1606/p/last%205`, buscar)).total || {}
  const anos = Object.keys(tot).map(Number).sort((a, b) => a - b)
  if (!anos.length) throw new Error('O IBGE não trouxe o Cadastro de Empresas deste lugar')
  const ano = anos[anos.length - 1]
  const ant = anos[anos.length - 2]
  const sec = await sidra(`/t/9510${aqui}/v/367,707,10143/p/${ano}/c12762/allxt`, buscar).catch(() => [])
  // só as seções (letra + nome); as divisões começam com número
  const setores = Object.entries(juntar(sec.filter((x) => /^[A-Z]\s/.test(x.D4N || ''))))
    .map(([nome, a]) => ({ nome, ...(a[ano] || {}) })).filter((x) => x.ocupados).sort((a, b) => b.ocupados - a.ocupados)
  const a = tot[ano]
  const p = ant ? tot[ant] : null
  const pct = (x, y) => (x != null && y ? Math.round(((x - y) / y) * 1000) / 10 : null)
  return {
    valor: a.ocupados ?? null, unidade: 'pessoas ocupadas em empresas e organizações', ano, ano_anterior: ant ?? null, ...a,
    var_empresas: p ? pct(a.empresas, p.empresas) : null, var_ocupados: p ? pct(a.ocupados, p.ocupados) : null, var_salario: p ? pct(a.salario, p.salario) : null,
    serie: anos.map((y) => ({ ano: y, ...tot[y] })), setores,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    fonte: 'IBGE · Cadastro Central de Empresas (CEMPRE)',
    periodo_rotulo: `${ano} · ${lugar.nome}`,
    aviso: 'Conta empresas, órgãos públicos e entidades com CNPJ e quem trabalha nelas com ou sem carteira (sócios incluídos). O IBGE publica cerca de 1 ano e meio depois. Salário médio já inclui o setor público.',
  }
}

async function coletarDesemprego(lugar, { buscar = fetch } = {}) {
  const estado = lugar.tipo === 'estado'
  const uf = String(lugar.codigo).slice(0, 2)
  const regiao = uf[0]
  const linhas = await sidra(`/t/4099${onde(lugar)}/v/4099,4118/p/last%209`, buscar)
  const comp = await sidra(`/t/4099/n1/all/n2/${regiao}${estado ? '' : `/n3/${uf}`}/v/4099/p/last%201`, buscar).catch(() => [])
  const serie = []
  for (const x of linhas) {
    const v = num(x.V)
    if (v == null) continue
    let s = serie.find((t) => t.codigo === x.D3C)
    if (!s) serie.push((s = { codigo: x.D3C, trimestre: x.D3N }))
    s[x.D2C === '4099' ? 'taxa' : 'subutilizacao'] = v
  }
  serie.sort((a, b) => a.codigo.localeCompare(b.codigo))
  const ult = serie.filter((s) => s.taxa != null).pop()
  if (!ult) throw new Error('O IBGE não trouxe a PNAD deste lugar')
  const mesmoAnoPassado = serie.find((s) => Number(s.codigo) === Number(ult.codigo) - 100)
  const anterior = serie[serie.indexOf(ult) - 1]
  return {
    valor: ult.taxa, unidade: '% de desocupação', taxa: ult.taxa, subutilizacao: ult.subutilizacao ?? null, trimestre: ult.trimestre,
    tri_anterior: anterior?.taxa ?? null, ano_passado: mesmoAnoPassado?.taxa ?? null,
    comparacao: comp.filter((x) => num(x.V) != null).map((x) => ({ nome: x.D1N, taxa: num(x.V) })),
    serie, local: estado ? 'estado' : 'cidade',
    fonte: 'IBGE · PNAD Contínua trimestral',
    periodo_rotulo: `${ult.trimestre} · ${lugar.nome}`,
    aviso: `Desocupação: quem procurou trabalho e não achou, entre as pessoas de 14 anos ou mais. Subutilização soma também quem trabalha menos horas do que queria e quem desistiu de procurar.${estado ? '' : ' A PNAD só tem a capital; nas outras cidades o dado é do estado.'}`,
  }
}

module.exports = { coletarEmpresas, coletarDesemprego, juntar }
