/*
 * Item 5 da varredura de dados públicos (dono aprovou em 16/12): aprendizagem.
 *  1. Criança Alfabetizada (Compromisso Nacional Criança Alfabetizada, INEP): % dos alunos do 2º ano da rede pública
 *     que estão alfabetizados, a meta da rede e quantos fizeram a prova. Planilha de resultados e metas por município:
 *     download.inep.gov.br/avaliacao_da_alfabetizacao/resultados/resultados_e_metas_municipios_{ano}[_{revisão}].xlsx
 *     (2025 saiu revisada como ..._2025_3.xlsx). Colunas achadas pelo cabeçalho: CO_MUNICIPIO, rede,
 *     PC_ALUNO_ALFABETIZADO_{ano}, META_FINAL_{ano} (ou outra META_*), PC_AVALIADOS_LP.
 *  2. SAEB (a cada 2 anos; o de 2025 saiu em agosto de 2026): nota média (escala de proficiência, não % de acertos) de
 *     português e matemática no 5º e 9º ano e no ensino médio, por rede. Planilha
 *     download.inep.gov.br/saeb/resultados/saeb_{ano}_brasil_estados_municipios_censitario.xlsx, abas Brasil, Estados e
 *     Municípios; colunas MEDIA_5_LP, MEDIA_5_MT, MEDIA_9_LP, MEDIA_9_MT, MEDIA_12_LP, MEDIA_12_MT.
 *  3. A estrutura das escolas vem do Censo Escolar, junto do robô do INEP (functions/inep.js, campo infra).
 * Prefeitura = rede municipal da cidade; Governo = rede estadual do estado (e o resultado de cada cidade de AL na
 * alfabetização, que é da rede municipal). Nada é inventado: o que o arquivo não traz fica sem número.
 * Travas: nenhum arquivo achado ou cliente fora da planilha = erro claro (o último dado bom fica).
 */
const AdmZip = require('adm-zip')
const inep = require('./inep')

const INEP = 'https://download.inep.gov.br'
const LINK = 'https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/saeb/resultados'

let baixar = (url) => inep.baixar(url)
let anoAgora = () => new Date().getFullYear()
/** Só para os testes. */
function _paraTeste({ baixar: b, ano } = {}) { if (b) baixar = b; if (ano) anoAgora = () => ano }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const num = (v) => { const t = String(v ?? '').replace(',', '.').trim(); if (!t || /^[-*]|^nd/i.test(t)) return null; const n = Number(t); return Number.isFinite(n) ? n : null }
const pct = (v) => { const n = num(v); return n == null ? null : Math.round((n <= 1 ? n * 100 : n) * 10) / 10 }

/* ------------------------------------------------------------------ planilha com várias abas */
const xml = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
/** Linhas da aba cujo nome bate com "aba" (sem aba, a primeira). */
function lerAba(buf, aba) {
  const z = new AdmZip(buf)
  const livro = (z.getEntry('xl/workbook.xml') || { getData: () => Buffer.from('') }).getData().toString('utf8')
  const rels = (z.getEntry('xl/_rels/workbook.xml.rels') || { getData: () => Buffer.from('') }).getData().toString('utf8')
  let alvo = null
  if (aba) {
    for (const m of livro.matchAll(/<sheet\b[^>]*?name="([^"]+)"[^>]*?r:id="([^"]+)"/g)) {
      if (!aba.test(sem(xml(m[1])))) continue
      const rel = rels.match(new RegExp(`Id="${m[2]}"[^>]*Target="([^"]+)"`)) || rels.match(new RegExp(`Target="([^"]+)"[^>]*Id="${m[2]}"`))
      if (rel) { alvo = rel[1].replace(/^\/?(xl\/)?/, 'xl/'); break }
    }
    if (!alvo) return []
  }
  const ss = z.getEntry('xl/sharedStrings.xml')
  const textos = ss ? [...ss.getData().toString('utf8').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => xml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join(''))) : []
  const folha = alvo ? z.getEntry(alvo) : z.getEntries().find((e) => /^xl\/worksheets\/sheet\d*\.xml$/.test(e.entryName))
  if (!folha) return []
  const colNum = (ref) => { let n = 0; for (const c of ref) n = n * 26 + (c.charCodeAt(0) - 64); return n - 1 }
  const linhas = []
  for (const m of folha.getData().toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const linha = []
    for (const c of m[1].matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const tipo = (c[2].match(/t="(\w+)"/) || [])[1]
      const v = ((c[3] || '').match(/<v>([\s\S]*?)<\/v>/) || [])[1]
      const is = ((c[3] || '').match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1]
      linha[colNum(c[1])] = tipo === 's' ? textos[Number(v)] : tipo === 'inlineStr' ? xml(is || '') : v != null ? xml(v) : ''
    }
    linhas.push(linha)
  }
  return linhas
}
/** Primeiro arquivo que existir, do ano mais novo para o mais velho (cada ano com as revisões, da mais nova). */
async function primeiro(montar, anos) {
  for (const ano of anos) for (const url of montar(ano)) {
    const b = await baixar(url)
    if (b) return { ano, url, buf: b }
  }
  return null
}
const col = (o, re) => { const k = Object.keys(o).find((x) => re.test(x)); return k ? o[k] : undefined }

