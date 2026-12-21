/*
 * Pente-fino, parte dos GASTOS (dono 21/12: "não só contratos, também os gastos desnecessários: olhar nas despesas o
 * que se está gastando sem necessidade").
 *
 * Despesa por tipo (elemento de despesa: diárias, passagens, consultoria, premiações, despesas de anos anteriores...)
 * do balanço anual que o próprio cliente manda ao Tesouro (Siconfi, DCA Anexo I-D, valores liquidados, sem chave),
 * comparada por habitante com os pares:
 *  - Governo: os 27 estados;
 *  - capital: as 27 capitais;
 *  - outra cidade: até 40 cidades do mesmo estado com população parecida (metade ao dobro).
 * Também compara com o ano anterior. Só totais públicos, nenhum nome.
 * Um tipo de gasto vira alerta quando está entre os 3 maiores do grupo por habitante, ou passa do dobro do comum
 * (mediana), ou cresce mais de 50% de um ano para o outro, sempre acima de um valor mínimo para não pegar troco.
 */
const SICONFI = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca'
const IBGE = 'https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-1/variaveis/9324'
const UFS = ['11', '12', '13', '14', '15', '16', '17', '21', '22', '23', '24', '25', '26', '27', '28', '29', '31', '32', '33', '35', '41', '42', '43', '50', '51', '52', '53']
const CAPITAIS = ['1100205', '1200401', '1302603', '1400100', '1501402', '1600303', '1721000', '2111300', '2211001', '2304400', '2408102', '2507507', '2611606', '2704302', '2800308', '2927408', '3106200', '3205309', '3304557', '3550308', '4106902', '4205407', '4314902', '5002704', '5103403', '5208707', '5300108']
// Tipos de gasto que mais pedem explicação (os outros aparecem na lista, mas sem destaque se estiverem normais)
const SENSIVEIS = {
  14: 'Diárias de servidores', 15: 'Diárias de militares', 33: 'Passagens e locomoção', 35: 'Consultorias', 36: 'Serviços de pessoas físicas',
  31: 'Premiações (culturais, artísticas, esportivas)', 32: 'Material para distribuição gratuita', 39: 'Serviços de empresas', 37: 'Locação de mão de obra',
  92: 'Despesas de anos anteriores', 93: 'Indenizações e restituições', 99: 'Despesa sem classificação', 61: 'Compra de imóveis', 30: 'Material de consumo',
  52: 'Equipamentos e material permanente', 41: 'Contribuições', 43: 'Subvenções sociais', 47: 'Obrigações tributárias', 16: 'Outras despesas variáveis de pessoal',
}
const EXPLICA = {
  92: 'Conta de um ano paga no ano seguinte. Valor alto indica despesa feita sem dinheiro reservado (falta de planejamento).',
  99: 'Despesa lançada sem dizer o tipo. Dificulta o controle: precisa ser classificada.',
  36: 'Pagamentos a pessoas físicas sem vínculo (prestadores, palestrantes, artistas). Conferir se não é contratação sem concurso.',
  31: 'Prêmios e cachês culturais, artísticos e esportivos.',
  33: 'Passagens aéreas e terrestres e deslocamentos.',
  14: 'Diárias pagas a servidores em viagem.',
  35: 'Consultorias contratadas.',
  32: 'Brindes, kits e material dado de graça.',
  61: 'Compra de imóveis.',
}
const MINIMO = { estado: 5e6, municipio: 1e6 }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function json(url, buscar, tentativas = 3) {
  let erro
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(90000) })
      if (r.status === 429) { await sleep(5000 * (i + 1)); continue }
      if (!r.ok) throw new Error(`respondeu ${r.status}`)
      return await r.json()
    } catch (x) { erro = x; await sleep(1500 * (i + 1)) }
  }
  throw erro
}

