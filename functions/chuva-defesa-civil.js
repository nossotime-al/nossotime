/*
 * Item 7 da varredura de dados públicos (dono aprovou em 16/12): alertas de chuva e defesa civil.
 * Três fontes públicas, sem chave:
 *  1. INMET (avisos meteorológicos em vigor): apiprevmet3.inmet.gov.br/avisos/ativos. Resposta { hoje: [...], futuro: [...] };
 *     cada aviso: id, descricao (Chuvas Intensas, Acumulado de Chuva, Tempestade...), severidade (Perigo Potencial,
 *     Perigo, Grande Perigo), aviso_cor, inicio, fim, riscos, instrucoes, municipios ("Maceió - AL, ...") e geocodes
 *     (códigos IBGE). Página do aviso: avisos.inmet.gov.br/{id}.
 *  2. CEMADEN (alertas de risco geo-hidrológico para a Defesa Civil): painelalertas.cemaden.gov.br/wsAlertas2.
 *     Resposta { alertas: [...] }; cada um: cod_alerta, codibge, municipio, uf, evento (Risco Hidrológico, Movimento
 *     de Massa), nivel (Moderado, Alto, Muito Alto), status (1 = em vigor), datahoracriacao, ult_atualizacao.
 *  3. Reconhecimento federal de situação de emergência ou calamidade (base do S2iD): o S2iD não tem API pública, então
 *     o robô lê a busca do Diário Oficial da União (in.gov.br), onde a Defesa Civil Nacional publica as portarias
 *     de reconhecimento. Resultados num JSON dentro da página (script ..._BuscaDouPortlet_params, chave jsonArray).
 * Prefeitura: os avisos que pegam a cidade (pelo código IBGE ou pelo nome). Governo: os do estado, com as cidades.
 * Travas: INMET e CEMADEN fora do ar ao mesmo tempo = erro (o último dado bom fica); uma fonte que falha fica com o
 * erro dela e as outras aparecem. Formato mudado = erro claro, nunca "nenhum alerta".
 */
const INMET = 'https://apiprevmet3.inmet.gov.br/avisos/ativos'
const CEMADEN = 'https://painelalertas.cemaden.gov.br/wsAlertas2'
const DOU = 'https://www.in.gov.br/consulta/-/buscar/dou'
const ID_DOU = '_br_com_seatecnologia_in_buscadou_BuscaDouPortlet_params'
const LINK = 'https://avisos.inmet.gov.br/'

let buscar = (url, op) => fetch(url, op)
let hoje = () => new Date()
/** Só para os testes. */
function _paraTeste({ fetch: f, agora } = {}) { if (f) buscar = f; if (agora) hoje = () => new Date(agora) }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
// só texto puro: tira as marcas, decodifica (&amp; por último, para não decodificar duas vezes) e some com < e > que sobrarem
const tirarMarcas = (s) => String(s || '').replace(/<[^>]*>/g, ' ').replace(/[<>]/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const lista = (v) => (Array.isArray(v) ? v : typeof v === 'string' && v.trim() ? v.split(/\s*[\n;|]\s*|\s*,\s*(?=[A-ZÁÉÍÓÚ])/).filter(Boolean) : [])
const NOME_UF = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }

async function json(url) {
  const r = await buscar(url, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }, signal: AbortSignal.timeout(45000) })
  if (!r.ok) throw new Error(`${new URL(url).hostname} respondeu ${r.status}`)
  return r.json()
}

