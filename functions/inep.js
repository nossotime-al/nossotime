/*
 * Robô do INEP (B1-06, Educação). O INEP não tem API: o robô baixa os arquivos abertos (planilhas e microdados),
 * separa a cidade (ou o estado) e cada escola pelo código INEP, e devolve tudo pronto para o motor de coleta gravar.
 * Os arquivos mudam uma vez por ano, então a fonte só roda de novo a cada 7 dias (intervaloDias).
 *
 * Arquivos (o robô tenta do ano mais novo para o mais velho, até achar):
 *  - IDEB por escola e por município: download.inep.gov.br/ideb/resultados/divulgacao_{etapa}_{escolas|municipios}_{ano}.zip
 *  - Taxas de rendimento (aprovação, reprovação, abandono): .../indicadores_educacionais/{ano}/tx_rend_{escolas|municipios}_{ano}.zip
 *  - Distorção idade-série: .../indicadores_educacionais/{ano}/TDI_{ano}_{ESCOLAS|MUNICIPIOS}.zip
 *  - Matrículas por escola: microdados do Censo Escolar (Tabela de Escola, QT_MAT_BAS)
 * Os nomes das colunas são achados pelo cabeçalho (o INEP muda a linha do cabeçalho de um ano para outro).
 * O código INEP da escola (ID_ESCOLA / CO_ENTIDADE) é a chave: liga depois às escolas da inspeção do Time em Campo.
 */
const zip = (buf) => new (require('adm-zip'))(buf) // só quando abre um arquivo: quem usa as contas daqui (functions/comparar.js) não precisa da biblioteca

const INEP = 'https://download.inep.gov.br'
const cache = new Map()

async function baixar(url) {
  if (cache.has(url)) return cache.get(url)
  const p = (async () => {
    // o site do INEP manda o certificado sem o intermediário: rede.js completa a cadeia (11/12)
    return require('./rede').baixar(url, { timeout: 180000 })
  })()
  cache.set(url, p)
  // 20/12: arquivo grande não fica na memória a coleta inteira (o Censo Escolar tem 537 MB); as duas instituições
  // usam o mesmo download e depois de 3 minutos ele sai da memória
  setTimeout(() => cache.delete(url), 3 * 60e3).unref()
  return p
}
/** Primeiro arquivo que existir, do ano mais novo para o mais velho. */
async function primeiro(montar, anos) {
  for (const ano of anos) for (const url of [].concat(montar(ano))) {
    const b = await baixar(url)
    if (b) return { ano, buf: b, url }
  }
  return null
}
const anosRecentes = (desde = new Date().getFullYear() - 1, n = 4) => Array.from({ length: n }, (_, i) => desde - i)

