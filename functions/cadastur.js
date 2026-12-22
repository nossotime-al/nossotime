/*
 * Mapa da gestão, Economia e Turismo (20/12): prestadores de serviços turísticos cadastrados no Cadastur, pelos dados
 * abertos do Ministério do Turismo (dados.turismo.gov.br, catálogo CKAN). Cada atividade (hotéis e pousadas, agências,
 * guias, transportadoras, restaurantes...) tem um conjunto com uma planilha por trimestre; o robô pega a mais nova e a
 * do mesmo trimestre do ano anterior, conta por cidade e estado e soma quartos e leitos dos meios de hospedagem.
 * Só números ficam no banco (a planilha traz nome, CNPJ e contato de cada um; nada disso é guardado).
 * Robô de arquivos: baixa, lê e apaga (regra do dono).
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const CKAN = 'https://dados.turismo.gov.br/api/3/action/package_show?id='
const ATIVIDADES = [
  { id: 'meios-de-hospedagem', nome: 'Hotéis, pousadas e outros meios de hospedagem', hospedagem: true },
  { id: 'agencia-de-turismo', nome: 'Agências de turismo' },
  { id: 'prestadores-de-servicos-turisticos-guia-turismo_2', nome: 'Guias de turismo' },
  { id: 'transportadora-turistica', nome: 'Transportadoras turísticas' },
  { id: 'restaurantes-cafeterias-e-bares', nome: 'Restaurantes, cafeterias e bares' },
  { id: 'organizador-de-eventos', nome: 'Organizadores de eventos' },
  { id: 'locadora-de-veiculos', nome: 'Locadoras de veículos' },
  { id: 'empreendimento-de-entretenimento-e-lazer-e-parques-aquaticos', nome: 'Entretenimento, lazer e parques aquáticos' },
  { id: 'empreendimento-de-apoio-ao-turismo-nautico-ou-a-pesca-desportiva', nome: 'Turismo náutico e pesca esportiva' },
  { id: 'prestador-especializado-em-segmentos-turisticos', nome: 'Especializados em segmentos turísticos' },
  { id: 'prestador-de-servicos-de-infraestrutura-de-apoio-a-eventos', nome: 'Infraestrutura para eventos' },
  { id: 'casas-de-espetaculos-e-equipamentos-de-animacao-turistica', nome: 'Casas de espetáculos e animação turística' },
  { id: 'centro-de-convencoes', nome: 'Centros de convenções' },
  { id: 'acampamento-turistico', nome: 'Acampamentos turísticos' },
  { id: 'parque-tematico', nome: 'Parques temáticos' },
]
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const TRI = { primeiro: 1, segundo: 2, terceiro: 3, quarto: 4 }
const sem = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const n = (v) => { const x = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(x) ? x : 0 }

/** "Terceiro Trimestre de 2026" → { ano: 2026, tri: 3, chave: 20263 }; "2015" → quarto trimestre. */
function trimestreDoNome(nome) {
  const t = sem(nome).toLowerCase()
  const m = t.match(/(primeiro|segundo|terceiro|quarto) trimestre(?: de)? (\d{4})/)
  if (m) return { ano: Number(m[2]), tri: TRI[m[1]], chave: Number(m[2]) * 10 + TRI[m[1]] }
  const a = t.match(/^(\d{4})$/)
  return a ? { ano: Number(a[1]), tri: 4, chave: Number(a[1]) * 10 + 4 } : null
}

/** A planilha mais nova e a do mesmo trimestre do ano anterior, entre os recursos do conjunto. */
function escolherRecursos(recursos) {
  const l = (recursos || []).map((r) => ({ url: r.url, ...trimestreDoNome(r.name) })).filter((r) => r.chave && /\.(xlsx|csv)(\?|$)/i.test(r.url || ''))
  l.sort((a, b) => a.chave - b.chave)
  const atual = l[l.length - 1] || null
  const anterior = atual ? l.find((r) => r.chave === atual.chave - 10) || null : null
  return { atual, anterior }
}

/** Conta as linhas da planilha: por cidade do estado e no estado; tipos e leitos dos meios de hospedagem. */
function contar(linhas, uf) {
  const i0 = linhas.findIndex((l) => l.some((x) => sem(x) === 'UF') && l.some((x) => /^MUNICIPIO/.test(sem(x))))
  if (i0 < 0) throw new Error('A planilha do Cadastur veio sem as colunas UF e Município')
  const cab = linhas[i0].map(sem)
  const col = (re) => cab.findIndex((c) => re.test(c))
  const cUf = cab.indexOf('UF'), cMun = col(/^MUNICIPIO/), cTipo = col(/^TIPO DE HOSPEDAGEM/), cUh = col(/^UNIDADES? HABITACIONA/), cLeitos = col(/^LEITOS$/)
  const r = { brasil: 0, estado: 0, cidades: {}, tipos: {}, uh: {}, leitos: {} }
  for (const l of linhas.slice(i0 + 1)) {
    if (!l[cUf]) continue
    r.brasil++
    if (sem(l[cUf]) !== uf) continue
    r.estado++
    const cid = sem(l[cMun])
    const c = (r.cidades[cid] = r.cidades[cid] || { nome: String(l[cMun] || '').trim(), total: 0, uh: 0, leitos: 0, tipos: {} })
    c.total++
    if (cUh >= 0) { c.uh += n(l[cUh]); c.leitos += n(l[cLeitos]) }
    if (cTipo >= 0) { const t = String(l[cTipo] || 'Outros').trim() || 'Outros'; c.tipos[t] = (c.tipos[t] || 0) + 1 }
  }
  return r
}

