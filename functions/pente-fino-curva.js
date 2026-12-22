/*
 * Gastos fora da curva pelo próprio portal da transparência (dono 22/12: "Coloque os gastos fora da curva com base no
 * portal!", "quero também do próprio portal da transparência nas despesas e nada se repete nos outros").
 * Usa os pagamentos mês a mês desde dez/2025 que o pente-fino já lê (por credor e órgão: pentefino_cache/{inst}/portal_pagos).
 * Critérios aprovados pelo dono, sempre por órgão:
 *  1. mês fora do ritmo: o órgão gastou num mês mais que o dobro da própria média dos outros meses;
 *  2. empresa que disparou: uma empresa recebeu de um órgão, num mês, mais de 2 vezes o que costuma receber dele;
 *  3. empresa nova que já chega grande: começou a receber neste período e já está entre as 10 que mais recebem do órgão.
 *  4. tipo de gasto que disparou: vem do robô de filtro (pente-fino-filtro.js, regra tipo_disparou), com a mesma régua.
 * Régua do dono (22/12, filtro forte): 2 vezes e pelo menos R$ 50 mil a mais, no Estado e na cidade. O mês corrente (ainda
 * aberto) não entra na média. marcarCalendario: caso que disparou em dezembro vira "corrida de fim de ano"; nos 3 meses antes
 * da eleição do cliente, "perto da eleição" (os dois graves). Um cartão por caso.
 * Nada se repete: empresa que já tem alerta na Mesa de investigação não volta aqui. A comparação do Tesouro continua junto.
 */
const { idDe } = require('./pente-fino-filtro')
const VEZES = 2
const MINIMO = { estado: 50e3, municipio: 50e3 }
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
      if (media > 0 && ms[m] > VEZES * media && ms[m] - media >= minimo) {
        const x = ms[m] / media
        itens.push({ id: idDe('mes', ug, m), regra: 'mes', nome: `${ug} em ${nomeMes(m)}`, orgao: ug, mes: m, valor: ms[m], media, vezes: x, a_mais: ms[m] - media,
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
        if (med > 0 && p.meses[m] > VEZES * med && p.meses[m] - med >= minimo) {
          const x = p.meses[m] / med
          itens.push({ id: idDe('empresa', p.ug, p.credor, m), regra: 'empresa', nome: `${p.credor} em ${nomeMes(m)}`, orgao: p.ug, credor: p.credor, mes: m, valor: p.meses[m], media: med, vezes: x, a_mais: p.meses[m] - med,
            nivel: x >= 4 ? 'grave' : 'atencao', sinais: [`${vezes(x)} vezes o que costuma receber de ${p.ug} (${reais(med)} por mês)`], explica: 'Empresa que recebeu num mês muito mais que o normal dela no mesmo órgão. Pedir as notas e o que foi entregue.' })
        }
      }
    }
    const primeiro = meses.find((m) => p.meses[m])
    const total = Object.values(p.meses).reduce((t, x) => t + x, 0)
    const pos = (rankUg.get(p.ug) || []).findIndex((r) => r.p === p) + 1
    if (meses.length >= 4 && primeiro && primeiro > meses[1] && pos && pos <= 10 && total >= minimo) {
      itens.push({ id: idDe('nova', p.ug, p.credor), regra: 'nova', nome: p.credor, orgao: p.ug, credor: p.credor, mes: primeiro, valor: total, media: 0, vezes: 0, a_mais: total,
        nivel: pos <= 3 ? 'grave' : 'atencao', sinais: [`começou a receber em ${nomeMes(primeiro)} e já é a ${pos}ª que mais recebe de ${p.ug}`], explica: 'Empresa nova no órgão que já chega entre as maiores. Conferir como foi contratada.' })
    }
  }
  itens.sort((a, b) => (b.nivel === 'grave') - (a.nivel === 'grave') || b.a_mais - a.a_mais)
  const lista = itens.slice(0, 300).map((i) => ({ ...i, valor: Math.round(i.valor), media: Math.round(i.media), a_mais: Math.round(i.a_mais), vezes: Math.round(i.vezes * 10) / 10 }))
  return { itens: lista, total: itens.length, meses: meses.length, minimo, de: meses[0] || null, ate: meses[meses.length - 1] || null, fonte: 'Portal da transparência (pagamentos mês a mês por empresa e órgão)' }
}

/**
 * Cruzamento do calendário (dono 22/12): o caso que disparou em dezembro vira "corrida de fim de ano"; o que disparou nos 3 meses
 * antes da eleição do cliente vira "perto da eleição" (pertoDaEleicao(mes) vem da rodada). Os dois são graves. O código do caso
 * não muda (fica estável entre rodadas) e o critério de antes fica em `criterio`. Um cartão por caso: o mesmo órgão, mês e
 * empresa (ou tipo de gasto) entra uma vez só.
 * @param {{regra: string, orgao?: string, credor?: string, titulo?: string, mes?: string, sinais?: string[], explica?: string, detalhe?: string}[]} itens
 * @param {(mes: string) => boolean} [pertoDaEleicao]
 */
function marcarCalendario(itens, pertoDaEleicao = () => false) {
  const vistos = new Set()
  const out = []
  for (const i of itens || []) {
    const chave = `${sem(i.orgao)}|${i.mes || ''}|${sem(i.credor || (i.regra === 'tipo_disparou' ? i.titulo : '') || '')}`
    if (i.mes && vistos.has(chave)) continue
    if (i.mes) vistos.add(chave)
    const mes = String(i.mes || '')
    const regra = /^\d{4}-12$/.test(mes) ? 'fim_de_ano' : mes && pertoDaEleicao(mes) ? 'eleicao' : null
    if (!regra) { out.push(i); continue }
    const frase = regra === 'fim_de_ano' ? 'Disparou em dezembro, na corrida de fim de ano. Conferir se o que foi pago foi entregue e se era preciso.' : 'Disparou nos 3 meses antes da eleição. Conferir se o gasto era preciso e se não virou propaganda.'
    out.push({ ...i, regra, criterio: i.regra, nivel: 'grave', ...(Array.isArray(i.sinais) ? { sinais: [...i.sinais, regra === 'fim_de_ano' ? 'em dezembro (corrida de fim de ano)' : 'nos 3 meses antes da eleição'] } : {}),
      ...(i.explica != null ? { explica: `${i.explica} ${frase}` } : {}), ...(i.detalhe != null ? { detalhe: `${i.detalhe} ${frase}` } : {}) })
  }
  return out
}

module.exports = { foraDaCurva, marcarCalendario, MINIMO, VEZES }