/* ------------------------------------------------------------------ leitura de planilha (xlsx) e csv, sem biblioteca pesada */
const xml = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
function colNum(ref) { let n = 0; for (const c of ref.replace(/\d+/g, '')) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1 }
/** Arquivo da aba pelo nome (20/12, previdência: a planilha do ISP tem 14 abas). */
function folhaDaAba(z, aba) {
  const wb = z.getEntry('xl/workbook.xml')?.getData().toString('utf8') || ''
  const rels = z.getEntry('xl/_rels/workbook.xml.rels')?.getData().toString('utf8') || ''
  const s = [...wb.matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)].find((m) => aba.test(xml(m[1])))
  if (!s) return null
  const alvo = (rels.match(new RegExp(`Id="${s[2]}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${s[2]}"`)) || [])[1]
  return alvo ? z.getEntry('xl/' + alvo.replace(/^\/?xl\//, '')) : null
}
/** Linhas (arrays de texto) da primeira planilha de um .xlsx (ou da aba cujo nome bate com `aba`). */
function lerXlsx(buf, manter, aba) {
  const z = zip(buf)
  const ss = z.getEntry('xl/sharedStrings.xml')
  const textos = ss ? [...ss.getData().toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))) : []
  const folha = aba ? folhaDaAba(z, aba) : z.getEntries().find((e) => /^xl\/worksheets\/sheet\d*\.xml$/.test(e.entryName))
  if (!folha) return []
  const linhas = []
  for (const m of folha.getData().toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha = []
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tipo = (c[2].match(/t="(\w+)"/) || [])[1]
      const v = ((c[3] || '').match(/<v>([\s\S]*?)<\/v>/) || [])[1]
      const is = ((c[3] || '').match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]
      linha[colNum(c[1])] = tipo === 's' ? textos[Number(v)] : tipo === 'inlineStr' ? xml(is || '') : v != null ? xml(v) : ''
    }
    if (!manter || linhas.length < 30 || manter(linha)) linhas.push(linha)
  }
  return linhas
}
/** Abre o zip e lê a primeira planilha (.xlsx) ou o csv que bater com o filtro. */
function linhasDoZip(buf, filtro = /\.(xlsx|csv)$/i, manter) {
  const z = zip(buf)
  const e = z.getEntries().filter((x) => filtro.test(x.entryName) && !/^__MACOSX/.test(x.entryName)).sort((a, b) => b.header.size - a.header.size)[0]
  if (!e) return []
  if (/\.xlsx$/i.test(e.entryName)) return lerXlsx(e.getData(), manter)
  const txt = e.getData().toString('latin1')
  const sep = (txt.slice(0, 2000).match(/;/g) || []).length > (txt.slice(0, 2000).match(/,/g) || []).length ? ';' : ','
  // 20/12: o arquivo é do Brasil inteiro; com filtro, só vira tabela o cabeçalho e as linhas do estado
  const out = []
  let n = 0
  for (const l of txt.split(/\r?\n/)) {
    const linha = l.split(sep).map((x) => x.replace(/^"|"$/g, ''))
    if (!manter || n++ < 30 || manter(linha)) out.push(linha)
  }
  return out
}
/**
 * 20/12 (dono: "ache o problema"): o robô das escolas montava a tabela do Brasil inteiro (IDEB de todas as escolas chegou
 * a 1,7 GB; o robô inteiro, 5,7 GB) e derrubava a coleta. Agora só fica a linha que é do estado do cliente: código de
 * município (7 números) ou de escola (8 números) que começa com o código do estado, ou a sigla do estado.
 */
const doEstado = (lugar) => {
  const cod = String(lugar.codigo || '').slice(0, 2), uf = String(lugar.uf || '').toUpperCase()
  return (linha) => linha.some((c) => { const t = String(c ?? '').trim(); return (uf && t.toUpperCase() === uf) || (/^\d{7,8}$/.test(t) && t.startsWith(cod)) || t === NOMES_UF[cod] })
}
/** Só as linhas destas cidades (códigos de 7 números): a comparação entre as capitais lê o Brasil sem guardar o Brasil. */
const linhasDe = (cods) => { const c = new Set(cods); return (linha) => linha.some((x) => c.has(String(x ?? '').trim())) }
/** Acha a linha do cabeçalho (a que tem a coluna-chave) e devolve objetos { COLUNA: valor }. */
function tabela(linhas, chave) {
  const i = linhas.findIndex((l) => l && l.some((c) => chave.test(String(c || '').trim())))
  if (i < 0) return []
  const cab = linhas[i].map((c) => String(c || '').trim().toUpperCase())
  return linhas.slice(i + 1).filter((l) => l && l.length).map((l) => Object.fromEntries(cab.map((c, k) => [c, l[k] == null ? '' : String(l[k]).trim()])))
}
const num = (v) => {
  const t = String(v ?? '').replace(',', '.').trim()
  if (!t || t === '-' || t === '--' || /^ND|^\*/i.test(t)) return null
  const n = Number(t)
  return Number.isFinite(n) ? n : null
}
const col = (o, re) => { const k = Object.keys(o).find((x) => re.test(x)); return k ? o[k] : undefined }

