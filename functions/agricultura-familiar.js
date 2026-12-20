/*
 * Mapa da gestão, Agricultura (20/12): compras da agricultura familiar pelo PAA (Programa de Aquisição de Alimentos)
 * e cisternas entregues, pelo MI Social do MDS (aplicacoes.mds.gov.br/sagi/servicos/misocial, sem chave).
 *  - recur_pagos_agricul_paa_f e agricultores_fornec_paa_i: total do ano até o mês (acumulado); vale o último mês do ano.
 *  - paa_vlr_pago_exec_compra_doacao_simul_d e paa_qtd_alim_adquiridos_exec_compra_doacao_simul_d: mês a mês.
 *  - qtd_cisternas_entregues_*: total de cisternas entregues desde o começo do programa (estoque): vale o mês mais novo
 *    de cada cidade, e a diferença para 12 meses antes mostra quantas chegaram no último ano.
 * Prefeitura: a cidade. Governo: soma das cidades do estado.
 */
const { miSocial } = require('./cadunico')

const CAMPOS = ['anomes_s', 'codigo_ibge', 'recur_pagos_agricul_paa_f', 'agricultores_fornec_paa_i', 'paa_vlr_pago_exec_compra_doacao_simul_d',
  'paa_qtd_alim_adquiridos_exec_compra_doacao_simul_d', 'paa_indicador_adesao_municipio_i', 'paa_qtd_agricul_familiar_sexo_feminino_i',
  'qtd_cisternas_entregues_consumo_mds_i', 'qtd_cisternas_entregues_producao_mds_i', 'qtd_cisternas_entregues_consumo_outros_executores_i', 'qtd_cisternas_entregues_producao_outros_executores_i']
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const r2 = (v) => Math.round(v * 100) / 100

/** Documentos do MI Social → { anos: [{ano, valor, agricultores}], meses: [{mes, valor, kg, cisternas}] }. */
function resumir(docs) {
  const ultimoDoAno = new Map() // cidade|ano → doc com o mês mais novo que tem o acumulado
  const meses = new Map()
  const adesao = new Set()
  const cist = {}
  for (const d of docs) {
    const mes = String(d.anomes_s || '')
    if (!/^\d{6}$/.test(mes)) continue
    const cid = String(d.codigo_ibge || '')
    if (d.recur_pagos_agricul_paa_f != null || d.agricultores_fornec_paa_i != null) {
      const k = `${cid}|${mes.slice(0, 4)}`
      const a = ultimoDoAno.get(k)
      if (!a || a.anomes_s < mes) ultimoDoAno.set(k, d)
    }
    if (n(d.paa_indicador_adesao_municipio_i) > 0) adesao.add(cid)
    const m = meses.get(mes) || { mes, valor: 0, kg: 0 }
    m.valor += n(d.paa_vlr_pago_exec_compra_doacao_simul_d)
    m.kg += n(d.paa_qtd_alim_adquiridos_exec_compra_doacao_simul_d)
    meses.set(mes, m)
    const beber = n(d.qtd_cisternas_entregues_consumo_mds_i) + n(d.qtd_cisternas_entregues_consumo_outros_executores_i)
    const produzir = n(d.qtd_cisternas_entregues_producao_mds_i) + n(d.qtd_cisternas_entregues_producao_outros_executores_i)
    if (beber || produzir) { const l = (cist[cid] = cist[cid] || []); l.push({ mes, beber, produzir }) }
  }
  const anos = new Map()
  for (const [k, d] of ultimoDoAno) {
    const ano = Number(k.split('|')[1])
    const a = anos.get(ano) || { ano, valor: 0, agricultores: 0, mulheres: 0, ate_mes: '' }
    a.valor += n(d.recur_pagos_agricul_paa_f); a.agricultores += n(d.agricultores_fornec_paa_i); a.mulheres += n(d.paa_qtd_agricul_familiar_sexo_feminino_i)
    if (d.anomes_s > a.ate_mes) a.ate_mes = d.anomes_s
    anos.set(ano, a)
  }
  // Cisternas: estoque do mês mais novo de cada cidade e de 12 meses antes
  const cisternas = { beber: 0, produzir: 0, beber_12m_antes: 0, produzir_12m_antes: 0, mes: '' }
  for (const l of Object.values(cist)) {
    l.sort((a, b) => b.mes.localeCompare(a.mes))
    const u = l[0]
    const alvo = String(Number(u.mes.slice(0, 4)) - 1) + u.mes.slice(4)
    const a = l.find((x) => x.mes <= alvo) || { beber: 0, produzir: 0 }
    cisternas.beber += u.beber; cisternas.produzir += u.produzir; cisternas.beber_12m_antes += a.beber; cisternas.produzir_12m_antes += a.produzir
    if (u.mes > cisternas.mes) cisternas.mes = u.mes
  }
  return {
    cisternas,
    anos: [...anos.values()].map((a) => ({ ...a, valor: r2(a.valor) })).sort((x, y) => x.ano - y.ano),
    meses: [...meses.values()].map((m) => ({ ...m, valor: r2(m.valor), kg: Math.round(m.kg) })).sort((x, y) => x.mes.localeCompare(y.mes)),
    cidades_com_adesao: adesao.size,
  }
}

