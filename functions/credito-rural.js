/*
 * Mapa da gestão, Agricultura (20/12): crédito rural contratado (custeio, investimento, comercialização), pela Matriz
 * de Dados do Crédito Rural do Banco Central (SICOR, OData aberto em olinda.bcb.gov.br, sem chave).
 *   - ProgramaSubprogramaRegiaoUF (por estado, programa, mês): totais e quantidade de contratos por finalidade;
 *   - CusteioMunicipioProduto e InvestMunicipioProduto (por cidade, produto, programa, mês): cidades e produtos.
 * Filtro pelo código do estado do BC (cdEstado, achado pela sigla em RegiaoUF). O filtro por codIbge dá erro 500 na
 * API: a cidade é achada pelo nome nas linhas do estado. Pronaf = programa 0001 (agricultura familiar).
 * Compara com os mesmos meses do ano anterior. O BC publica com cerca de um mês de atraso.
 */
const API = 'https://olinda.bcb.gov.br/olinda/servico/SICOR/versao/v2/odata'
const LINK = 'https://www.bcb.gov.br/estabilidadefinanceira/micrrural'
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const PROGRAMAS = { '0001': 'Pronaf (agricultura familiar)', '0050': 'Pronamp (médio produtor)', '0154': 'Moderfrota (máquinas)', '0162': 'Inovagro (inovação)',
  '0222': 'RenovAgro (baixo carbono)', '0999': 'Sem programa (crédito comum)' }
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const sem = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim().toUpperCase()
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s'(])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())
const r2 = (v) => Math.round(v * 100) / 100
const n = (v) => Number(v) || 0

async function consultar(entidade, filtro, buscar) {
  const url = `${API}/${entidade}?$filter=${encodeURIComponent(filtro)}&$format=json`
  let erro = null
  for (let i = 0; i < 4; i++) {
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(180000) })
      if (!r.ok) throw new Error(`Banco Central (SICOR) respondeu ${r.status}`)
      const j = await r.json()
      return Array.isArray(j.value) ? j.value : []
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 5000 * (i + 1)))
  }
  throw erro
}

const nomePrograma = (cd, nome) => PROGRAMAS[cd] || titulo(String(nome || 'Outro programa').replace(/\.{2,}$/, '').trim())

/** Linhas por programa do estado → totais por finalidade, contratos, por programa e por mês (até o mês `ate`). */
function lerEstado(linhas, ate) {
  const t = { custeio: 0, investimento: 0, comercializacao: 0, industrializacao: 0, contratos: 0, pronaf: 0, meses: Array(12).fill(0) }
  const prog = {}
  for (const x of linhas) {
    const m = Number(x.MesEmissao)
    if (!(m >= 1 && m <= ate)) continue
    const v = n(x.VlCusteio) + n(x.VlInvestimento) + n(x.VlComercializacao) + n(x.VlIndustrializacao)
    t.custeio += n(x.VlCusteio); t.investimento += n(x.VlInvestimento); t.comercializacao += n(x.VlComercializacao); t.industrializacao += n(x.VlIndustrializacao)
    t.contratos += n(x.QtdCusteio) + n(x.QtdInvestimento) + n(x.QtdComercializacao) + n(x.QtdIndustrializacao)
    t.meses[m - 1] += v
    if (x.cdPrograma === '0001') t.pronaf += v
    const p = (prog[x.cdPrograma] ||= { nome: nomePrograma(x.cdPrograma, x.nomePrograma), valor: 0, contratos: 0 })
    p.valor += v; p.contratos += n(x.QtdCusteio) + n(x.QtdInvestimento) + n(x.QtdComercializacao) + n(x.QtdIndustrializacao)
  }
  t.total = t.custeio + t.investimento + t.comercializacao + t.industrializacao
  t.programas = Object.values(prog).filter((p) => p.valor > 0).map((p) => ({ ...p, valor: r2(p.valor) })).sort((a, b) => b.valor - a.valor)
  return t
}

