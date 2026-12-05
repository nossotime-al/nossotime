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

/* ------------------------------------------------------------------ Portal da Transparência e parlamentares */
const PORTAL = 'https://api.portaldatransparencia.gov.br/api-de-dados'
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
/** O Portal aceita 90 consultas por minuto de dia: uma a cada 700 ms. */
async function pegarPortal(url, chave) {
  await espera(700)
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { Accept: 'application/json', 'chave-api-dados': chave }, signal: AbortSignal.timeout(30000) }).catch(() => null)
    if (r && r.ok) return r.json()
    if (r && (r.status === 401 || r.status === 403)) throw new Error('O Portal recusou a chave (confira o segredo PORTAL_TRANSPARENCIA_CHAVE).')
    await espera(5000 * (i + 1))
  }
  throw new Error('Portal da Transparência fora do ar.')
}
/** "1.234.567,89" ou 1234567.89 → 1234567.89 */
function valor(v) {
  if (typeof v === 'number') return v
  const t = String(v || '').replace(/[^\d,.-]/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : 0
}
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())
const chaveArea = (t) => slug(t) || 'outras'
/** Destino da emenda é a cidade (prefeitura) ou o estado (governo)? Ex.: "MACEIÓ - AL", "ALAGOAS (UF)". */
function destinoBate(local, lugar) {
  const l = sem(local)
  if (!l) return false
  if (lugar.tipo === 'estado') return l === sem(lugar.nome) || l.startsWith(sem(lugar.nome) + ' uf') || l === sem(lugar.uf) || l.includes(`${sem(lugar.nome)} uf`)
  const cidade = sem(lugar.nome)
  return (l === cidade || l.startsWith(cidade + ' ')) && (!lugar.uf || l.includes(' ' + sem(lugar.uf)) || l === cidade)
}
/** Deputados federais e senadores em exercício do estado (APIs abertas da Câmara e do Senado). */
async function parlamentaresDaUf(uf) {
  const lista = []
  const dep = await pegarJson(`https://dadosabertos.camara.leg.br/api/v2/deputados?siglaUf=${uf}&itens=100`)
  for (const d of (dep && dep.dados) || []) if (d.nome) lista.push({ nome: d.nome, cargo: 'Deputado(a) federal' })
  const sen = await pegarJson('https://legis.senado.leg.br/dadosabertos/senador/lista/atual.json')
  const ps = (((sen || {}).ListaParlamentarEmExercicio || {}).Parlamentares || {}).Parlamentar || []
  for (const p of [].concat(ps)) {
    const id = p.IdentificacaoParlamentar || {}
    if (id.UfParlamentar === uf && id.NomeParlamentar) lista.push({ nome: id.NomeParlamentar, cargo: 'Senador(a)' })
  }
  if (!lista.length) throw new Error(`Não achei os deputados e senadores de ${uf}.`)
  return lista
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
  {
    // B1-02: emendas parlamentares que os deputados e senadores ENVIARAM para a cidade (ou para o estado, no governo),
    // separadas por área (função de governo: Saúde, Educação, Assistência Social...). Portal da Transparência (CGU).
    // A chave fica só no segredo PORTAL_TRANSPARENCIA_CHAVE (nunca no código: os repositórios são públicos).
    id: 'emendas',
    nome: 'Emendas parlamentares',
    async coletar(lugar) {
      const chave = process.env.PORTAL_TRANSPARENCIA_CHAVE
      if (!chave) throw new Error('Falta a chave do Portal da Transparência (segredo PORTAL_TRANSPARENCIA_CHAVE).')
      const autores = await parlamentaresDaUf(lugar.uf)
      const ano = new Date().getFullYear()
      const anos = [ano, ano - 1]
      const vistas = new Map()
      for (const a of anos) for (const autor of autores) {
        for (let pagina = 1; pagina <= 30; pagina++) {
          const url = `${PORTAL}/emendas?nomeAutor=${encodeURIComponent(autor.nome)}&ano=${a}&pagina=${pagina}`
          const lista = await pegarPortal(url, chave)
          if (!Array.isArray(lista) || !lista.length) break
          for (const e of lista) {
            if (!e || !e.codigoEmenda || vistas.has(e.codigoEmenda)) continue
            if (!destinoBate(e.localidadeDoGasto, lugar)) continue
            vistas.set(e.codigoEmenda, {
              codigo: String(e.codigoEmenda), ano: Number(e.ano) || a, numero: String(e.numeroEmenda || ''),
              autor: titulo(e.nomeAutor || e.autor || autor.nome), cargo: autor.cargo, tipo: String(e.tipoEmenda || ''),
              area: titulo(e.funcao || 'Outras'), subarea: titulo(e.subfuncao || ''), destino: String(e.localidadeDoGasto || ''),
              empenhado: valor(e.valorEmpenhado), liquidado: valor(e.valorLiquidado), pago: valor(e.valorPago),
            })
          }
          if (lista.length < 15) break
        }
      }
      const emendas = [...vistas.values()].sort((x, y) => y.empenhado - x.empenhado)
      const somar = (l) => l.reduce((t, e) => ({ empenhado: t.empenhado + e.empenhado, liquidado: t.liquidado + e.liquidado, pago: t.pago + e.pago, quantidade: t.quantidade + 1 }), { empenhado: 0, liquidado: 0, pago: 0, quantidade: 0 })
      const porArea = {}
      for (const e of emendas) (porArea[chaveArea(e.area)] ||= { nome: e.area, lista: [] }).lista.push(e)
      const areas = {}
      for (const [k, v] of Object.entries(porArea)) areas[k] = { nome: v.nome, ...somar(v.lista), emendas: v.lista.slice(0, 100) }
      const porAutor = {}
      for (const e of emendas) (porAutor[e.autor] ||= { autor: e.autor, cargo: e.cargo, lista: [] }).lista.push(e)
      return {
        valor: somar(emendas).empenhado, unidade: 'R$', anos, fonte: 'Portal da Transparência (CGU)',
        rotulo: `Emendas enviadas para ${lugar.nome}`,
        total: somar(emendas), areas,
        autores: Object.values(porAutor).map((x) => ({ autor: x.autor, cargo: x.cargo, ...somar(x.lista) })).sort((a, b) => b.empenhado - a.empenhado),
        parlamentares_conferidos: autores.length,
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
      const d = await f.coletar(lugar, { grupo })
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

module.exports = { nomeDoLugar, ufDoTexto, instituicaoDe, acharLugar, FONTES, rodada, valor, destinoBate, titulo }