/** DCA Anexo I-D de um ente e ano → { elemento: { nome, valor } } (liquidado, somando as modalidades). */
function lerDca(items) {
  const out = {}
  for (const i of items || []) {
    if (i.coluna !== 'Despesas Liquidadas') continue
    const m = String(i.cod_conta || '').match(/^DO\d\.\d\.\d\d\.(\d\d)\.00\.00$/)
    if (!m || m[1] === '00') continue
    const e = Number(m[1])
    const o = (out[e] ||= { nome: String(i.conta || '').replace(/^[\d.]+\s*-\s*/, '').trim(), valor: 0 })
    o.valor += Number(i.valor) || 0
  }
  return out
}
async function dcaDe(id, ano, buscar) {
  const j = await json(`${SICONFI}?an_exercicio=${ano}&no_anexo=${encodeURIComponent('DCA-Anexo I-D')}&id_ente=${id}`, buscar)
  return lerDca(j && j.items)
}

/** População mais nova do IBGE de uma lista de lugares ('N3[all]', 'N6[N3[27]]' ou códigos). */
async function populacoes(localidades, buscar) {
  const j = await json(`${IBGE}?localidades=${encodeURIComponent(localidades)}`, buscar)
  const out = {}
  for (const s of (j && j[0] && j[0].resultados && j[0].resultados[0] && j[0].resultados[0].series) || []) {
    const v = Object.values(s.serie || {})[0]
    out[String(s.localidade.id)] = Number(v) || 0
  }
  return out
}

/** Pares do cliente (e a população de todos). */
async function pares(lugar, buscar) {
  if (lugar.tipo === 'estado') return { grupo: 'os 27 estados', pop: await populacoes('N3[all]', buscar), ids: UFS }
  const cod = String(lugar.codigo)
  if (CAPITAIS.includes(cod)) return { grupo: 'as 27 capitais', pop: await populacoes(`N6[${CAPITAIS.join(',')}]`, buscar), ids: CAPITAIS }
  const pop = await populacoes(`N6[N3[${cod.slice(0, 2)}]]`, buscar)
  const meu = pop[cod] || 0
  const ids = Object.keys(pop).filter((k) => k !== cod && pop[k] >= meu / 2 && pop[k] <= meu * 2).sort((a, b) => Math.abs(pop[a] - meu) - Math.abs(pop[b] - meu)).slice(0, 40)
  return { grupo: `${ids.length} cidades do estado com população parecida`, pop, ids: [cod, ...ids] }
}

const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0 }

/** Compara os tipos de gasto do cliente com os pares e com o ano anterior. Função pura. */
function compararGastos(meu, anterior, dosPares, pop, meuId, tipo) {
  const minimo = MINIMO[tipo] || MINIMO.municipio
  const itens = []
  for (const [e, o] of Object.entries(meu)) {
    const el = Number(e)
    const porHab = pop[meuId] ? o.valor / pop[meuId] : 0
    const lista = Object.entries(dosPares).filter(([id, d]) => pop[id] && d && Object.keys(d).length).map(([id, d]) => ({ id, ph: ((d[el] && d[el].valor) || 0) / pop[id] }))
    const ordem = lista.sort((a, b) => b.ph - a.ph)
    const pos = ordem.findIndex((x) => x.id === meuId) + 1
    const med = mediana(ordem.map((x) => x.ph))
    const antes = anterior && anterior[el] ? anterior[el].valor : 0
    const variacao = antes > 0 ? o.valor / antes - 1 : null
    const sinais = []
    if (o.valor >= minimo) {
      if (pos && pos <= 3 && ordem.length >= 5) sinais.push(`${pos}º maior gasto por habitante entre ${ordem.length}`)
      else if (med > 0 && porHab > 2 * med) sinais.push(`${(porHab / med).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes o comum do grupo`)
      if (variacao != null && variacao > 0.5 && o.valor - antes >= minimo) sinais.push(`cresceu ${Math.round(variacao * 100)}% em 1 ano`)
      if ((el === 92 || el === 99) && variacao != null && variacao > 0.2) sinais.push('não devia crescer')
    }
    const sens = Boolean(SENSIVEIS[el])
    itens.push({
      elemento: el, nome: SENSIVEIS[el] || o.nome, nome_oficial: o.nome, valor: o.valor, por_habitante: porHab, mediana: med, posicao: pos || null, de: ordem.length,
      variacao, sinais, nivel: sinais.length >= 2 || (sinais.length && [92, 99, 36, 31].includes(el)) ? 'grave' : sinais.length ? 'atencao' : 'ok',
      explica: EXPLICA[el] || null, sensivel: sens,
    })
  }
  return itens.filter((i) => i.sinais.length || i.sensivel).sort((a, b) => (b.sinais.length - a.sinais.length) || (b.valor - a.valor))
}

