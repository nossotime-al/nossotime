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
/** Municípios de um estado: [{ tipo:'municipio', codigo, nome, uf, uf_codigo }], no formato que os robôs recebem. */
async function municipiosDoEstado(ufCodigo) {
  return (await municipios()).filter((x) => String(x['UF-id']) === String(ufCodigo))
    .map((m) => ({ tipo: 'municipio', codigo: String(m['municipio-id']), nome: m['municipio-nome'], uf: m['UF-sigla'], uf_codigo: String(m['UF-id']) }))
}
/** Onde moram os dados de cada município de um estado: um lugar só, para todos os clientes estaduais (functions/municipios.js). */
const baseMunicipios = (ufCodigo) => `instituicoes_extensoes/uf-${ufCodigo}/municipios`
const vacinasEmLista = (o) => Object.entries(o || {}).map(([nome, v]) => ({ nome, total: v.total, doses: Object.entries(v.doses || {}).map(([dose, n]) => ({ dose, n })) }))
/** Grava o mês da vacinação de cada município, separado na leitura do estado. */
const gravadorPniCidades = (lugar, banco) => async (chave, cidades) => {
  const cods = new Map((await municipiosDoEstado(lugar.codigo)).map((m) => [m.codigo.slice(0, 6), m.codigo])), u = {}
  for (const [c6, m] of Object.entries(cidades)) if (cods.has(c6)) u[`${cods.get(c6)}/indicadores/pni_meses/${chave}`] = { ...m, vacinas: vacinasEmLista(m.vacinas) }
  if (Object.keys(u).length) await banco().ref(baseMunicipios(lugar.codigo)).update(u)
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
  // Secretaria de Estado sozinha (modelo "secretaria", sem governo): os dados são do ESTADO inteiro (regra do dono, 06/12)
  const textos = [base.prefeitura, base.marca_nome, base.nome].filter(Boolean).map(sem)
  const lista = await estados()
  // "estadual" escrito no nome, ou a marca é só o nome de um estado ("Nosso Time Alagoas")
  const estadual = !governo && textos.some((t) => /\b(de estado|estadual|do estado|governo)\b/.test(t) || lista.some((x) => sem(x.nome) === t))
  if (estadual) {
    const e = lista.find((x) => textos.some((t) => new RegExp(`\\b${sem(x.nome)}\\b`).test(t))) || lista.find((x) => x.sigla === uf)
    if (e) return { tipo: 'estado', codigo: String(e.id), nome: e.nome, uf: e.sigla, uf_codigo: String(e.id), como: 'automático pelo nome (secretaria estadual)' }
    return { erro: `Não achei o estado de "${texto}". No Time ADM, escreva o código IBGE do estado (ex.: Alagoas = 27).` }
  }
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

/* ------------------------------------------------------------------ Siconfi (Tesouro Nacional) */
const SICONFI = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt'
const FUNCOES = ['Legislativa', 'Judiciária', 'Essencial à Justiça', 'Administração', 'Defesa Nacional', 'Segurança Pública', 'Relações Exteriores', 'Assistência Social', 'Previdência Social', 'Saúde', 'Trabalho', 'Educação', 'Cultura', 'Direitos da Cidadania', 'Urbanismo', 'Habitação', 'Saneamento', 'Gestão Ambiental', 'Ciência e Tecnologia', 'Agricultura', 'Organização Agrária', 'Indústria', 'Comércio e Serviços', 'Comunicações', 'Energia', 'Transporte', 'Desporto e Lazer', 'Encargos Especiais']
async function siconfi(caminho) {
  const j = await pegarJson(`${SICONFI}/${caminho}`)
  return (j && j.items) || []
}
/** Último bimestre publicado (RREO) do ente: tenta do mais novo para o mais velho. */
async function ultimoRreo(ente, esfera) {
  const ano = new Date().getFullYear()
  for (const a of [ano, ano - 1]) for (let p = 6; p >= 1; p--) {
    const itens = await siconfi(`rreo?an_exercicio=${a}&nr_periodo=${p}&co_tipo_demonstrativo=RREO&no_anexo=${encodeURIComponent('RREO-Anexo 14')}&co_esfera=${esfera}&id_ente=${ente}`)
    if (itens.length) return { ano: a, periodo: p, simplificado: itens }
  }
  return null
}
async function ultimoRgf(ente, esfera) {
  const ano = new Date().getFullYear()
  for (const a of [ano, ano - 1]) for (let p = 3; p >= 1; p--) {
    const itens = await siconfi(`rgf?an_exercicio=${a}&in_periodicidade=Q&nr_periodo=${p}&co_tipo_demonstrativo=RGF&no_anexo=${encodeURIComponent('RGF-Anexo 01')}&co_esfera=${esfera}&co_poder=E&id_ente=${ente}`)
    if (itens.length) return { ano: a, periodo: p, itens }
  }
  return null
}
const achar = (itens, cod, coluna) => {
  const x = itens.find((i) => i.cod_conta === cod && (coluna instanceof RegExp ? coluna.test(i.coluna) : i.coluna === coluna))
  return x ? Number(x.valor) : null
}

/** Despesa por área (função) e, dentro de cada área, por tipo (subfunção), do RREO Anexo 02.
 * O Tesouro manda as linhas na ordem do relatório: a função e logo abaixo as subfunções dela ("Atenção Básica",
 * "FU10 - Administração Geral"...). Mapa da gestão 17/12: gasto da saúde por tipo (o SIOPS bloqueia a nuvem). */
function areasDoAnexo2(a2) {
  const areas = {}
  const atual = {} // por coluna: área da última função lida
  const guardar = (a, c, v) => {
    if (/DOTA[ÇC][ÃA]O ATUALIZADA/i.test(c) && a.dotacao == null) a.dotacao = v
    else if (/EMPENHADAS AT[ÉE] O BIMESTRE/i.test(c) && a.empenhado == null) a.empenhado = v
    else if (/LIQUIDADAS AT[ÉE] O BIMESTRE/i.test(c) && a.liquidado == null) a.liquidado = v
    else if (/PAGAS AT[ÉE] O BIMESTRE/i.test(c) && a.pago == null) a.pago = v
  }
  for (const i of a2) {
    if (!/exceto intra/i.test(i.rotulo || '') && !/^padr/i.test(i.rotulo || '')) continue
    const c = String(i.coluna || '')
    const nome = FUNCOES.find((f) => sem(f) === sem(i.conta))
    if (nome) {
      const k = chaveArea(nome)
      atual[c] = k
      guardar((areas[k] ||= { nome }), c, Number(i.valor))
      continue
    }
    const conta = String(i.conta || '').trim()
    if (!atual[c] || !conta || /^(DESPESAS|TOTAL)\b/i.test(conta)) { atual[c] = null; continue }
    const sub = conta.replace(/^FU\d+\s*-\s*/i, '')
    const a = areas[atual[c]]
    const subs = (a._subs ||= {})
    guardar((subs[sub] ||= { nome: sub }), c, Number(i.valor))
  }
  for (const a of Object.values(areas)) {
    if (!a._subs) continue
    const l = Object.values(a._subs).filter((x) => x.empenhado || x.liquidado || x.dotacao)
    l.sort((x, y) => (y.liquidado ?? y.empenhado ?? 0) - (x.liquidado ?? x.empenhado ?? 0))
    if (l.length) a.subfuncoes = l
    delete a._subs
  }
  return areas
}

/* ------------------------------------------------------------------ Transparência de Alagoas (repasses do Estado) */
const TRANSP_AL = 'http://transparencia.al.gov.br'
let cacheEntes = null
/** CNPJ e nome dos entes (Siconfi /entes): cod_ibge → { cnpj, ente, uf, esfera }. */
async function entes() {
  if (!cacheEntes) {
    const itens = await siconfi('entes')
    cacheEntes = new Map(itens.map((e) => [String(e.cod_ibge), e]))
  }
  return cacheEntes
}
/** Repasses de impostos do Estado para um município (CNPJ sem pontuação), no ano. Pagina enquanto vierem 1000 linhas. */
async function repassesImpostos(cnpj, ano) {
  const linhas = []
  for (let offset = 0; offset < 20000; offset += 1000) {
    const url = `${TRANSP_AL}/repasse/json-repasse-municipios-imposto/${cnpj}/?data_registro_dti_=01/01/${ano}&data_registro_dtf_=31/12/${ano}&limit=1000&offset=${offset}`
    let j
    for (let i = 0; i < 3 && j === undefined; i++) {
      const r = await fetch(url, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: AbortSignal.timeout(30000) }).catch(() => null)
      if (r && r.ok) j = await r.json().catch(() => undefined)
      else await espera(3000 * (i + 1))
    }
    if (j === undefined) throw new Error('Portal da Transparência de Alagoas fora do ar.')
    const rows = Array.isArray(j) ? j : (j.rows || j.data || j.results || [])
    linhas.push(...rows)
    if (rows.length < 1000) break
  }
  return linhas
}
/* Plano B dos repasses (11/12): o Portal da Transparência de Alagoas não abre de fora do Brasil (o robô roda nos EUA).
 * Os mesmos impostos que o Estado repassa (cota-parte do ICMS, do IPVA e do IPI-exportação) estão nas contas que a
 * própria prefeitura manda ao Tesouro: RREO Anexo 03 (Receita Corrente Líquida), mês a mês. O bimestre p traz os
 * 12 últimos meses (<MR-11> ... <MR>), e <MR> é o último mês do bimestre: os meses do ano são os 2p últimos. */
const MESES_NOME = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const COTAS = [[/CotaParteDoICMS/i, 'ICMS (cota-parte)'], [/CotaParteDoIPVA/i, 'IPVA (cota-parte)'], [/CotaParteDoIPI/i, 'IPI-exportação (cota-parte)']]
async function anexo3(ente, ano, periodo) {
  return siconfi(`rreo?an_exercicio=${ano}&nr_periodo=${periodo}&co_tipo_demonstrativo=RREO&no_anexo=${encodeURIComponent('RREO-Anexo 03')}&co_esfera=M&id_ente=${ente}`)
}
function cotasDoAno(itens, periodo) {
  const meses = 2 * periodo
  const colunas = new Set(Array.from({ length: meses }, (_, i) => (i === 0 ? '<MR>' : `<MR-${i}>`)))
  const porTipo = {}
  for (const it of itens) {
    const tipo = (COTAS.find(([re]) => re.test(it.cod_conta || '')) || [])[1]
    if (!tipo || !colunas.has(String(it.coluna || '').trim())) continue
    porTipo[tipo] = (porTipo[tipo] || 0) + valor(it.valor)
  }
  const base = Object.values(porTipo).reduce((n, v) => n + v, 0)
  return {
    total: base, base, fundeb: 0, tipos: Object.entries(porTipo).map(([tipo, v]) => ({ tipo, valor: v })).sort((a, b) => b.valor - a.valor),
    saude_minimo: base * 0.15, educacao_minimo: base * 0.25, ate_mes: meses, periodo_rotulo: `jan a ${MESES_NOME[meses - 1]}`,
  }
}
/** Último bimestre publicado de um ano (do 6º para o 1º). */
async function ultimoAnexo3(ente, ano, desde = 6) {
  for (let p = desde; p >= 1; p--) {
    const itens = await anexo3(ente, ano, p)
    if (itens.some((i) => COTAS.some(([re]) => re.test(i.cod_conta || '')))) return { periodo: p, itens }
  }
  return null
}
/** Repasses de impostos do Estado para uma cidade, pelo Tesouro: { ano: separado } dos anos pedidos que existirem. */
async function repassesTesouro(ente, anos) {
  const porAno = {}
  for (const a of anos) {
    const u = await ultimoAnexo3(ente, a)
    if (u) porAno[a] = cotasDoAno(u.itens, u.periodo)
  }
  return porAno
}
/** O portal de Alagoas responde? Uma tentativa curta, para não gastar minutos esperando um site que não abre daqui. */
async function portalALAbre() {
  const r = await fetch(`${TRANSP_AL}/`, { signal: AbortSignal.timeout(15000) }).catch(() => null)
  return !!(r && r.status < 500)
}

/** GET na API de Alagoas (precisa do cabeçalho X-Requested-With). Tenta 3 vezes. */
async function getAL(caminho) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(TRANSP_AL + caminho, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: AbortSignal.timeout(30000) }).catch(() => null)
    if (r && r.ok) { const j = await r.json().catch(() => undefined); if (j !== undefined) return j }
    await espera(3000 * (i + 1))
  }
  throw new Error('Portal da Transparência de Alagoas fora do ar.')
}
async function todasAL(caminho, periodo) {
  const rows = []
  for (let offset = 0; offset < 20000; offset += 500) {
    const j = await getAL(`${caminho}?${periodo}&limit=500&offset=${offset}`)
    const r = j.rows || []
    rows.push(...r)
    if (r.length < 500) break
  }
  return rows
}
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
/** Área do convênio pelo nome de quem concedeu (secretaria estadual) e pela descrição. */
function areaConvenio(concedente, descricao) {
  const t = semAcento(concedente + ' ' + descricao)
  if (/SAUDE|HOSPITAL|SESAU/.test(t)) return 'saude'
  if (/EDUCA|ESCOLA|SEDUC|ENSINO/.test(t)) return 'educacao'
  if (/ASSIST|DESENV.*SOCIAL|SEADES|CIDADANIA/.test(t)) return 'assistencia-social'
  if (/CULTURA/.test(t)) return 'cultura'
  if (/ESPORTE|LAZER/.test(t)) return 'desporto-e-lazer'
  if (/AGRIC|AGRO/.test(t)) return 'agricultura'
  if (/SEGURANCA|POLICIA|DEFESA SOCIAL/.test(t)) return 'seguranca-publica'
  if (/TRANSPORTE|ESTRADA|DER\b|MOBILIDADE/.test(t)) return 'transporte'
  if (/SANEAMENTO|AGUA|CASAL/.test(t)) return 'saneamento'
  if (/INFRA|OBRAS|URBAN|CIDADES/.test(t)) return 'urbanismo'
  if (/AMBIENT/.test(t)) return 'gestao-ambiental'
  return 'outros'
}
const NOME_AREA = { saude: 'Saúde', educacao: 'Educação', 'assistencia-social': 'Assistência Social', cultura: 'Cultura', 'desporto-e-lazer': 'Esporte e Lazer', agricultura: 'Agricultura', 'seguranca-publica': 'Segurança Pública', transporte: 'Transporte', saneamento: 'Saneamento', urbanismo: 'Infraestrutura e Urbanismo', 'gestao-ambiental': 'Meio Ambiente', outros: 'Outras áreas' }
/**
 * Convênios das secretarias e órgãos do Estado de Alagoas com a prefeitura (finalização, conferido pelo Chrome do dono 06/12).
 * API: /convenio/json-convenios-beneficiados/ (lista de quem recebeu, id = CNPJ), .../json-convenios-beneficiados-concedentes/{cnpj}
 * e .../json-convenios-beneficiados-detalhes/{cnpj}/{concedente}. Quem recebe pela cidade: a prefeitura (CNPJ do Tesouro) e os
 * fundos e secretarias municipais com o nome da cidade (ex.: "FUNDO MUNI SAUDE ..."). Já vem por área (quem concedeu).
 */
