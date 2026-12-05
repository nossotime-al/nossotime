/*
 * Motor de coleta de dados públicos (Bloco 1, APIs). Roda sozinho, sem ninguém abrir a tela:
 * o Cloud Scheduler chama a função HTTP coletaDados todo dia às 6h de Maceió (publicar-coleta.sh).
 *
 * Para cada cliente (prefeitura ou governo):
 *  1) descobre o lugar no IBGE: cidade (prefeitura / secretaria) ou estado (governo).
 *     Automático pelo nome do cliente; se o Time ADM gravou um código IBGE no cliente (ibge_codigo), vale o código.
 *  2) roda cada fonte da lista FONTES e grava em instituicoes_extensoes/{inst}/indicadores/{fonte}.
 *
 * Regra geral do Bloco 1: o último dado bom fica gravado. Se a coleta nova falhar, ele NÃO é apagado:
 * só ficam registrados a hora da tentativa e o erro. O card mostra o valor e a data da coleta (coletado_em).
 *
 * Para incluir uma API nova (próximos itens do Bloco 1): acrescentar um objeto em FONTES com
 * { id, nome, coletar(local) } que devolve { valor, unidade, ano, rotulo, fonte, ... }.
 *
 * Teste manual: POST .../coletaDados?inst=prefeitura-maceio   (só um cliente)  ou sem ?inst (todos).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')

const db = () => admin.database()
const IBGE = 'https://servicodados.ibge.gov.br/api'

async function pegarJson(url, tentativas = 3) {
  let erro
  for (let i = 0; i < tentativas; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) })
      if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`)
      return await r.json()
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 1500 * (i + 1))) }
  }
  throw erro
}

/* ------------------------------------------------------------------ identificar a cidade ou o estado */
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const slug = (t) => sem(t).replace(/ /g, '-').slice(0, 40)
/** O mesmo identificador de instituição do Time ADM (timeadm/src/lib.ts: instituicaoDe). */
const instituicaoDe = (c) => c.instituicao ? c.instituicao : c.id === 'semed-maceio' ? 'prefeitura-maceio' : c.prefeitura ? slug(c.prefeitura) : c.id

/** "Prefeitura Municipal de Maceió" → "maceio"; "Governo do Estado de Alagoas" → "alagoas"; "SEMED Arapiraca" → "arapiraca". */
function nomeDoLugar(texto) {
  let t = sem(texto)
  t = t.replace(/\b(al|ac|ap|am|ba|ce|df|es|go|ma|mt|ms|mg|pa|pb|pr|pe|pi|rj|rn|rs|ro|rr|sc|sp|se|to)$/, '').trim()
  t = t.replace(/^(prefeitura( municipal)?|governo( do estado)?|estado|camara municipal|municipio|secretaria( municipal| estadual| de estado)?( de [a-z]+)?|semed|sms|seduc|sesau|semsa)( (de|do|da|dos|das))?\s+/, '')
  t = t.replace(/^(de|do|da|dos|das) /, '')
  return t.trim()
}
function ufDoTexto(texto) {
  const m = String(texto || '').match(/[\s(\-/]([A-Z]{2})\)?\s*$/)
  return m ? m[1] : ''
}

let cacheMunicipios = null
let cacheEstados = null
async function municipios() {
  if (!cacheMunicipios) cacheMunicipios = await pegarJson(`${IBGE}/v1/localidades/municipios?view=nivelado`)
  return cacheMunicipios
}
async function estados() {
  if (!cacheEstados) cacheEstados = await pegarJson(`${IBGE}/v1/localidades/estados`)
  return cacheEstados
}

/** Devolve { tipo: 'municipio'|'estado', codigo, nome, uf, uf_codigo, como } ou { erro }. */
async function acharLugar(grupo) {
  const base = grupo.find((c) => c.ibge_codigo) || grupo.find((c) => !c.gabinete) || grupo[0]
  const governo = base.modelo === 'governo'
  const codigo = String(base.ibge_codigo || '').replace(/\D/g, '')
  if (codigo.length === 2 || (governo && codigo.length)) {
    const e = (await estados()).find((x) => String(x.id) === codigo.slice(0, 2))
    if (e) return { tipo: 'estado', codigo: String(e.id), nome: e.nome, uf: e.sigla, uf_codigo: String(e.id), como: 'escolhido no Time ADM' }
  }
  if (codigo.length === 7) {
    const m = (await municipios()).find((x) => String(x['municipio-id']) === codigo)
    if (m) return { tipo: 'municipio', codigo, nome: m['municipio-nome'], uf: m['UF-sigla'], uf_codigo: String(m['UF-id']), como: 'escolhido no Time ADM' }
  }
  const texto = base.prefeitura || base.marca_nome || base.nome
  // nome de área sozinho ("Secretaria de Saúde") não é cidade: existe uma Saúde (BA)
  const TEMAS = /^(saude|educacao|assistencia social|cultura|esporte|meio ambiente|fazenda|obras|turismo|seguranca|planejamento|administracao|infraestrutura|teste)$/
  const procura = [base.prefeitura, base.marca_nome, base.nome].filter(Boolean).map(nomeDoLugar).filter((p) => p && !TEMAS.test(p))
  const uf = ufDoTexto(base.prefeitura || base.nome)
  if (governo) {
    for (const p of procura) {
      const e = (await estados()).find((x) => sem(x.nome) === p || sem(x.sigla) === p)
      if (e) return { tipo: 'estado', codigo: String(e.id), nome: e.nome, uf: e.sigla, uf_codigo: String(e.id), como: 'automático pelo nome' }
    }
    return { erro: `Não achei o estado de "${texto}". No Time ADM, escreva o código IBGE do estado (ex.: Alagoas = 27).` }
  }
  for (const p of procura) {
    let achados = (await municipios()).filter((x) => sem(x['municipio-nome']) === p)
    if (uf) achados = achados.filter((x) => x['UF-sigla'] === uf)
    if (achados.length === 1) {
      const m = achados[0]
      return { tipo: 'municipio', codigo: String(m['municipio-id']), nome: m['municipio-nome'], uf: m['UF-sigla'], uf_codigo: String(m['UF-id']), como: 'automático pelo nome' }
    }
    if (achados.length > 1) return { erro: `Há ${achados.length} cidades chamadas "${achados[0]['municipio-nome']}" (${achados.map((x) => x['UF-sigla']).join(', ')}). No Time ADM, escreva o código IBGE da cidade.` }
  }
  return { erro: `Não achei a cidade de "${texto}". No Time ADM, escreva o código IBGE da cidade (ex.: Maceió = 2704302).` }
}