/** Coleta a parte dos gastos: ano fechado mais novo que o cliente já mandou e o anterior. */
async function coletarGastos(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const meuId = lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  let ano = hoje.getUTCFullYear() - 1
  let meu = await dcaDe(meuId, ano, buscar)
  if (!Object.keys(meu).length) { ano--; meu = await dcaDe(meuId, ano, buscar) }
  if (!Object.keys(meu).length) throw new Error('o balanço anual (DCA) do cliente não está no Siconfi')
  const anterior = await dcaDe(meuId, ano - 1, buscar).catch(() => ({}))
  const p = await pares(lugar, buscar)
  const dosPares = {}
  for (const id of p.ids) {
    if (id === meuId) { dosPares[id] = meu; continue }
    dosPares[id] = await dcaDe(id, ano, buscar).catch(() => null)
    await sleep(300)
  }
  const itens = compararGastos(meu, anterior, dosPares, p.pop, meuId, lugar.tipo)
  const total = Object.values(meu).reduce((t, o) => t + o.valor, 0)
  return {
    ano, grupo: p.grupo, comparados: Object.values(dosPares).filter((d) => d && Object.keys(d).length).length, total,
    itens, alertas: itens.filter((i) => i.sinais.length).length,
    fonte: `Tesouro Nacional, Siconfi (balanço anual DCA Anexo I-D de ${ano}, valores liquidados) e IBGE (população)`,
  }
}

/* Itens comprados que chamam atenção (descrição do item no PNCP). Lista fechada e conferida: festa, propaganda,
 * brinde e luxo. Material de saúde, uniforme e sinalização ficam de fora. */
const ITEM_ATENCAO = /buffet|coffee ?break|coquetel|bebida alcool|cerveja|vinho|whisk|espumante|champanhe|arranjos? (de )?flor|flores naturais|decorac[a-z]* (de )?(natal|natalin|festiv|junin)|ornamentac|trofeu|medalha|brinde|lembranc|fogos de artificio|pirotec|camisa polo institucional|camisetas? personalizad|bones? personalizad|canecas? personalizad|agendas? personalizad|chaveiro|outdoor|busdoor|adesivos? (grande|em vinil|propaganda)|banner|kit festa|carro de som|montagem de palco|\bpalco\b|camarim|trio eletrico|som e luz/
const ITEM_NAO = /medic|hospital|cirurg|curativ|eletrodo|atadura|seringa|estomia|uniforme|fardament|\bepi\b|sinaliz/
const PROPAGANDA = /camisa polo institucional|camisetas? personalizad|bones? personalizad|outdoor|busdoor|adesivo|banner|carro de som|brinde/
function itemChamaAtencao(desc) {
  const d = String(desc || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  if (!ITEM_ATENCAO.test(d) || ITEM_NAO.test(d)) return null
  return PROPAGANDA.test(d) ? 'propaganda' : 'festa'
}

module.exports = { coletarGastos, compararGastos, lerDca, itemChamaAtencao, SENSIVEIS, CAPITAIS }