/* ------------------------------------------------------------------ Criança Alfabetizada */
async function alfabetizacao(lugar) {
  const anos = Array.from({ length: 3 }, (_, i) => anoAgora() - i)
  const f = await primeiro((a) => [5, 4, 3, 2].map((v) => `${INEP}/avaliacao_da_alfabetizacao/resultados/resultados_e_metas_municipios_${a}_${v}.xlsx`).concat(`${INEP}/avaliacao_da_alfabetizacao/resultados/resultados_e_metas_municipios_${a}.xlsx`), anos)
  if (!f) return null
  const linhas = inep.tabela(lerAba(f.buf), /^CO_MUNICIPIO$/i)
  if (!linhas.length) throw new Error('A planilha da Criança Alfabetizada mudou de formato (sem CO_MUNICIPIO)')
  const chaveAno = (o, prefixo) => Object.keys(o).filter((k) => new RegExp(`^${prefixo}_?(\\d{4})$`).test(k)).sort().pop()
  const ka = chaveAno(linhas[0], 'PC_ALUNO_ALFABETIZADO')
  if (!ka) throw new Error('A planilha da Criança Alfabetizada mudou de formato (sem PC_ALUNO_ALFABETIZADO_ano)')
  const anoRes = Number(ka.slice(-4))
  const kAnt = Object.keys(linhas[0]).filter((k) => /^PC_ALUNO_ALFABETIZADO_?\d{4}$/.test(k) && k !== ka).sort().pop()
  const km = Object.keys(linhas[0]).find((k) => k === `META_FINAL_${anoRes}`) || Object.keys(linhas[0]).filter((k) => /^META/.test(k)).sort().pop()
  const municipal = (o) => { const r = sem(col(o, /REDE|DEPENDENCIA/) || 'municipal'); return /munic/.test(r) && !/estad/.test(r) }
  const uma = (o) => ({ municipio: col(o, /^NO_MUNICIPIO$/) || '', codigo: String(col(o, /^CO_MUNICIPIO$/) || ''), alfabetizados: pct(o[ka]), meta: km ? pct(o[km]) : null,
    anterior: kAnt ? pct(o[kAnt]) : null, avaliados: pct(col(o, /^PC_AVALIADOS/)) })
  const base = { ano: anoRes, ano_anterior: kAnt ? Number(kAnt.slice(-4)) : null, arquivo: f.url.split('/').pop() }
  if (lugar.tipo === 'estado') {
    const cidades = linhas.filter((o) => String(col(o, /^CO_MUNICIPIO$/) || '').slice(0, 2) === String(lugar.codigo).slice(0, 2) && municipal(o)).map(uma).filter((c) => c.alfabetizados != null)
    if (!cidades.length) throw new Error(`Nenhuma cidade de ${lugar.nome} na planilha da Criança Alfabetizada`)
    return { ...base, rede: 'municipal (cada cidade)', cidades: cidades.sort((a, b) => a.alfabetizados - b.alfabetizados), abaixo_meta: cidades.filter((c) => c.meta != null && c.alfabetizados < c.meta).length }
  }
  const minha = linhas.filter((o) => String(col(o, /^CO_MUNICIPIO$/) || '').slice(0, 6) === String(lugar.codigo).slice(0, 6) && municipal(o)).map(uma)[0]
  if (!minha) throw new Error(`${lugar.nome} não está na planilha da Criança Alfabetizada de ${anoRes}`)
  return { ...base, rede: 'municipal', ...minha }
}

