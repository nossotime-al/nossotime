/*
 * Mapa da gestão, Segurança (20/12): guarda municipal e estrutura de segurança da cidade, da MUNIC do IBGE (Perfil dos
 * Municípios, pesquisa 1 da API servicodados.ibge.gov.br/api/v1/pesquisas). A parte de Segurança Pública não sai todo ano:
 * o robô pega a edição mais nova que tem o bloco "Guarda municipal" e acha cada pergunta pelo NOME (o número muda por edição).
 * Prefeitura: a cidade. Governo: todas as cidades do estado (quantas têm guarda, efetivo somado, plano e conselho).
 */
const API = 'https://servicodados.ibge.gov.br/api/v1/pesquisas/1'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
// A API devolve "Năo" (acento trocado na origem): conserta antes de usar
const conserta = (v) => String(v ?? '').replace(/ă/g, 'ã').replace(/Ă/g, 'Ã').trim()
const sim = (v) => sem(conserta(v)) === 'sim'
const num = (v) => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }

/* O que mostrar, pelo nome da pergunta (começo do texto, sem acento). pai = nome do grupo onde ela fica. */
const PERGUNTAS = {
  orgao: ['caracterizacao do orgao de seguranca publica'],
  conselho: ['conselho municipal de seguranca publica - existencia'],
  conselho_situacao: ['o conselho esta'],
  conselho_comunitario: ['conselho comunitario de seguranca publica - existencia'],
  fundo: ['fundo municipal de seguranca publica - existencia'],
  plano: ['plano municipal de seguranca publica - existencia'],
  guarda: ['guarda municipal - existencia'],
  ano_criacao: ['ano de criacao', 'guarda municipal - existencia'],
  efetivo_homens: ['homens', 'efetivo'],
  efetivo_mulheres: ['mulheres', 'efetivo'],
  efetivo: ['total', 'efetivo'],
  armas: ['armas utilizadas'],
  registro: ['registro de ocorrencias'],
  plano_carreira: ['existencia de plano de carreira'],
  salario: ['faixa do salario inicial'],
  corregedoria: ['existencia de orgao de controle interno'],
  ouvidoria: ['existencia de orgao de controle externo'],
}
const GRUPOS = { delegacias: 'existe no municipio', atividades: 'principais atividades', capacitacao: 'temas' }

function arvore(xs, pai = null, saida = []) {
  for (const x of xs || []) { saida.push({ id: x.id, nome: sem(x.indicador), texto: String(x.indicador).trim(), pai }); arvore(x.children, x, saida) }
  return saida
}
/** Acha o bloco de Segurança Pública (com Guarda municipal) e o id de cada pergunta. */
function mapear(indicadores) {
  ligarPais(indicadores)
  const todos = arvore(indicadores)
  const raiz = todos.find((x) => x.nome === 'seguranca publica' && todos.some((y) => y.nome.startsWith('guarda municipal - existencia') && dentro(y, x.id)))
  if (!raiz) return null
  const meus = todos.filter((y) => dentro(y, raiz.id))
  const ids = {}
  for (const [k, [nome, pai]] of Object.entries(PERGUNTAS)) {
    const o = meus.find((y) => y.nome.startsWith(nome) && (!pai || (y.pai && sem(y.pai.indicador).startsWith(pai))))
    if (o) ids[k] = o.id
  }
  const grupos = {}
  for (const [k, nome] of Object.entries(GRUPOS)) {
    const g = meus.find((y) => y.nome.startsWith(nome))
    if (g) grupos[k] = meus.filter((y) => y.pai && y.pai.id === g.id && !/^(nenhum|nao |outros)/.test(y.nome)).map((y) => ({ id: y.id, nome: y.texto }))
  }
  return { ids, grupos }
}
function dentro(y, idRaiz) { let p = y.pai; while (p) { if (p.id === idRaiz) return true; p = p._pai || null } return false }

async function pegar(url, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.ok) return await r.json()
      erro = new Error(`IBGE respondeu ${r.status}`)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** Edição mais nova da MUNIC com o bloco de Segurança (e guarda municipal). */
async function edicao(buscar) {
  const lista = await pegar('https://servicodados.ibge.gov.br/api/v1/pesquisas', buscar)
  const munic = (lista || []).find((p) => p.id === 1)
  const anos = (munic?.periodos || []).map((p) => String(p.periodo)).sort().reverse()
  for (const ano of anos.slice(0, 6)) {
    const ind = await pegar(`${API}/periodos/${ano}/indicadores`, buscar)
    ligarPais(ind)
    const m = mapear(ind)
    if (m && m.ids.guarda) return { ano, ...m }
  }
  throw new Error('A MUNIC não tem o bloco de guarda municipal nas últimas edições')
}
function ligarPais(xs, pai = null) { for (const x of xs || []) { x._pai = pai; ligarPais(x.children, x) } }

