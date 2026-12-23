/*
 * "Bom ou ruim?" (dono 23/12): o mesmo número nos outros estados (Governo) ou nas outras capitais (Prefeitura de capital).
 * Só entra número que a fonte traz igual para todos: mesma conta, mesmo período, mesma rede. Cidade que não é capital não tem
 * com quem comparar aqui: fica sem a linha, em vez de uma comparação torta.
 *
 * Grava em indicadores/comparacao: { grupo: 'estados'|'capitais', numeros: { quadro: { numero: { ref, v: { c+codigo: valor } } } } }
 * Quem escreve a frase é functions/leitura.js, com posicao().
 */
const { NOMES_UF } = require('./inep')

const CAPITAIS = { 1100205: 'Porto Velho', 1200401: 'Rio Branco', 1302603: 'Manaus', 1400100: 'Boa Vista', 1501402: 'Belém', 1600303: 'Macapá', 1721000: 'Palmas', 2111300: 'São Luís', 2211001: 'Teresina',
  2304400: 'Fortaleza', 2408102: 'Natal', 2507507: 'João Pessoa', 2611606: 'Recife', 2704302: 'Maceió', 2800308: 'Aracaju', 2927408: 'Salvador', 3106200: 'Belo Horizonte', 3205309: 'Vitória', 3304557: 'Rio de Janeiro',
  3550308: 'São Paulo', 4106902: 'Curitiba', 4205407: 'Florianópolis', 4314902: 'Porto Alegre', 5002704: 'Campo Grande', 5103403: 'Cuiabá', 5208707: 'Goiânia', 5300108: 'Brasília' }
const REGIOES = { 1: 'Norte', 2: 'Nordeste', 3: 'Sudeste', 4: 'Sul', 5: 'Centro-Oeste' }
const ehNum = (v) => typeof v === 'number' && Number.isFinite(v)
const grupoDe = (lugar) => (lugar.tipo === 'estado' ? 'estados' : CAPITAIS[lugar.codigo] ? 'capitais' : null)
const nomeDe = (cod) => CAPITAIS[cod] || NOMES_UF[cod] || ''

/** Faz n de cada vez; o que falhar fica de fora (o lugar não entra na conta). */
async function emFila(itens, n, faz) {
  const fila = [...itens], fora = []
  await Promise.all(Array.from({ length: n }, async () => { while (fila.length) { const x = fila.shift(); try { await faz(x) } catch (e) { fora.push(`${x}: ${e.message}`) } } }))
  return fora
}
async function pegarAps(caminho) {
  const r = await fetch(require('./raiox').APS_URL + caminho, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)', Accept: 'application/json' } })
  if (!r.ok) throw new Error(`APS respondeu ${r.status}`)
  return r.json()
}
/** Cobertura da atenção primária e dos agentes: a mesma conta de raiox.js, em todos os lugares do grupo, no mesmo mês. */
async function daAps(cods, comp) {
  const { coberturaAps, coberturaAcs } = require('./raiox')
  const mes = comp.replace('-', ''), out = { cobertura: {}, acs_cobertura: {} }
  const fora = await emFila(cods, 6, async (cod) => {
    const onde = cod.length === 7 ? `unidadeGeografica=MUNICIPIO&coUf=${cod.slice(0, 2)}&coMunicipio=${cod.slice(0, 6)}` : `unidadeGeografica=MUNICIPIO&coUf=${cod}`
    const q = `${onde}&nuCompInicio=${mes}&nuCompFim=${mes}`
    const [a, b] = await Promise.all([pegarAps(`/cobertura/aps?${q}`), pegarAps(`/cobertura/acs?${q}`).catch(() => null)])
    const v = coberturaAps(a), c = coberturaAcs(b)
    if (ehNum(v)) out.cobertura[cod] = v
    if (ehNum(c)) out.acs_cobertura[cod] = c
  })
  return { numeros: Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ref: comp, v }])), fora }
}
/** Rendimento, distorção e IDEB da rede municipal nas capitais; formação dos professores também nos estados. */
async function doInep(cods, grupo) {
  const { indicador, linhasDe, ideb, rendimento, distorcao, daRede, notaIdeb, indicadorTurma, linhaTurma, etapasDaLinha } = require('./inep')
  const out = {}, fora = []
  const por = (id, ref, cod, v) => { if (ehNum(v)) (out[id] ||= { ref: String(ref), v: {} }).v[cod] = v }
  if (grupo === 'capitais') {
    const nossas = linhasDe(cods)
    for (const [tipo, le] of [['rend', rendimento], ['tdi', distorcao]]) {
      try {
        const d = await indicador(tipo, 'municipios', null, nossas)
        for (const cod of cods) { const x = d && le(daRede(d.linhas, cod, 'municipal')[0]); if (!x) continue
          if (tipo === 'rend') { por('aprovacao', d.ano, cod, x.aprovacao); por('reprovacao', d.ano, cod, x.reprovacao); por('abandono', d.ano, cod, x.abandono) } else por('distorcao', d.ano, cod, x.fundamental) }
      } catch (e) { fora.push(`${tipo}: ${e.message}`) }
    }
    try {
      for (const [etapa, d] of Object.entries(await ideb('municipios', null, nossas))) if (etapa !== 'medio') for (const cod of cods) por(`ideb_${etapa}`, d.ano, cod, daRede(d.linhas, cod, 'municipal').map((o) => notaIdeb(o, d.ano)).find((x) => x != null))
    } catch (e) { fora.push(`ideb: ${e.message}`) }
  }
  try {
    const d = await indicadorTurma('AFD', grupo === 'estados', grupo === 'capitais' ? linhasDe(cods) : undefined)
    for (const cod of cods) { const x = etapasDaLinha(linhaTurma(d, { tipo: grupo === 'estados' ? 'estado' : 'municipio', codigo: cod }, grupo === 'estados' ? 'Estadual' : 'Municipal'), 'AFD'); if (x) { por('formacao_iniciais', d.ano, cod, x.iniciais); por('formacao_finais', d.ano, cod, x.finais) } }
  } catch (e) { fora.push(`formação: ${e.message}`) }
  return { numeros: out, fora }
}
async function coletarComparacao(lugar, { ler }) {
  const grupo = grupoDe(lugar)
  if (!grupo) return { valor: null, sem_grupo: true, fonte: 'Ministério da Saúde e INEP', aviso: 'A comparação é entre estados ou entre capitais.' }
  const cods = Object.keys(grupo === 'estados' ? NOMES_UF : CAPITAIS)
  const [aps, antes] = await Promise.all([ler('rx_aps'), ler('comparacao')])
  const [a, i] = await Promise.all([aps && aps.competencia ? daAps(cods, aps.competencia) : { numeros: {}, fora: ['APS ainda sem dado'] }, doInep(cods, grupo)])
  const numeros = Object.fromEntries(Object.entries({ datasus_rx_aps: a.numeros, educacao: i.numeros }).map(([q, ns]) => [q, Object.fromEntries(Object.entries(ns).filter(([, n]) => Object.keys(n.v).length >= MINIMO).map(([k, n]) => [k, { ref: n.ref, v: Object.fromEntries(Object.entries(n.v).map(([c, x]) => ['c' + c, x])) }]))]).filter(([, ns]) => Object.keys(ns).length))
  // 23/12: o Ministério tirou do ar 4 meses da cobertura. O que faltou agora fica com a última comparação boa (que só aparece
  // se ainda for do mesmo mês do número) e a fonte tenta de novo no dia seguinte, sem esperar a semana.
  const faltou = []
  for (const [q, ks] of Object.entries(ESPERADOS[grupo])) for (const k of ks) {
    if (numeros[q] && numeros[q][k]) continue
    faltou.push(`${q}/${k}`)
    const velho = antes && antes.grupo === grupo && antes.numeros && antes.numeros[q] && antes.numeros[q][k]
    if (velho) (numeros[q] = numeros[q] || {})[k] = velho
  }
  const quantos = Object.values(numeros).reduce((t, ns) => t + Object.keys(ns).length, 0)
  if (!quantos) throw new Error(`Comparação sem dado: ${[...a.fora, ...i.fora].slice(0, 3).join(' | ')}`)
  return { valor: quantos, unidade: 'números comparados', grupo, numeros, fonte: 'Ministério da Saúde (APS) e INEP', ...(faltou.length ? { tentar_amanha: true, sem_dado: faltou } : {}), ...(a.fora.length + i.fora.length ? { faltou: [...a.fora, ...i.fora].slice(0, 10) } : {}) }
}