/* ------------------------------------------------------------------ SAEB */
const SAEB_CAMPOS = [['5_LP', '5º ano · Português'], ['5_MT', '5º ano · Matemática'], ['9_LP', '9º ano · Português'], ['9_MT', '9º ano · Matemática'], ['12_LP', 'Ensino médio · Português'], ['12_MT', 'Ensino médio · Matemática']]
function notasSaeb(o) {
  const out = {}
  for (const [k] of SAEB_CAMPOS) { const v = num(col(o, new RegExp(`^MEDIA_${k}$`))); if (v != null) out[k] = Math.round(v * 10) / 10 }
  return out
}
const redeSaeb = (o) => sem(col(o, /DEPENDENCIA|REDE/) || '')
const total = (o) => { const l = sem(col(o, /LOCALIZA|CAPITAL/) || 'total'); return /total/.test(l) }

async function saeb(lugar) {
  const anos = Array.from({ length: 4 }, (_, i) => anoAgora() - i).filter((a) => a % 2 === 1)
  const f = await primeiro((a) => [`${INEP}/saeb/resultados/saeb_${a}_brasil_estados_municipios_censitario.xlsx`, `${INEP}/saeb/resultados/saeb_${a}_brasil_estados_municipios.xlsx`], anos)
  if (!f) return null
  const rede = lugar.tipo === 'estado' ? 'estadual' : 'municipal'
  const daRede = (o) => { const r = redeSaeb(o); return r === rede || r === `rede ${rede}` }
  const pegar = (aba, chave, filtro) => {
    const l = inep.tabela(lerAba(f.buf, aba), chave)
    return l.filter((o) => filtro(o) && total(o))
  }
  const brasil = pegar(/^brasil/, /^MEDIA_5_LP$/i, () => true)
  const meu = lugar.tipo === 'estado'
    ? pegar(/^estado|^uf/, /^(CO_UF|SG_UF|NO_UF)$/i, (o) => (String(col(o, /^CO_UF$/) || '') === String(lugar.codigo).slice(0, 2) || sem(col(o, /^SG_UF$/)) === sem(lugar.uf)) && daRede(o))
    : pegar(/^munic/, /^CO_MUNICIPIO$/i, (o) => String(col(o, /^CO_MUNICIPIO$/) || '').slice(0, 6) === String(lugar.codigo).slice(0, 6) && daRede(o))
  if (!meu.length) throw new Error(`${lugar.nome} (rede ${rede}) não está na planilha do SAEB de ${f.ano}`)
  const br = brasil.find((o) => redeSaeb(o) === rede) || brasil[0]
  return { ano: f.ano, rede, notas: notasSaeb(meu[0]), brasil: br ? notasSaeb(br) : null, arquivo: f.url.split('/').pop() }
}

async function coletarAprendizagem(lugar) {
  const [alf, sa] = await Promise.all([alfabetizacao(lugar).catch((x) => ({ erro: x.message })), saeb(lugar).catch((x) => ({ erro: x.message }))])
  const ok = (x) => x && !x.erro
  if (!ok(alf) && !ok(sa)) throw new Error(`Educação (aprendizagem): ${[alf && alf.erro, sa && sa.erro].filter(Boolean).join('; ') || 'nenhum arquivo do INEP achado (fora do ar ou mudou de nome)'}`)
  const partes = [ok(alf) ? `Criança Alfabetizada ${alf.ano}` : null, ok(sa) ? `SAEB ${sa.ano}` : null].filter(Boolean)
  return {
    valor: ok(alf) && alf.alfabetizados != null ? alf.alfabetizados : null, unidade: '% alfabetizados no 2º ano',
    alfabetizacao: alf || null, saeb: sa || null, campos_saeb: Object.fromEntries(SAEB_CAMPOS),
    periodo_rotulo: partes.join(' e '), fonte: 'INEP (Criança Alfabetizada e SAEB)', link: LINK,
    aviso: 'Criança Alfabetizada: % dos alunos do 2º ano da rede que leem e escrevem como esperado, e a meta da rede no Compromisso Nacional. SAEB: nota média na escala de proficiência do INEP (não é % de acertos). A estrutura das escolas vem do Censo Escolar.',
  }
}

module.exports = { coletarAprendizagem, lerAba, notasSaeb, SAEB_CAMPOS, LINK, _paraTeste }