/** Linhas de custeio e investimento por cidade → { CIDADE: { nome, custeio, investimento, total, pronaf, produtos, meses } }. */
function lerCidades(custeio, invest, ate) {
  const c = {}
  const somar = (x, v, tipo) => {
    const m = Number(x.MesEmissao)
    if (!(m >= 1 && m <= ate) || !v) return
    const k = sem(x.Municipio)
    const o = (c[k] ||= { nome: titulo(x.Municipio), custeio: 0, investimento: 0, total: 0, pronaf: 0, produtos: {}, meses: Array(12).fill(0) })
    o[tipo] += v; o.total += v; o.meses[m - 1] += v
    if (x.cdPrograma === '0001') o.pronaf += v
    const p = titulo(String(x.nomeProduto || 'Outros').replace(/"/g, ''))
    o.produtos[p] = (o.produtos[p] || 0) + v
  }
  for (const x of custeio) somar(x, n(x.VlCusteio), 'custeio')
  for (const x of invest) somar(x, n(x.VlInvest), 'investimento')
  return c
}
const topProdutos = (obj, k = 8) => Object.entries(obj).map(([nome, valor]) => ({ nome, valor: r2(valor) })).sort((a, b) => b.valor - a.valor).slice(0, k)
function produtosDe(cidades) {
  const t = {}
  for (const c of Object.values(cidades)) for (const [p, v] of Object.entries(c.produtos)) t[p] = (t[p] || 0) + v
  return topProdutos(t)
}

async function coletarCreditoRural(lugar, { buscar = fetch } = {}) {
  const estado = lugar.tipo === 'estado'
  const sigla = lugar.uf || UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const ref = await consultar('RegiaoUF', `nomeUF eq '${sigla}' and AnoEmissao eq '${new Date().getFullYear() - 1}'`, buscar)
  const cdEstado = ref[0] && ref[0].cdEstado
  if (!cdEstado) throw new Error('O Banco Central não trouxe o código do estado no SICOR')
  // ano mais novo com dado (em janeiro, o ano anterior)
  let ano = new Date().getFullYear()
  let progAtual = await consultar('ProgramaSubprogramaRegiaoUF', `nomeUF eq '${sigla}' and AnoEmissao eq '${ano}'`, buscar)
  if (!progAtual.length) { ano--; progAtual = await consultar('ProgramaSubprogramaRegiaoUF', `nomeUF eq '${sigla}' and AnoEmissao eq '${ano}'`, buscar) }
  if (!progAtual.length) throw new Error('O Banco Central ainda não tem crédito rural deste ano no SICOR')
  const ate = Math.max(...progAtual.map((x) => Number(x.MesEmissao) || 0))
  const progAntes = await consultar('ProgramaSubprogramaRegiaoUF', `nomeUF eq '${sigla}' and AnoEmissao eq '${ano - 1}'`, buscar)
  const filtroCid = (a) => `cdEstado eq '${cdEstado}' and AnoEmissao eq '${a}'`
  const [cus, inv, cusA, invA] = [
    await consultar('CusteioMunicipioProduto', filtroCid(ano), buscar), await consultar('InvestMunicipioProduto', filtroCid(ano), buscar),
    await consultar('CusteioMunicipioProduto', filtroCid(ano - 1), buscar), await consultar('InvestMunicipioProduto', filtroCid(ano - 1), buscar),
  ]
  const cidades = lerCidades(cus, inv, ate), cidadesA = lerCidades(cusA, invA, ate)
  const ateRot = `janeiro a ${MESES[ate - 1]} de ${ano}`
  const base = { fonte: 'Banco Central · Matriz de Dados do Crédito Rural (SICOR)', link: LINK, ano, ate_mes: ate, ate_rotulo: ateRot,
    aviso: 'É o crédito rural contratado nos bancos no período (custeio da safra, investimento em máquinas e estrutura, comercialização). Pronaf é a linha da agricultura familiar. O Banco Central publica com cerca de um mês de atraso.' }
  const pct = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null)
  if (estado) {
    const t = lerEstado(progAtual, ate), a = lerEstado(progAntes, ate)
    return {
      ...base, valor: r2(t.total), unidade: 'reais de crédito rural contratados no ano', local: 'estado',
      total: r2(t.total), custeio: r2(t.custeio), investimento: r2(t.investimento), comercializacao: r2(t.comercializacao + t.industrializacao), contratos: t.contratos,
      pronaf: r2(t.pronaf), pronaf_pct: t.total ? Math.round((t.pronaf / t.total) * 1000) / 10 : null,
      total_anterior: r2(a.total), variacao: pct(t.total, a.total), programas: t.programas.slice(0, 8),
      por_mes: t.meses.slice(0, ate).map((v, i) => ({ mes: MESES[i], valor: r2(v) })), produtos: produtosDe(cidades),
      cidades: Object.values(cidades).map((c) => ({ nome: c.nome, valor: r2(c.total), pronaf: r2(c.pronaf) })).sort((x, y) => y.valor - x.valor).slice(0, 15),
      periodo_rotulo: `${ateRot} (comparado com os mesmos meses de ${ano - 1}) · ${lugar.nome}`,
    }
  }
  const eu = cidades[sem(lugar.nome)] || { custeio: 0, investimento: 0, total: 0, pronaf: 0, produtos: {}, meses: Array(12).fill(0) }
  const antes = cidadesA[sem(lugar.nome)] || null
  const ranking = Object.keys(cidades).sort((x, y) => cidades[y].total - cidades[x].total)
  return {
    ...base, valor: r2(eu.total), unidade: 'reais de crédito rural contratados no ano', local: 'cidade',
    total: r2(eu.total), custeio: r2(eu.custeio), investimento: r2(eu.investimento), pronaf: r2(eu.pronaf), pronaf_pct: eu.total ? Math.round((eu.pronaf / eu.total) * 1000) / 10 : null,
    total_anterior: antes ? r2(antes.total) : 0, variacao: antes ? pct(eu.total, antes.total) : null,
    posicao: eu.total ? ranking.indexOf(sem(lugar.nome)) + 1 : null, cidades_com_credito: ranking.length,
    por_mes: eu.meses.slice(0, ate).map((v, i) => ({ mes: MESES[i], valor: r2(v) })), produtos: topProdutos(eu.produtos),
    periodo_rotulo: `${ateRot} (comparado com os mesmos meses de ${ano - 1}) · ${lugar.nome}`,
  }
}

module.exports = { coletarCreditoRural, lerEstado, lerCidades }