/* ------------------------------------------------------------------ INMET */
const PESO_INMET = { 'grande perigo': 3, perigo: 2, 'perigo potencial': 1 }
async function inmet(lugar) {
  const j = await json(INMET)
  if (!j || typeof j !== 'object') throw new Error('O INMET mudou o formato dos avisos')
  const todos = (Array.isArray(j) ? j : Object.values(j).filter(Array.isArray).flat()).filter((a) => a && typeof a === 'object')
  if (!Array.isArray(j) && !Object.values(j).some(Array.isArray)) throw new Error('O INMET mudou o formato dos avisos (sem as listas hoje/futuro)')
  const uf = String(lugar.uf || '').toUpperCase()
  const cidade = `${sem(lugar.nome)} - ${sem(uf)}`
  const pega = (a) => {
    const geos = String(a.geocodes || a.geocode || '').split(/[^\d]+/).filter(Boolean)
    const muns = sem(a.municipios)
    if (lugar.tipo === 'estado') return geos.some((g) => g.slice(0, 2) === String(lugar.codigo).slice(0, 2)) || muns.includes(` - ${sem(uf)}`) || sem(a.estados).includes(sem(NOME_UF[uf] || uf))
    return geos.some((g) => g.slice(0, 6) === String(lugar.codigo).slice(0, 6)) || muns.split(/,\s*/).some((m) => m.replace(/\s*\(\d+\)\s*$/, '') === cidade)
  }
  const vistos = new Set()
  return todos.filter(pega).filter((a) => !vistos.has(String(a.id)) && vistos.add(String(a.id))).map((a) => {
    const cidadesUf = lugar.tipo === 'estado' ? String(a.municipios || '').split(/,\s*/).map((m) => m.trim().match(/^(.*?)\s*-\s*([A-Z]{2})(?:\s*\(\d+\))?$/)).filter((m) => m && m[2] === uf).map((m) => m[1]) : []
    return {
      id: String(a.id), evento: tirarMarcas(a.descricao) || 'Aviso meteorológico', severidade: tirarMarcas(a.severidade) || 'Sem severidade', cor: a.aviso_cor || null,
      peso: PESO_INMET[sem(a.severidade)] || 0, inicio: String(a.inicio || [a.data_inicio, a.hora_inicio].filter(Boolean).join(' ') || '').slice(0, 16) || null,
      fim: String(a.fim || [a.data_fim, a.hora_fim].filter(Boolean).join(' ') || '').slice(0, 16) || null,
      riscos: lista(a.riscos).map(tirarMarcas).slice(0, 6), instrucoes: lista(a.instrucoes).map(tirarMarcas).slice(0, 8),
      link: `https://avisos.inmet.gov.br/${encodeURIComponent(String(a.id))}`, ...(cidadesUf.length ? { cidades: cidadesUf.slice(0, 120), quantas_cidades: cidadesUf.length } : {}),
    }
  }).sort((a, b) => b.peso - a.peso || String(a.inicio).localeCompare(String(b.inicio)))
}

/* ------------------------------------------------------------------ CEMADEN */
const PESO_CEMADEN = { 'muito alto': 3, alto: 2, moderado: 1 }
async function cemaden(lugar) {
  const j = await json(CEMADEN)
  if (!j || !Array.isArray(j.alertas)) throw new Error('O CEMADEN mudou o formato dos alertas (sem a lista "alertas")')
  const uf = String(lugar.uf || '').toUpperCase()
  return j.alertas.filter((a) => a && Number(a.status) === 1 && (lugar.tipo === 'estado'
    ? String(a.uf || '').toUpperCase() === uf || String(a.codibge || '').slice(0, 2) === String(lugar.codigo).slice(0, 2)
    : String(a.codibge || '').slice(0, 6) === String(lugar.codigo).slice(0, 6) || (sem(a.municipio) === sem(lugar.nome) && String(a.uf || '').toUpperCase() === uf)))
    .map((a) => ({ id: String(a.cod_alerta), evento: tirarMarcas(a.evento) || 'Alerta', nivel: tirarMarcas(a.nivel) || 'Sem nível', peso: PESO_CEMADEN[sem(a.nivel)] || 0,
      municipio: tirarMarcas(a.municipio), emitido: String(a.datahoracriacao || '').slice(0, 16) || null, atualizado: String(a.ult_atualizacao || '').slice(0, 16) || null }))
    .sort((a, b) => b.peso - a.peso)
}

