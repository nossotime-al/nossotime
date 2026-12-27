/*
 * Gastos fora da curva pelo próprio portal da transparência (dono 22/12: "Coloque os gastos fora da curva com base no portal!").
 * Dono 23/12: só o que parece errado, não o que é só grande. Um cartão por empresa, com todos os sinais dela
 * (pente-fino-sinais.js: fora do ritmo já descontando o atraso, valor repetido no dia, correria de fim de ano, empresa que domina
 * o órgão). Folha, INSS, previdência e outros órgãos ficam num bloco separado (grupo 'orgao'), junto com o mês do próprio órgão
 * que saiu do ritmo. Piso de R$ 1 milhão. O tipo de gasto que disparou vem do robô de filtro (regra tipo_disparou).
 * marcarCalendario: caso que disparou em dezembro vira "corrida de fim de ano"; nos 3 meses antes da eleição do cliente, "perto
 * da eleição". Dono 23/12 ("só tem 3 e para bilhões do estado isso aí tá errado"): a empresa que também está na Mesa aparece aqui,
 * com o aviso; antes ela saía daqui e a aba esvaziava cada vez que a Mesa achava mais.
 * gastoPrevisto: 13º (folha em junho, novembro ou dezembro), precatório e abono do Fundef não são gasto errado; ficam num bloco à parte.
 */
const { idDe } = require('./pente-fino-filtro')
const { sinaisDosPagamentos, foraDoRitmo, mesAMes, motivoAbsurdo, sem, reais, nomeMes, GRITANTE, VEZES_RITMO, SOBRA_MINIMA } = require('./pente-fino-sinais')
const VEZES = VEZES_RITMO
const MAX_CURVA = 800
const MINIMO = { estado: SOBRA_MINIMA, municipio: SOBRA_MINIMA }
const EXPLICA = {
  empresa: 'Recebeu num mês muito mais que o normal, mesmo contando o que estava atrasado.',
  repetido: 'O mesmo valor saiu mais de uma vez no mesmo dia, para a mesma empresa e pelo mesmo órgão.',
  fim_de_ano: 'Metade ou mais do dinheiro do semestre saiu entre 22 de dezembro e 15 de janeiro.',
  domina: 'Uma empresa só leva metade ou mais do que o órgão paga a empresas.',
}

const PRECATORIO = /fundef|precatori|\babonos?\b|\brateio\b|sentencas? judicia/
const FOLHA = /\bfolha\b|vencimento|remunerac|salario|servidor|pensioni|\binativos\b|aposentad|\binss\b|seguro social|previdenc|fgts|patrona|encargos sociais|consignac|decimo terceiro|\b13[oº°]?\b|contratacao por tempo|estagiar/
const MES_DE_13 = /-(06|11|12)$/
/** Folha com o 13º dentro chega perto de 2 vezes o normal, e com férias passa um pouco. Acima de 3 vezes o 13º sozinho não explica. */
const VEZES_13 = 3
/**
 * Dinheiro que sai a mais por motivo conhecido (dono 23/12: "pode ser 13º, a gente tá em dezembro; tipo Fundef precatórios").
 * @returns {{ tipo: 'precatorio' | 'decimo', texto: string } | null}
 */
function gastoPrevisto({ nome = '', credor = '', titulo = '', mes = '', vezes = 0 }) {
  const t = sem(`${credor || titulo || nome}`)
  if (PRECATORIO.test(t)) return { tipo: 'precatorio', texto: 'Precatório ou abono do Fundef: o dinheiro sai de uma vez, por decisão ou lei. Conferir só a lista de quem recebeu.' }
  if (MES_DE_13.test(mes) && FOLHA.test(t) && vezes <= VEZES_13) return { tipo: 'decimo', texto: 'Folha em mês de 13º: o aumento cabe no 13º salário. Conferir só se passar disso.' }
  // dono 23/12: "pagamento da Secretaria de Educação, pode ser 13º": o portal põe a própria secretaria (ou "Estado de Alagoas") como quem recebeu quando paga a folha dela
  if (credor && MES_DE_13.test(mes) && /^(secretaria|sec|estado de|governo do estado|municipio de|prefeitura) /.test(t)) return { tipo: 'decimo', texto: 'O dinheiro saiu em nome do próprio governo, em mês de 13º: deve ser folha. Conferir a lista de quem recebeu.' }
  return null
}

/**
 * @param {Record<string, {linhas: {credor: string, ug: string, valor: number}[]}>} pagos pagamentos por mês (AAAA-MM)
 * @param {{fornecedor?: string, flags?: unknown[]}[]} itensMesa casos de pagamentos da Mesa (para nada se repetir)
 * @param {{tipo: string}} lugar
 * @param {{agora?: number, antes?: object, sinais?: object}} op sinais: o resultado de sinaisDosPagamentos, quando a rodada já fez
 */