/* ------------------------------------------------------------------ IDEB */
const ETAPAS = [['anos_iniciais', 'iniciais'], ['anos_finais', 'finais'], ['ensino_medio', 'medio']]
async function ideb(nivel, lugar, manter = lugar && doEstado(lugar)) {
  const out = {}
  for (const [arq, etapa] of ETAPAS) {
    const f = await primeiro((a) => [`${INEP}/ideb/resultados/divulgacao_${arq}_${nivel}_${a}.zip`, `${INEP}/educacao_basica/portal_ideb/planilhas_para_download/${a}/divulgacao_${arq}_${nivel}_${a}.zip`], anosRecentes(new Date().getFullYear() - 1, 5).filter((a) => a % 2 === 1))
    if (!f) continue
    const chave = nivel === 'escolas' ? /^ID_ESCOLA$|^CO_ENTIDADE$/i : /^CO_MUNICIPIO$/i
    out[etapa] = { ano: f.ano, linhas: tabela(linhasDoZip(f.buf, undefined, manter), chave) }
  }
  return out
}
const notaIdeb = (o, ano) => num(col(o, new RegExp(`^VL_OBSERVADO_${ano}$`))) ?? num(col(o, /^VL_OBSERVADO_\d{4}$/))

/* ------------------------------------------------------------------ taxas de rendimento e distorção */
async function indicador(tipo, nivel, lugar, manter = lugar && doEstado(lugar)) {
  const N = nivel === 'escolas' ? 'escolas' : 'municipios'
  const f = await primeiro((a) => tipo === 'rend'
    ? [`${INEP}/informacoes_estatisticas/indicadores_educacionais/${a}/tx_rend_${N}_${a}.zip`]
    : [`${INEP}/informacoes_estatisticas/indicadores_educacionais/${a}/TDI_${a}_${N.toUpperCase()}.zip`, `${INEP}/informacoes_estatisticas/indicadores_educacionais/${a}/tdi_${N}_${a}.zip`], anosRecentes())
  if (!f) return null
  const chave = nivel === 'escolas' ? /^CO_ENTIDADE$|^ID_ESCOLA$/i : /^CO_MUNICIPIO$/i
  return { ano: f.ano, linhas: tabela(linhasDoZip(f.buf, undefined, manter), chave) }
}
/** Taxas do ensino fundamental e médio: 1_CAT = aprovação, 2_CAT = reprovação, 3_CAT = abandono. */
const rendimento = (o) => o && ({
  aprovacao: num(col(o, /^1_CAT_FUN$/)), reprovacao: num(col(o, /^2_CAT_FUN$/)), abandono: num(col(o, /^3_CAT_FUN$/)),
  aprovacao_medio: num(col(o, /^1_CAT_MED$/)), reprovacao_medio: num(col(o, /^2_CAT_MED$/)), abandono_medio: num(col(o, /^3_CAT_MED$/)),
})
const distorcao = (o) => o && ({ fundamental: num(col(o, /^FUN_CAT_0$|^FUN_00_CAT_0$/)), medio: num(col(o, /^MED_CAT_0$|^MED_00_CAT_0$/)) })

/* ------------------------------------------------------------------ matrículas (microdados do Censo Escolar) */
async function matriculas(lugar) {
  // 16/12: o arquivo de 2025 saiu como "microdados_censo_escolar_2025_.zip" (com _ no fim); o robô tenta os dois nomes
  const f = await primeiro((a) => [`${INEP}/dados_abertos/microdados_censo_escolar_${a}.zip`, `${INEP}/dados_abertos/microdados_censo_escolar_${a}_.zip`], anosRecentes(new Date().getFullYear() - 1, 3))
  if (!f) return null
  // 20/12: o arquivo de 2025 chama Tabela_Escola_2025_V2.csv (o robô procurava sem o _V2 e não achava)
  const linhas = tabela(linhasDoZip(f.buf, /Tabela_Escola_\d{4}(_v\d+)?\.csv$|microdados_ed_basica_\d{4}\.csv$/i, lugar && doEstado(lugar)), /^CO_ENTIDADE$/i)
  return { ano: f.ano, linhas }
}

