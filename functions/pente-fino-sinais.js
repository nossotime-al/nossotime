/*
 * Sinais de coisa errada nos pagamentos (dono 23/12: "ser bem cri-cri", "na filtragem você vê que tem coisa errada"; valor alto
 * sozinho não basta). Cada sinal foi aprovado por ele e soma por EMPRESA, em todos os órgãos juntos:
 *  - fora do ritmo: recebeu num mês mais que o dobro do normal dela JÁ SOMADO o que deixou de receber nos meses logo antes
 *    (dono: "às vezes ela não recebe um mês, acumula para o segundo, acumula para o terceiro"), com R$ 1 milhão ou mais de sobra;
 *  - mesmo valor pago mais de uma vez no mesmo dia pelo mesmo órgão (ordens de pagamento diferentes, R$ 50 mil ou mais);
 *  - correria de fim de ano: metade ou mais do que recebeu de junho a 15 de janeiro saiu de 22/12 a 15/01 (R$ 1 milhão ou mais); vale o
 *    dezembro mais novo e diz se já tinha acontecido antes (dono 27/12, "Fazer os dois");
 *  - uma empresa domina o órgão: leva metade ou mais do que ele paga a empresas (órgão com R$ 5 milhões ou mais).
 * Folha, INSS, previdência, bancos e outros órgãos NÃO saem (dono 23/12: "se isso importa, não tem que tirar não"): vão para o
 * bloco de órgãos, separados das empresas. Um caso é grave com 2 sinais de tipos diferentes ou com 1 gritante.
 */
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const nomeMes = (m) => `${MESES[Number(m.slice(5, 7)) - 1]}/${m.slice(0, 4)}`
const reais = (v) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const vezesBr = (x) => x.toLocaleString('pt-BR', { maximumFractionDigits: 1 })
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0 }

const VEZES_RITMO = 2
const SOBRA_MINIMA = 1e6
const MIN_REPETIDO = 50e3
const FATIA = 0.5
const MIN_ORGAO = 5e6
/** Gritante: um sinal só já basta para ser grave (10 vezes o esperado e R$ 5 milhões a mais). */
const GRITANTE = { vezes: 10, sobra: 5e6 }

/** Folha, imposto, banco, conta de consumo e outro órgão público: não é empresa contratada, vai para o bloco de órgãos. */
const ORGAO_OU_FOLHA = /\bfolha\b|estagiar|servidor|pensioni|\binativos\b|aposentad|consignac|\binss\b|seguro social|previdenciari|fundo financeiro|fgts|receita federal|imposto|tribunal|precatori|credores diversos|\bbanco\b|caixa econ|fomento|equatorial|energia s|\bbrk\b|\bcasal\b|correios|\bfnde\b|fundo (nacional|municipal|estadual)|municipio de|prefeitura|secretaria|camara municipal|ministerio|sindicato|devoluc|restituic|cartao|diarias|pasep|editais/
/** A Câmara e o Tribunal aparecem no portal, mas não são da Prefeitura nem do Governo: empresa paga por eles não entra. */
const UG_DE_FORA = /camara municipal|assembleia|tribunal|ministerio publico|defensoria/

/**
 * Meses fora do ritmo de uma série (valores na ordem dos meses). "falta" é a soma do que ficou abaixo do normal nos meses
 * seguidos logo antes: o atraso que foi pago junto não vira alerta.
 */
function foraDoRitmo(valores, desde = 0) {
  const pagos = valores.filter((v) => v > 0)
  if (pagos.length < 4) return []
  const primeiro = valores.findIndex((v) => v > 0)
  const out = []
  for (let i = Math.max(desde, primeiro); i < valores.length; i++) {
    const pago = valores[i]
    if (!(pago > 0)) continue
    const outros = [...pagos]; outros.splice(outros.indexOf(pago), 1)
    const normal = mediana(outros)
    let falta = 0
    for (let j = i - 1; j >= primeiro; j--) { const d = normal - valores[j]; if (d <= 0) break; falta += d }
    const esperado = normal + falta
    const sobra = pago - esperado
    if (normal > 0 && pago > VEZES_RITMO * esperado && sobra >= SOBRA_MINIMA) out.push({ i, pago, normal, falta, esperado, sobra, vezes: pago / esperado })
  }
  return out.sort((a, b) => b.sobra - a.sobra)
}

/** Mês a mês para o gráfico, do primeiro pagamento ao último mês fechado; mês sem pagamento aparece como zero (é o atraso). */
function mesAMes(valores, fechados) {
  const ini = fechados.findIndex((m) => valores[m])
  return ini < 0 ? {} : Object.fromEntries(fechados.slice(ini).map((m) => [m, Math.round(valores[m] || 0)]))
}

/**
 * Grave só com base nos 13 sinais (dono 23/12: "quando o cara vê um processo que está lá grave, ele é realmente grave"): 1 sinal muito
 * forte (já vem grave: dobro do contrato, 10 vezes o normal, CNPJ fechado, compra picada forte) ou 2 sinais de tipos diferentes, um
 * deles mostrando dinheiro que saiu errado. Os de APOIO (mesmo dono, domina o órgão, fim de ano, empresa nova ou pequena) somam,
 * mas dois deles sozinhos ficam "de olho".
 */