async function abrirConjunto(id, buscar) {
  let erro
  for (let i = 0; i < 4; i++) {
    try {
      const r = await buscar(CKAN + encodeURIComponent(id), { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error(`O catálogo do Turismo respondeu ${r.status}`)
      return (await r.json()).result
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 1500 + 1000 * i)) }
  }
  throw erro
}

const lerPlanilha = (buf, url, uf) => contar(/\.xlsx/i.test(url) ? lerXlsx(buf).map((l) => Array.from(l, (x) => (x == null ? '' : String(x)))) : require('./mcmv').lerCsv(buf.toString('latin1')).map((o) => Object.values(o)), uf)

/** Junta as atividades para o lugar. Função pura (testável). */
function resumir(lugar, por) {
  const estado = lugar.tipo === 'estado'
  const chaveCidade = sem(lugar.nome)
  const atividades = []
  let total = 0, totalAnt = 0, comparavel = 0, hosp = null
  const cidades = {}
  for (const a of por) {
    const c = a.atual
    const meu = estado ? c.estado : c.cidades[chaveCidade]?.total || 0
    const ant = a.anterior ? (estado ? a.anterior.estado : a.anterior.cidades[chaveCidade]?.total || 0) : null
    total += meu
    if (ant != null) { totalAnt += ant; comparavel += meu }
    atividades.push({ id: a.id, nome: a.nome, total: meu, anterior: ant, brasil: c.brasil, periodo: a.periodo })
    for (const [k, v] of Object.entries(c.cidades)) { cidades[k] = cidades[k] || { nome: v.nome, total: 0 }; cidades[k].total += v.total }
    if (a.hospedagem) {
      const lista = estado ? Object.values(c.cidades) : [c.cidades[chaveCidade]].filter(Boolean)
      const tipos = {}
      for (const x of lista) for (const [t, q] of Object.entries(x.tipos)) tipos[t] = (tipos[t] || 0) + q
      hosp = {
        estabelecimentos: lista.reduce((s, x) => s + x.total, 0),
        quartos: lista.reduce((s, x) => s + x.uh, 0),
        leitos: lista.reduce((s, x) => s + x.leitos, 0),
        tipos: Object.entries(tipos).map(([nome, q]) => ({ nome, total: q })).sort((p, q) => q.total - p.total),
        leitos_estado: Object.values(c.cidades).reduce((s, x) => s + x.leitos, 0),
      }
    }
  }
  const ranking = Object.values(cidades).sort((a, b) => b.total - a.total)
  const pos = ranking.findIndex((c) => sem(c.nome) === chaveCidade)
  return {
    total,
    // Comparação só com as atividades que têm a planilha do mesmo trimestre do ano anterior inteira.
    comparavel: totalAnt ? comparavel : null,
    total_anterior: totalAnt || null,
    variacao: totalAnt ? Math.round(((comparavel - totalAnt) / totalAnt) * 1000) / 10 : null,
    atividades: atividades.sort((a, b) => b.total - a.total),
    hospedagem: hosp,
    cidades: ranking, // dono 22/12: lista inteira, a tela abre todas
    posicao_no_estado: estado || pos < 0 ? null : pos + 1,
    cidades_no_estado: ranking.length,
  }
}

async function coletarCadastur(lugar, { buscar = fetch } = {}) {
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)] || lugar.uf
  const por = []
  let periodo = null
  for (const a of ATIVIDADES) {
    let conj
    try { conj = await abrirConjunto(a.id, buscar) } catch { continue }
    const { atual, anterior } = escolherRecursos(conj.resources)
    if (!atual) continue
    const ler = (r) => baixarLerApagar({ fonte: 'cadastur', url: r.url, buscar, tentativas: 4, ler: (buf) => lerPlanilha(buf, r.url, uf), resumo: (x) => `${a.nome} ${r.tri}º tri ${r.ano}: ${x.estado} em ${uf}` })
    let c
    try { c = await ler(atual) } catch { continue }
    let ant = anterior ? await ler(anterior).catch(() => null) : null
    // Planilha do ano anterior pela metade (a de guias do 3º tri de 2025 veio com 2 mil de 45 mil): não serve para comparar.
    if (ant && ant.brasil < c.brasil * 0.5) ant = null
    por.push({ ...a, atual: c, anterior: ant, periodo: `${atual.tri}º trimestre de ${atual.ano}` })
    if (!periodo || atual.chave > periodo.chave) periodo = atual
  }
  if (por.length < 3) throw new Error('O catálogo do Turismo não entregou as planilhas do Cadastur')
  const r = resumir(lugar, por)
  return {
    ...r,
    valor: r.total,
    unidade: 'cadastrados',
    ano: periodo.ano,
    trimestre: periodo.tri,
    fonte: 'Cadastur, Ministério do Turismo (dados abertos)',
    periodo_rotulo: `${periodo.tri}º trimestre de ${periodo.ano}`,
    aviso: por.length < ATIVIDADES.length ? `${ATIVIDADES.length - por.length} atividade(s) não vieram desta vez; o total pode estar menor.` : null,
  }
}

module.exports = { coletarCadastur, trimestreDoNome, escolherRecursos, contar, resumir, ATIVIDADES }
