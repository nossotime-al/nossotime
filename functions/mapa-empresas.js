/*
 * Tempo para abrir empresa: boletim quadrimestral do Mapa de Empresas (governo federal), mapa da gestão, 20/12.
 * O site (gov.br/empresas-e-negocios) tem trava contra robôs e o robô não fura trava. Combinado com o dono (20/12):
 * quem vê a página baixa o boletim no navegador e envia pelo botão "Enviar boletim" (como nas mortes por bairro).
 * O PDF fica no Storage em nossotime/{inst}/{org}/boletins_mapa_empresas/ e vale para todos os clientes (dado nacional).
 * O robô lê os boletins enviados (o mais novo manda; os anteriores viram série):
 *  - Tabela 19: empresas ativas, abertas, fechadas e saldo do quadrimestre por estado;
 *  - Tabela 20: tempo de viabilidade, de registro e total por estado (e "GERAL" = Brasil), com posição;
 *  - Tabela 21: o mesmo para as capitais.
 */
const BUCKET = 'timeoperacao-eb6d2.firebasestorage.app'
const PASTA_ENVIADOS = 'boletins_mapa_empresas'
const LINK = 'https://www.gov.br/empresas-e-negocios/pt-br/mapa-de-empresas'
const { UF_NOME } = require('./ips-brasil')
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const num = (s) => { const v = Number(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : null }

/** "1 dia e 13 horas" → 37; "5 horas", "1 hora", "1 dia", "30 minutos". null se não for tempo. */
function horas(t) {
  const s = String(t || '').toLowerCase()
  if (!/(dia|hora|minuto)/.test(s)) return null
  const d = Number((s.match(/(\d+)\s*dias?/) || [])[1] || 0)
  const h = Number((s.match(/(\d+)\s*horas?/) || [])[1] || 0)
  const m = Number((s.match(/(\d+)\s*minutos?/) || [])[1] || 0)
  return d * 24 + h + Math.round((m / 60) * 10) / 10
}
const TEMPO = '(\\d+ dias?(?: e \\d+ horas?)?|\\d+ horas?|\\d+ minutos?)'

/** Quadrimestre do boletim pelo texto ("Boletim do 2º quadrimestre de 2026"). */
function quadrimestreDo(linhas) {
  for (const l of linhas) {
    const m = l.match(/Boletim do (\d)\s*[º°o]?\s*quadrimestre de (\d{4})/i)
    if (m) return { quad: Number(m[1]), ano: Number(m[2]), chave: `${m[2]}-Q${m[1]}` }
  }
  return null
}

/** Lê as tabelas 19, 20 e 21 a partir das linhas do PDF (todas as páginas, na ordem). */
function lerBoletim(linhasPdf) {
  // linha de capital quebrada em duas ("13° | Macapá/AP" + "8 horas | 6 horas | ..."): junta
  const linhas = []
  for (const l of linhasPdf) {
    const ant = linhas[linhas.length - 1]
    if (ant && /^\d+° \| [^|]+\/[A-Z]{2}\S*$/.test(ant) && new RegExp(`^${TEMPO} \\|`).test(l)) linhas[linhas.length - 1] = `${ant} | ${l}`
    else linhas.push(l)
  }
  const ufPorNome = new Map(Object.entries(UF_NOME).map(([uf, n]) => [semAcento(n), uf]))
  const reTempo = new RegExp(`^(?:(\\d+)° \\| )?([^|]+?) \\| ${TEMPO} \\| ${TEMPO} \\| ${TEMPO} \\| (-?\\d+,\\d)%`)
  const estados = {}, capitais = {}
  let brasil = null
  const movimento = {}
  let brasilMov = null
  for (const l of linhas) {
    const t = l.match(reTempo)
    if (t) {
      const item = { posicao: t[1] ? Number(t[1]) : null, viabilidade_h: horas(t[3]), registro_h: horas(t[4]), total_h: horas(t[5]), total_texto: t[5], variacao_pct: num(t[6]) }
      const nome = t[2].trim()
      const cap = nome.match(/^(.+?)\/([A-Z]{2})/)
      if (cap) { if (!capitais[cap[2]]) capitais[cap[2]] = { ...item, nome: cap[1].trim(), uf: cap[2] } }
      else if (/^GERAL$/i.test(nome)) { if (!brasil) brasil = item }
      else { const uf = ufPorNome.get(semAcento(nome)); if (uf && !estados[uf]) estados[uf] = { ...item, nome: UF_NOME[uf], uf } }
      continue
    }
    const m = l.match(/^([A-ZÀ-Ú ]+?)\*? \| ([\d.]+) \| ([\d.]+) \| ([\d.]+) \| (-?[\d.]+)$/)
    if (m) {
      const linha = { ativas: num(m[2]), abertas: num(m[3]), fechadas: num(m[4]), saldo: num(m[5]) }
      if (semAcento(m[1]) === 'GERAL') brasilMov = linha
      else { const uf = ufPorNome.get(semAcento(m[1])); if (uf) movimento[uf] = linha }
    }
  }
  const nEst = Object.keys(estados).length, nCap = Object.keys(capitais).length
  if (nEst < 20 || nCap < 20) throw new Error(`boletim do Mapa de Empresas com formato diferente (estados ${nEst}, capitais ${nCap})`)
  return { brasil, estados, capitais, movimento, brasil_movimento: brasilMov }
}

async function enviadosReal() {
  const admin = require('firebase-admin')
  const [arqs] = await admin.storage().bucket(BUCKET).getFiles({ prefix: 'nossotime/', matchGlob: `nossotime/*/*/${PASTA_ENVIADOS}/*` })
  return arqs.filter((a) => /\.pdf$/i.test(a.name) || a.metadata.contentType === 'application/pdf')
    .sort((a, b) => String(b.metadata.timeCreated).localeCompare(String(a.metadata.timeCreated))).slice(0, 12)
    .map((a) => ({ nome: a.name.split('/').pop(), baixar: async () => (await a.download())[0] }))
}
let enviados = enviadosReal
async function linhasDoPdf(buf) {
  const { pedacosDoPdf } = require('./robo-arquivos')
  const { linhasPorPagina } = require('./ips-brasil')
  return linhasPorPagina(await pedacosDoPdf(buf)).flatMap((p) => p.linhas)
}
let lerPdf = linhasDoPdf
function _paraTeste({ enviados: e, pdf } = {}) { if (e) enviados = e; if (pdf) lerPdf = pdf }

/** Resumo para o cliente: o boletim mais novo + a série dos anteriores enviados. */
function resumir(boletins, lugar) {
  const uf = lugar.uf
  const [novo] = boletins
  const est = novo.estados[uf] || null
  const cap = novo.capitais[uf] || null
  const ehCapital = lugar.tipo === 'municipio' && cap && semAcento(cap.nome) === semAcento(lugar.nome)
  const ranking = (obj) => Object.values(obj).sort((a, b) => a.total_h - b.total_h)
  const serie = boletins.slice().reverse().map((b) => ({
    quadrimestre: b.chave, rotulo: `${b.quad}º quad. ${b.ano}`,
    cidade_h: ehCapital && b.capitais[uf] ? b.capitais[uf].total_h : null,
    estado_h: b.estados[uf] ? b.estados[uf].total_h : null,
    brasil_h: b.brasil ? b.brasil.total_h : null,
  }))
  return {
    quadrimestre: novo.chave,
    rotulo: `${novo.quad}º quadrimestre de ${novo.ano}`,
    cidade: lugar.tipo === 'municipio' ? (ehCapital ? { ...cap, capitais: Object.keys(novo.capitais).length } : null) : null,
    capital_do_estado: cap,
    estado: est ? { ...est, estados: Object.keys(novo.estados).length, movimento: novo.movimento[uf] || null } : null,
    brasil: novo.brasil ? { ...novo.brasil, movimento: novo.brasil_movimento } : null,
    mais_rapidas: ranking(novo.capitais).slice(0, 5),
    estados_ranking: ranking(novo.estados),
    serie,
    aviso: lugar.tipo === 'municipio' && !ehCapital ? 'O boletim traz o tempo só das capitais e dos estados; aqui vale o do estado.' : null,
    link: LINK,
    periodo_rotulo: `${novo.quad}º quadrimestre de ${novo.ano} (boletim do Mapa de Empresas)`,
    fonte: 'Mapa de Empresas (governo federal), boletim quadrimestral enviado pela página',
  }
}

async function coletarTempoAbertura(lugar) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const lidos = []
  for (const a of await enviados()) {
    try {
      const linhas = await lerPdf(await a.baixar())
      const q = quadrimestreDo(linhas)
      if (!q || lidos.some((x) => x.chave === q.chave)) continue
      lidos.push({ ...q, ...lerBoletim(linhas) })
    } catch { /* arquivo que não é o boletim: fica de fora */ }
  }
  if (!lidos.length) throw new Error('nenhum boletim do Mapa de Empresas enviado ainda: baixe no site e envie pela página')
  lidos.sort((a, b) => b.chave.localeCompare(a.chave))
  return resumir(lidos, lugar)
}

module.exports = { coletarTempoAbertura, lerBoletim, quadrimestreDo, horas, resumir, PASTA_ENVIADOS, LINK, _paraTeste }