const APOIO = new Set(['dono', 'domina', 'fim_de_ano', 'empresa'])
function marcarGrave(flags) {
  const tipos = new Set(flags.map((f) => f.tipo).filter(Boolean))
  if (tipos.size >= 2 && [...tipos].some((t) => !APOIO.has(t)) && !flags.some((f) => f.nivel === 'grave')) flags.find((f) => f.tipo && !APOIO.has(f.tipo)).nivel = 'grave'
  return flags
}

/**
 * Caso gritante, que vai para Gastos absurdos (dono 23/12, no cartão: "Só os mais gritantes"): recebeu o dobro do contrato ou
 * mais, recebeu num mês 10 vezes o normal com R$ 5 milhões ou mais de sobra, ou junta 3 tipos de sinal diferentes.
 * @returns {'dobro' | 'ritmo' | 'sinais' | null}
 */
function motivoAbsurdo(flags) {
  const l = flags || []
  if (l.some((f) => f.dobro)) return 'dobro'
  if (l.some((f) => f.gritante)) return 'ritmo'
  const tipos = new Set(l.map((f) => f.tipo).filter(Boolean))
  return tipos.size >= 3 && [...tipos].some((t) => !APOIO.has(t)) ? 'sinais' : null
}

/**
 * @param {Record<string, {linhas: {credor: string, ug: string, valor: number, rep?: [string, number, number][], fim10?: number}[]}>} pagos meses desde dez/2025
 * @param {{ antes?: object, agora?: number, chaveCredor: (t: string) => string }} op antes: os meses anteriores, só para conhecer o normal e os atrasos
 * @returns {{ empresas: Map<string, object>, orgaos: object[] }}
 */
