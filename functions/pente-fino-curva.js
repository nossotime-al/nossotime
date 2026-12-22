/*
 * Gastos fora da curva pelo próprio portal da transparência (dono 22/12: "Coloque os gastos fora da curva com base no
 * portal!", "quero também do próprio portal da transparência nas despesas e nada se repete nos outros").
 * Usa os pagamentos mês a mês desde dez/2025 que o pente-fino já lê (por credor e órgão: pentefino_cache/{inst}/portal_pagos).
 * Critérios aprovados pelo dono, sempre por órgão:
 *  1. mês fora do ritmo: o órgão gastou num mês mais que o dobro da própria média dos outros meses;
 *  2. empresa que disparou: uma empresa recebeu de um órgão, num mês, mais de 3 vezes o que costuma receber dele;
 *  3. empresa nova que já chega grande: começou a receber neste período e já está entre as 10 que mais recebem do órgão.
 * Só a partir de R$ 100 mil no Estado e R$ 50 mil na cidade. O mês corrente (ainda aberto) não entra na média.
 * O critério 4 (tipo de gasto subindo) depende de o portal informar o tipo de despesa; ainda não informa nesta leitura.
 * Nada se repete: empresa que já tem alerta na Mesa de investigação não volta aqui. A comparação do Tesouro continua junto.
 */
const MINIMO = { estado: 100e3, municipio: 50e3 }
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const nomeMes = (m) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`
const reais = (v) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const vezes = (x) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0 }

/**
 * @param {Record<string, {linhas: {credor: string, ug: string, valor: number}[]}>} pagos pagamentos por mês (AAAA-MM)
 * @param {{origem?: string, fornecedor?: string, flags?: unknown[]}[]} itensMesa itens da Mesa (para nada se repetir)
 * @param {{tipo: string}} lugar
 * @param {{agora?: number}} op
 */
function foraDaCurva(pagos, itensMesa, lugar, { agora = Date.now() } = {}) {
  const minimo = MINIMO[lugar && lugar.tipo] || MINIMO.municipio
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7)
  const meses = Object.keys(pagos || {}).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort()
  const fechados = meses.filter((m) => m < atual)
  const naMesa = new Set((itensMesa || []).filter((i) => (i.flags || []).length && i.fornecedor).map((i) => sem(i.fornecedor)))
  const porUg = new Map() // ug -> { mes -> total }
  const porPar = new Map() // credor|ug -> { credor, ug, meses: { mes -> valor } }
  for (const m of meses) for (const l of (pagos[m] && pagos[m].linhas) || []) {
    const v = Number(l.valor) || 0
    if (!v || !l.ug) continue
    const u = porUg.get(l.ug) || {}; u[m] = (u[m] || 0) + v; porUg.set(l.ug, u)
    const k = `${sem(l.credor)}|${l.ug}`
    const p = porPar.get(k) || { credor: l.credor, ug: l.ug, meses: {} }; p.meses[m] = (p.meses[m] || 0) + v; porPar.set(k, p)
  }
  const itens = []
  // 1) mês fora do ritmo do órgão
  for (const [ug, ms] of porUg) {
    const base = fechados.filter((m) => ms[m] != null)
    if (base.length < 4) continue
    for (const m of base) {
      const outros = base.filter((x) => x !== m).map((x) => ms[x])
      const media = outros.reduce((t, x) => t + x, 0) / outros.length
      if (media > 0 && ms[m] > 2 * media && ms[m] - media >= minimo) {
        const x = ms[m] / media
        itens.push({ id: `p:o:${sem(ug).slice(0, 60)}:${m}`, regra: 'mes', nome: `${ug} em ${nomeMes(m)}`, orgao: ug, mes: m, valor: ms[m], media, vezes: x, a_mais: ms[m] - media,
          nivel: x >= 4 ? 'grave' : 'atencao', sinais: [`${vezes(x)} vezes a média dos outros meses (${reais(media)})`], explica: 'Mês fora do ritmo do próprio órgão. Pedir o que foi pago a mais nesse mês e por quê.' })
      }
    }
  }
  // 2) empresa que disparou num mês e 3) empresa nova que já chega grande
  const rankUg = new Map()
  for (const p of porPar.values()) {
    const total = Object.values(p.meses).reduce((t, x) => t + x, 0)
    const l = rankUg.get(p.ug) || []; l.push({ p, total }); rankUg.set(p.ug, l)
  }
  for (const [, l] of rankUg) l.sort((a, b) => b.total - a.total)
  for (const p of porPar.values()) {
    if (naMesa.has(sem(p.credor))) continue // já está na Mesa: não se repete
    const com = fechados.filter((m) => p.meses[m])
    if (com.length >= 4) {
      for (const m of com) {
        const med = mediana(com.filter((x) => x !== m).map((x) => p.meses[x]))
        if (med > 0 && p.meses[m] > 3 * med && p.meses[m] - med >= minimo) {
          const x = p.meses[m] / med
          itens.push({ id: `p:e:${sem(p.credor).slice(0, 40)}:${sem(p.ug).slice(0, 30)}:${m}`, regra: 'empresa', nome: `${p.credor} em ${nomeMes(m)}`, orgao: p.ug, credor: p.credor, mes: m, valor: p.meses[m], media: med, vezes: x, a_mais: p.meses[m] - med,
            nivel: x >= 6 ? 'grave' : 'atencao', sinais: [`${vezes(x)} vezes o que costuma receber de ${p.ug} (${reais(med)} por mês)`], explica: 'Empresa que recebeu num mês muito mais que o normal dela no mesmo órgão. Pedir as notas e o que foi entregue.' })
        }
      }
    }
    const primeiro = meses.find((m) => p.meses[m])
    const total = Object.values(p.meses).reduce((t, x) => t + x, 0)
    const pos = (rankUg.get(p.ug) || []).findIndex((r) => r.p === p) + 1
    if (meses.length >= 4 && primeiro && primeiro > meses[1] && pos && pos <= 10 && total >= minimo) {
      itens.push({ id: `p:n:${sem(p.credor).slice(0, 40)}:${sem(p.ug).slice(0, 30)}`, regra: 'nova', nome: p.credor, orgao: p.ug, credor: p.credor, mes: primeiro, valor: total, media: 0, vezes: 0, a_mais: total,
        nivel: pos <= 3 ? 'grave' : 'atencao', sinais: [`começou a receber em ${nomeMes(primeiro)} e já é a ${pos}ª que mais recebe de ${p.ug}`], explica: 'Empresa nova no órgão que já chega entre as maiores. Conferir como foi contratada.' })
    }
  }
  itens.sort((a, b) => (b.nivel === 'grave') - (a.nivel === 'grave') || b.a_mais - a.a_mais)
  const lista = itens.slice(0, 60).map((i) => ({ ...i, valor: Math.round(i.valor), media: Math.round(i.media), a_mais: Math.round(i.a_mais), vezes: Math.round(i.vezes * 10) / 10 }))
  return { itens: lista, total: itens.length, meses: meses.length, minimo, de: meses[0] || null, ate: meses[meses.length - 1] || null, fonte: 'Portal da transparência (pagamentos mês a mês por empresa e órgão)' }
}

module.exports = { foraDaCurva, MINIMO }
