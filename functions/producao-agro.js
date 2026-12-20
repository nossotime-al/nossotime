/*
 * Mapa da gestão, Agricultura e pesca (20/12): produção do campo pelo IBGE (API do SIDRA, sem chave), últimos 2 anos.
 *  - Lavouras (PAM, tabela 5457): valor e quantidade de cada produto (cana, mandioca, milho, feijão, coco...).
 *  - Rebanhos (PPM, 3939): bois, porcos, cabras, ovelhas, galinhas...
 *  - Origem animal (PPM, 74): leite, ovos, mel. Aquicultura (PPM, 3940): peixes criados, camarão, ostras.
 * Prefeitura: a cidade. Governo: o estado e as cidades que mais produzem nas lavouras.
 */
const SIDRA = 'https://apisidra.ibge.gov.br/values'
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
const onde = (lugar) => (lugar.tipo === 'estado' ? `/n3/${String(lugar.codigo).slice(0, 2)}` : `/n6/${lugar.codigo}`)
const nomeCidade = (t) => String(t || '').replace(/\s*[-(]\s*[A-Z]{2}\)?\s*$/, '').trim()
const bonito = (t) => String(t || '').replace(/\*+$/, '').replace(/^Suíno - total$/, 'Porcos').replace(/^Galináceos - total$/, 'Galinhas e frangos').trim()
// subgrupos que já estão dentro de outro total (contar de novo dobraria)
const DENTRO = /^(Suíno - matrizes|Galináceos - galinhas)/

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

/** Junta as linhas do SIDRA por produto: { nome: { ano: { qtd, unidade, valor } } }. Valor em R$ (o IBGE manda em mil). */
function porProduto(linhas, varQtd, varValor) {
  const p = {}
  for (const x of linhas) {
    const v = num(x.V)
    if (v == null || v === 0) continue
    const nome = x.D4N
    const ano = Number(x.D3C)
    const o = ((p[nome] ??= { codigo: x.D4C })[ano] ??= {})
    if (x.D2C === String(varQtd)) { o.qtd = v; o.unidade = x.MN }
    if (varValor && x.D2C === String(varValor)) o.valor = /mil reais/i.test(x.MN) ? v * 1000 : v
  }
  return p
}
const anosDe = (linhas) => [...new Set(linhas.map((x) => Number(x.D3C)).filter(Boolean))].sort((a, b) => b - a)
function lista(p, ano, ant) {
  return Object.entries(p).map(([nome, o]) => ({
    nome: bonito(nome), codigo: o.codigo, qtd: o[ano]?.qtd ?? null, unidade: o[ano]?.unidade ?? o[ant]?.unidade ?? null, valor: o[ano]?.valor ?? null,
    qtd_ant: o[ant]?.qtd ?? null, valor_ant: o[ant]?.valor ?? null,
  })).filter((x) => x.qtd != null || x.valor != null)
}
const soma = (l, k) => l.reduce((s, x) => s + (x[k] || 0), 0)

async function coletarProducaoAgro(lugar, { buscar = fetch } = {}) {
  const aqui = onde(lugar)
  const lav = await sidra(`/t/5457${aqui}/v/214,215/p/last%202/c782/allxt`, buscar)
  const reb = await sidra(`/t/3939${aqui}/v/105/p/last%202/c79/allxt`, buscar)
  const ani = await sidra(`/t/74${aqui}/v/106,215/p/last%202/c80/allxt`, buscar).catch(() => [])
  const aqu = await sidra(`/t/3940${aqui}/v/4146,215/p/last%202/c654/allxt`, buscar).catch(() => [])
  const anos = anosDe(lav.length ? lav : reb)
  if (!anos.length) throw new Error('O IBGE não trouxe a produção agropecuária deste lugar')
  const [ano, ant] = anos
  const lavouras = lista(porProduto(lav, 214, 215), ano, ant).sort((a, b) => (b.valor || 0) - (a.valor || 0))
  const rebanhos = lista(porProduto(reb, 105), ano, ant).filter((x) => !DENTRO.test(x.nome)).sort((a, b) => (b.qtd || 0) - (a.qtd || 0))
  const origem = lista(porProduto(ani, 106, 215), ano, ant).sort((a, b) => (b.valor || 0) - (a.valor || 0))
  const aquiTudo = lista(porProduto(aqu, 4146, 215), ano, ant)
  // na aquicultura cada espécie de peixe já está dentro de "Peixes": ficam só como "principais peixes"
  const especie = (x) => { const c = Number(x.codigo); return c >= 32861 && c <= 32881 }
  const aquicultura = aquiTudo.filter((x) => !especie(x)).sort((a, b) => (b.valor || 0) - (a.valor || 0))
  const peixes = aquiTudo.filter(especie).sort((a, b) => (b.qtd || 0) - (a.qtd || 0)).slice(0, 5)
  const total = soma(lavouras, 'valor') + soma(origem, 'valor') + soma(aquicultura, 'valor')
  const totalAnt = soma(lavouras, 'valor_ant') + soma(origem, 'valor_ant') + soma(aquicultura, 'valor_ant')
  const r = {
    valor: total, unidade: 'R$ de valor da produção do campo', ano, ano_anterior: ant || null,
    total, total_ant: totalAnt || null, variacao: totalAnt ? Math.round(((total - totalAnt) / totalAnt) * 1000) / 10 : null,
    lavouras_total: soma(lavouras, 'valor'), lavouras: lavouras.slice(0, 15), rebanhos, origem, aquicultura, peixes,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    fonte: 'IBGE · Produção Agrícola Municipal (PAM) e Pesquisa da Pecuária Municipal (PPM)',
    periodo_rotulo: `${ano}${ant ? ` (comparado com ${ant})` : ''} · ${lugar.nome}`,
    aviso: 'O IBGE fecha a produção do ano no segundo semestre do ano seguinte. Valor da produção é o que o produtor recebeu, não o lucro. A pesca no mar não entra (o IBGE só mede a criação, a aquicultura).',
  }
  if (lugar.tipo === 'estado') {
    const cid = await sidra(`/t/5457/n6/in%20n3%20${String(lugar.codigo).slice(0, 2)}/v/215/p/${ano}/c782/0`, buscar).catch(() => [])
    r.cidades = cid.map((x) => ({ codigo: x.D1C, nome: nomeCidade(x.D1N), valor: (num(x.V) || 0) * 1000 })).filter((x) => x.valor > 0).sort((a, b) => b.valor - a.valor).slice(0, 15)
  }
  return r
}

module.exports = { coletarProducaoAgro, porProduto, lista, bonito }