/** Resultados de várias perguntas para várias cidades: { codigo6: { id: valor } } */
async function resultados(ano, ids, cidades, buscar) {
  const saida = {}
  for (let i = 0; i < cidades.length; i += 40) {
    const parte = cidades.slice(i, i + 40)
    const r = await pegar(`${API}/periodos/${ano}/indicadores/${ids.join('|')}/resultados/${parte.join('|')}`, buscar)
    for (const ind of r || []) for (const x of ind.res || []) {
      const v = Object.values(x.res || {})[0]
      ;(saida[x.localidade] = saida[x.localidade] || {})[ind.id] = conserta(v)
    }
  }
  return saida
}

function daCidade(m, v) {
  const val = (k) => (m.ids[k] ? v[m.ids[k]] : undefined)
  const marcados = (g) => (m.grupos[g] || []).filter((x) => sim(v[x.id])).map((x) => x.nome.trim())
  const guarda = sim(val('guarda'))
  return {
    orgao: val('orgao') && val('orgao') !== '-' ? val('orgao') : null,
    conselho: sim(val('conselho')), conselho_situacao: val('conselho_situacao') && val('conselho_situacao') !== '-' ? val('conselho_situacao') : null,
    conselho_comunitario: sim(val('conselho_comunitario')), fundo: sim(val('fundo')), plano: sim(val('plano')),
    guarda,
    ...(guarda ? {
      ano_criacao: num(val('ano_criacao')), efetivo: num(val('efetivo')), efetivo_homens: num(val('efetivo_homens')), efetivo_mulheres: num(val('efetivo_mulheres')),
      armas: val('armas') && val('armas') !== '-' ? val('armas') : null, registro: val('registro') && val('registro') !== '-' ? val('registro') : null,
      plano_carreira: sim(val('plano_carreira')), salario: val('salario') && val('salario') !== '-' ? val('salario') : null,
      corregedoria: sim(val('corregedoria')), ouvidoria: sim(val('ouvidoria')),
      atividades: marcados('atividades'), capacitacao: marcados('capacitacao'),
    } : {}),
    delegacias: marcados('delegacias'),
  }
}

async function populacao(lugar, buscar) {
  try {
    const j = await pegar(`https://apisidra.ibge.gov.br/values/t/6579/n6/${lugar.codigo}/v/9324/p/last/f/n`, buscar)
    return Number(j[1]?.V) || null
  } catch { return null }
}

async function coletarGuarda(lugar, { buscar = fetch, cidadesDaUf } = {}) {
  const m = await edicao(buscar)
  const ids = [...Object.values(m.ids), ...Object.values(m.grupos).flat().map((x) => x.id)]
  const base = { fonte: 'IBGE · MUNIC (Perfil dos Municípios)', edicao: Number(m.ano), periodo_rotulo: `MUNIC ${m.ano} (efetivo de 31/12/${Number(m.ano) - 1})` }
  if (lugar.tipo !== 'estado') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    const r = await resultados(m.ano, ids, [lugar.codigo], buscar)
    const v = r[cod6] || r[lugar.codigo]
    if (!v) throw new Error(`A MUNIC ${m.ano} não trouxe a cidade ${lugar.codigo}`)
    const c = daCidade(m, v)
    const pop = await populacao(lugar, buscar)
    return { ...base, valor: c.guarda ? c.efetivo : 0, unidade: 'guardas municipais', local: 'cidade', ...c, populacao: pop,
      guardas_10mil: c.guarda && c.efetivo && pop ? Math.round((c.efetivo / pop) * 100000) / 10 : null }
  }
  const lista = await (cidadesDaUf || require('./federal').cidadesDaUf)(lugar.uf)
  const r = await resultados(m.ano, ids, lista.map((c) => c.codigo), buscar)
  const cidades = lista.map((c) => ({ codigo: c.codigo, nome: c.nome, ...daCidade(m, r[c.codigo.slice(0, 6)] || r[c.codigo] || {}) }))
  const com = cidades.filter((c) => c.guarda)
  if (!Object.keys(r).length) throw new Error(`A MUNIC ${m.ano} não trouxe as cidades de ${lugar.uf}`)
  return {
    ...base, valor: com.length, unidade: 'cidades com guarda municipal', local: 'estado',
    cidades_total: cidades.length, com_guarda: com.length,
    efetivo_total: com.reduce((s, c) => s + (c.efetivo || 0), 0),
    com_plano: cidades.filter((c) => c.plano).length, com_conselho: cidades.filter((c) => c.conselho).length, com_fundo: cidades.filter((c) => c.fundo).length,
    com_delegacia_mulher: cidades.filter((c) => c.delegacias.some((d) => /mulher/i.test(d))).length,
    lista: com.sort((a, b) => (b.efetivo || 0) - (a.efetivo || 0)).map((c) => ({ codigo: c.codigo, nome: c.nome, efetivo: c.efetivo, ano_criacao: c.ano_criacao, armas: c.armas, plano: c.plano })),
  }
}

module.exports = { coletarGuarda, mapear, daCidade, conserta, ligarPais }
