/*
 * Mapa da gestão, Economia (20/12): exportações e importações pelo Comex Stat do governo federal (api-comexstat.mdic.gov.br,
 * sem chave). Ano corrente até o último mês publicado, comparado com os mesmos meses do ano anterior; principais produtos
 * (SH4) e países de destino. Prefeitura: /cities (pela cidade da empresa). Governo: /general (pelo estado).
 */
const API = 'https://api-comexstat.mdic.gov.br'
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const mm = (n) => String(n).padStart(2, '0')
// nome do produto do SH4 é enorme: fica a primeira parte (até ";" ou ", " antes de 70 letras)
const curto = (t) => { const s = String(t || '').split(';')[0].trim(); return s.length > 70 ? s.slice(0, 67).replace(/[ ,]+\S*$/, '') + '...' : s }

async function pedir(caminho, corpo, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}${caminho}`, { method: caminho.startsWith('/general/dates') ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: corpo ? JSON.stringify(corpo) : undefined, signal: AbortSignal.timeout(90000) })
      const j = await r.json().catch(() => null)
      if (r.ok && j && j.data) return j.data
      erro = new Error(`Comex Stat respondeu ${r.status}${j?.error?.message ? ': ' + j.error.message : ''}`)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 3000 + 3000 * i))
  }
  throw erro
}

async function coletarExportacoes(lugar, { buscar = fetch } = {}) {
  const estado = lugar.tipo === 'estado'
  const datas = await pedir('/general/dates/updated', null, buscar)
  const ano = Number(datas.year)
  const mes = Number(datas.monthNumber)
  if (!ano || !mes) throw new Error('O Comex Stat não disse até que mês tem dado')
  const caminho = estado ? '/general' : '/cities'
  const filtro = estado ? [{ filter: 'state', values: [Number(String(lugar.codigo).slice(0, 2))] }] : [{ filter: 'city', values: [Number(lugar.codigo)] }]
  const corpo = (flow, a, details) => ({ flow, monthDetail: false, period: { from: `${a}-01`, to: `${a}-${mm(mes)}` }, filters: filtro, details, metrics: ['metricFOB'] })
  const total = async (flow, a) => num(((await pedir(caminho, corpo(flow, a, []), buscar)).list || [])[0]?.metricFOB)
  const exp = await total('export', ano)
  const expAnt = await total('export', ano - 1)
  const imp = await total('import', ano)
  const impAnt = await total('import', ano - 1)
  const lista = async (flow, det, chave) => ((await pedir(caminho, corpo(flow, ano, [det]), buscar)).list || [])
    .map((x) => ({ nome: chave === 'heading' ? curto(x.heading) : x[chave], valor: num(x.metricFOB) })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor)
  const produtos = await lista('export', 'heading', 'heading').catch(() => [])
  const paises = await lista('export', 'country', 'country').catch(() => [])
  const importados = await lista('import', 'heading', 'heading').catch(() => [])
  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null)
  const meses = mes === 1 ? 'janeiro' : `janeiro a ${['', 'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'][mes]}`
  return {
    valor: exp, unidade: 'US$ exportados no ano', ano, mes, meses,
    exportacoes: exp, exportacoes_ant: expAnt, var_exportacoes: pct(exp, expAnt),
    importacoes: imp, importacoes_ant: impAnt, var_importacoes: pct(imp, impAnt), saldo: exp - imp,
    produtos: produtos.slice(0, 10), paises: paises.slice(0, 10), importados: importados.slice(0, 5),
    local: estado ? 'estado' : 'cidade',
    fonte: 'Comex Stat (Ministério do Desenvolvimento, Indústria e Comércio)',
    periodo_rotulo: `${meses} de ${ano} (comparado com o mesmo período de ${ano - 1}) · ${lugar.nome}`,
    aviso: `Valores em dólar (FOB).${estado ? '' : ' Na cidade conta a empresa com sede nela, mesmo que a mercadoria saia de outro lugar.'} O governo federal publica o mês anterior no começo de cada mês.`,
  }
}

module.exports = { coletarExportacoes, curto }