async function conveniosEstado(cnpj, cidade, anos) {
  // convênio dura anos: pega os que começaram nos últimos 4 anos
  const de = Math.max(...anos) - 3, ate = Math.max(...anos)
  const periodo = `data_inicio_dti_=01/01/${de}&data_inicio_dtf_=31/12/${ate}`
  const nome = semAcento(cidade)
  const todos = await todasAL('/convenio/json-convenios-beneficiados/', periodo)
  const daCidade = todos.filter((b) => String(b.beneficiado).replace(/\D/g, '') === cnpj ||
    (semAcento(b.descricao_beneficiado).includes(nome) && /PREF|MUNI|FUNDO|SECRETARIA|SEC\b|CAMARA MUNICIPAL/.test(semAcento(b.descricao_beneficiado))))
  const itens = []
  const visto = new Set()
  for (const b of daCidade) {
    const id = String(b.beneficiado).replace(/\D/g, '')
    for (const c of await todasAL(`/convenio/json-convenios-beneficiados-concedentes/${id}/`, periodo)) {
      for (const v of await todasAL(`/convenio/json-convenios-beneficiados-detalhes/${id}/${encodeURIComponent(c.concedente)}/`, periodo)) {
        const area = areaConvenio(c.descricao_concedente, v.descricao_convenio)
        const chave = `${v.convenio}|${id}|${c.concedente}`
        if (visto.has(chave)) continue
        visto.add(chave)
        itens.push({ convenio: String(v.convenio), descricao: String(v.descricao_convenio || '').slice(0, 300), concedente: c.descricao_concedente, recebedor: b.descricao_beneficiado,
          area, total: valor(v.total), partida: valor(v.total_partida), contrapartida: valor(v.total_contrapartida) })
      }
    }
  }
  itens.sort((a, b) => b.total - a.total)
  const por_area = {}
  for (const i of itens) {
    const a = (por_area[i.area] ??= { nome: NOME_AREA[i.area] || i.area, total: 0, quantos: 0 })
    a.total += i.total; a.quantos++
  }
  return { periodo: `${de}-${ate}`, total: itens.reduce((n, i) => n + i.total, 0), por_area, itens: itens.slice(0, 200), recebedores: daCidade.map((b) => b.descricao_beneficiado) }
}
/** Robô que separa por área (regra do dono): imposto não vem por área, então aplica o mínimo da Constituição
 *  (15% Saúde, 25% Educação) sobre a parte que é base de cálculo; o FUNDEB vai inteiro para a Educação. */
function separarImpostos(linhas) {
  const porTipo = {}
  for (const l of linhas) {
    const tipo = String(l.descricao_tipo_imposto || l.tipo_imposto || 'Outros').trim()
    porTipo[tipo] = (porTipo[tipo] || 0) + valor(l.total_valor ?? l.valor)
  }
  const fundeb = Object.entries(porTipo).filter(([t]) => /fundeb/i.test(t)).reduce((n, [, v]) => n + v, 0)
  const base = Object.entries(porTipo).filter(([t]) => !/fundeb/i.test(t)).reduce((n, [, v]) => n + v, 0)
  return {
    total: base + fundeb, base, fundeb,
    tipos: Object.entries(porTipo).map(([tipo, v]) => ({ tipo, valor: v })).sort((a, b) => b.valor - a.valor),
    saude_minimo: base * 0.15, educacao_minimo: base * 0.25,
  }
}

/* ------------------------------------------------------------------ fontes (uma por item do Bloco 1) */
/* Mapa da gestão, Arrecadação (21/12): índice do ICMS de cada município (parte da cidade na cota-parte do ICMS que o
 * Estado divide entre as prefeituras). O índice oficial só sai em portaria no Diário Oficial (PDF), então o robô calcula
 * o índice efetivo: ICMS que cada prefeitura do estado recebeu no ano ÷ ICMS de todas. Fonte: Transparência de Alagoas
 * (repasse por CNPJ, todas as prefeituras); se o portal não abrir, as contas das prefeituras no Tesouro (RREO Anexo 03,
 * últimos 12 meses do bimestre mais novo). Ano atual e o anterior, para ver se a cidade ganhou ou perdeu parte. */