/* ------------------------------------------------------------------ reconhecimentos (DOU, base do S2iD) */
function lerBuscaDou(html) {
  const m = html.match(new RegExp(`<script[^>]*id="${ID_DOU}"[^>]*>([\\s\\S]*?)</script>`)) || html.match(new RegExp(`id="${ID_DOU}"[^>]*value="([^"]*)"`))
  if (!m) throw new Error('A busca do Diário Oficial mudou de formato (sem a lista de resultados)')
  let d
  try { d = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim()) } catch { throw new Error('A busca do Diário Oficial veio ilegível') }
  if (!d || !Array.isArray(d.jsonArray)) throw new Error('A busca do Diário Oficial veio sem a lista jsonArray')
  return d.jsonArray.map((it) => ({ titulo: tirarMarcas(it.title), url: `https://www.in.gov.br/web/dou/-/${it.urlTitle || ''}`, data: String(it.pubDate || ''), orgao: tirarMarcas(it.hierarchyStr), trecho: tirarMarcas(it.content).slice(0, 400) }))
}
async function reconhecimentos(lugar) {
  const fim = hoje(), ini = new Date(fim.getTime() - 365 * 864e5)
  const dmy = (d) => `${String(d.getUTCDate()).padStart(2, '0')}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${d.getUTCFullYear()}`
  const onde = lugar.tipo === 'estado' ? (NOME_UF[String(lugar.uf).toUpperCase()] || lugar.nome) : lugar.nome
  const q = `"situação de emergência" "${onde}"`
  const url = `${DOU}?${new URLSearchParams({ q, s: 'do1', exactDate: 'personalizado', sortType: '0', publishFrom: dmy(ini), publishTo: dmy(fim), delta: '50' })}`
  const r = await buscar(url, { headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }, signal: AbortSignal.timeout(45000) })
  if (!r.ok) throw new Error(`Diário Oficial respondeu ${r.status}`)
  const itens = lerBuscaDou(await r.text())
  // só portaria de reconhecimento da Defesa Civil que fala do lugar do cliente
  const alvo = sem(onde)
  return itens.filter((i) => /portaria/i.test(i.titulo) && (!i.orgao || /defesa civil/i.test(sem(i.orgao))) && /reconhec/.test(sem(`${i.titulo} ${i.trecho}`)) && sem(`${i.titulo} ${i.trecho}`).includes(alvo))
    .map((i) => ({ ...i, tipo: /calamidade/.test(sem(i.trecho)) ? 'Estado de calamidade pública' : 'Situação de emergência' }))
    .sort((a, b) => String(b.data).split('/').reverse().join('').localeCompare(String(a.data).split('/').reverse().join(''))).slice(0, 30)
}

/**
 * lugar = { tipo: 'municipio' | 'estado', codigo, nome, uf }.
 */
async function coletarChuvaDefesaCivil(lugar) {
  const [av, ce, rec] = await Promise.all([inmet(lugar).catch((x) => ({ erro: x.message })), cemaden(lugar).catch((x) => ({ erro: x.message })), reconhecimentos(lugar).catch((x) => ({ erro: x.message }))])
  if (av.erro && ce.erro) throw new Error(`Chuva e defesa civil: ${av.erro}; ${ce.erro}`)
  const agora = hoje()
  const quando = agora.toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  const avisos = Array.isArray(av) ? av : [], alertas = Array.isArray(ce) ? ce : []
  return {
    valor: avisos.length + alertas.length, unidade: 'avisos e alertas em vigor',
    inmet: Array.isArray(av) ? { avisos } : av, cemaden: Array.isArray(ce) ? { alertas } : ce, reconhecimentos: Array.isArray(rec) ? { itens: rec } : rec,
    maior_inmet: avisos[0] ? avisos[0].severidade : null, maior_cemaden: alertas[0] ? alertas[0].nivel : null,
    periodo_rotulo: `avisos em vigor em ${quando}; reconhecimentos dos últimos 12 meses`,
    fonte: 'INMET, CEMADEN e Diário Oficial da União (Defesa Civil Nacional)', link: LINK,
    aviso: 'INMET: avisos de tempo (chuva, vento, tempestade). CEMADEN: risco de alagamento, enxurrada ou deslizamento nas áreas de risco da cidade. Reconhecimento: portaria da Defesa Civil Nacional no Diário Oficial (situação de emergência ou calamidade), que libera ajuda federal. Em emergência, siga a Defesa Civil.',
  }
}

module.exports = { coletarChuvaDefesaCivil, lerBuscaDou, inmet, cemaden, LINK, _paraTeste }
