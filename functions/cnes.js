/*
 * Robô do CNES e dos leitos (B1-08, Saúde). Arquivos abertos do Ministério da Saúde (dadosabertos.saude.gov.br),
 * guardados no S3 do próprio Ministério. Roda uma vez por semana (intervaloDias: 7).
 *
 *  - Unidades: .../CNES/cnes_estabelecimentos_csv.zip (um CSV do Brasil inteiro, ";" e latin1).
 *    Colunas usadas: CO_CNES, CO_UF, CO_IBGE (6 números), NO_FANTASIA, NO_RAZAO_SOCIAL, CO_ESFERA_ADMINISTRATIVA,
 *    TP_UNIDADE, NO_LOGRADOURO, NU_ENDERECO, NO_BAIRRO, CO_CEP, NU_TELEFONE, NU_LATITUDE, NU_LONGITUDE,
 *    DS_TURNO_ATENDIMENTO, CO_NATUREZA_JUR, CO_MOTIVO_DESAB.
 *    "Rede própria" = ativa (sem motivo de desabilitação), órgão público (natureza jurídica 1xxx) e gestão da
 *    cidade (esfera M) na prefeitura, ou do estado (esfera E) no governo. Conferido em 06/12/2026: Maceió = 125 unidades.
 *  - Leitos: .../Leitos_SUS/Leitos_csv_{ano}.zip (uma linha por hospital e por mês, COMP = AAAAMM).
 *    Soma os leitos do último mês do ano mais novo que existir; se o ano atual ainda não saiu, usa o anterior e avisa.
 */
const AdmZip = require('adm-zip')

const S3 = 'https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br'
const cache = new Map()

async function baixar(url) {
  if (cache.has(url)) return cache.get(url)
  const p = (async () => {
    const r = await fetch(url, { signal: AbortSignal.timeout(300000) }).catch(() => null)
    if (!r || !r.ok) return null
    const zip = new AdmZip(Buffer.from(await r.arrayBuffer()))
    const e = zip.getEntries().find((x) => /\.csv$/i.test(x.entryName))
    if (!e) return null
    const dados = e.getData()
    // 16/12 (dono: dizer a que data o dado se refere): a data em que o Ministério gerou o arquivo do cadastro
    const lm = Date.parse(r.headers.get('last-modified') || '')
    if (Number.isFinite(lm)) dados.atualizado_em = lm
    return dados
  })()
  cache.set(url, p)
  return p
}

/** Divide uma linha "a";"b";c respeitando aspas. */
function campos(linha) {
  const out = []
  let cur = '', aspas = false
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]
    if (ch === '"') { if (aspas && linha[i + 1] === '"') { cur += '"'; i++ } else aspas = !aspas }
    else if (ch === ';' && !aspas) { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out
}

/** Percorre o CSV linha a linha (sem virar uma string gigante) e devolve só as linhas que passam no filtro rápido. */
function linhas(buf, passa) {
  let ini = 0, cab = null
  const out = []
  while (ini < buf.length) {
    let fim = buf.indexOf(10, ini)
    if (fim < 0) fim = buf.length
    const t = buf.toString('latin1', ini, fim).replace(/\r$/, '')
    ini = fim + 1
    if (!t) continue
    if (!cab) { cab = campos(t).map((c) => c.toUpperCase()); continue }
    if (passa && !passa(t)) continue
    const v = campos(t)
    const o = {}
    cab.forEach((c, i) => { o[c] = v[i] ?? '' })
    out.push(o)
  }
  return out
}