/*
 * Item 5 da varredura (dono aprovou 16/12): estrutura das escolas, do mesmo arquivo do Censo Escolar que já é baixado.
 * Cada recurso conta só as escolas que informaram (1 = tem, 0 = não tem; vazio não vira "não tem").
 * Biblioteca = biblioteca OU sala de leitura. Acessibilidade = o contrário de "acessibilidade inexistente".
 * Energia e esgoto = da rede pública. Alimentação = a escola diz que serve (não é o dinheiro do PNAE).
 */
const INFRA = [
  ['internet', 'Internet', ['IN_INTERNET']], ['internet_alunos', 'Internet para os alunos', ['IN_INTERNET_ALUNOS']], ['banda_larga', 'Banda larga', ['IN_BANDA_LARGA']],
  ['biblioteca', 'Biblioteca ou sala de leitura', ['IN_BIBLIOTECA', 'IN_SALA_LEITURA']], ['quadra', 'Quadra de esportes', ['IN_QUADRA_ESPORTES']],
  ['lab_informatica', 'Laboratório de informática', ['IN_LABORATORIO_INFORMATICA']], ['acessibilidade', 'Acessibilidade (rampas, banheiro adaptado...)', ['IN_ACESSIBILIDADE_INEXISTENTE'], true],
  ['agua', 'Água potável', ['IN_AGUA_POTAVEL']], ['esgoto', 'Esgoto da rede pública', ['IN_ESGOTO_REDE_PUBLICA']], ['energia', 'Energia da rede pública', ['IN_ENERGIA_REDE_PUBLICA']],
  ['alimentacao', 'Alimentação escolar servida', ['IN_ALIMENTACAO']],
]
/** { chave: true | false | null } de uma linha do Censo (null = a escola não informou). */
function infraDaEscola(o) {
  const out = {}
  for (const [k, , campos, inverte] of INFRA) {
    const vs = campos.map((c) => String(o[c] ?? '').trim()).filter((v) => v === '0' || v === '1')
    if (!vs.length) { out[k] = null; continue }
    const tem = vs.includes('1')
    out[k] = inverte ? !tem : tem
  }
  return out
}

/* ------------------------------------------------------------------ montar para um lugar */
const ehDaRede = (dep, rede) => new RegExp(rede === 'estadual' ? 'estadual' : 'municipal', 'i').test(String(dep || ''))
/** Linha da rede inteira (não só a urbana ou a rural). */
const daRedeToda = (o, rede) => ehDaRede(col(o, /^REDE$|^NO_DEPENDENCIA$/), rede) && !/urbana|rural/i.test(String(col(o, /^NO_LOCALIZACAO$|^LOCALIZACAO$/) || 'total'))
const daRede = (linhas, cod, rede) => (linhas || []).filter((o) => String(col(o, /^CO_MUNICIPIO$/) || '') === String(cod) && daRedeToda(o, rede))
const filtroLocal = (lugar) => (o) => {
  const m = String(col(o, /^CO_MUNICIPIO$/) || '')
  return lugar.tipo === 'estado' ? (m.slice(0, 2) === lugar.codigo || String(col(o, /^SG_UF$/) || '') === lugar.uf) : m === lugar.codigo
}

/* ------------------------------------------------------------------ turma, horas-aula e formação dos professores
 * Mapa da gestão (19/12): indicadores educacionais do INEP, mesma pasta das taxas de rendimento.
 * ATU = média de alunos por turma, HAD = horas-aula por dia, AFD = % de professores com formação adequada
 * (grupo 1: licenciatura na mesma disciplina que dá). Cidade: arquivo de municípios; estado: arquivo das UFs. */