function foraDaCurva(pagos, itensMesa, lugar, { agora = Date.now(), antes = {}, sinais = null } = {}) {
  const { chaveCredor } = require('./pente-fino-portal')
  const { empresas, orgaos } = sinais || sinaisDosPagamentos(pagos, { antes, agora, chaveCredor })
  const naMesa = new Set((itensMesa || []).filter((i) => (i.flags || []).length && i.fornecedor).map((i) => chaveCredor(i.fornecedor)))
  const itens = []
  const cartao = (c, grupo, absurdo, tambem) => itens.push({
    id: idDe(c.regra, c.orgao, c.credor, c.mes), regra: c.regra, grupo, nome: c.mes ? `${c.credor} em ${nomeMes(c.mes)}` : c.credor, orgao: c.orgao, credor: c.credor, mes: c.mes,
    valor: c.valor, media: c.media, vezes: c.vezes, a_mais: c.a_mais, meses: c.meses, n_sinais: c.flags.length,
    nivel: c.flags.some((f) => f.nivel === 'grave') ? 'grave' : 'atencao', sinais: c.flags.map((f) => `${f.nome}: ${f.texto}`), explica: EXPLICA[c.regra], ...(absurdo && !tambem ? { absurdo } : {}), ...(tambem ? { tambem: absurdo ? 'absurdos' : 'mesa' } : {}), // gritante: a tela mostra em Gastos absurdos, não aqui
  })
  for (const c of empresas.values()) cartao(c, 'empresa', motivoAbsurdo(c.flags), naMesa.has(c.k))
  for (const c of orgaos) cartao(c, 'orgao')
  // o mês inteiro do órgão fora do ritmo dele, com a mesma conta do atraso. A folha e os precatórios saem da conta: o 13º não é compra fora do normal
  const atual = new Date(agora - 3 * 3600e3).toISOString().slice(0, 7)
  const doPeriodo = Object.keys(pagos || {}).filter((m) => /^\d{4}-\d{2}$/.test(m)).sort()
  const tudo = { ...antes, ...(pagos || {}) }
  const fechados = Object.keys(tudo).filter((m) => /^\d{4}-\d{2}$/.test(m) && m < atual).sort()
  const porUg = new Map()
  for (const m of fechados) for (const l of (tudo[m] && tudo[m].linhas) || []) if (l.ug && Number(l.valor) && !FOLHA.test(sem(l.credor)) && !PRECATORIO.test(sem(l.credor))) { const u = porUg.get(l.ug) || {}; u[m] = (u[m] || 0) + Number(l.valor); porUg.set(l.ug, u) }
  for (const [ug, ms] of porUg) {
    const [r] = foraDoRitmo(fechados.map((m) => ms[m] || 0), Math.max(0, fechados.findIndex((m) => m >= doPeriodo[0])))
    if (!r) continue
    const m = fechados[r.i]
    itens.push({ id: idDe('mes', ug, m), regra: 'mes', grupo: 'orgao', nome: `${ug} em ${nomeMes(m)}`, orgao: ug, mes: m, valor: r.pago, media: r.normal, vezes: r.pago / r.normal, a_mais: r.sobra, meses: mesAMes(ms, fechados), n_sinais: 1,
      nivel: r.vezes >= GRITANTE.vezes && r.sobra >= GRITANTE.sobra ? 'grave' : 'atencao', sinais: [`O normal do órgão é ${reais(r.normal)} por mês${r.falta > 0 ? `, com ${reais(r.falta)} atrasados` : ''}`], explica: 'Mês fora do ritmo do próprio órgão, sem contar folha e precatório e já contando o atraso. Pedir o que foi pago a mais nesse mês e por quê.' })
  }
  itens.sort((a, b) => b.a_mais - a.a_mais) // o maior dinheiro primeiro
  const lista = itens.slice(0, MAX_CURVA).map((i) => ({ ...i, valor: Math.round(i.valor), media: Math.round(i.media), a_mais: Math.round(i.a_mais), vezes: Math.round(i.vezes * 100) / 100 }))
  return { itens: lista, total: itens.length, meses: doPeriodo.length, minimo: MINIMO[lugar && lugar.tipo] || MINIMO.municipio, de: doPeriodo[0] || null, ate: doPeriodo[doPeriodo.length - 1] || null, fonte: 'Portal da transparência (pagamentos mês a mês por empresa e órgão)' }
}

/**
 * Cruzamento do calendário (dono 22/12): o caso que disparou em dezembro vira "corrida de fim de ano"; o que disparou nos 3 meses
 * antes da eleição do cliente vira "perto da eleição" (pertoDaEleicao(mes) vem da rodada). A data sozinha não deixa grave (dono 23/12). O código do caso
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
    const previsto = ['empresa', 'tipo_disparou'].includes(i.regra) ? gastoPrevisto(i) : null
    if (previsto) { out.push({ ...i, nivel: 'atencao', previsto: previsto.tipo, ...(i.explica != null ? { explica: previsto.texto } : {}), ...(i.detalhe != null ? { detalhe: `${i.detalhe} ${previsto.texto}` } : {}) }); continue }
    const regra = /^\d{4}-12$/.test(mes) ? 'fim_de_ano' : mes && pertoDaEleicao(mes) ? 'eleicao' : null
    if (!regra || !['mes', 'empresa', 'tipo_disparou'].includes(i.regra)) { out.push(i); continue }
    const frase = regra === 'fim_de_ano' ? 'Disparou em dezembro, na corrida de fim de ano. Conferir se o que foi pago foi entregue e se era preciso.' : 'Disparou nos 3 meses antes da eleição. Conferir se o gasto era preciso e se não virou propaganda.'
    out.push({ ...i, regra, criterio: i.regra, nivel: i.nivel || 'atencao', ...(Array.isArray(i.sinais) ? { sinais: [...i.sinais, regra === 'fim_de_ano' ? 'em dezembro (corrida de fim de ano)' : 'nos 3 meses antes da eleição'] } : {}),
      ...(i.explica != null ? { explica: `${i.explica} ${frase}` } : {}), ...(i.detalhe != null ? { detalhe: `${i.detalhe} ${frase}` } : {}) })
  }
  return out
}

module.exports = { gastoPrevisto, foraDaCurva, marcarCalendario, MINIMO, VEZES }