const titulo = (t = '') => String(t).toLowerCase().replace(/(^|[\s(/-])([a-zà-ú])/g, (_, a, b) => a + b.toUpperCase())
  .replace(/\b(De|Da|Do|Das|Dos|E|Em)\b/g, (m) => m.toLowerCase()).replace(/\b(Ubs|Usf|Caps|Upa|Cer|Ceo|Samu|Cnes|Ii|Iii|Iv)\b/g, (m) => m.toUpperCase())
const num = (v) => { const n = Number(String(v || '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const competencia = (c) => (c && c.length === 6 ? `${MESES[Number(c.slice(4)) - 1]} de ${c.slice(0, 4)}` : c)

/** Tipos de unidade do CNES (TP_UNIDADE). */
const TIPOS = {
  1: 'Posto de saúde', 2: 'Unidade básica de saúde', 4: 'Policlínica', 5: 'Hospital geral', 7: 'Hospital especializado',
  15: 'Unidade mista', 20: 'Pronto-socorro geral', 21: 'Pronto-socorro especializado', 22: 'Consultório', 32: 'Unidade móvel fluvial',
  36: 'Clínica / centro de especialidade', 39: 'Diagnose e terapia (SADT)', 40: 'Unidade móvel terrestre', 42: 'Unidade móvel de urgência (SAMU)',
  43: 'Farmácia', 50: 'Vigilância em saúde', 60: 'Cooperativa / empresa de saúde', 61: 'Centro de parto normal', 62: 'Hospital-dia',
  64: 'Central de regulação de serviços', 67: 'Laboratório central (LACEN)', 68: 'Central de gestão em saúde', 69: 'Hemoterapia / hematologia',
  70: 'CAPS (atenção psicossocial)', 71: 'Apoio à saúde da família', 72: 'Saúde indígena', 73: 'Pronto atendimento (UPA)', 74: 'Academia da saúde',
  75: 'Telessaúde', 76: 'Central de regulação das urgências', 77: 'Atenção domiciliar', 78: 'Atenção em regime residencial', 79: 'Oficina ortopédica',
  80: 'Laboratório de saúde pública', 81: 'Central de regulação do acesso', 82: 'Central de transplantes', 83: 'Prevenção e promoção da saúde',
  84: 'Central de abastecimento', 85: 'Centro de imunização',
}
const tipoNome = (c) => TIPOS[Number(c)] || `Tipo ${Number(c) || '?'}`

/** Unidades de saúde da cidade (ou do estado) e a rede própria, chave = código CNES (7 números). */
async function coletarCnes(lugar) {
  const buf = await baixar(`${S3}/CNES/cnes_estabelecimentos_csv.zip`)
  if (!buf) throw new Error('Arquivo do CNES fora do ar (dadosabertos.saude.gov.br).')
  const estado = lugar.tipo === 'estado'
  const cod = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo).slice(0, 6)
  const marca = `"${cod}"`
  const todas = linhas(buf, (t) => t.includes(marca)).filter((r) => (estado ? r.CO_UF === cod : r.CO_IBGE === cod) && !r.CO_MOTIVO_DESAB)
  if (!todas.length) throw new Error(`Nenhuma unidade do CNES para o código ${cod}.`)
  const esfera = estado ? 'E' : 'M'
  const rede = todas.filter((r) => /^1/.test(r.CO_NATUREZA_JUR) && r.CO_ESFERA_ADMINISTRATIVA.trim() === esfera)
  const contar = (l) => {
    const o = {}
    for (const r of l) { const k = String(Number(r.TP_UNIDADE) || 0); (o[k] ||= { tipo: tipoNome(k), quantidade: 0 }).quantidade++ }
    return o
  }
  const unidades = {}
  for (const r of rede) {
    const cnes = String(r.CO_CNES).padStart(7, '0')
    unidades[cnes] = {
      cnes, nome: titulo(r.NO_FANTASIA || r.NO_RAZAO_SOCIAL), tipo_codigo: String(Number(r.TP_UNIDADE) || 0), tipo: tipoNome(r.TP_UNIDADE),
      endereco: titulo([r.NO_LOGRADOURO, r.NU_ENDERECO].filter(Boolean).join(', ')), bairro: titulo(r.NO_BAIRRO), cep: r.CO_CEP,
      fone: r.NU_TELEFONE || '', turno: titulo(r.DS_TURNO_ATENDIMENTO || ''), municipio_ibge: r.CO_IBGE,
      ...(num(r.NU_LATITUDE) && num(r.NU_LONGITUDE) ? { lat: num(r.NU_LATITUDE), lng: num(r.NU_LONGITUDE) } : {}),
    }
  }
  return {
    valor: rede.length, unidade: 'unidades', fonte: 'CNES · Ministério da Saúde',
    rotulo: `Unidades de saúde da rede ${estado ? 'estadual' : 'municipal'}`,
    ...(buf.atualizado_em ? { dia: new Date(buf.atualizado_em - 3 * 3600e3).toISOString().slice(0, 10) } : {}),
    rede: estado ? 'estadual' : 'municipal',
    total_local: todas.length, por_tipo_local: contar(todas), por_tipo_rede: contar(rede), unidades,
  }
}

/** Leitos: total do último mês do ano mais novo que existir. */
async function coletarLeitos(lugar) {
  const estado = lugar.tipo === 'estado'
  const cod = estado ? null : String(lugar.codigo).slice(0, 6)
  const ano = new Date().getFullYear()
  let achado = null
  for (const a of [ano, ano - 1, ano - 2]) {
    const buf = await baixar(`${S3}/Leitos_SUS/Leitos_csv_${a}.zip`)
    if (!buf) continue
    const l = linhas(buf, (t) => (estado ? t.includes(`"${lugar.uf}"`) : t.includes(`"${cod}"`))).filter((r) => (estado ? r.UF === lugar.uf : r.CO_IBGE === cod))
    if (l.length) { achado = { ano: a, l }; break }
  }
  if (!achado) throw new Error('Arquivo de leitos fora do ar (dadosabertos.saude.gov.br).')
  const ultima = achado.l.reduce((m, r) => (r.COMP > m ? r.COMP : m), '')
  const mes = achado.l.filter((r) => r.COMP === ultima)
  const soma = (k) => mes.reduce((t, r) => t + num(r[k]), 0)
  const hospitais = mes.map((r) => ({
    cnes: String(r.CNES).padStart(7, '0'), nome: titulo(r.NOME_ESTABELECIMENTO), tipo: titulo(r.DS_TIPO_UNIDADE),
    publico: /PUBLICO|PÚBLICO/i.test(r.DESC_NATUREZA_JURIDICA), existentes: num(r.LEITOS_EXISTENTES), sus: num(r.LEITOS_SUS), uti: num(r.UTI_TOTAL_EXIST),
  })).filter((h) => h.existentes > 0).sort((a, b) => b.existentes - a.existentes)
  return {
    valor: soma('LEITOS_EXISTENTES'), unidade: 'leitos', fonte: 'CNES · Hospitais e Leitos (Ministério da Saúde)',
    competencia: ultima, periodo: competencia(ultima), ano: achado.ano,
    ...(achado.ano < ano ? { aviso: `O arquivo de ${ano} ainda não saiu. Mostrando ${competencia(ultima)}.` } : {}),
    leitos: { existentes: soma('LEITOS_EXISTENTES'), sus: soma('LEITOS_SUS'), uti: soma('UTI_TOTAL_EXIST'), uti_sus: soma('UTI_TOTAL_SUS'),
      uti_adulto: soma('UTI_ADULTO_EXIST'), uti_pediatrica: soma('UTI_PEDIATRICO_EXIST'), uti_neonatal: soma('UTI_NEONATAL_EXIST') },
    hospitais: hospitais.slice(0, 150), quantidade_hospitais: hospitais.length,
  }
}

module.exports = { coletarCnes, coletarLeitos, campos, linhas, tipoNome }