const NOMES_UF = { 11: 'Rondônia', 12: 'Acre', 13: 'Amazonas', 14: 'Roraima', 15: 'Pará', 16: 'Amapá', 17: 'Tocantins', 21: 'Maranhão', 22: 'Piauí', 23: 'Ceará',
  24: 'Rio Grande do Norte', 25: 'Paraíba', 26: 'Pernambuco', 27: 'Alagoas', 28: 'Sergipe', 29: 'Bahia', 31: 'Minas Gerais', 32: 'Espírito Santo', 33: 'Rio de Janeiro',
  35: 'São Paulo', 41: 'Paraná', 42: 'Santa Catarina', 43: 'Rio Grande do Sul', 50: 'Mato Grosso do Sul', 51: 'Mato Grosso', 52: 'Goiás', 53: 'Distrito Federal' }
const semAc = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
const ETAPAS_TURMA = [['infantil', 'ED_INF'], ['creche', 'CRE'], ['pre', 'PRE'], ['fundamental', 'FUN'], ['iniciais', 'FUN_AI'], ['finais', 'FUN_AF'], ['medio', 'MED']]
async function indicadorTurma(tipo, uf, manter) {
  const D = `${INEP}/informacoes_estatisticas/indicadores_educacionais`
  const f = await primeiro((a) => uf ? [`${D}/${a}/${tipo}_${a}_BRASIL_REGIOES_UFS.zip`, `${D}/${a}/${tipo}_${a}_BRASIL_REGIOES_UF.zip`] : [`${D}/${a}/${tipo}_${a}_MUNICIPIOS.zip`], anosRecentes(new Date().getFullYear(), 4))
  if (!f) return null
  return { ano: f.ano, linhas: tabela(linhasDoZip(f.buf, /\.(xlsx|csv)$/i, manter), uf ? /^UNIDGEO$/i : /^CO_MUNICIPIO$/i) }
}
/** Valores de uma linha por etapa: ATU e HAD usam _CAT_0; AFD usa _CAT_1 (grupo 1, formação adequada). */
function etapasDaLinha(o, tipo) {
  if (!o) return null
  const cat = tipo === 'AFD' ? 1 : 0
  const out = {}
  for (const [k, pre] of ETAPAS_TURMA) { const v = num(col(o, new RegExp(`^${pre}_CAT_${cat}$`))); if (v != null) out[k] = Math.round(v * 10) / 10 }
  return Object.keys(out).length ? out : null
}
/** Linha do lugar: localização Total, dependência pedida (Municipal, Estadual, Total). */
function linhaTurma(d, lugar, dep) {
  if (!d) return null
  const nomeUf = semAc(NOMES_UF[String(lugar.codigo).slice(0, 2)])
  return d.linhas.find((o) => (lugar.tipo === 'estado' ? semAc(col(o, /^UNIDGEO$/)) === nomeUf : String(col(o, /^CO_MUNICIPIO$/) || '') === String(lugar.codigo)) &&
    /^total$/i.test(String(col(o, /^NO_CATEGORIA$/) || '').trim()) && semAc(col(o, /^NO_DEPENDENCIA$/)) === semAc(dep)) || null
}
async function coletarTurma(lugar) {
  const uf = lugar.tipo === 'estado'
  const rede = uf ? 'Estadual' : 'Municipal'
  const out = {}
  for (const [tipo, k] of [['ATU', 'alunos_turma'], ['HAD', 'horas_aula'], ['AFD', 'formacao_adequada']]) {
    let d = null
    try { d = await indicadorTurma(tipo, uf) } catch { d = null }
    const r = etapasDaLinha(linhaTurma(d, lugar, rede), tipo)
    if (!r) continue
    out[k] = { ano: d.ano, rede: r, todas: etapasDaLinha(linhaTurma(d, lugar, 'Total'), tipo) }
  }
  return Object.keys(out).length ? out : null
}