function sinaisDosPagamentos(pagos, { antes = {}, agora = Date.now(), chaveCredor }) {
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7)
  const doPeriodo = Object.keys(pagos || {}).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort()
  const primeiro = doPeriodo[0] || '9999-99'
  const tudo = { ...Object.fromEntries(Object.entries(antes || {}).filter(([m]) => /^\d{4}-\d{2}$/.test(m) && m < primeiro)), ...(pagos || {}) }
  const meses = Object.keys(tudo).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort()
  const fechados = meses.filter((m) => m < atual)
  const desde = Math.max(0, fechados.findIndex((m) => m >= primeiro))
  const credores = new Map(), porUg = new Map()
  for (const m of meses) for (const l of (tudo[m] && tudo[m].linhas) || []) {
    const v = Number(l.valor) || 0
    const k = chaveCredor(l.credor) || sem(l.credor)
    if (!v || !l.ug || !k) continue
    const orgao = ORGAO_OU_FOLHA.test(sem(l.credor))
    if (!orgao && UG_DE_FORA.test(sem(l.ug))) continue
    const chave = `${orgao ? 'o' : 'e'}|${k}`
    const x = credores.get(chave) || { k, credor: l.credor, orgao, total: 0, meses: {}, ugs: new Map(), rep: [], fim: {}, jan: {} }
    x.meses[m] = (x.meses[m] || 0) + v
    if (l.fim10) x.fim[m] = (x.fim[m] || 0) + l.fim10
    if (l.jan15) x.jan[m] = (x.jan[m] || 0) + l.jan15
    if (m >= primeiro) {
      x.total += v
      x.ugs.set(l.ug, (x.ugs.get(l.ug) || 0) + v)
      for (const [dia, valor, n] of l.rep || []) x.rep.push({ ug: l.ug, dia, valor, n, mes: m })
      if (!orgao) { const u = porUg.get(l.ug) || { total: 0, credores: new Map() }; u.total += v; u.credores.set(k, (u.credores.get(k) || 0) + v); porUg.set(l.ug, u) }
    }
    credores.set(chave, x)
  }
  const dominio = new Map()
  for (const [ug, u] of porUg) {
    if (u.total < MIN_ORGAO) continue
    const [k, v] = [...u.credores.entries()].sort((a, b) => b[1] - a[1])[0]
    if (v >= FATIA * u.total) dominio.set(k, [...(dominio.get(k) || []), { ug, valor: v, total: u.total, fatia: v / u.total }])
  }
  const empresas = new Map(), orgaos = []
  for (const x of credores.values()) {
    if (!x.ugs.size) continue
    const ug = [...x.ugs.entries()].sort((a, b) => b[1] - a[1])[0][0]
    const flags = []
    const casos = []
    const [r] = foraDoRitmo(fechados.map((m) => x.meses[m] || 0), desde)
    if (r) {
      const mes = fechados[r.i]
      const gritante = r.vezes >= GRITANTE.vezes && r.sobra >= GRITANTE.sobra
      flags.push({ tipo: 'ritmo', ...(gritante ? { gritante: true } : {}), peso: gritante ? 35 : 25, nivel: gritante ? 'grave' : 'atencao', nome: 'Pagamento fora do ritmo', texto: `Recebeu ${reais(r.pago)} em ${nomeMes(mes)}. O normal é ${reais(r.normal)} por mês${r.falta > 0 ? ` e havia ${reais(r.falta)} atrasados dos meses anteriores` : ' e não havia atraso acumulado'}: sobram ${reais(r.sobra)} sem explicação. Pedir as notas e o que foi entregue nesse mês.` })
      casos.push({ regra: 'empresa', mes, valor: r.pago, media: r.normal, vezes: r.pago / r.normal, a_mais: r.sobra })
    }
    if (!x.orgao) {
      if (x.rep.length) {
        const extra = x.rep.reduce((t, p) => t + p.valor * (p.n - 1), 0)
        const m = [...x.rep].sort((a, b) => b.valor * (b.n - 1) - a.valor * (a.n - 1))[0]
        flags.push({ tipo: 'repetido', peso: 25, nivel: 'atencao', nome: 'Mesmo valor pago mais de uma vez no dia', texto: `${m.ug} pagou ${m.n} vezes ${reais(m.valor)} no dia ${m.dia.split('-').reverse().join('/')}${x.rep.length > 1 ? ` (e mais ${x.rep.length - 1} ${x.rep.length === 2 ? 'dia igual' : 'dias iguais'} no período)` : ''}. Pode ser parcela ou serviço diferente: conferir as notas para não ter pagamento em dobro.` })
        casos.push({ regra: 'repetido', mes: m.mes, valor: m.valor * m.n, media: m.valor, vezes: m.n, a_mais: extra })
      }
      // dono 27/12 ("Fazer os dois"): a corrida vai de 22 de dezembro a 15 de janeiro (o gasto de dezembro pago em janeiro conta) e
      // vale o dezembro mais novo; se o de antes também correu, o texto diz que se repetiu
      const corridas = []
      for (const dez of meses.filter((m) => m.endsWith('-12') && m <= atual)) {
        const jan = `${Number(dez.slice(0, 4)) + 1}-01`
        const emJan = x.jan[jan] || 0, valor = (x.fim[dez] || 0) + emJan
        if (!valor) continue
        const janela = meses.filter((m) => m >= `${dez.slice(0, 4)}-06` && m <= dez).reduce((t, m) => t + (x.meses[m] || 0), 0) + emJan
        if (valor < SOBRA_MINIMA || valor < FATIA * janela) continue
        corridas.push({ dez, valor, janela, emJan })
      }
      const c = corridas[corridas.length - 1]
      if (c) {
        const ano = c.dez.slice(0, 4), antes = corridas.slice(0, -1).map((o) => `dezembro de ${o.dez.slice(0, 4)}`)
        flags.push({ tipo: 'fim_de_ano', peso: 20, nivel: 'atencao', nome: 'Correria de fim de ano', ...(antes.length ? { repetiu: antes } : {}), texto: `${reais(c.valor)} dos ${reais(c.janela)} recebidos de junho de ${ano} a 15 de janeiro de ${Number(ano) + 1} saíram entre 22 de dezembro e 15 de janeiro${c.emJan ? ` (${reais(c.emJan)} já em janeiro: gasto do fim do ano pago depois)` : ''}.${antes.length ? ` A mesma corrida já tinha acontecido em ${antes.join(' e ')}.` : ''} Conferir se o que foi pago já estava entregue.` })
        casos.push({ regra: 'fim_de_ano', mes: c.dez, valor: c.valor, media: 0, vezes: c.valor / c.janela, a_mais: c.valor })
      }
      for (const p of (dominio.get(x.k) || []).slice(0, 1)) {
        flags.push({ tipo: 'domina', peso: 15, nivel: 'atencao', nome: 'Uma empresa domina o órgão', texto: `Leva ${Math.round(p.fatia * 100)}% de tudo o que ${p.ug} paga a empresas (${reais(p.valor)} de ${reais(p.total)}). Conferir se houve disputa.` })
        casos.push({ regra: 'domina', mes: '', valor: p.valor, media: 0, vezes: p.fatia, a_mais: 0, ug: p.ug })
      }
    }
    if (!flags.length) continue
    marcarGrave(flags)
    const principal = casos[0]
    const caso = { k: x.k, credor: x.credor, orgao: principal.ug || ug, flags, ...principal, meses: mesAMes(x.meses, fechados) }
    delete caso.ug
    if (x.orgao) orgaos.push(caso); else empresas.set(x.k, caso)
  }
  return { empresas, orgaos }
}

module.exports = { sinaisDosPagamentos, foraDoRitmo, mesAMes, marcarGrave, motivoAbsurdo, ORGAO_OU_FOLHA, UG_DE_FORA, VEZES_RITMO, SOBRA_MINIMA, MIN_REPETIDO, FATIA, MIN_ORGAO, GRITANTE, reais, nomeMes, vezesBr, sem }