/** Com menos lugares que isso, dizer "último" ou "10º" enganaria. */
const MINIMO = 25
/** O que cada grupo compara quando todas as fontes respondem. */
const APS_COMPARADA = ['cobertura', 'acs_cobertura'], FORMACAO = ['formacao_iniciais', 'formacao_finais']
const ESPERADOS = {
  estados: { datasus_rx_aps: APS_COMPARADA, educacao: FORMACAO },
  capitais: { datasus_rx_aps: APS_COMPARADA, educacao: ['aprovacao', 'reprovacao', 'abandono', 'distorcao', 'ideb_iniciais', 'ideb_finais', ...FORMACAO] },
}
/**
 * A posição do número entre os outros. null quando não dá para dizer com certeza: faltou algum lugar da região, o valor da
 * lista não é o mesmo da tela, ou o período é outro.
 * c = { ref, v }, n = { valor, bom, ref } → { br, de, reg, de_reg, regiao, ultimo, lider, lider_v }
 */
function posicao(c, grupo, codigo, n) {
  if (!c || !c.v || !n || !n.bom) return null
  // a chave vai com "c" na frente: só com números, o banco transformaria a lista dos estados em outra coisa
  const v = Object.fromEntries(Object.entries(c.v).map(([k, x]) => [k.replace(/^c/, ''), x])), meu = v[codigo], todos = Object.entries(v).filter(([, x]) => ehNum(x))
  if (!ehNum(meu) || Math.abs(meu - n.valor) > 0.06 || todos.length < MINIMO) return null
  const cods = Object.keys(grupo === 'estados' ? NOMES_UF : CAPITAIS), r = String(codigo)[0]
  if (cods.some((k) => k[0] === r && !ehNum(v[k]))) return null
  const melhor = (a, b) => (n.bom === 'cai' ? a < b : a > b)
  const lugarEm = (l) => 1 + l.filter(([, x]) => melhor(x, meu)).length
  const reg = todos.filter(([k]) => k[0] === r)
  const piores = (l) => l.filter(([, x]) => melhor(meu, x)).length
  const [lk, lv] = [...reg].sort((a, b) => (melhor(a[1], b[1]) ? -1 : melhor(b[1], a[1]) ? 1 : 0))[0]
  return { br: lugarEm(todos), de: todos.length, reg: lugarEm(reg), de_reg: reg.length, regiao: REGIOES[r], ultimo: piores(reg) === 0 && lugarEm(reg) > 1, piores: piores(todos), ...(melhor(lv, meu) ? { lider: nomeDe(lk), lider_v: lv } : {}) }
}

module.exports = { coletarComparacao, posicao, grupoDe, CAPITAIS, REGIOES, MINIMO, daAps, doInep }