async function coletarAgriculturaFamiliar(lugar) {
  const estado = lugar.tipo === 'estado'
  const docs = await miSocial(estado ? `codigo_ibge:${String(lugar.codigo).slice(0, 2)}*` : `codigo_ibge:${String(lugar.codigo).slice(0, 6)}`, CAMPOS)
  if (!docs.length) throw new Error('O MI Social não trouxe dados para este lugar')
  const r = resumir(docs)
  const anos = r.anos.slice(-6)
  const ult = anos[anos.length - 1] || null
  const ant = anos.length > 1 ? anos[anos.length - 2] : null
  const ultimos12 = r.meses.slice(-12)
  const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
  const rot = (m) => `${MES[Number(m.slice(4)) - 1]}/${m.slice(0, 4)}`
  return {
    valor: ult ? ult.valor : 0, unidade: 'reais pagos a agricultores familiares pelo PAA no ano', fonte: 'MI Social · MDS (PAA e cisternas)', local: estado ? 'estado' : 'cidade',
    ano: ult ? ult.ano : null, ate_mes: ult ? rot(ult.ate_mes) : null, pago_ano: ult ? ult.valor : 0, agricultores_ano: ult ? ult.agricultores : 0, mulheres_ano: ult ? ult.mulheres : 0,
    pago_ano_anterior: ant ? ant.valor : null, agricultores_ano_anterior: ant ? ant.agricultores : null,
    kg_12m: ultimos12.reduce((s, m) => s + m.kg, 0),
    cisternas_beber: r.cisternas.beber, cisternas_produzir: r.cisternas.produzir,
    cisternas_novas_12m: (r.cisternas.beber + r.cisternas.produzir) - (r.cisternas.beber_12m_antes + r.cisternas.produzir_12m_antes),
    cisternas_ate: r.cisternas.mes ? rot(r.cisternas.mes) : null,
    anos, meses: ultimos12, ...(estado ? { cidades_com_adesao: r.cidades_com_adesao } : { aderiu: r.cidades_com_adesao > 0 }),
    periodo_rotulo: `${ult ? `${ult.ano} até ${rot(ult.ate_mes)}` : 'sem compras registradas'} · ${lugar.nome}`,
    aviso: 'PAA: o governo compra alimentos de agricultores familiares e doa para quem precisa (escolas, hospitais, bancos de alimentos). Valores do MDS, somados até o último mês publicado. Cisternas: total entregue pelo MDS e outros executores desde o começo do programa.',
  }
}

module.exports = { coletarAgriculturaFamiliar, resumir }