const ICMS_PURO = (t) => /icms/i.test(t) && !/fundeb/i.test(t)
function icmsDasLinhas(linhas) {
  const s = separarImpostos(linhas)
  const puro = s.tipos.filter((t) => ICMS_PURO(t.tipo)).reduce((n, t) => n + t.valor, 0)
  return puro || s.tipos.filter((t) => /icms/i.test(t.tipo)).reduce((n, t) => n + t.valor, 0)
}
function indicesDe(valores) {
  const total = valores.reduce((n, v) => n + v.icms, 0)
  if (!(total > 0)) return null
  const lista = valores.filter((v) => v.icms > 0).map((v) => ({ ...v, indice: (100 * v.icms) / total })).sort((a, b) => b.icms - a.icms)
  lista.forEach((v, i) => { v.posicao = i + 1 })
  return { total, lista }
}
async function indiceIcms(lugar) {
  if (lugar.uf !== 'AL') throw new Error('Por enquanto só o Portal da Transparência de Alagoas está ligado.')
  const ano = new Date().getFullYear()
  const todos = await entes()
  const municipios = [...todos.values()].filter((e) => e.uf === lugar.uf && e.esfera === 'M')
  const nome = (m) => String(m.ente || '').replace(/^Prefeitura Municipal de /i, '')
  const porAno = {}
  let fonte, periodo_rotulo, aviso
  if (await portalALAbre()) {
    fonte = 'Transparência de Alagoas (repasses do ICMS a cada prefeitura)'
    for (const a of [ano, ano - 1]) {
      const valores = []
      for (const m of municipios) {
        const cnpj = String(m.cnpj || '').replace(/\D/g, '')
        if (cnpj.length !== 14) continue
        valores.push({ cod_ibge: String(m.cod_ibge), municipio: nome(m), icms: icmsDasLinhas(await repassesImpostos(cnpj, a)) })
      }
      porAno[a] = indicesDe(valores)
    }
    periodo_rotulo = `${ano} até hoje, comparado com ${ano - 1} inteiro`
  } else {
    fonte = 'Tesouro Nacional (Siconfi), contas das prefeituras (RREO Anexo 03)'
    const meses = (n) => new Set(Array.from({ length: n }, (_, i) => (i === 0 ? '<MR>' : `<MR-${i}>`)))
    for (const a of [ano, ano - 1, ano - 2]) {
      if (Object.values(porAno).filter((r) => r && r.cidades >= 0.9 * r.de).length >= 2) break
      let usado = null
      const valores = []
      for (const m of municipios) {
        const u = await ultimoAnexo3(m.cod_ibge, a, usado ? usado : 6).catch(() => null)
        if (!u || (usado && u.periodo !== usado)) continue
        if (!usado) usado = u.periodo
        const col = meses(2 * u.periodo)
        const icms = u.itens.filter((it) => /CotaParteDoICMS/i.test(it.cod_conta || '') && col.has(String(it.coluna || '').trim())).reduce((n, it) => n + valor(it.valor), 0)
        valores.push({ cod_ibge: String(m.cod_ibge), municipio: nome(m), icms })
      }
      const r = indicesDe(valores)
      if (r) porAno[a] = { ...r, periodo: usado, cidades: valores.length, de: municipios.length }
    }
    // ano com quase todas as prefeituras (contas que faltam inflam a parte das outras); o anterior serve de comparação
    const tem = [ano, ano - 1, ano - 2].filter((a) => porAno[a])
    const cob = (a) => porAno[a].cidades / porAno[a].de
    const a = tem.find((x) => cob(x) >= 0.9) || tem.sort((x, y) => cob(y) - cob(x))[0]
    for (const x of [ano, ano - 1, ano - 2]) if (x !== a && x !== a - 1) delete porAno[x]
    if (a && porAno[a].cidades < porAno[a].de) aviso = `${porAno[a].de - porAno[a].cidades} prefeitura(s) ainda não mandaram as contas ao Tesouro; sem elas, a parte das outras fica um pouco maior.`
    periodo_rotulo = a ? `jan a ${MESES_NOME[2 * porAno[a].periodo - 1]} de ${a}` : ''
  }
  const anos = Object.keys(porAno).map(Number).filter((a) => porAno[a]).sort((x, y) => y - x)
  const anoAtual = anos[0]
  const atual = porAno[anoAtual]
  if (!atual) throw new Error('Nenhum repasse de ICMS encontrado para as prefeituras do estado.')
  const antes = porAno[anos[1]] && anos[1] === anoAtual - 1 ? porAno[anos[1]] : null
  const deAntes = new Map(((antes || {}).lista || []).map((v) => [v.cod_ibge, v]))
  const lista = atual.lista.map((v) => {
    const o = deAntes.get(v.cod_ibge)
    return { cod_ibge: v.cod_ibge, municipio: v.municipio, icms: v.icms, indice: v.indice, posicao: v.posicao, indice_antes: o ? o.indice : null, posicao_antes: o ? o.posicao : null }
  })
  const base = { unidade: '%', fonte, aviso, ano: anoAtual, ano_antes: antes ? anoAtual - 1 : null, periodo_rotulo, total_icms: atual.total, cidades: lista.length, de: municipios.length, lista }
  if (lugar.tipo === 'municipio') {
    const eu = lista.find((v) => v.cod_ibge === String(lugar.codigo))
    if (!eu) throw new Error(`Não achei repasse de ICMS para ${lugar.nome} no período.`)
    return { ...base, valor: eu.indice, cidade: eu, rotulo: `Índice do ICMS de ${lugar.nome}`, lista: lista.slice(0, 15) }
  }
  const top10 = lista.slice(0, 10).reduce((n, v) => n + v.indice, 0)
  return { ...base, valor: atual.total, unidade: 'R$', concentracao_top10: top10, rotulo: `ICMS repartido entre as prefeituras de ${lugar.nome}` }
}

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
    // Dono 11/12: deputados federais, senadores e a bancada do estado; no governo, também o que foi para cada cidade (functions/federal.js)
    async coletar(lugar) {
      return require('./federal').coletarEmendas(lugar, { autores: await parlamentaresDaUf(lugar.uf) })
    },
  },
  {
    // B1-03: contas oficiais enviadas ao Tesouro (Siconfi): receita, despesa por área, mínimos de saúde e educação, folha.
    // Atenção (regra do B1-04): a despesa de saúde daqui é a do Siconfi, NÃO é o SIOPS.
    id: 'siconfi',
    nome: 'Contas (Siconfi)',
    async coletar(lugar) {
      const esfera = lugar.tipo === 'estado' ? 'E' : 'M'
      const r = await ultimoRreo(lugar.codigo, esfera)
      if (!r) throw new Error('O Tesouro ainda não tem relatório (RREO) deste ente.')
      const sim = r.simplificado
      const ate = /Até o Bimestre/i
      const minimo = (cod) => {
        const aplicado = achar(sim, cod, /% Aplicado/i), min = achar(sim, cod, /% Mínimo/i)
        return aplicado == null ? null : { aplicado, minimo: min, valor: achar(sim, cod, /Valor Apurado/i) }
      }
      // despesa por área (função de governo), RREO Anexo 02, do mesmo bimestre
      const a2 = await siconfi(`rreo?an_exercicio=${r.ano}&nr_periodo=${r.periodo}&co_tipo_demonstrativo=RREO&no_anexo=${encodeURIComponent('RREO-Anexo 02')}&co_esfera=${esfera}&id_ente=${lugar.codigo}`)
      const areas = areasDoAnexo2(a2)
      const g = await ultimoRgf(lugar.codigo, esfera).catch(() => null)
      const pessoal = g ? {
        ano: g.ano, quadrimestre: g.periodo,
        valor: achar(g.itens, 'DespesaComPessoalTotal', 'Valor'), pct: achar(g.itens, 'DespesaComPessoalTotal', /% sobre a RCL/i),
        limite_maximo: achar(g.itens, 'LimiteMaximoDespesaComPessoalTotal', /% sobre a RCL/i),
        limite_prudencial: achar(g.itens, 'LimitePrudencialDespesaComPessoalTotal', /% sobre a RCL/i),
        limite_alerta: achar(g.itens, 'LimiteDeAlertaDespesaComPessoalTotal', /% sobre a RCL/i),
        rcl: achar(g.itens, 'ReceitaCorrenteLiquidaLimiteLegal', 'Valor'),
      } : null
      const receita = {
        prevista: achar(sim, 'PrevisaoAtualizadaDemonstrativoSimplificadoBalancoOrcamentario', ate),
        realizada: achar(sim, 'ReceitasRealizadasDemonstrativoSimplificadoBalancoOrcamentario', ate),
      }
      const despesa = {
        dotacao: achar(sim, 'DotacaoAtualizadaDemonstrativoSimplificadoBalancoOrcamentario', ate),
        empenhada: achar(sim, 'DespesasEmpenhadasDemonstrativoSimplificadoBalancoOrcamentario', ate),
        liquidada: achar(sim, 'DespesasLiquidadasDemonstrativoSimplificadoBalancoOrcamentario', ate),
        paga: achar(sim, 'DespesasPagasDemonstrativoSimplificadoBalancoOrcamentario', ate),
      }
      if (receita.realizada == null && despesa.empenhada == null) throw new Error('O relatório do Tesouro veio sem receita e despesa.')
      return {
        valor: receita.realizada ?? 0, unidade: 'R$', ano: r.ano, periodo: r.periodo,
        periodo_rotulo: `${r.periodo}º bimestre de ${r.ano}`,
        fonte: 'Tesouro Nacional · Siconfi', rotulo: 'Contas oficiais',
        receita, despesa, areas,
        minimos: { saude: minimo('AplicacaoTotalDasDespesasComAcoesEServicosPublicosDeSaude'), educacao: minimo('MinimoAnualDasReceitasDeImpostosNaManutencaoEDesenvolvimentoDoEnsinoDemonstrativoSimplificado'), fundeb: minimo('MinimoAnualDoFUNDEBNaRemuneracaoDoMagisterioComEducacaoInfantilEnsinoFundamentalEMedioDemonstrativoSimplificado') },
        pessoal,
        aviso_saude: 'Despesa de saúde das contas enviadas ao Tesouro (Siconfi). Não é o SIOPS.',
      }
    },
  },
  {
    // B1-05: repasses do Estado de Alagoas. Prefeitura: o que o Estado repassou para a cidade (impostos), com o robô
    // que separa a parte mínima de Saúde e de Educação. Governo: repasses para todos os municípios do estado.
    // Convênios das secretarias estaduais com a prefeitura (já vêm por área): conveniosEstado. No governo, por enquanto só impostos.
    id: 'repasses_estado',
    nome: 'Repasses do Estado',
    async coletar(lugar, { antigo } = {}) {
      if (lugar.uf !== 'AL') throw new Error('Por enquanto só o Portal da Transparência de Alagoas está ligado.')
      const ano = new Date().getFullYear()
      const anos = [ano, ano - 1]
      const lista = await entes()
      const cnpjDe = (cod) => String((lista.get(String(cod)) || {}).cnpj || '').replace(/\D/g, '')
      if (lugar.tipo === 'municipio') {
        const cnpj = cnpjDe(lugar.codigo)
        if (cnpj.length !== 14) throw new Error('Não achei o CNPJ da prefeitura no Tesouro.')
        if (!(await portalALAbre())) {
          // plano B: contas da prefeitura no Tesouro (o último dado publicado, mesmo que de meses atrás)
          const porAno = await repassesTesouro(lugar.codigo, anos)
          const tem = anos.filter((a) => porAno[a])
          if (!tem.length) throw new Error('O portal de Alagoas não abre daqui e a prefeitura ainda não mandou ao Tesouro as contas com os repasses.')
          return {
            valor: porAno[tem[0]].total, unidade: 'R$', anos: tem, fonte: 'Tesouro Nacional (Siconfi), contas da prefeitura', cnpj,
            rotulo: `Repasses do Estado para ${lugar.nome}`, por_ano: porAno, periodo_rotulo: `${porAno[tem[0]].periodo_rotulo} de ${tem[0]}`,
            aviso_area: 'Impostos que o Estado repassou (ICMS, IPVA e IPI), como a prefeitura informou ao Tesouro. A parte de Saúde (15%) e de Educação (25%) é calculada pela lei. O FUNDEB não entra aqui.',
          }
        }
        const porAno = {}
        for (const a of anos) porAno[a] = separarImpostos(await repassesImpostos(cnpj, a))
        // convênios das secretarias estaduais (já vêm por área); falha aqui não derruba os impostos
        // 15/12 (dono): se o portal cair, fica a lista anterior com o erro ao lado (falha não apaga o dado bom)
        const velho = antigo && antigo.convenios && antigo.convenios.itens ? antigo.convenios : null
        const convenios = await conveniosEstado(cnpj, lugar.nome, anos).catch((e) => (velho ? { ...velho, erro: e.message, tentativa_em: Date.now() } : { erro: e.message }))
        return {
          convenios,
          valor: porAno[ano].total, unidade: 'R$', anos, fonte: 'Transparência de Alagoas', cnpj,
          rotulo: `Repasses do Estado para ${lugar.nome}`, por_ano: porAno,
          aviso_area: 'A parte de Saúde (15%) e de Educação (25%) é calculada pela lei sobre os impostos repassados. Não é um repasse separado.',
        }
      }
      // governo: todos os municípios do estado
      const municipios = [...lista.values()].filter((e) => e.uf === lugar.uf && e.esfera === 'M')
      if (!(await portalALAbre())) {
        // plano B: contas de cada prefeitura no Tesouro, no último bimestre publicado do ano (ou do ano anterior)
        const linhas = []
        let usado = null
        for (const a of anos) {
          for (const m of municipios) {
            const u = await ultimoAnexo3(m.cod_ibge, a, usado && usado.ano === a ? usado.periodo : 6).catch(() => null)
            if (!u) continue
            if (!usado) usado = { ano: a, periodo: u.periodo }
            const r = cotasDoAno(u.itens, u.periodo)
            linhas.push({ municipio: String(m.ente || '').replace(/^Prefeitura Municipal de /i, ''), cod_ibge: String(m.cod_ibge), total: r.total, saude_minimo: r.saude_minimo, educacao_minimo: r.educacao_minimo, ate_mes: r.ate_mes })
          }
          if (linhas.length) break
        }
        if (!linhas.length) throw new Error('O portal de Alagoas não abre daqui e as prefeituras ainda não mandaram ao Tesouro as contas com os repasses.')
        linhas.sort((a, b) => b.total - a.total)
        return {
          valor: linhas.reduce((n, l) => n + l.total, 0), unidade: 'R$', anos: [usado.ano], fonte: 'Tesouro Nacional (Siconfi), contas das prefeituras',
          rotulo: `Repasses do Estado aos municípios de ${lugar.nome}`, municipios: linhas, periodo_rotulo: `até o ${usado.periodo}º bimestre de ${usado.ano}`,
          aviso_area: `Impostos que o Estado repassou (ICMS, IPVA e IPI), como cada prefeitura informou ao Tesouro. ${municipios.length - linhas.length} prefeitura(s) ainda sem as contas do período.`,
        }
      }
      const linhas = []
      for (const m of municipios) {
        const cnpj = String(m.cnpj || '').replace(/\D/g, '')
        if (cnpj.length !== 14) continue
        const r = separarImpostos(await repassesImpostos(cnpj, ano))
        linhas.push({ municipio: String(m.ente || '').replace(/^Prefeitura Municipal de /i, ''), cod_ibge: String(m.cod_ibge), total: r.total, saude_minimo: r.saude_minimo, educacao_minimo: r.educacao_minimo })
      }
      if (!linhas.length) throw new Error('Nenhum município com repasse encontrado.')
      linhas.sort((a, b) => b.total - a.total)
      return {
        valor: linhas.reduce((n, l) => n + l.total, 0), unidade: 'R$', anos: [ano], fonte: 'Transparência de Alagoas',
        rotulo: `Repasses do Estado aos municípios de ${lugar.nome}`, municipios: linhas,
        aviso_area: 'A parte de Saúde (15%) e de Educação (25%) é calculada pela lei sobre os impostos repassados. Não é um repasse separado.',
      }
    },
  },
  {
    // B1-06: Educação (INEP). Sem API: o robô baixa os arquivos abertos e separa a cidade e cada escola (functions/inep.js).
    id: 'educacao_inep',
    nome: 'Educação (INEP)',
    intervaloDias: 7,
    versao: '2026-12-19 turma, professores, EJA e Censo',
    coletar: (lugar) => require('./inep').coletarInep(lugar),
  },
  {
    // Dono 23/12, "bom ou ruim?": os mesmos números nos outros estados (Governo) ou nas outras capitais (Prefeitura de capital).
    // Roda depois da atenção primária, para comparar o mesmo mês. functions/comparar.js
    id: 'comparacao',
    nome: 'Comparação com os outros lugares',
    intervaloDias: 7,
    coletar: (lugar, { db: banco, base }) => require('./comparar').coletarComparacao(lugar, { ler: async (id) => (await banco().ref(`${base}/${id}`).get()).val() }),
  },
  {
    // B1-08: unidades de saúde do CNES (rede municipal na prefeitura, estadual no governo), por código CNES.
    // A lista também serve para o Time ADM somar as unidades que faltam na inspeção da Saúde (sem duplicar).
    id: 'cnes',
    nome: 'Unidades de saúde (CNES)',
    intervaloDias: 7,
    coletar: (lugar) => require('./cnes').coletarCnes(lugar),
  },
  {
    // B1-08: leitos (existentes, SUS, UTI) do último mês publicado; se o ano novo não saiu, usa o anterior e avisa.
    id: 'leitos',
    nome: 'Leitos (CNES)',
    intervaloDias: 7,
    coletar: (lugar) => require('./cnes').coletarLeitos(lugar),
  },
  {
    // B1-09: doenças de notificação (SINAN). Dengue, chikungunya e zika todo dia pelo InfoDengue; as outras só com o link.
    // Passou da média do ano anterior: alerta vermelho para o Secretário de Saúde e os chefes (functions/alertas.js).
    id: 'sinan',
    nome: 'Doenças de notificação (SINAN)',
    async coletar(lugar, { antigo }) {
      // governo: lista das cidades do estado para somar o estado inteiro
      const cidades = lugar.tipo === 'estado'
        ? (await municipios()).filter((m) => m['UF-sigla'] === lugar.uf).map((m) => ({ codigo: String(m['municipio-id']), nome: m['municipio-nome'] }))
        : []
      return require('./sinan').coletarSinan(lugar, antigo, cidades)
    },
  },
  {
    // B1-11: população, PIB total e por pessoa, renda média e escolaridade (IBGE), comparados com o estado e o Brasil
    id: 'ibge_perfil',
    nome: 'Perfil da cidade (IBGE)',
    intervaloDias: 7,
    coletar: (lugar, { antigo }) => require('./ibge-perfil').coletarPerfil(lugar, antigo),
  },
  {
    // B1-16: nascidos vivos (SINASC): baixo peso, prematuros, pré-natal 7+, partos normais e cesáreas, por ano.
    // Vem antes do PNI porque os nascidos vivos são a população-alvo da cobertura de vacina (functions/sinasc.js).
    id: 'sinasc',
    nome: 'Nascimentos (SINASC)',
    intervaloDias: 7,
    coletar: (lugar) => require('./sinasc').coletarSinasc(lugar),
  },
  {
    // B1-10: vacinação (SI-PNI). Arquivos enormes do Brasil inteiro: o robô lê em fluxo, guarda o resumo de cada mês
    // em .../indicadores/pni_meses e só baixa de novo o mês corrente. Robô separa por vacina e dose; cobertura pelo Censo.
    id: 'pni',
    nome: 'Vacinação (PNI)',
    intervaloDias: 7,
    async coletar(lugar, { base, db: banco }) {
      const pni = require('./pni')
      const paraLista = (o) => Object.entries(o || {}).map(([nome, v]) => ({ nome, total: v.total, doses: Object.entries(v.doses || {}).map(([dose, n]) => ({ dose, n })) }))
      const deLista = (l) => Object.fromEntries((l || []).map((v) => [v.nome, { total: v.total, doses: Object.fromEntries((v.doses || []).map((d) => [d.dose, d.n])) }]))
      const salvos = (await banco().ref(`${base}/pni_meses`).get()).val() || {}
      const mesesFeitos = Object.fromEntries(Object.entries(salvos).map(([k, m]) => [k, { ...m, vacinas: deLista(m.vacinas) }]))
      const nascidos = (await banco().ref(`${base}/sinasc`).get()).val()
      // 28/12: município coletado pelo robô dos municípios usa os meses que a leitura do estado já separou
      if (lugar.mesesDoEstado) return pni.montarPniCidade(lugar, { mesesFeitos, nascidos, mesesDoEstado: lugar.mesesDoEstado })
      return pni.coletarPni(lugar, {
        mesesFeitos, nascidos,
        gravarCidades: lugar.tipo === 'estado' ? gravadorPniCidades(lugar, banco) : undefined,
        gravarMes: (chave, m) => banco().ref(`${base}/pni_meses/${chave}`).set({ ...m, vacinas: paraLista(m.vacinas) }),
      })
    },
  },
  {
    // B1-13: internações hospitalares (SIH). Robô que preenche o formulário do TABNET do DATASUS (functions/sih.js).
    // Causa de internação 20% acima da média de 12 meses ou mortalidade subindo: alerta de saúde nos 3 canais.
    id: 'sih',
    nome: 'Internações hospitalares (SIH)',
    intervaloDias: 7,
    coletar: (lugar) => require('./sih').coletarSih(lugar),
  },
  {
    // B1-14: produção ambulatorial (SIA): consultas, exames, medicamentos. Mesmo robô do TABNET (functions/sia.js).
    // 25% acima ou abaixo da média de 12 meses: alerta de saúde nos 3 canais.
    id: 'sia',
    nome: 'Produção ambulatorial (SIA)',
    intervaloDias: 7,
    coletar: (lugar) => require('./sia').coletarSia(lugar),
  },
  {
    // B1-15: mortalidade (SIM): óbitos por mês e por causa, por ano (o Ministério fecha cada ano com 1 a 2 anos de atraso).
    // Causa 15% acima da média dos anos anteriores: alerta de saúde nos 3 canais (functions/sim.js).
    id: 'sim',
    nome: 'Mortalidade (SIM)',
    intervaloDias: 7,
    coletar: (lugar) => require('./sim').coletarSim(lugar),
  },
  {
    // B1-17: rastreamento de câncer (SISCAN): mamografias e citologias do colo das moradoras, por mês (functions/siscan.js).
    // Últimos 3 meses 20% abaixo do mesmo período do ano anterior: alerta de saúde nos 3 canais. Sistema com senha não se usa.
    id: 'siscan',
    nome: 'Rastreamento de câncer (SISCAN)',
    intervaloDias: 7,
    coletar: (lugar, { antigo }) => require('./siscan').coletarSiscan(lugar, { antigo }),
  },
  {
    // B1-18: estado nutricional (SISVAN). Arquivo anual enorme do OpenDataSUS lido em fluxo (functions/sisvan.js);
    // cada ano lido fica em .../indicadores/sisvan_anos/{ano} e só é lido de novo quando o Ministério troca o arquivo.
    // Desnutrição ou obesidade infantil subindo 10%: alerta de saúde nos 3 canais.
    id: 'sisvan',
    nome: 'Estado nutricional (SISVAN)',
    intervaloDias: 7,
    async coletar(lugar, { base, db: banco }) {
      const anosFeitos = (await banco().ref(`${base}/sisvan_anos`).get()).val() || {}
      return require('./sisvan').coletarSisvan(lugar, {
        anosFeitos,
        gravarAno: (ano, v) => banco().ref(`${base}/sisvan_anos/${ano}`).set(v),
      })
    },
  },
  {
    // B1-12: CadÚnico e Bolsa Família (MDS), uma vez por semana. Governo soma as cidades do estado.
    // Extrema pobreza subiu ou caiu 5% ou mais: alerta para Assistência Social e chefes, nos 3 canais (functions/alertas.js).
    id: 'cadunico',
    nome: 'Assistência Social (CadÚnico)',
    intervaloDias: 7,
    versao: '2026-12-19 SUAS, BPC, IGD-M e Censo',
    async coletar(lugar, { antigo }) {
      const cidades = lugar.tipo === 'estado'
        ? (await municipios()).filter((m) => m['UF-sigla'] === lugar.uf).map((m) => ({ codigo: String(m['municipio-id']), nome: m['municipio-nome'] }))
        : []
      return require('./cadunico').coletarCadunico(lugar, { antigo, cidades })
    },
  },
  // Raio-x da saúde (dono 11/12): hospitais, estrutura, produção, evitáveis, mulheres e crianças, doenças, câncer,
  // atenção primária e planos de saúde (functions/raiox.js). Só dado agregado e público, do lugar do cliente.
  ...require('./raiox').FONTES_RAIOX,
  // Recursos federais (dono 11/12): transferências da União por ministério, convênios e benefícios federais
  ...require('./federal').FONTES_FEDERAIS,
  {
    // Sugestão 24 (dono 14/12, opção A): compras abertas e contratos do cliente no PNCP, separados por secretaria.
    // Só órgãos do próprio cliente (functions/pncp.js). O CNPJ do ente vem do Tesouro; os fundos e autarquias o PNCP mostra.
    id: 'compras_pncp',
    nome: 'Compras e contratos (PNCP)',
    async coletar(lugar, { antigo, limiteMs }) {
      const e = (await entes().catch(() => new Map())).get(String(lugar.codigo)) || {}
      // prazo próprio abaixo do limite da fonte: grava o que já leu (parcial) antes de ser cortado
      const prazoMs = Math.max(60e3, Math.round((limiteMs || LIMITE_MIN.compras_pncp * 60e3) * 0.75))
      return require('./pncp').coletarPncp(lugar, { cnpjEnte: e.cnpj, antigo, prazoMs })
    },
  },
  {
    // Pente-fino dos contratos (dono 21/12): página exclusiva dos chefes, com senha. O pente-fino inteiro fica em
    // pentefino/{inst} (fechado no banco; só a função penteFino entrega, depois da senha e do cargo). Aqui volta só a
    // contagem de compras conferidas (functions/pente-fino.js).
    id: 'pente_fino',
    nome: 'Pente-fino dos contratos',
    async coletar(lugar, { base, db: banco, limiteMs }) {
      const inst = String(base).split('/')[1]
      const prazoMs = Math.max(60e3, Math.round((limiteMs || LIMITE_MIN.pente_fino * 60e3) * 0.8))
      return require('./pente-fino').coletarPenteFino(lugar, { db: banco(), inst, prazoMs })
    },
  },
  {
    // Sugestão 25 (dono 15/12, opção A): gasto com educação (mínimos da lei do Anexo 14 do Siconfi, gerado pelo SIOPE,
    // e gasto por aluno) e merenda escolar (PNAE) mês a mês, que as transferências da União já leram. Fica por último
    // na lista e espera as transferências (DEPOIS), para pegar a merenda desta mesma rodada (functions/educacao-gasto.js).
    id: 'educacao_gasto',
    nome: 'Educação e merenda',
    async coletar(lugar, { base, db: banco }) {
      const esfera = lugar.tipo === 'estado' ? 'E' : 'M'
      // fonte que falhou depois guarda o erro junto do último dado bom: o dado continua valendo
      const ler = async (id) => (await banco().ref(`${base}/${id}`).get()).val()
      const [ultimo, inep, transf] = await Promise.all([ultimoRreo(lugar.codigo, esfera).catch(() => null), ler('educacao_inep'), ler('transferencias_federais')])
      return require('./educacao-gasto').coletarEducacaoGasto(lugar, { siconfi, ultimo, inep, transf })
    },
  },
  {
    // Sugestão 26 (dono escolheu a opção A, 15/12): emprego com carteira (Novo Caged). Microdados do Brasil inteiro no FTP do
    // Ministério do Trabalho (functions/caged.js): cada mês é baixado uma vez, serve a todos os clientes e fica guardado por
    // publicação em .../indicadores/caged_pub/{AAAAMM}. Só na coleta diária.
    id: 'emprego_caged',
    nome: 'Emprego formal (Novo Caged)',
    async coletar(lugar, { base, db: banco, limiteMs }) {
      const no = (p) => banco().ref(`${base}/caged_pub${p ? '/' + p : ''}`)
      const guardadas = (await no().get()).val() || {}
      return require('./caged').coletarCaged(lugar, { guardadas, limiteMs, gravar: (p, v) => no(p).set(v), apagar: (p) => no(p).remove() })
    },
  },
  {
    // Sugestão 27 (dono escolheu a opção A, 15/12): segurança pública do Sinesp (Ministério da Justiça). Uma planilha por ano
    // com o Brasil inteiro (functions/sinesp.js): a do ano e a do ano anterior são baixadas uma vez e servem a todos os
    // clientes. Só as polícias do estado. Só na coleta diária.
    id: 'seguranca_sinesp',
    nome: 'Segurança pública (Sinesp)',
    async coletar(lugar, { limiteMs }) {
      return require('./sinesp').coletarSinesp(lugar, { limiteMs })
    },
  },
  {
    // Item 4 da varredura (dono aprovou 16/12): mortes violentas (CVLI) por bairro de Maceió e por cidade de Alagoas, do
    // boletim mensal da SSP-AL em dados.al.gov.br (PDF; o site só abre do Brasil). functions/cvli-bairros.js
    id: 'cvli_bairros',
    nome: 'Mortes violentas por bairro (SSP-AL)',
    async coletar(lugar, { antigo }) {
      return require('./cvli-bairros').coletarCvliBairros(lugar, { antigo })
    },
  },
  {
    // Item 1 da varredura de dados públicos (dono aprovou 16/12): situação no CAUC do Tesouro (liberado para receber
    // convênio e transferência voluntária?). Uma planilha com o Brasil inteiro, baixada uma vez por rodada (functions/cauc.js).
    id: 'cauc',
    nome: 'Situação no CAUC (Tesouro)',
    async coletar(lugar, { antigo }) {
      return require('./cauc').coletarCauc(lugar, { antigo })
    },
  },
  {
    // Item 2 da varredura (dono aprovou 16/12): obras com dinheiro federal (Obrasgov.br), paradas e inacabadas primeiro.
    // O CNPJ do ente (Tesouro) acha as obras sem ponto no mapa que a própria prefeitura toma ou executa (functions/obras.js).
    id: 'obras_federais',
    nome: 'Obras federais (Obrasgov)',
    async coletar(lugar, { limiteMs }) {
      const e = (await entes().catch(() => new Map())).get(String(lugar.codigo)) || {}
      const prazoMs = Math.max(60e3, Math.round((limiteMs || LIMITE_MIN.obras_federais * 60e3) * 0.75))
      return require('./obras').coletarObras(lugar, { cnpjEnte: e.cnpj, prazoMs })
    },
  },
  {
    // Item 3 da varredura (dono aprovou 16/12): emendas PIX (transferências especiais do Transferegov), com plano de ação,
    // o que já foi pago e a prestação de contas (relatório de gestão). O CNPJ do ente acha o beneficiário certo.
    id: 'emendas_pix',
    nome: 'Emendas PIX (Transferegov)',
    async coletar(lugar, { limiteMs, antigo }) {
      const e = (await entes().catch(() => new Map())).get(String(lugar.codigo)) || {}
      const prazoMs = Math.max(60e3, Math.round((limiteMs || LIMITE_MIN.emendas_pix * 60e3) * 0.75))
      // no estado, os nomes certos das cidades (com acento) vêm do IBGE; se o IBGE falhar, fica o nome do Transferegov
      const cidadesIbge = lugar.tipo === 'estado' ? await require('./federal').cidadesDaUf(lugar.uf).catch(() => []) : []
      return require('./emendas-pix').coletarEmendasPix(lugar, { cnpjEnte: e.cnpj, antigo, prazoMs, cidadesIbge })
    },
  },
  {
    // Item 5 da varredura (dono aprovou 16/12): Criança Alfabetizada (2º ano, meta da rede) e notas do SAEB, do INEP.
    // A estrutura das escolas vem junto do robô do INEP (educacao_inep, campo infra). Arquivos anuais: a cada 7 dias.
    id: 'educacao_aprendizagem',
    nome: 'Educação: alfabetização e SAEB (INEP)',
    intervaloDias: 7,
    coletar: (lugar) => require('./educacao-aprendizagem').coletarAprendizagem(lugar),
  },
  {
    // Item 6 da varredura (dono aprovou 16/12): contas de fim de mandato. Dívida (RGF Anexo 2), caixa e restos a pagar
    // (RGF Anexo 5) do Siconfi e a nota CAPAG do Tesouro (functions/contas-mandato.js). Relatórios quadrimestrais.
    id: 'contas_mandato',
    nome: 'Contas de fim de mandato (Tesouro)',
    coletar: (lugar) => require('./contas-mandato').coletarContasMandato(lugar),
  },
  {
    // Item 7 da varredura (dono aprovou 16/12): chuva e defesa civil. Avisos do INMET, alertas do CEMADEN e portarias de
    // reconhecimento de situação de emergência no Diário Oficial (base do S2iD) (functions/chuva-defesa-civil.js).
    id: 'chuva_defesa_civil',
    nome: 'Chuva e defesa civil (INMET, CEMADEN)',
    coletar: (lugar) => require('./chuva-defesa-civil').coletarChuvaDefesaCivil(lugar),
  },
  {
    // Robô de arquivos (dono 19/12: "baixe, leia e coloque no site" e apague depois): boletins da Secretaria de Saúde do
    // estado em PDF (dengue e arboviroses, vírus respiratórios). Números do estado; o PDF é apagado depois de lido e o
    // registro fica no Time ADM (functions/boletins-sesau.js, functions/robo-arquivos.js).
    id: 'boletins_sesau',
    nome: 'Boletins da Secretaria de Saúde do estado',
    coletar: (lugar, { antigo }) => require('./boletins-sesau').coletarBoletinsSesau(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Segurança (19/12): presos, vagas e superlotação dos presídios. Planilha semestral do Sisdepen
    // (Senappen), baixada, lida e apagada pelo robô de arquivos (functions/presidios.js). Muda por semestre: a cada 7 dias.
    id: 'presidios',
    nome: 'Presídios: presos e vagas (Senappen)',
    intervaloDias: 7,
    coletar: (lugar, { antigo }) => require('./presidios').coletarPresidios(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Segurança (20/12): série longa de homicídios e taxa por 100 mil (critério do Atlas da Violência),
    // pelo SIM no TABNET e a população do IBGE (functions/homicidios.js). O SIM fecha por ano: a cada 7 dias basta.
    id: 'homicidios',
    nome: 'Homicídios: série longa e taxa (SIM e IBGE)',
    intervaloDias: 7,
    coletar: (lugar) => require('./homicidios').coletarHomicidios(lugar),
  },
  {
    // Mapa da gestão, Segurança (20/12): guarda municipal, conselho, plano e fundo de segurança e delegacias da cidade,
    // da MUNIC do IBGE (functions/guarda-municipal.js). Pesquisa anual: a cada 30 dias.
    id: 'guarda_municipal',
    nome: 'Guarda municipal e estrutura de segurança (IBGE MUNIC)',
    intervaloDias: 30,
    coletar: (lugar) => require('./guarda-municipal').coletarGuarda(lugar),
  },
  {
    // Mapa da gestão, Defesa civil (20/12): setores de risco alto e muito alto do Serviço Geológico do Brasil
    // (functions/risco-geologico.js). Mapeamento muda pouco: a cada 30 dias.
    id: 'risco_geologico',
    nome: 'Áreas de risco (Serviço Geológico do Brasil)',
    intervaloDias: 30,
    coletar: (lugar) => require('./risco-geologico').coletarRiscoGeologico(lugar),
  },
  {
    // Mapa da gestão, Defesa civil e Agricultura (20/12): seca do mês pelo Monitor de Secas da ANA, por estado
    // (functions/seca-monitor.js). Um mapa por mês: a cada 7 dias.
    id: 'seca_monitor',
    nome: 'Seca do mês (Monitor de Secas, ANA)',
    intervaloDias: 7,
    coletar: (lugar) => require('./seca-monitor').coletarSeca(lugar),
  },
  {
    // Mapa da gestão, Mobilidade (20/12): frota de veículos por cidade, planilha mensal da Senatran lida pelo robô de
    // arquivos (functions/frota.js). Sai um mês por vez: a cada 7 dias.
    id: 'frota_veiculos',
    nome: 'Frota de veículos (Senatran)',
    intervaloDias: 7,
    coletar: (lugar, { antigo }) => require('./frota').coletarFrota(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Mobilidade (20/12): mortes no trânsito (CID-10 V01 a V99) por ano e taxa por 100 mil, pelo SIM no
    // TABNET, mesmo robô dos homicídios (functions/homicidios.js coletarTransito).
    id: 'transito_obitos',
    nome: 'Mortes no trânsito (SIM e IBGE)',
    intervaloDias: 7,
    coletar: (lugar) => require('./homicidios').coletarTransito(lugar),
  },
  {
    // Mapa da gestão, Habitação (20/12): favelas e comunidades urbanas do Censo 2022 (functions/censo-moradia.js). Censo: a cada 30 dias.
    id: 'censo_favelas',
    nome: 'Favelas e comunidades urbanas (Censo 2022)',
    intervaloDias: 30,
    coletar: (lugar) => require('./censo-moradia').coletarFavelas(lugar),
  },
  {
    // Mapa da gestão, Saneamento (20/12): água, esgoto e lixo das casas no Censo 2022 (functions/censo-moradia.js).
    id: 'censo_saneamento',
    nome: 'Água, esgoto e lixo nas casas (Censo 2022)',
    intervaloDias: 30,
    coletar: (lugar) => require('./censo-moradia').coletarSaneamentoCenso(lugar),
  },
  {
    // Mapa da gestão, Arrecadação própria (20/12): IPTU, ISS e ITBI (cidade) ou ICMS, IPVA e ITCD (estado) mês a mês,
    // do RREO Anexo 03 do Siconfi (functions/arrecadacao.js). Sai a cada bimestre: a cada 7 dias.
    id: 'arrecadacao_propria',
    nome: 'Arrecadação própria (Siconfi, RREO Anexo 03)',
    intervaloDias: 7,
    coletar: (lugar) => require('./arrecadacao').coletarArrecadacao(lugar),
  },
  {
    // Mapa da gestão, Pessoas (20/12): servidores por vínculo da MUNIC (cidade) e ESTADIC (estado) do IBGE
    // (functions/servidores.js). Pesquisa anual: a cada 30 dias.
    id: 'servidores_vinculo',
    nome: 'Servidores por vínculo (IBGE MUNIC e ESTADIC)',
    intervaloDias: 30,
    coletar: (lugar) => require('./servidores').coletarServidores(lugar),
  },
  {
    // Mapa da gestão (20/12): como o governo está organizado em cada área (habitação, transporte, riscos, meio ambiente,
    // cultura, esporte, mulheres, direitos humanos, primeira infância, governança, planejamento, agropecuária), pela
    // MUNIC (cidade) e ESTADIC (estado) do IBGE (functions/munic-estrutura.js). Pesquisa anual: a cada 30 dias.
    id: 'munic_estrutura',
    nome: 'Estrutura do governo por área (IBGE MUNIC e ESTADIC)',
    intervaloDias: 30,
    coletar: (lugar) => require('./munic-estrutura').coletarEstrutura(lugar),
  },
  {
    // Mapa da gestão, Agricultura e pesca (20/12): lavouras (PAM), rebanhos, leite/ovos/mel e aquicultura (PPM) do IBGE
    // (functions/producao-agro.js). Pesquisa anual: a cada 30 dias.
    id: 'producao_agro',
    nome: 'Produção do campo (IBGE PAM e PPM)',
    intervaloDias: 30,
    coletar: (lugar) => require('./producao-agro').coletarProducaoAgro(lugar),
  },
  {
    // Mapa da gestão, Economia (20/12): empresas, pessoas ocupadas e salário médio por setor (IBGE CEMPRE). Anual.
    id: 'empresas_cempre',
    nome: 'Empresas e salário (IBGE CEMPRE)',
    intervaloDias: 30,
    coletar: (lugar) => require('./economia-ibge').coletarEmpresas(lugar),
  },
  {
    // Mapa da gestão, Economia (20/12): desemprego do trimestre (IBGE PNAD Contínua; cidade = capital). Trimestral.
    id: 'desemprego_pnad',
    nome: 'Desemprego do trimestre (IBGE PNAD Contínua)',
    intervaloDias: 7,
    coletar: (lugar) => require('./economia-ibge').coletarDesemprego(lugar),
  },
  {
    // Mapa da gestão, Economia (20/12): exportações e importações do ano pelo Comex Stat (functions/exportacoes.js). Mensal.
    id: 'comex',
    nome: 'Exportações e importações (Comex Stat)',
    intervaloDias: 7,
    coletar: (lugar) => require('./exportacoes').coletarExportacoes(lugar),
  },
  {
    // Mapa da gestão, Dinheiro que chega (20/12): planos fundo a fundo do Transferegov por programa (functions/fundo-a-fundo.js).
    id: 'fundo_a_fundo',
    nome: 'Fundo a fundo por programa (Transferegov)',
    intervaloDias: 1,
    coletar: (lugar) => require('./fundo-a-fundo').coletarFundoAFundo(lugar),
  },
  {
    // Mapa da gestão, Dinheiro que chega (20/12): propostas de convênio do próprio governo no Transferegov, últimos 3 anos
    // (functions/propostas-convenio.js): em análise, esperando complementação, aprovadas e rejeitadas.
    id: 'propostas_convenio',
    nome: 'Propostas de convênio (Transferegov)',
    intervaloDias: 1,
    coletar: (lugar) => require('./propostas-convenio').coletarPropostas(lugar),
  },
  {
    // Mapa da gestão, Contas e controle (20/12): previdência própria (ISP do Ministério da Previdência, planilha anual
    // baixada pelo robô de arquivos; functions/previdencia-isp.js). A cada 30 dias.
    id: 'previdencia_isp',
    nome: 'Previdência dos servidores (ISP)',
    intervaloDias: 30,
    coletar: (lugar) => require('./previdencia-isp').coletarPrevidencia(lugar),
  },
  {
    // Mapa da gestão, Contas e controle (20/12): Índice Firjan de Gestão Fiscal (functions/ifgf.js). Anual: a cada 30 dias.
    id: 'ifgf',
    nome: 'Gestão fiscal (IFGF, Firjan)',
    intervaloDias: 30,
    coletar: (lugar) => require('./ifgf').coletarIfgf(lugar),
  },
  {
    // Mapa da gestão, Arrecadação (20/12): estoque da dívida ativa pelo balanço anual (DCA) do Siconfi
    // (functions/divida-ativa.js). Anual: a cada 30 dias.
    id: 'divida_ativa',
    nome: 'Dívida ativa (Siconfi, DCA)',
    intervaloDias: 30,
    coletar: (lugar) => require('./divida-ativa').coletarDividaAtiva(lugar),
  },
  {
    // Mapa da gestão, Arrecadação (20/12): impostos por habitante contra as capitais (ou estados) da mesma região,
    // pelo DCA Anexo I-C e população do IBGE (functions/impostos-comparados.js). Anual: a cada 30 dias.
    id: 'impostos_comparados',
    nome: 'Impostos por habitante comparados (Siconfi, DCA)',
    intervaloDias: 30,
    coletar: (lugar) => require('./impostos-comparados').coletarImpostosComparados(lugar),
  },
  {
    // Mapa da gestão, Habitação (20/12): moradia precária do Censo 2022 (paredes, cortiço, gente por quarto,
    // aluguel; functions/censo-moradia.js). Censo não muda: a cada 30 dias.
    id: 'censo_precarios',
    nome: 'Moradia precária (IBGE, Censo 2022)',
    intervaloDias: 30,
    coletar: (lugar) => require('./censo-moradia').coletarPrecarios(lugar),
  },
  {
    // Mapa da gestão, Dinheiro que chega (20/12): programas federais com prazo aberto hoje no Transferegov
    // (functions/programas-abertos.js). Prazos mudam: todo dia.
    id: 'programas_abertos',
    nome: 'Programas federais abertos (Transferegov)',
    intervaloDias: 1,
    coletar: (lugar) => require('./programas-abertos').coletarProgramasAbertos(lugar),
  },
  {
    // Mapa da gestão, Saneamento (20/12): lixo e limpeza urbana do SINISA (planilha anual baixada pelo robô de
    // arquivos; functions/sinisa-residuos.js). A cada 30 dias.
    id: 'sinisa_residuos',
    nome: 'Lixo e limpeza urbana (SINISA)',
    intervaloDias: 30,
    coletar: (lugar) => require('./sinisa-residuos').coletarResiduos(lugar),
  },
  {
    // Mapa da gestão, Saneamento (20/12): água e esgoto da rede pelo SINISA (planilhas anuais em .rar baixadas pelo
    // robô de arquivos; functions/sinisa-agua-esgoto.js). A cada 30 dias.
    id: 'sinisa_agua_esgoto',
    nome: 'Água e esgoto da rede (SINISA)',
    intervaloDias: 30,
    coletar: (lugar) => require('./sinisa-agua-esgoto').coletarAguaEsgoto(lugar),
  },
  {
    // Mapa da gestão, Agricultura (20/12): compras do PAA e cisternas pelo MI Social do MDS
    // (functions/agricultura-familiar.js). Mensal: a cada 7 dias.
    id: 'agricultura_familiar',
    nome: 'Agricultura familiar: PAA e cisternas (MDS)',
    intervaloDias: 7,
    coletar: (lugar) => require('./agricultura-familiar').coletarAgriculturaFamiliar(lugar),
  },
  {
    // Mapa da gestão, Assistência (20/12): serviço de convivência dos CRAS (SISC no MI Social do MDS;
    // functions/convivencia.js). Fecha a cada 4 meses: a cada 7 dias.
    id: 'convivencia_scfv',
    nome: 'Serviço de convivência dos CRAS (SISC, MDS)',
    intervaloDias: 7,
    coletar: (lugar) => require('./convivencia').coletarConvivencia(lugar),
  },
  // 23/12 (dono: "Coloque no app os dados novos e coloque na coleta por SP"): varredura de fontes oficiais
  {
    id: 'dengue_bairros',
    nome: 'Dengue e chikungunya por distrito e bairro (boletim da Secretaria Municipal de Saúde)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./dengue-bairros').coletarDengueBairros(lugar, op),
  },
  {
    id: 'sesau_samu_violencia',
    nome: 'SAMU e boletins de violência (Secretaria de Saúde de Alagoas)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./saude-boletins-al').coletarSaudeBoletinsAl(lugar, op),
  },
  {
    id: 'siope_indicadores',
    nome: 'Gasto por aluno e aplicação do Fundeb (SIOPE, FNDE)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./siope').coletarSiope(lugar, op),
  },
  {
    id: 'suas_atendimentos',
    nome: 'Atendimentos de CRAS, CREAS e Centro POP (RMA, MDS)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./suas-atendimentos').coletarSuasAtendimentos(lugar, op),
  },
  {
    id: 'sinarm_armas',
    nome: 'Armas de fogo (SINARM, Polícia Federal)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./sinarm').coletarSinarm(lugar, op),
  },
  {
    id: 'renaest_acidentes',
    nome: 'Acidentes de trânsito em todas as vias (RENAEST, Senatran)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./renaest').coletarRenaest(lugar, op),
  },
  {
    id: 'remedios_estoque',
    nome: 'Estoque de remédios da rede pública (BNAFAR, do Ministério da Saúde)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./remedios-estoque').coletarRemediosEstoque(lugar, op),
  },
  {
    id: 'trabalho_docente',
    nome: 'Professores: carga de trabalho e permanência (indicadores do Censo Escolar, INEP)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./trabalho-docente').coletarTrabalhoDocente(lugar, op),
  },
  {
    id: 'sinase_adolescentes',
    nome: 'Adolescentes em internação e semiliberdade (Levantamento Nacional do SINASE)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./sinase').coletarSinase(lugar, op),
  },
  {
    id: 'bairros_estrutura',
    nome: 'O que tem em cada bairro (Observatório da Cidade, da Prefeitura)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./bairros-estrutura').coletarBairrosEstrutura(lugar, op),
  },
  {
    id: 'pix_cidade',
    nome: 'Pix: o dinheiro que gira na cidade (Banco Central)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./pix-cidade').coletarPixCidade(lugar, op),
  },
  {
    id: 'saude_bairros',
    nome: 'Saúde por bairro (Análise da situação de saúde, da Secretaria Municipal de Saúde)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./saude-bairros').coletarSaudeBairros(lugar, op),
  },
  {
    id: 'ouvidoria_falabr',
    nome: 'Ouvidoria: o que a população reclama (Fala.BR, da Controladoria-Geral da União)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./ouvidoria').coletarOuvidoria(lugar, op),
  },
  {
    id: 'sipia_conselho_tutelar',
    nome: 'Conselho Tutelar: direitos violados (SIPIA, do Ministério dos Direitos Humanos)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./sipia').coletarSipia(lugar, op),
  },
  {
    id: 'lei_seca',
    nome: 'Operação Lei Seca (Detran/AL)',
    intervaloDias: 7,
    coletar: (lugar) => require('./lei-seca').coletarLeiSeca(lugar),
  },
  {
    id: 'bairros_populacao',
    nome: 'População por bairro (Observatório da Cidade)',
    intervaloDias: 7,
    coletar: (lugar, op) => require('./bairros-populacao').coletarBairrosPopulacao(lugar, op),
  },
  {
    // Mapa da gestão, Contas (20/12): gasto do Governo de Alagoas por secretaria, por área e a folha de cada órgão, pela
    // consulta avançada do Portal da Transparência de Alagoas (functions/despesa-estado.js). Diário. 23/12 (dono): a coleta não vai
    // mais ao portal; só monta a página com o pago por órgão que o robô do computador dele manda (pentefino_cache/.../portal_tipos).
    id: 'despesa_estado',
    nome: 'Gasto do Estado por secretaria (Transparência AL)',
    intervaloDias: 1,
    // ctx.db é uma função que devolve o banco (23/12: passar db direto deu "db.ref is not a function")
    coletar: (lugar, { db }) => require('./despesa-estado').coletarDespesaEstado(lugar, { db: typeof db === 'function' ? db() : db }),
  },
  {
    // Mapa da gestão, Dinheiro que chega (20/12): royalties e compensações (petróleo, minérios, hidrelétricas) recebidos
    // no ano, pelo balanço anual no Siconfi (functions/royalties.js). Balanço é anual: a cada 15 dias.
    id: 'royalties',
    nome: 'Royalties e compensações (Siconfi)',
    intervaloDias: 15,
    coletar: (lugar) => require('./royalties').coletarRoyalties(lugar),
  },
  {
    // Mapa da gestão, Meio ambiente e Agricultura (20/12): focos de queimada do INPE, satélite de referência, por ano e
    // no ano corrente (functions/queimadas.js). Meses fechados ficam guardados na própria fonte. A cada 3 dias.
    id: 'queimadas',
    nome: 'Focos de queimada (INPE)',
    intervaloDias: 3,
    coletar: (lugar, { antigo }) => require('./queimadas').coletarQueimadas(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Agricultura (20/12): crédito rural contratado (custeio, investimento, Pronaf), pela Matriz do
    // Crédito Rural do Banco Central (functions/credito-rural.js). Sai por mês: a cada 7 dias.
    id: 'credito_rural',
    nome: 'Crédito rural (Banco Central)',
    intervaloDias: 7,
    coletar: (lugar) => require('./credito-rural').coletarCreditoRural(lugar),
  },
  {
    // Mapa da gestão, Habitação (20/12): Minha Casa, Minha Vida (empreendimentos subsidiados e financiados com FGTS)
    // pelas bases abertas do Ministério das Cidades, robô de arquivos (functions/mcmv.js). Base trimestral: a cada 7 dias.
    id: 'mcmv',
    nome: 'Minha Casa, Minha Vida (Ministério das Cidades)',
    intervaloDias: 7,
    coletar: (lugar) => require('./mcmv').coletarMcmv(lugar),
  },
  {
    // Mapa da gestão, Economia e Turismo (20/12): passageiros, voos e carga dos aeroportos do estado, pelos Dados
    // Estatísticos da ANAC (functions/aeroporto.js). CSV de ~360 MB lido em fluxo, mensal: a cada 15 dias.
    id: 'aeroporto',
    nome: 'Aeroporto: passageiros e voos (ANAC)',
    intervaloDias: 15,
    coletar: (lugar) => require('./aeroporto').coletarAeroporto(lugar),
  },
  {
    // Mapa da gestão, Educação (20/12): VAAR do Fundeb, as 5 condições, os indicadores e o valor previsto, pelas
    // planilhas da página do Fundeb no FNDE (functions/vaar.js, robô de arquivos). Sai algumas vezes por ano: a cada 7 dias.
    id: 'vaar',
    nome: 'VAAR do Fundeb (FNDE)',
    intervaloDias: 7,
    coletar: (lugar) => require('./vaar').coletarVaar(lugar),
  },
  {
    // Mapa da gestão, Economia e Turismo (20/12): prestadores de turismo no Cadastur (hotéis e pousadas, agências,
    // guias, restaurantes...), planilhas trimestrais do Ministério do Turismo (functions/cadastur.js): a cada 15 dias.
    id: 'cadastur',
    nome: 'Turismo: prestadores no Cadastur',
    intervaloDias: 15,
    coletar: (lugar) => require('./cadastur').coletarCadastur(lugar),
  },
  {
    // Mapa da gestão, Cultura (20/12): projetos da Lei Rouanet na cidade e no estado, pela API aberta do SALIC
    // (functions/rouanet.js). Muda a cada semana: a cada 7 dias.
    id: 'rouanet',
    nome: 'Lei Rouanet: projetos (SALIC)',
    intervaloDias: 7,
    coletar: (lugar) => require('./rouanet').coletarRouanet(lugar),
  },
  {
    // Mapa da gestão, Agricultura (20/12): preços agrícolas do mês (varejo, atacado e o que o produtor recebe) e safra
    // de cana do estado, pelos arquivos abertos da Conab (functions/conab.js). Preço mensal: a cada 7 dias.
    id: 'conab_agro',
    nome: 'Preços agrícolas e cana (Conab)',
    intervaloDias: 7,
    coletar: (lugar) => require('./conab').coletarConab(lugar),
  },
  {
    // Mapa da gestão, Direitos (20/12): denúncias do Disque 100 (dados abertos do Ministério dos Direitos Humanos),
    // CSV de centenas de MB por publicação lido em fluxo; publicação já lida fica no cache da fonte (functions/disque100.js).
    id: 'disque100',
    nome: 'Disque 100: denúncias de violação de direitos',
    intervaloDias: 7,
    coletar: (lugar, { antigo }) => require('./disque100').coletarDisque100(lugar, { antigo }),
  },
  {
    // Mapa da gestão (dono 20/12, "Claro que quero"): IPS Brasil não tem planilha; o robô lê o PDF do relatório geral
    // mais novo (capitais, estados e Brasil) pelo robô de arquivos (baixa, lê e apaga). functions/ips-brasil.js
    id: 'ips_brasil',
    nome: 'Índice de Progresso Social (IPS Brasil)',
    intervaloDias: 7,
    versao: 1,
    coletar: (lugar) => require('./ips-brasil').coletarIps(lugar),
  },
  {
    // Mapa da gestão (20/12): IDSC-BR; a base inteira da edição vem dentro da página oficial (functions/idsc.js)
    id: 'idsc',
    nome: 'Desenvolvimento sustentável das cidades (IDSC-BR)',
    intervaloDias: 7,
    versao: 1,
    coletar: (lugar) => require('./idsc').coletarIdsc(lugar),
  },
  {
    // Mapa da gestão (dono 20/12): empresas abertas, fechadas e MEI pela base mensal do CNPJ (Receita, ~5 GB lidos em
    // fluxo, só contagens do estado). A pasta do mês já lida fica no cache da fonte. functions/empresas-cnpj.js
    id: 'empresas_cnpj',
    nome: 'Empresas abertas, fechadas e MEI (Receita Federal)',
    intervaloDias: 7,
    versao: 1,
    coletar: (lugar, { antigo }) => require('./empresas-cnpj').coletarEmpresasCnpj(lugar, { antigo }),
  },
  {
    // Mapa da gestão (dono 20/12): tempo para abrir empresa. O site do Mapa de Empresas tem trava contra robôs (não furar):
    // quem vê a página envia o boletim quadrimestral em PDF e o robô lê os enviados. functions/mapa-empresas.js
    id: 'tempo_abertura',
    nome: 'Tempo para abrir empresa (Mapa de Empresas)',
    intervaloDias: 1,
    versao: 1,
    coletar: (lugar) => require('./mapa-empresas').coletarTempoAbertura(lugar),
  },
  {
    // Mapa da gestão (dono 20/12): ENEM por escola. Microdados do ENEM do INEP (RESULTADOS, ~490 MB compactado em
    // Deflate64, aberto pelo 7z), só contagens e médias do estado. Mesmo arquivo = nada a baixar. functions/enem.js
    id: 'enem_escolas',
    nome: 'ENEM por escola (INEP)',
    intervaloDias: 7,
    versao: 1,
    coletar: (lugar, { antigo }) => require('./enem').coletarEnem(lugar, { antigo }),
  },
  {
    // Mapa da gestão (dono 20/12): vulnerabilidade social (IVS) e IDHM do IPEA (ivs.ipea.gov.br, API da própria página):
    // estado pela PNAD (até 2024) com série; cidade só pelo Censo 2010, guardada na fonte. functions/ivs.js
    id: 'ivs_idhm',
    nome: 'Vulnerabilidade social (IVS) e IDHM (IPEA)',
    intervaloDias: 30,
    versao: 1,
    coletar: (lugar, { antigo }) => require('./ivs').coletarIvs(lugar, { antigo }),
  },
  {
    // Mapa da gestão (dono 20/12): insegurança alimentar. Estado pela PNAD (SIDRA 9552); cidade pelo CadÚnico (MI Social,
    // famílias em insegurança grave). functions/seguranca-alimentar.js
    id: 'seguranca_alimentar',
    nome: 'Insegurança alimentar (IBGE e MDS)',
    intervaloDias: 30,
    versao: 1,
    coletar: (lugar) => require('./seguranca-alimentar').coletarSegurancaAlimentar(lugar),
  },
  {
    // Mapa da gestão (dono 20/12): qualidade da água de beber (SISAGUA, controle mensal). O portal da Saúde só abre do
    // Brasil (SO_DO_BRASIL); arquivo grande lido em fluxo (PESADAS). functions/sisagua.js
    id: 'sisagua',
    nome: 'Qualidade da água de beber (SISAGUA)',
    intervaloDias: 7,
    versao: 2, // 20/12: arquivo resumido (campo e valor)
    coletar: (lugar, { antigo }) => require('./sisagua').coletarSisagua(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Pessoas (dono 20/12): empregos públicos por cidade e esfera, ano a ano (IPEA, Atlas do Estado
    // Brasileiro, RAIS). Arquivos CSV pequenos achados pela lista de cada série. Anual. functions/empregos-publicos.js
    id: 'empregos_publicos',
    nome: 'Empregos públicos (Atlas do Estado, IPEA)',
    intervaloDias: 30,
    coletar: (lugar) => require('./empregos-publicos').coletarEmpregosPublicos(lugar),
  },
  {
    // Mapa da gestão, Mobilidade (dono 20/12): acidentes nas rodovias federais (PRF). CSV por ano no Google Drive, com
    // o link na página de dados abertos da PRF; robô de arquivos (baixa, lê e apaga). Mensal. functions/acidentes-prf.js
    id: 'acidentes_prf',
    nome: 'Acidentes nas rodovias federais (PRF)',
    intervaloDias: 7,
    coletar: (lugar) => require('./acidentes-prf').coletarAcidentesPrf(lugar),
  },
  {
    // Mapa da gestão, Meio ambiente (dono 20/12): cobertura do solo e desmatamento por cidade (MapBiomas, Coleção 11).
    // Duas planilhas grandes (cobertura ~78 MB no Drive, desmatamento ~32 MB): robô de arquivos, só as linhas do
    // estado (PESADAS; o botão manda para a coleta diária). Anual. functions/mapbiomas.js
    id: 'mapbiomas',
    nome: 'Cobertura do solo e desmatamento (MapBiomas)',
    intervaloDias: 30,
    coletar: (lugar) => require('./mapbiomas').coletarMapbiomas(lugar),
  },
  {
    // Mapa da gestão, Cultura (dono 20/12): patrimônio tombado pelo IPHAN. Planilha "Lista dos Bens Tombados e
    // Processos em Andamento" achada pela API do site do IPHAN; robô de arquivos. functions/patrimonio-iphan.js
    id: 'patrimonio_iphan',
    nome: 'Patrimônio tombado (IPHAN)',
    intervaloDias: 7,
    coletar: (lugar) => require('./patrimonio-iphan').coletarPatrimonio(lugar),
  },
  {
    // Mapa da gestão, Agricultura (20/12): calendário de plantio com risco climático (ZARC), Tábua de risco da safra
    // no portal de dados do Ministério da Agricultura; CSV do Brasil lido em fluxo, só o estado. functions/zarc.js
    id: 'zarc',
    nome: 'Calendário de plantio (ZARC)',
    intervaloDias: 7,
    coletar: (lugar, { antigo } = {}) => require('./zarc').coletarZarc(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Contas e controle (20/12): sanções em vigor no CEIS e CNEP da CGU (arquivo do dia do Portal da
    // Transparência), só contagens por quem pune; nada de nome de quem foi punido. functions/cgu-sancoes.js
    id: 'sancoes_cgu',
    nome: 'Empresas punidas e impedidas (CGU)',
    intervaloDias: 1,
    coletar: (lugar) => require('./cgu-sancoes').coletarSancoes(lugar),
  },
  {
    // Mapa da gestão, Agricultura e pesca (20/12): pescadores do Registro Geral da Pesca, pelo Boletim do RGP Volume II
    // (PDF anual do Ministério da Pesca, tabelas por cidade); robô de arquivos. functions/rgp.js
    id: 'rgp_pesca',
    nome: 'Pescadores registrados (RGP)',
    intervaloDias: 30,
    coletar: (lugar) => require('./rgp').coletarRgp(lugar),
  },
  {
    // Mapa da gestão, Segurança (20/12): Anuário Brasileiro de Segurança Pública (FBSP), planilha anual achada no
    // repositório do FBSP (DSpace); robô de arquivos; só por estado. functions/fbsp.js
    id: 'anuario_fbsp',
    nome: 'Anuário de Segurança Pública (FBSP)',
    intervaloDias: 30,
    coletar: (lugar) => require('./fbsp').coletarFbsp(lugar),
  },
  {
    // Mapa da gestão, Contas e controle (20/12): ranking de transparência do PNTP (Atricon e tribunais de contas), zip de
    // dados abertos no CDN da Atricon lido por faixa (só a planilha de avaliações). functions/pntp.js
    id: 'transparencia_pntp',
    nome: 'Ranking de transparência (PNTP)',
    intervaloDias: 7,
    coletar: (lugar, { antigo } = {}) => require('./pntp').coletarPntp(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Meio ambiente (20/12): balneabilidade das praias (relatório semanal REAB do IMA-AL, PDF achado
    // pela lista do próprio site); robô de arquivos; relatório lido fica no cache da fonte. functions/balneabilidade.js
    id: 'balneabilidade',
    nome: 'Praias próprias e impróprias (IMA-AL)',
    intervaloDias: 1,
    coletar: (lugar, { antigo } = {}) => require('./balneabilidade').coletarBalneabilidade(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Arrecadação (21/12): índice efetivo do ICMS (parte de cada prefeitura no ICMS repartido), ranking
    // das cidades do estado e comparação com o ano anterior. Toca todas as prefeituras: uma vez por semana.
    id: 'indice_icms',
    nome: 'Índice do ICMS dos municípios',
    intervaloDias: 7,
    coletar: (lugar) => indiceIcms(lugar),
  },
  {
    // Mapa da gestão, Saúde (21/12): Vigitel, fatores de risco de doenças crônicas nas capitais (functions/vigitel.js).
    // Anual; zip de ~90 MB. Arquivo igual ao anterior: reaproveita as somas guardadas.
    id: 'vigitel',
    nome: 'Fatores de risco nas capitais (Vigitel)',
    intervaloDias: 7,
    coletar: (lugar, { antigo } = {}) => require('./vigitel').coletarVigitel(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Saúde (21/12): internações e mortes por síndrome respiratória grave (SIVEP-Gripe, functions/srag.js).
    // Portal da Saúde só abre do Brasil; arquivo do ano sai toda semana: coleta diária com o arquivo guardado.
    id: 'srag',
    nome: 'Síndrome respiratória grave (SRAG)',
    intervaloDias: 1,
    coletar: (lugar, { antigo } = {}) => require('./srag').coletarSrag(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Saúde (21/12): Farmácia Popular e Dignidade Menstrual por estado, pelo boletim mensal em PDF
    // (functions/farmacia-popular.js, robô de arquivos). Boletim igual ao anterior não é baixado de novo.
    id: 'farmacia_popular',
    nome: 'Farmácia Popular (boletim do Ministério)',
    intervaloDias: 3,
    coletar: (lugar, { antigo } = {}) => require('./farmacia-popular').coletarFarmaciaPopular(lugar, { antigo }),
  },
  {
    // Mapa da gestão, Economia (21/12): internet fixa da Anatel (acessos por 100 domicílios, fibra, velocidade,
    // empresas), lendo só dois arquivos do zip de ~1 GB por pedaço (functions/anatel.js). Arquivo igual: não baixa de novo.
    id: 'internet_anatel',
    nome: 'Internet fixa (Anatel)',
    intervaloDias: 3,
    coletar: (lugar, { antigo } = {}) => require('./anatel').coletarAnatel(lugar, { antigo }),
  },
  {
    // Mapa da gestão (21/12): falta de luz, DEC (horas sem luz) e FEC (vezes que caiu) da ANEEL, da distribuidora do
    // estado, comparada com as dos outros estados, e os conjuntos (bairros/regiões) dela (functions/aneel.js).
    id: 'energia_aneel',
    nome: 'Falta de luz (ANEEL)',
    intervaloDias: 3,
    coletar: (lugar, { antigo } = {}) => require('./aneel').coletarAneel(lugar, { antigo }),
  },
]

/* ------------------------------------------------------------------ rodada */
/* Encurtar a coleta (dono 11/12): antes as 16 fontes rodavam uma depois da outra e uma fonte travada (SISVAN)
 * segurava todas: a coleta passava de 2 horas e era cortada sem gravar o resto. Agora:
 *  - as fontes rodam ao mesmo tempo; só as do mesmo site ficam na mesma fila (TABNET do DATASUS: uma de cada vez);
 *  - cada fonte tem um limite de tempo; passou, fica o último dado bom e o erro diz que demorou;
 *  - o registro mostra cada fonte terminando, com o tempo dela. */
const FILAS = { sinasc: 'tabnet', sih: 'tabnet', sia: 'tabnet', sim: 'tabnet', siscan: 'tabnet',
  rx_hospitais: 'tabnet', rx_estrutura: 'tabnet', rx_producao: 'tabnet', rx_evitaveis: 'tabnet', rx_vida: 'tabnet', rx_doencas: 'tabnet', rx_cancer: 'tabnet', homicidios: 'tabnet', transito_obitos: 'tabnet' }
const DEPOIS = { comparacao: 'rx_aps', pni: 'sinasc', educacao_gasto: 'transferencias_federais' } // a vacinação usa os nascidos vivos; a merenda vem das transferências
// raio-x: na sonda de 11/12 cada fonte levou de 2 a 90 segundos; o limite dá folga sem passar da trava da coleta diária
const LIMITE_MIN = { sipia_conselho_tutelar: 2, saude_bairros: 2, ouvidoria_falabr: 10, remedios_estoque: 25, trabalho_docente: 12, sinase_adolescentes: 2, bairros_estrutura: 4, pix_cidade: 5, comparacao: 20, lei_seca: 3, dengue_bairros: 8, sesau_samu_violencia: 12, siope_indicadores: 5, suas_atendimentos: 30, sinarm_armas: 8, renaest_acidentes: 55, bairros_populacao: 3, indice_icms: 25, pni: 40, sisvan: 60, educacao_inep: 20, repasses_estado: 15, cadunico: 15, emendas: 15,
  rx_hospitais: 3, rx_estrutura: 3, rx_producao: 3, rx_evitaveis: 2, rx_vida: 3, rx_doencas: 4, rx_cancer: 2, rx_aps: 3, rx_planos: 3,
  transferencias_federais: 8, convenios_federais: 5, beneficios_federais: 5, compras_pncp: 8, pente_fino: 75, educacao_gasto: 5, emprego_caged: 45, seguranca_sinesp: 20, cauc: 5, obras_federais: 12, emendas_pix: 12, cvli_bairros: 5, educacao_aprendizagem: 10, contas_mandato: 8, chuva_defesa_civil: 3, boletins_sesau: 12, presidios: 6, homicidios: 3, guarda_municipal: 4, risco_geologico: 3, seca_monitor: 2, frota_veiculos: 4, transito_obitos: 3, censo_favelas: 3, censo_saneamento: 3, arrecadacao_propria: 3, servidores_vinculo: 3, munic_estrutura: 5, producao_agro: 3, empresas_cempre: 3, desemprego_pnad: 2, comex: 4, fundo_a_fundo: 6, propostas_convenio: 6, previdencia_isp: 4, ifgf: 5, divida_ativa: 4, impostos_comparados: 6, censo_precarios: 4, programas_abertos: 8, sinisa_residuos: 6, sinisa_agua_esgoto: 8, agricultura_familiar: 5, convivencia_scfv: 5, despesa_estado: 25, royalties: 4, queimadas: 10, credito_rural: 8, mcmv: 5, aeroporto: 25, vaar: 5, cadastur: 10, rouanet: 5, conab_agro: 5, disque100: 45, ips_brasil: 6, idsc: 5, empresas_cnpj: 55, tempo_abertura: 4, enem_escolas: 50, ivs_idhm: 20, seguranca_alimentar: 5, sisagua: 45, empregos_publicos: 5, acidentes_prf: 15, mapbiomas: 20, patrimonio_iphan: 4, zarc: 30, sancoes_cgu: 6, rgp_pesca: 10, anuario_fbsp: 6, transparencia_pntp: 8, balneabilidade: 10 }
const LIMITE_PADRAO = 10
/** 17/12 (dono: "Pode consertar", obras federais): um único número inválido (NaN ou infinito) em qualquer fonte fazia o
 * banco recusar o dado inteiro ("value argument contains NaN") e a fonte ficava sem atualizar. Antes de gravar, todo número
 * inválido vira vazio (null) e o registro conta quantos foram tirados; o resto do dado bom é gravado. */
function semNumeroInvalido(v) {
  let n = 0
  const limpar = (x) => {
    if (typeof x === 'number') { if (Number.isFinite(x)) return x; n++; return null }
    if (Array.isArray(x)) return x.map((y) => (y === undefined ? null : limpar(y)))
    if (x && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype) {
      const o = {}
      // 21/12: campo undefined (ex.: cidades só no governo) derrubava a gravação ("value argument contains undefined")
      for (const [k, y] of Object.entries(x)) if (y !== undefined) o[k] = limpar(y)
      return o
    }
    return x
  }
  const valor = limpar(v)
  return { valor, trocados: n }
}
const seg = (t) => `${Math.round((Date.now() - t) / 1000)}s`
const hora = () => new Date().toISOString().slice(11, 19)

/** Fonte semanal: só pula a coleta se o último dado é bom e COMPLETO. 16/12: antes o dado pela metade (fonte reserva,
 *  como o Bolsa Família no lugar do CadÚnico, ou cidades ainda sendo lidas, "parcial") ficava 7 dias sem tentar de novo. */
/* 19/12 (dono: "não vejo nada que já entrou"): robô que ganhou dado novo e só roda a cada 7 dias deixava o cartão
 * novo vazio por até uma semana. Cada fonte pode ter uma versão (versao); mudou a versão, coleta na próxima rodada. */
function precisaColetar(f, ja, agora = Date.now()) {
  if (!f.intervaloDias) return true
  if (!ja || !ja.coletado_em || ja.erro || ja.parcial || ja.tentar_amanha) return true
  if (f.versao && ja.versao_robo !== f.versao) return true
  return agora - ja.coletado_em >= f.intervaloDias * 864e5
}

/** Promessa com limite de tempo: passou, rejeita com uma mensagem simples. */
function comLimite(p, min, nome) {
  let t
  const limite = new Promise((ok, falha) => { t = setTimeout(() => falha(new Error(`${nome} demorou mais de ${min} minutos; ficou o último dado`)), min * 60e3) })
  return Promise.race([p, limite]).finally(() => clearTimeout(t))
}

async function coletarInstituicao(inst, grupo, agora, soFontes, { fator = 1, log = console.log, fontes = FONTES, lugarPronto } = {}) {
  const lista = soFontes ? [].concat(soFontes) : null
  const base = `instituicoes_extensoes/${inst}/indicadores`
  const resumo = { inst, ok: [], falhou: [], tempos: {}, seguidas: {} }
  if (!lista) RESUMOS.set(inst, resumo)
  let lugar
  try { lugar = lugarPronto || await acharLugar(grupo) } catch (x) { lugar = { erro: `IBGE fora do ar: ${x.message}` } }
  if (lugar.erro) {
    const jaL = (await db().ref(`${base}/lugar`).get().catch(() => null))?.val() || {}
    const n = lista ? jaL.falhas_seguidas || 0 : (jaL.falhas_seguidas || 0) + 1
    await db().ref(`${base}/lugar`).update({ erro: lugar.erro, tentativa_em: agora, falhas_seguidas: n, falhou_desde: jaL.falhou_desde || agora })
    resumo.falhou.push(`lugar: ${lugar.erro}`)
    resumo.seguidas.lugar = { n, desde: jaL.falhou_desde || agora, ultimo_bom: jaL.achado_em || null }
    return resumo
  }
  await db().ref(`${base}/lugar`).set({ ...lugar, tentativa_em: agora, achado_em: agora }).catch(() => undefined)

  // 15/12 (dono): fonte que caiu por conexão ou site fora do ar ganha uma segunda chance no fim desta mesma rodada
  // (só na coleta inteira; limite de tempo não repete, para a coleta não passar da hora)
  const segunda = []
  async function uma(f, ultima = false) {
    // 20/12: fonte de arquivo grande espera a vez (no máximo PESADAS_JUNTAS ao mesmo tempo, somando as instituições)
    const pesada = PESADAS.includes(f.id)
    if (pesada) await vagaPesada()
    EM_CURSO.set(`${inst} ${f.id}`, Date.now())
    // 20/12: nada que aconteça numa fonte (nem erro fora do esperado) sobe e para as outras
    try { return await umaDeVerdade(f, ultima) }
    catch (x) { resumo.falhou.push(`${f.id}: ${String(x && x.message || x).slice(0, 300)}`); log(`[${hora()}] ${inst} ${f.id}: ERRO fora do esperado ${x && x.message}`) }
    finally { EM_CURSO.delete(`${inst} ${f.id}`); if (pesada) soltarPesada() }
  }
  async function umaDeVerdade(f, ultima) {
    // fonte que muda pouco (ex.: INEP, uma vez por ano): só roda de novo depois de intervaloDias
    if (f.intervaloDias && !lista) {
      const ja = (await db().ref(`${base}/${f.id}`).get().catch(() => null))?.val()
      if (!precisaColetar(f, ja, agora)) { resumo.ok.push(`${f.id} (ainda vale)`); return }
    }
    const t0 = Date.now()
    const min = Math.max(1, Math.round((LIMITE_MIN[f.id] || LIMITE_PADRAO) * fator))
    try {
      const antigo = (await db().ref(`${base}/${f.id}`).get()).val()
      const ctx = { grupo, antigo, base, db, limiteMs: min * 60e3 }
      const tarefa = ISOLAR() && PESADAS.includes(f.id) ? noFilho(f, lugar, ctx) : f.coletar(lugar, ctx)
      const d = await comLimite(tarefa, min, f.nome).catch((x) => { if (tarefa.parar && /demorou mais de/.test(x.message)) tarefa.parar(); throw x })
      // dado bom: grava por cima, com a data da coleta
      const limpo = semNumeroInvalido(d)
      if (limpo.trocados) log(`[${hora()}] ${inst} ${f.id}: ${limpo.trocados} número(s) inválido(s) da fonte ficaram vazios`)
      await db().ref(`${base}/${f.id}`).set({ ...limpo.valor, nome: f.nome, local_nome: lugar.tipo === 'municipio' ? `${lugar.nome} (${lugar.uf})` : lugar.nome, local_codigo: lugar.codigo, ...(f.versao ? { versao_robo: f.versao } : {}), coletado_em: Date.now(), tentativa_em: Date.now() })
      resumo.ok.push(f.id)
      log(`[${hora()}] ${inst} ${f.id}: ok (${seg(t0)})`)
      // B1-07: valor novo pago (emenda, repasse) vira alerta no painel + celular (+ WhatsApp na finalização)
      try {
        const n = await require('./alertas').gerarAlertas(inst, f.id, antigo, limpo.valor)
        if (n) resumo.ok.push(`${f.id}: ${n} alerta(s) de recurso`)
      } catch (x) { resumo.falhou.push(`alertas ${f.id}: ${x.message}`) }
    } catch (x) {
      // falhou: o último dado bom fica; só marca a tentativa e o erro
      const erro = String(x.message || x).slice(0, 300)
      // 19/12: falta de memória também não repete (a 2ª tentativa derrubava a coleta inteira)
      if (!lista && !ultima && !/demorou mais de|de memória/.test(erro)) {
        segunda.push(f)
        log(`[${hora()}] ${inst} ${f.id}: falhou (${seg(t0)}), tenta de novo no fim da rodada: ${erro}`)
        resumo.tempos[f.id] = Math.round((Date.now() - t0) / 1000)
        return
      }
      // 15/12 (dono): conta as coletas seguidas que falharam; na 3ª a conferência avisa o dono (conferencia-coleta.js).
      // "Atualizar agora" (só algumas fontes) não conta; o dado bom (set acima) zera a conta.
      const ja = (await db().ref(`${base}/${f.id}`).get().catch(() => null))?.val() || {}
      const n = lista ? ja.falhas_seguidas || 0 : (ja.falhas_seguidas || 0) + 1
      const desde = ja.falhou_desde || Date.now()
      await db().ref(`${base}/${f.id}`).update({ tentativa_em: Date.now(), erro, ...(lista ? {} : { falhas_seguidas: n, falhou_desde: desde }) }).catch(() => undefined)
      resumo.falhou.push(`${f.id}: ${erro}`)
      resumo.seguidas[f.id] = { n, desde, agora: Date.now(), ultimo_bom: ja.coletado_em || null }
      log(`[${hora()}] ${inst} ${f.id}: ERRO (${seg(t0)}) ${erro}${n ? ` · ${n}ª coleta seguida com falha` : ''}`)
    }
    resumo.tempos[f.id] = Math.round((Date.now() - t0) / 1000)
  }

  // filas: fontes do mesmo site em sequência; filas diferentes ao mesmo tempo
  const escolhidas = fontes.filter((f) => !lista || lista.includes(f.id))
  const feitas = {}
  const filas = {}
  for (const f of escolhidas) (filas[FILAS[f.id] || f.id] ||= []).push(f)
  await Promise.all(Object.values(filas).map(async (fila) => {
    for (const f of fila) {
      const antes = DEPOIS[f.id] && feitas[DEPOIS[f.id]]
      feitas[f.id] = (async () => { if (antes) await antes.catch(() => undefined); await uma(f) })()
      await feitas[f.id]
    }
  }))
  if (segunda.length) {
    await new Promise((ok) => setTimeout(ok, Number(process.env.COLETA_ESPERA_MS ?? 60e3)))
    for (const f of segunda) await uma(f, true)
  }
  // Modelo A (dono 23/12): com os dados novos no banco, refaz a leitura pronta de cada quadro (o que está acontecendo, o que
  // mudou, previsão) e guarda os valores do dia. Falha aqui não mexe no dado coletado.
  try {
    const l = await require('./leitura').gravarLeituras(inst, { fontes: lista || undefined })
    for (const e of l.falhou) log(`[${hora()}] ${inst} leitura ${e}`)
    // Modelos A + C (dono 23/12): o que mudou junto com cada piora, e se cada cobrança deu resultado
    const p = await require('./porque').gravarPorques(inst, { prontas: l.prontas, avisar: (uid, titulo, texto) => require('./alertas').push([uid], titulo, texto, './#cobrancas') })
    for (const e of p.falhou) log(`[${hora()}] ${inst} ${e}`)
  } catch (x) { log(`[${hora()}] ${inst} leitura: ERRO ${x.message}`) }
  return resumo
}

// 20/12: a coleta morreu sem memória 6 vezes em 19/12 e o PNI (lido à parte) não era o culpado. Para achar a fonte:
// EM_CURSO diz o que está rodando; coleta-rodar.js escreve a memória e essa lista a cada 15 s.
const EM_CURSO = new Map()
// 20/12 (dono: "ache o problema", "crie trava nas falhas"): com ~30 fontes ao mesmo tempo, as que baixam arquivo grande
// (vacinação, nutrição, escolas, segurança, emprego, CadÚnico, CNES...) enchiam os 4 GiB em 2 minutos e a coleta morria.
// Agora essas rodam no máximo 2 de cada vez (as pequenas continuam juntas). Fonte nova que baixa arquivo grande entra aqui.
const PESADAS = ['ouvidoria_falabr', 'remedios_estoque', 'comparacao', 'renaest_acidentes', 'suas_atendimentos', 'energia_aneel', 'internet_anatel', 'srag', 'vigitel', 'pni', 'sisvan', 'educacao_inep', 'educacao_aprendizagem', 'seguranca_sinesp', 'emprego_caged', 'cadunico',
  'cnes', 'leitos', 'boletins_sesau', 'obras_federais', 'cvli_bairros', 'sinasc', 'emendas', 'repasses_estado', 'presidios',
  // 20/12: as fontes novas do mapa que baixam arquivo grande (Disque 100 ~2 GB, ANAC 360 MB, INPE, Senatran, SINISA, MCMV...)
  'disque100', 'aeroporto', 'queimadas', 'frota_veiculos', 'mcmv', 'sinisa_residuos', 'sinisa_agua_esgoto', 'ifgf', 'cadastur', 'conab_agro', 'ips_brasil', 'idsc', 'empresas_cnpj', 'enem_escolas', 'ivs_idhm', 'sisagua', 'acidentes_prf', 'mapbiomas', 'zarc', 'rgp_pesca', 'balneabilidade']
const PESADAS_JUNTAS = Number(process.env.COLETA_PESADAS_JUNTAS || 2)
let pesadasRodando = 0
const filaPesadas = []
const vagaPesada = () => (pesadasRodando < PESADAS_JUNTAS ? (pesadasRodando++, Promise.resolve()) : new Promise((ok) => filaPesadas.push(ok)))
const soltarPesada = () => { const prox = filaPesadas.shift(); if (prox) prox(); else pesadasRodando-- }
/* 20/12 (dono: "não deixe nenhuma coleta derrubar o resto da coleta inteira durante a coleta"): no domingo a coleta de
 * São Paulo morreu (código 137, falta de memória) com escolas + SISVAN + CadÚnico baixando juntos, e TODAS as fontes
 * que ainda faltavam ficaram para a hora seguinte. Agora, no job, cada fonte de arquivo grande roda num processo separado
 * (coleta-filho.js, um por fonte, que serve as instituições e guarda o download para todas). Se esse processo estourar a
 * memória ou quebrar, só aquela fonte falha (fica o último dado bom); o processo principal e as outras fontes seguem. */
const ISOLAR = () => process.env.COLETA_ISOLAR === '1' && process.env.COLETA_FILHO !== '1'
const FILHOS = new Map()
let pedidoN = 0
function filhoDa(id) {
  let c = FILHOS.get(id)
  if (c && c.vivo) return c
  const { fork } = require('child_process')
  const env = { ...process.env, COLETA_FILHO: '1', NODE_OPTIONS: '' }
  const proc = fork(require('path').join(__dirname, 'coleta-filho.js'), [id], {
    env, serialization: 'advanced', execArgv: [`--max-old-space-size=${Number(process.env.COLETA_FILHO_MB || 3072)}`] })
  c = { proc, vivo: true, pendentes: new Map() }
  proc.on('message', (m) => {
    const p = m && c.pendentes.get(m.n)
    if (!p) return
    c.pendentes.delete(m.n)
    if (m.erro !== undefined) p.falha(new Error(m.erro)); else p.ok(m.dado)
  })
  proc.on('exit', (cod, sinal) => {
    c.vivo = false
    if (FILHOS.get(id) === c) FILHOS.delete(id)
    const memoria = sinal === 'SIGKILL' || cod === 137 || cod === 134 || sinal === 'SIGABRT'
    const msg = memoria ? 'a fonte passou do limite de memória e parou sozinha; as outras fontes continuaram'
      : `o processo da fonte parou (código ${cod ?? sinal}); as outras fontes continuaram`
    for (const p of c.pendentes.values()) p.falha(new Error(msg))
    c.pendentes.clear()
  })
  proc.on('error', () => undefined)
  FILHOS.set(id, c)
  return c
}
function noFilho(f, lugar, ctx) {
  const c = filhoDa(f.id)
  const n = ++pedidoN
  const p = new Promise((ok, falha) => c.pendentes.set(n, { ok, falha }))
  try { c.proc.send({ n, lugar, grupo: ctx.grupo, antigo: ctx.antigo, base: ctx.base, limiteMs: ctx.limiteMs }) }
  catch (x) { c.pendentes.delete(n); return Promise.reject(new Error(`não abriu o processo da fonte: ${x.message}`)) }
  p.parar = () => { if (c.pendentes.size <= 1 && c.vivo) { try { c.proc.kill('SIGKILL') } catch { /* já parou */ } } }
  return p
}
/** Fim da coleta: fecha os processos das fontes (um download pendurado não segura o job). */
function fecharFilho(id) { const c = FILHOS.get(id); FILHOS.delete(id); if (c) try { c.proc.kill('SIGKILL') } catch { /* já parou */ } }
function fecharFilhos() { for (const c of FILHOS.values()) { try { c.proc.kill('SIGKILL') } catch { /* já parou */ } } FILHOS.clear() }
// resumo de cada instituição desde o começo: se o job chegar perto do limite de tempo, coleta-rodar.js fecha com o que já tem
const RESUMOS = new Map()

// Fontes com robô próprio (não rodam na coleta geral das 6h; têm workflow só delas). Dono 21/12: o pente-fino dos
// contratos "tem que ter um robô só pra isso" (.github/workflows/pente-fino.yml pede ao job de São Paulo FONTES=pente_fino).
const ROBO_PROPRIO = ['pente_fino']
async function rodada(soInst, opcoes) {
  const pedidas = (opcoes && opcoes.fontes) || FONTES
  opcoes = { ...(opcoes || {}), fontes: pedidas.filter((f) => (opcoes && opcoes.comRoboProprio) || !ROBO_PROPRIO.includes(f.id)) }
  delete opcoes.comRoboProprio
  const clientes = Object.values((await db().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo)
  const grupos = {}
  for (const c of clientes) (grupos[instituicaoDe(c)] ||= []).push(c)
  const agora = Date.now()
  // 27/12: dólar do dia para o gasto do Timi; se falhar, fica a última cotação guardada
  if (!soInst) await require('./dolar').guardarDolar(db(), agora).catch((x) => console.log(`dólar do dia não veio: ${String(x && x.message || x).slice(0, 200)}`))
  // instituições ao mesmo tempo também (os arquivos grandes são baixados uma vez só e servem a todas)
  // 20/12: uma instituição que quebrar não derruba a das outras
  return Promise.all(Object.entries(grupos).filter(([inst]) => !soInst || inst === soInst)
    .map(([inst, grupo]) => coletarInstituicao(inst, grupo, agora, null, opcoes)
      .catch((x) => ({ inst, ok: [], falhou: [`coleta da instituição: ${String(x && x.message || x).slice(0, 300)}`], tempos: {}, seguidas: {} }))))
}

/** "Atualizar agora" (botão do WhatsApp, Modelo B): roda só uma fonte de uma instituição, na hora. */
async function coletarFonteAgora(inst, fonteId, opcoes) {
  const clientes = Object.values((await db().ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo && instituicaoDe(c) === inst)
  if (!clientes.length) return { inst, ok: [], falhou: ['cliente não achado'] }
  // 16/12: o botão (site e WhatsApp) roda fora do Brasil; site que só abre do Brasil e já tem dado bom fica para as 6h
  const pulei = []
  const lista = []
  for (const f of [].concat(fonteId)) {
    const ja = !naBrasil() && SO_DO_BRASIL.includes(f) ? (await db().ref(`instituicoes_extensoes/${inst}/indicadores/${f}`).get()).val() : null
    if (ja && ja.coletado_em) pulei.push(`${f} (atualiza na coleta das 6h)`); else lista.push(f)
  }
  if (!lista.length) return { inst, ok: pulei, falhou: [] }
  const r = await coletarInstituicao(inst, clientes, Date.now(), lista, opcoes)
  r.ok.push(...pulei)
  return r
}

/* Botão "Atualizar agora" da tela Dados públicos (pedido do dono 06/12). Quem está logado e é membro ativo da
 * instituição pede; roda na hora só as fontes daquele quadro. Uma vez a cada 5 minutos por fonte, para não sobrecarregar
 * os sites do governo. */
const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site']
// no botão, cada fonte pode usar até metade do limite da coleta diária (a função tem 30 minutos no total)
const FATOR_BOTAO = 0.5
const SO_COLETA_DIARIA = ['sisvan', 'ouvidoria_falabr', 'remedios_estoque', 'renaest_acidentes', 'suas_atendimentos', 'emprego_caged', 'seguranca_sinesp', 'empresas_cnpj', 'enem_escolas', 'mapbiomas', 'zarc'] // 20/12: base do CNPJ (~5 GB) também vai para o job // arquivos grandes do Ministério: quem lê é a coleta diária, não o botão
// 16/12 (dono): o botão roda no Google dos Estados Unidos, e estes sites só abrem de endereço do Brasil (vacinação do
// Ministério, nutrição e portal de Alagoas). Antes o botão tentava, o site recusava (ECONNREFUSED) e a tela mostrava
// "a fonte não respondeu" sobre um dado que estava certo. Agora o botão não tenta daqui: quem lê é a coleta das 6h,
// em São Paulo, e o dado bom fica na tela sem aviso de falha.
const SO_DO_BRASIL = ['sipia_conselho_tutelar', 'saude_bairros', 'ouvidoria_falabr', 'remedios_estoque', 'trabalho_docente', 'sinase_adolescentes', 'bairros_estrutura', 'pix_cidade', 'lei_seca', 'dengue_bairros', 'sesau_samu_violencia', 'siope_indicadores', 'suas_atendimentos', 'sinarm_armas', 'renaest_acidentes', 'bairros_populacao', 'pni', 'sisvan', 'repasses_estado', 'cvli_bairros', 'boletins_sesau', 'despesa_estado', 'sisagua', 'zarc', 'indice_icms', 'srag']
// Saúde em duas páginas (dono 11/12): 4 = rede e atendimento, 5 = mulheres, crianças e doenças. Mesma lista em functions/ia.js.
const QUADROS = { conselhotutelar: ['sipia_conselho_tutelar'], saudebairro: ['saude_bairros'], ouvidoria: ['ouvidoria_falabr'], remedios: ['remedios_estoque'], cargadocente: ['trabalho_docente'], socioeducativo: ['sinase_adolescentes'], estruturabairro: ['bairros_estrutura'], raioxbairro: ['cvli_bairros', 'bairros_populacao', 'bairros_estrutura'], pix: ['pix_cidade'], denguebairros: ['dengue_bairros'], samu: ['sesau_samu_violencia'], gastoaluno: ['siope_indicadores'], atendsuas: ['suas_atendimentos'], armas: ['sinarm_armas'], acidentes: ['renaest_acidentes'], leiseca: ['lei_seca'], bairros: ['bairros_populacao'],
  ibge: ['alfabetizacao', 'ibge_perfil'], emendas: ['emendas'], siconfi: ['siconfi'], repasses: ['repasses_estado'],
  educacao: ['educacao_inep'], datasus: ['sih', 'sia', 'cnes', 'leitos', 'rx_hospitais', 'rx_estrutura', 'rx_producao', 'rx_evitaveis', 'rx_aps', 'rx_planos'],
  datasus2: ['sinan', 'pni', 'sim', 'sinasc', 'siscan', 'sisvan', 'rx_vida', 'rx_doencas', 'rx_cancer', 'boletins_sesau'], assistencia: ['cadunico'],
  transferencias: ['transferencias_federais'], convenios: ['convenios_federais'], beneficios: ['beneficios_federais'], compras: ['compras_pncp'], sancoes: ['sancoes_cgu'], transparencia: ['transparencia_pntp'], educmerenda: ['educacao_gasto'], emprego: ['emprego_caged'], seguranca: ['seguranca_sinesp'], cauc: ['cauc'], obras: ['obras_federais'], emendaspix: ['emendas_pix'], cvli: ['cvli_bairros'], presidios: ['presidios'], homicidios: ['homicidios'], guarda: ['guarda_municipal'], anuario: ['anuario_fbsp'], aprendizagem: ['educacao_aprendizagem', 'educacao_inep'], vaar: ['vaar'], contasmandato: ['contas_mandato'], chuva: ['chuva_defesa_civil'], risco: ['risco_geologico', 'munic_estrutura'], seca: ['seca_monitor'], queimadas: ['queimadas'], mapbiomas: ['mapbiomas'], frota: ['frota_veiculos', 'munic_estrutura'], transito: ['transito_obitos'], rodovias: ['acidentes_prf'], favelas: ['censo_favelas', 'munic_estrutura'], moradia: ['censo_precarios'], mcmv: ['mcmv'], saneamento: ['censo_saneamento', 'munic_estrutura'], lixo: ['sinisa_residuos'], aguaesgoto: ['sinisa_agua_esgoto'], arrecadacao: ['arrecadacao_propria'], dividaativa: ['divida_ativa'], despesaestado: ['despesa_estado'], impostoscomp: ['impostos_comparados'], servidores: ['servidores_vinculo', 'munic_estrutura'], empregospublicos: ['empregos_publicos'], direitos: ['munic_estrutura'], disque100: ['disque100'], cultura: ['munic_estrutura'], rouanet: ['rouanet'], patrimonio: ['patrimonio_iphan'], esporte: ['munic_estrutura'], agro: ['producao_agro', 'munic_estrutura'], paa: ['agricultura_familiar'], credito: ['credito_rural'], precosagro: ['conab_agro'], zarc: ['zarc'], pesca: ['rgp_pesca'], convivencia: ['convivencia_scfv'], empresas: ['empresas_cempre'], desemprego: ['desemprego_pnad'], exportacoes: ['comex'], aeroporto: ['aeroporto'], turismo: ['cadastur'], fundoafundo: ['fundo_a_fundo'], royalties: ['royalties'], propostas: ['propostas_convenio'], programas: ['programas_abertos'], previdencia: ['previdencia_isp'], ifgf: ['ifgf'], ips: ['ips_brasil'], idsc: ['idsc'], empresascnpj: ['empresas_cnpj'], abertura: ['tempo_abertura'], enem: ['enem_escolas'], ivs: ['ivs_idhm'], fome: ['seguranca_alimentar'], agua: ['sisagua'], praias: ['balneabilidade'], icms: ['indice_icms'], vigitel: ['vigitel'], srag: ['srag'], farmacia: ['farmacia_popular'], internet: ['internet_anatel'], energia: ['energia_aneel'] }
/* 16/12 (dono: "nenhum dado vai deixar de rodar dentro do Brasil"): o botão Atualizar roda no Google de São Paulo
 * (southamerica-east1), como a coleta das 6h. Os sites de vacinação, nutrição e do portal de Alagoas só abrem do Brasil.
 * NA_BRASIL=1 vem da publicação em São Paulo; sem ela (publicado em outro lugar por engano) o botão não tenta esses sites. */
const REGIAO_BRASIL = 'southamerica-east1'
const URL_ATUALIZAR_BR = `https://${REGIAO_BRASIL}-timeoperacao-eb6d2.cloudfunctions.net/atualizarDados`
const naBrasil = () => process.env.NA_BRASIL === '1' || Boolean(process.env.CLOUD_RUN_JOB)
/** Token de identidade do Google da conta-robô do projeto (o WhatsApp pedindo "Atualizar agora")? */
async function contaDoProjeto(token) {
  if (!token || token.split('.').length !== 3) return false
  try {
    const cab = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString())
    const corpo = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString())
    // só token do Google (não o do Firebase); a conferência de verdade é a do tokeninfo logo abaixo
    if (!['https://accounts.google.com', 'accounts.google.com'].includes(corpo.iss) || (cab.typ === 'JWT' && corpo.firebase)) return false
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`, { signal: AbortSignal.timeout(10000) })
    if (!r.ok) return false
    const i = await r.json()
    return i.aud === URL_ATUALIZAR_BR && String(i.email_verified) === 'true' && /(@timeoperacao-eb6d2\.iam\.gserviceaccount\.com|-compute@developer\.gserviceaccount\.com)$/.test(i.email || '')
  } catch { return false }
}
/** Pede ao botão de São Paulo (usado pelo WhatsApp, que roda nos Estados Unidos). */
/* 19/12 (dono: "quando se clicar em atualizar tem que atualizar os dados, independente de qual dia"): os arquivos
 * grandes (SISVAN, Caged, Sinesp) não cabem nos 30 minutos da função do botão. Antes o botão pulava esses e dizia
 * "já estava atualizado". Agora ele pede ao job de São Paulo (até 90 minutos) para rodar só essas fontes daquele cliente. */
async function pedirJobBrasil(inst, fontes) {
  const t = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(10000) })
  if (!t.ok) throw new Error('sem a conta-robô para pedir ao job de São Paulo')
  const { access_token: tk } = await t.json()
  const env = [{ name: 'INST', value: inst }, { name: 'FONTES', value: [].concat(fontes).join(',') }]
  if ([].concat(fontes).includes('sisvan')) env.push({ name: 'SISVAN_HOJE', value: '1' })
  const r = await fetch(`https://run.googleapis.com/v2/projects/timeoperacao-eb6d2/locations/${REGIAO_BRASIL}/jobs/coleta-dados-sp:run`, {
    method: 'POST', headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ overrides: { containerOverrides: [{ env }] } }), signal: AbortSignal.timeout(30000),
  })
  if (!r.ok) throw new Error(`o job de São Paulo respondeu ${r.status}`)
  return true
}

async function atualizarNoBrasil(inst, fontes) {
  const m = await fetch(`http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity?audience=${encodeURIComponent(URL_ATUALIZAR_BR)}`, { headers: { 'Metadata-Flavor': 'Google' }, signal: AbortSignal.timeout(10000) })
  if (!m.ok) throw new Error('sem a conta-robô para pedir a São Paulo')
  const r = await fetch(URL_ATUALIZAR_BR, { method: 'POST', headers: { Authorization: `Bearer ${await m.text()}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ inst, fontes: [].concat(fontes) }), signal: AbortSignal.timeout(28 * 60e3) })
  if (!r.ok) throw new Error(`São Paulo respondeu ${r.status}`)
  return r.json()
}

functions.http('atualizarDados', async (req, res) => {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin'); res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type'); res.set('Access-Control-Allow-Methods', 'POST'); res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const token = (req.get('Authorization') || '').replace(/^Bearer /, '')
  const inst = String((req.body && req.body.inst) || '').replace(/[.#$/[\]]/g, '')
  // 16/12: o "Atualizar agora" do WhatsApp (whatsappWebhook) pede aqui, em São Paulo, com a conta-robô do projeto
  const robo = await contaDoProjeto(token)
  if (robo) {
    const fontes = [].concat((req.body && req.body.fontes) || []).map(String).filter((f) => FONTES.some((x) => x.id === f))
    if (!inst || !fontes.length) return res.status(400).json({ erro: 'pedido inválido' })
    const r = await coletarFonteAgora(inst, fontes, { fator: FATOR_BOTAO }).catch((x) => ({ ok: [], falhou: fontes.map((f) => `${f}: ${x.message}`) }))
    return res.json(r)
  }
  let u
  try { u = await admin.auth().verifyIdToken(token, true) } catch { return res.status(401).json({ erro: 'não autorizado' }) }
  const fontes = QUADROS[String((req.body && req.body.quadro) || '')]
  if (!inst || !fontes) return res.status(400).json({ erro: 'pedido inválido' })
  const orgs = (await db().ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
  const membro = Object.values(orgs).some((org) => org && org.membros && org.membros[u.uid] && org.membros[u.uid].ativo)
  const dono = u.email === 'bene.jr84@gmail.com' && u.email_verified
  if (!membro && !dono) return res.status(403).json({ erro: 'sem acesso' })
  // Corte de gasto 1 (dono 22/12): o robô de telas aperta "Atualizar agora" e "Atualizar tudo" no cliente de teste três vezes
  // por dia; cada aperto rodava a coleta em São Paulo (e as grandes pediam o job de 8 GB). No cliente de teste (id com
  // "teste") a resposta diz que já está atualizado, sem coletar. Cliente real segue igual. Trava: functions/testar-custo.js.
  if (/(^|-)teste(-|$)/.test(inst)) return res.json({ fontes: fontes.map((f) => ({ fonte: f, ok: true, recente: true, nota: 'cliente de teste: sem coleta' })) })
  // 11/12: antes as 10 fontes da Saúde rodavam uma depois da outra e passavam dos 9 minutos da função (erro 504,
  // nada atualizava). Agora rodam juntas (TABNET em fila), cada uma com limite, e cada uma grava assim que chega:
  // a tela mostra o número novo sem esperar as outras.
  const saida = []
  const pedir = []
  const grandes = []
  for (const f of fontes) {
    const ja = (await db().ref(`instituicoes_extensoes/${inst}/indicadores/${f}`).get()).val()
    // 17/12: boletim de CVLI recém-enviado pela página lê na hora, mesmo com tentativa recente
    const enviado = req.body && req.body.enviado === true && ['cvli_bairros', 'tempo_abertura'].includes(f)
    if (!enviado && ja && ja.tentativa_em && Date.now() - ja.tentativa_em < 5 * 60e3) saida.push({ fonte: f, ok: true, recente: true })
    // SISVAN: arquivo do Ministério de uns 4,6 GB que muda uma vez por ano; quem lê é a coleta diária, não o botão
    else if (!naBrasil() && SO_DO_BRASIL.includes(f) && ja && ja.coletado_em) saida.push({ fonte: f, ok: true, recente: true, nota: 'atualiza na coleta das 6h (o site só abre do Brasil)' })
    else if (SO_COLETA_DIARIA.includes(f) || (!naBrasil() && SO_DO_BRASIL.includes(f))) grandes.push(f)
    else pedir.push(f)
  }
  if (grandes.length) {
    const ok = await pedirJobBrasil(inst, grandes).catch((x) => { console.error(`pedir job ${inst} ${grandes}: ${x.message}`); return false })
    for (const f of grandes) {
      if (ok) await db().ref(`instituicoes_extensoes/${inst}/indicadores/${f}`).update({ tentativa_em: Date.now() }).catch(() => undefined)
      saida.push(ok ? { fonte: f, ok: true, pedido: true } : { fonte: f, ok: false, erro: 'não deu para pedir agora; atualiza na coleta das 6h' })
    }
  }
  if (pedir.length) {
    const r = await coletarFonteAgora(inst, pedir, { fator: FATOR_BOTAO }).catch((x) => ({ ok: [], falhou: pedir.map((f) => `${f}: ${x.message}`) }))
    for (const f of pedir) {
      const erro = (r.falhou || []).find((e) => e.startsWith(`${f}:`))
      saida.push({ fonte: f, ok: !erro, erro: erro ? erro.slice(f.length + 2) : undefined })
    }
  }
  res.json({ fontes: saida })
})

functions.http('coletaDados', async (req, res) => {
  // 16/12: coleta só dentro do Brasil (esta função antiga ficava nos Estados Unidos)
  if (!naBrasil()) return res.status(409).send('A coleta roda só no Google de São Paulo (job coleta-dados-sp).')
  try {
    const r = await rodada(req.query && req.query.inst ? String(req.query.inst) : '')
    res.status(200).json(r)
  } catch (x) { console.error(x); res.status(500).send(String(x.message || x)) }
})

module.exports = { municipiosDoEstado, baseMunicipios, gravadorPniCidades, vacinasEmLista, fecharFilho, LIMITE_PADRAO, ROBO_PROPRIO, indicesDe, icmsDasLinhas, PESADAS, PESADAS_JUNTAS, EM_CURSO, RESUMOS, fecharFilhos, noFilho, semNumeroInvalido, REGIAO_BRASIL, URL_ATUALIZAR_BR, atualizarNoBrasil, contaDoProjeto, naBrasil, QUADROS, FILAS, LIMITE_MIN, DEPOIS, SO_COLETA_DIARIA, SO_DO_BRASIL, precisaColetar, comLimite, coletarInstituicao, cotasDoAno, coletarFonteAgora, separarImpostos, areasDoAnexo2, nomeDoLugar, ufDoTexto, instituicaoDe, acharLugar, FONTES, rodada, valor, destinoBate, titulo }