// 20/12: a cidade e o estado do mesmo estado leem as mesmas tabelas (já filtradas pelo estado): lê uma vez só e as duas usam
// (antes cada uma montava a sua ao mesmo tempo e a memória dobrava). Sai da memória depois de 15 minutos.
const lidas = new Map()
function umaVez(chave, ler) {
  if (!lidas.has(chave)) { lidas.set(chave, ler().catch((e) => { lidas.delete(chave); throw e })); setTimeout(() => lidas.delete(chave), 15 * 60e3).unref() }
  return lidas.get(chave)
}
async function coletarInep(lugar) {
  const uf = String(lugar.codigo || '').slice(0, 2)
  const rede = lugar.tipo === 'estado' ? 'estadual' : 'municipal'
  const daqui = filtroLocal(lugar)
  const [idebEsc, idebMun, rendEsc, rendMun, tdiEsc, tdiMun, mat, turma, censo] = await Promise.all([
    umaVez(`ideb-e-${uf}`, () => ideb('escolas', lugar)), umaVez(`ideb-m-${uf}`, () => ideb('municipios', lugar)), umaVez(`rend-e-${uf}`, () => indicador('rend', 'escolas', lugar)), umaVez(`rend-m-${uf}`, () => indicador('rend', 'municipios', lugar)), umaVez(`tdi-e-${uf}`, () => indicador('tdi', 'escolas', lugar)), umaVez(`tdi-m-${uf}`, () => indicador('tdi', 'municipios', lugar)), umaVez(`mat-${uf}`, () => matriculas(lugar)), coletarTurma(lugar).catch(() => null), require('./censo-educacao').coletarCensoEducacao(lugar).catch(() => null),
  ])
  const escolas = {}
  const escola = (cod, nome) => (escolas[cod] ||= { codigo_inep: cod, nome: nome || '' })
  for (const [etapa, d] of Object.entries(idebEsc)) for (const o of d.linhas.filter(daqui)) {
    if (!ehDaRede(col(o, /^REDE$|^NO_DEPENDENCIA$/), rede)) continue
    const cod = String(col(o, /^ID_ESCOLA$|^CO_ENTIDADE$/) || ''); if (!cod) continue
    const n = notaIdeb(o, d.ano); if (n == null) continue
    const e = escola(cod, col(o, /^NO_ESCOLA$|^NO_ENTIDADE$/)); (e.ideb ||= {})[etapa] = n; e.ideb_ano = d.ano
  }
  for (const o of (rendEsc?.linhas || []).filter(daqui)) {
    if (!ehDaRede(col(o, /^NO_DEPENDENCIA$|^REDE$/), rede)) continue
    const cod = String(col(o, /^CO_ENTIDADE$|^ID_ESCOLA$/) || ''); if (!cod) continue
    escola(cod, col(o, /^NO_ENTIDADE$|^NO_ESCOLA$/)).rendimento = rendimento(o)
  }
  for (const o of (tdiEsc?.linhas || []).filter(daqui)) {
    if (!ehDaRede(col(o, /^NO_DEPENDENCIA$|^REDE$/), rede)) continue
    const cod = String(col(o, /^CO_ENTIDADE$|^ID_ESCOLA$/) || ''); if (!cod) continue
    escola(cod, col(o, /^NO_ENTIDADE$|^NO_ESCOLA$/)).distorcao = distorcao(o)
  }
  let totalMat = 0
  const infra = {}
  // EJA, educação especial e tempo integral (mapa da gestão 19/12): colunas do mesmo arquivo do Censo Escolar
  const modal = { eja: 0, especial: 0, integral: 0 }
  const MODAL = { eja: [/^QT_MAT_EJA$/], especial: [/^QT_MAT_ESP$/], integral: [/^QT_MAT_INF_INT$/, /^QT_MAT_FUND_INT$/, /^QT_MAT_MED_INT$/] }
  for (const o of (mat?.linhas || []).filter(daqui)) {
    const dep = String(col(o, /^TP_DEPENDENCIA$/) || '')
    if (dep !== (rede === 'estadual' ? '2' : '3')) continue
    if (String(col(o, /^TP_SITUACAO_FUNCIONAMENTO$/) || '1') !== '1') continue
    const cod = String(col(o, /^CO_ENTIDADE$/) || ''); const q = num(col(o, /^QT_MAT_BAS$/)); if (!cod || q == null) continue
    const e = escola(cod, col(o, /^NO_ENTIDADE$/))
    e.matriculas = q
    totalMat += q
    for (const [k, res] of Object.entries(MODAL)) for (const re of res) { const v = num(col(o, re)); if (v != null) modal[k] += v }
    // estrutura (item 5 da varredura): o que falta em cada escola e a soma da rede
    const inf = infraDaEscola(o)
    const falta = INFRA.filter(([k]) => inf[k] === false).map(([k]) => k)
    if (Object.values(inf).some((v) => v != null)) { e.infra_falta = falta; e.infra_ano = mat.ano }
    for (const [k] of INFRA) if (inf[k] != null) { const t = (infra[k] ||= { com: 0, consideradas: 0 }); t.consideradas++; if (inf[k]) t.com++ }
  }
  // cidade (ou estado): linha da rede municipal (ou estadual), localização total
  const linhaRede = (linhas) => (linhas || []).filter(daqui).filter((o) => daRedeToda(o, rede))
  const cidadeIdeb = {}
  for (const [etapa, d] of Object.entries(idebMun)) {
    const l = linhaRede(d.linhas)
    const notas = l.map((o) => notaIdeb(o, d.ano)).filter((x) => x != null)
    if (lugar.tipo === 'municipio' && notas.length) cidadeIdeb[etapa] = notas[0]
    else if (notas.length) cidadeIdeb[etapa] = Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10
  }
  const rm = lugar.tipo === 'municipio' ? rendimento(linhaRede(rendMun?.linhas)[0]) : null
  const tm = lugar.tipo === 'municipio' ? distorcao(linhaRede(tdiMun?.linhas)[0]) : null
  const lista = Object.values(escolas)
  if (!lista.length && !Object.keys(cidadeIdeb).length) throw new Error('Não achei dados do INEP para este lugar (arquivos fora do ar ou mudaram de nome).')
  return {
    valor: cidadeIdeb.iniciais ?? cidadeIdeb.finais ?? null, unidade: 'IDEB', fonte: 'INEP (arquivos abertos)', rede,
    rotulo: `Educação na rede ${rede}`,
    anos: { ideb: Object.values(idebMun)[0]?.ano ?? null, rendimento: rendMun?.ano ?? rendEsc?.ano ?? null, distorcao: tdiMun?.ano ?? tdiEsc?.ano ?? null, matriculas: mat?.ano ?? null },
    cidade: { ideb: cidadeIdeb, rendimento: rm, distorcao: tm, matriculas: totalMat || null, escolas: lista.length, ...(turma ? { turma } : {}),
      ...(Object.values(modal).some((v) => v) ? { modalidades: modal, modalidades_ano: mat.ano } : {}),
      ...(Object.keys(infra).length ? { infra: Object.fromEntries(INFRA.filter(([k]) => infra[k]).map(([k, nome]) => [k, { nome, ...infra[k] }])), infra_ano: mat.ano } : {}) },
    // chave = código INEP: liga às escolas da inspeção do Time em Campo
    escolas: Object.fromEntries(lista.map((e) => [e.codigo_inep, e])),
    // Censo 2022 (IBGE): crianças e jovens na escola por idade e alfabetização por idade (mapa da gestão 19/12)
    ...(censo ? { censo } : {}),
  }
}

module.exports = { linhasDoZip, ideb, daRede, notaIdeb, indicadorTurma, linhasDe, indicador, doEstado, umaVez, coletarTurma, etapasDaLinha, linhaTurma, NOMES_UF, coletarInep, lerXlsx, tabela, rendimento, distorcao, num, infraDaEscola, INFRA, baixar, primeiro, col, INEP }