/* ------------------------------------------------------------------ fontes (uma por item do Bloco 1) */
const FONTES = [
  {
    // B1-01: alfabetização por município (ou estado), Censo 2022, IBGE (SIDRA, tabela 9543, variável 2513)
    id: 'alfabetizacao',
    nome: 'Taxa de alfabetização',
    async coletar(lugar) {
      const nivel = lugar.tipo === 'estado' ? `N3[${lugar.codigo}]|N1[all]` : `N6[${lugar.codigo}]|N3[${lugar.uf_codigo}]|N1[all]`
      const url = `${IBGE}/v3/agregados/9543/periodos/-1/variaveis/2513?localidades=${nivel}&classificacao=2[6794]|86[95251]|287[100362]`
      const j = await pegarJson(url)
      const series = (((j[0] || {}).resultados || [])[0] || {}).series || []
      const de = (cod) => {
        const s = series.find((x) => String(x.localidade.id) === String(cod))
        if (!s) return null
        const [ano, v] = Object.entries(s.serie).sort(([a], [b]) => Number(b) - Number(a))[0] || []
        const n = Number(v)
        return Number.isFinite(n) ? { ano: Number(ano), valor: n } : null
      }
      const aqui = de(lugar.codigo)
      if (!aqui) throw new Error('O IBGE não devolveu a taxa para este lugar.')
      const estado = lugar.tipo === 'municipio' ? de(lugar.uf_codigo) : null
      const brasil = de(1)
      return {
        valor: aqui.valor, unidade: '%', ano: aqui.ano,
        rotulo: 'Taxa de alfabetização (15 anos ou mais)',
        fonte: `IBGE · Censo ${aqui.ano}`,
        comparar: { ...(estado ? { estado: estado.valor, estado_nome: lugar.uf } : {}), ...(brasil ? { brasil: brasil.valor } : {}) },
      }
    },
  },
]

/* ------------------------------------------------------------------ rodada */
async function coletarInstituicao(inst, grupo, agora) {
  const base = `instituicoes_extensoes/${inst}/indicadores`
  const resumo = { inst, ok: [], falhou: [] }
  let lugar
  try { lugar = await acharLugar(grupo) } catch (x) { lugar = { erro: `IBGE fora do ar: ${x.message}` } }
  if (lugar.erro) {
    await db().ref(`${base}/lugar`).update({ erro: lugar.erro, tentativa_em: agora })
    resumo.falhou.push(`lugar: ${lugar.erro}`)
    return resumo
  }
  await db().ref(`${base}/lugar`).set({ ...lugar, tentativa_em: agora, achado_em: agora })
  for (const f of FONTES) {
    try {
      const d = await f.coletar(lugar)
      // dado bom: grava por cima, com a data da coleta
      await db().ref(`${base}/${f.id}`).set({ ...d, nome: f.nome, local_nome: lugar.tipo === 'municipio' ? `${lugar.nome} (${lugar.uf})` : lugar.nome, local_codigo: lugar.codigo, coletado_em: agora, tentativa_em: agora })
      resumo.ok.push(f.id)
    } catch (x) {
      // falhou: o último dado bom fica; só marca a tentativa e o erro
      await db().ref(`${base}/${f.id}`).update({ tentativa_em: agora, erro: String(x.message || x).slice(0, 300) })
      resumo.falhou.push(`${f.id}: ${x.message}`)
    }
  }
  return resumo
}

async function rodada(soInst) {
  const clientes = Object.values((await db().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso')
  const grupos = {}
  for (const c of clientes) (grupos[instituicaoDe(c)] ||= []).push(c)
  const agora = Date.now()
  const saida = []
  for (const [inst, grupo] of Object.entries(grupos)) {
    if (soInst && inst !== soInst) continue
    saida.push(await coletarInstituicao(inst, grupo, agora))
  }
  return saida
}

functions.http('coletaDados', async (req, res) => {
  try {
    const r = await rodada(req.query && req.query.inst ? String(req.query.inst) : '')
    res.status(200).json(r)
  } catch (x) { console.error(x); res.status(500).send(String(x.message || x)) }
})

module.exports = { nomeDoLugar, ufDoTexto, instituicaoDe, acharLugar, FONTES, rodada }
