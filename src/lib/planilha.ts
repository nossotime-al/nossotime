/*
 * Sugestão 12 (14/12): baixar o relatório em planilha de verdade (.xlsx), que abre no Excel, no Google Planilhas
 * e no Numbers do iPhone. Puro e sem biblioteca: monta o pacote Office Open XML e o zip na mão
 * (comprimido pelo próprio navegador quando ele sabe). Uma aba "Resumo" e uma aba por tabela do relatório,
 * cabeçalho fixo com filtro, números como número, datas como data e porcentagem como porcentagem.
 * Testado pela trava em scripts/travas.mjs.
 */

export type TabelaPlanilha = { titulo: string; colunas: string[]; linhas: (string | number)[][] }
export type DadosPlanilha = {
  titulo: string
  sub?: string
  periodo?: string
  geradoEm: number
  quem?: string
  numeros: { rotulo: string; valor: string | number }[]
  tabelas: TabelaPlanilha[]
}

/** limite do Excel por aba é 1.048.576; aqui cortamos bem antes para o celular não travar */
export const MAX_LINHAS_ABA = 50_000
const NOME_MAX = 31

/* ───── valores ───── */

type Celula = { t: 's'; v: string } | { t: 'n'; v: number; estilo?: number }
const EST_CAB = 1, EST_DATA = 2, EST_DATAHORA = 3, EST_PCT = 4, EST_TITULO = 5, EST_NUM = 6

/** 1/1/1900 do Excel (com o erro histórico do 29/02/1900) em dias desde 30/12/1899 */
export function serialExcel(ano: number, mes: number, dia: number, h = 0, min = 0): number {
  return (Date.UTC(ano, mes - 1, dia, h, min) - Date.UTC(1899, 11, 30)) / 864e5
}

/** "12", "3,5", "-7", "1.234,56" viram número; "0123" (código) e "12abc" continuam texto */
export function lerNumero(t: string): number | undefined {
  const s = t.trim()
  if (!/^-?(0|[1-9]\d{0,2}(\.\d{3})*|[1-9]\d*)(,\d+)?$/.test(s)) return undefined
  const n = Number(s.replace(/\./g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : undefined
}

/** como o app escreve datas: "15/12/2026", "15/12/26", "15/12/26 14:30", "15/12/2026, 14:30" */
export function lerData(t: string): { v: number; comHora: boolean } | undefined {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})(?:,?\s+(\d{1,2}):(\d{2}))?$/.exec(t.trim())
  if (!m) return undefined
  const dia = +m[1], mes = +m[2], ano = m[3].length === 2 ? 2000 + +m[3] : +m[3]
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return undefined
  const d = new Date(Date.UTC(ano, mes - 1, dia))
  if (d.getUTCMonth() !== mes - 1) return undefined // 31/02 não existe
  const h = m[4] ? +m[4] : 0, min = m[5] ? +m[5] : 0
  if (h > 23 || min > 59) return undefined
  return { v: serialExcel(ano, mes, dia, h, min), comHora: Boolean(m[4]) }
}

export function celula(x: string | number): Celula {
  if (typeof x === 'number') return Number.isFinite(x) ? { t: 'n', v: x, estilo: Number.isInteger(x) ? undefined : EST_NUM } : { t: 's', v: '' }
  const s = String(x ?? '')
  const pct = /^(-?\d+(?:,\d+)?)\s?%$/.exec(s.trim())
  if (pct) return { t: 'n', v: Number(pct[1].replace(',', '.')) / 100, estilo: EST_PCT }
  const d = lerData(s)
  if (d) return { t: 'n', v: d.v, estilo: d.comHora ? EST_DATAHORA : EST_DATA }
  const n = lerNumero(s)
  if (n !== undefined) return { t: 'n', v: n, estilo: Number.isInteger(n) ? undefined : EST_NUM }
  return { t: 's', v: s }
}

/* ───── XML ───── */

/** tira caracteres que o XML não aceita e escapa os especiais; texto que começa com = + - @ não vira fórmula (só texto) */
export function xml(t: string): string {
  return t.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** A, B, ..., Z, AA, AB... */
export function coluna(i: number): string {
  let s = ''
  for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s
  return s
}

/** nome de aba válido: até 31 letras, sem []:*?/\ e sem repetir */
export function nomeAba(t: string, usados: string[]): string {
  const base = (t.replace(/[[\]:*?/\\]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^'+|'+$/g, '').trim() || 'Tabela').slice(0, NOME_MAX)
  let nome = base, k = 2
  while (usados.some((u) => u.toLowerCase() === nome.toLowerCase())) { const suf = ` (${k++})`; nome = base.slice(0, NOME_MAX - suf.length).trimEnd() + suf }
  usados.push(nome)
  return nome
}

function linhaXml(r: number, cels: Celula[], estiloFixo?: number): string {
  const cs = cels.map((c, i) => {
    const ref = coluna(i) + r
    const s = estiloFixo ?? (c.t === 'n' ? c.estilo : undefined)
    const st = s ? ` s="${s}"` : ''
    return c.t === 'n' ? `<c r="${ref}"${st}><v>${c.v}</v></c>` : c.v === '' ? '' : `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xml(c.v)}</t></is></c>`
  }).join('')
  return `<row r="${r}">${cs}</row>`
}

const larguraDe = (linhas: (string | number)[][], i: number) =>
  Math.min(60, Math.max(8, ...linhas.map((l) => String(l[i] ?? '').length + 2)))

/**
 * Dono 15/12: quem gerou vai gravado nas bordas de TODAS as abas: cabeçalho e rodapé de impressão (com a página)
 * e uma linha no fim de cada aba. Trava: scripts/travas.mjs.
 */
export function carimboPlanilha(d: Pick<DadosPlanilha, 'quem' | 'geradoEm'>): string {
  const quando = new Date(d.geradoEm).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).replace(',', '')
  return `Gerado por ${d.quem || 'pessoa não identificada'} · ${quando}`
}
export function bordasXml(carimbo: string): string {
  const c = xml(carimbo.replace(/&/g, '&&').slice(0, 200))
  return `<headerFooter><oddHeader>&amp;C&amp;8${c}</oddHeader><oddFooter>&amp;L&amp;8${c}&amp;R&amp;8Página &amp;P de &amp;N</oddFooter></headerFooter>`
}

function abaXml(colunas: string[], linhas: (string | number)[][], comFiltro: boolean, carimbo = ''): string {
  const ls = linhas.slice(0, MAX_LINHAS_ABA)
  const todas = [colunas, ...ls]
  const nCol = Math.max(colunas.length, ...ls.map((l) => l.length), 1)
  const cols = Array.from({ length: nCol }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${larguraDe(todas, i)}" customWidth="1"/>`).join('')
  const cab = linhaXml(1, colunas.map((c) => ({ t: 's', v: c })), EST_CAB)
  const corpo = ls.map((l, k) => linhaXml(k + 2, l.map(celula))).join('')
  const ult = coluna(nCol - 1) + (ls.length + 1)
  const congelar = '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'
  const rodape = carimbo ? linhaXml(ls.length + 3, [{ t: 's', v: carimbo }]) : ''
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${congelar}<cols>${cols}</cols><sheetData>${cab}${corpo}${rodape}</sheetData>${comFiltro && ls.length ? `<autoFilter ref="A1:${ult}"/>` : ''}${carimbo ? bordasXml(carimbo) : ''}</worksheet>`
}

function resumoXml(d: DadosPlanilha): string {
  const quando = new Date(d.geradoEm)
  const p2 = (n: number) => String(n).padStart(2, '0')
  const geradoTxt = `${p2(quando.getDate())}/${p2(quando.getMonth() + 1)}/${quando.getFullYear()} ${p2(quando.getHours())}:${p2(quando.getMinutes())}`
  const ls: string[] = []
  let r = 1
  ls.push(linhaXml(r++, [{ t: 's', v: d.titulo }], EST_TITULO))
  if (d.sub) ls.push(linhaXml(r++, [{ t: 's', v: d.sub }]))
  r++
  if (d.periodo) ls.push(linhaXml(r++, [{ t: 's', v: 'Período' }, { t: 's', v: d.periodo }]))
  ls.push(linhaXml(r++, [{ t: 's', v: 'Gerado em' }, celula(geradoTxt)]))
  if (d.quem) ls.push(linhaXml(r++, [{ t: 's', v: 'Gerado por' }, { t: 's', v: d.quem }]))
  if (d.numeros.length) {
    r++
    ls.push(linhaXml(r++, [{ t: 's', v: 'Indicador' }, { t: 's', v: 'Valor' }], EST_CAB))
    for (const n of d.numeros) ls.push(linhaXml(r++, [{ t: 's', v: n.rotulo }, celula(n.valor)]))
  }
  if (d.tabelas.length) {
    r++
    ls.push(linhaXml(r++, [{ t: 's', v: 'Tabela' }, { t: 's', v: 'Linhas' }], EST_CAB))
    for (const t of d.tabelas) ls.push(linhaXml(r++, [{ t: 's', v: t.titulo }, { t: 'n', v: t.linhas.length }]))
  }
  const larg = Math.min(60, Math.max(18, ...d.numeros.map((n) => n.rotulo.length + 2), ...d.tabelas.map((t) => t.titulo.length + 2)))
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="1" max="1" width="${larg}" customWidth="1"/><col min="2" max="2" width="24" customWidth="1"/></cols><sheetData>${ls.join('')}</sheetData>${bordasXml(carimboPlanilha(d))}</worksheet>`
}

const ESTILOS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  + '<numFmts count="3"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="dd/mm/yyyy hh:mm"/><numFmt numFmtId="166" formatCode="#,##0.00"/></numFmts>'
  + '<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="15"/><color rgb="FF103656"/><name val="Calibri"/></font></fonts>'
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF103656"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="7"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>'
  + '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>'
  + '<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>'
  + '<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

/** o Excel guarda o filtro de cada aba num nome oculto do livro */
function filtros(nomes: string[], d: DadosPlanilha): string {
  const ns = d.tabelas.map((t, i) => {
    if (!t.linhas.length) return ''
    const nCol = Math.max(t.colunas.length, ...t.linhas.map((l) => l.length), 1)
    return `<definedName name="_xlnm._FilterDatabase" localSheetId="${i + 1}" hidden="1">'${xml(nomes[i + 1].replace(/'/g, "''"))}'!$A$1:$${coluna(nCol - 1)}$${Math.min(t.linhas.length, MAX_LINHAS_ABA) + 1}</definedName>`
  }).join('')
  return ns ? `<definedNames>${ns}</definedNames>` : ''
}

/** os arquivos do pacote, na ordem em que vão para o zip */
export function partesXlsx(d: DadosPlanilha): [string, string][] {
  const usados: string[] = []
  const abas = [{ nome: nomeAba('Resumo', usados), corpo: resumoXml(d) }, ...d.tabelas.map((t) => ({ nome: nomeAba(t.titulo, usados), corpo: abaXml(t.colunas, t.linhas, true, carimboPlanilha(d)) }))]
  const iso = new Date(d.geradoEm).toISOString().replace(/\.\d{3}Z$/, 'Z')
  return [
    ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
      + abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'],
    ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'],
    ['docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(d.titulo)}</dc:title><dc:creator>Nosso Time</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${iso}</dcterms:created></cp:coreProperties>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${abas.map((a, i) => `<sheet name="${xml(a.nome)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${filtros(abas.map((x) => x.nome), d)}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', ESTILOS],
    ...abas.map((a, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, a.corpo]),
  ]
}

/* ───── zip ───── */

const TABELA_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })()
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff
  for (let i = 0; i < b.length; i++) c = TABELA_CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

/** comprime com o próprio navegador (deflate-raw); se ele não souber, guarda sem comprimir */
async function comprimir(b: Uint8Array): Promise<Uint8Array | undefined> {
  if (typeof CompressionStream === 'undefined') return undefined
  try {
    const s = new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw' as CompressionFormat))
    return new Uint8Array(await new Response(s).arrayBuffer())
  } catch { return undefined }
}

/** zip simples (sem zip64), datas fixas para o mesmo relatório dar o mesmo arquivo */
export async function zip(arquivos: [string, string][], compactar = true): Promise<Uint8Array> {
  const enc = new TextEncoder()
  const locais: Uint8Array[] = [], centrais: Uint8Array[] = []
  let pos = 0
  for (const [nome, texto] of arquivos) {
    const n = enc.encode(nome), dados = enc.encode(texto), crc = crc32(dados)
    const comp = compactar ? await comprimir(dados) : undefined
    const corpo = comp && comp.length < dados.length ? comp : dados
    const metodo = corpo === dados ? 0 : 8
    const cab = new Uint8Array(30 + n.length), v = new DataView(cab.buffer)
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true); v.setUint16(8, metodo, true)
    v.setUint16(10, 0, true); v.setUint16(12, 0x21, true); v.setUint32(14, crc, true); v.setUint32(18, corpo.length, true); v.setUint32(22, dados.length, true)
    v.setUint16(26, n.length, true); v.setUint16(28, 0, true); cab.set(n, 30)
    const cen = new Uint8Array(46 + n.length), w = new DataView(cen.buffer)
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true); w.setUint16(10, metodo, true)
    w.setUint16(12, 0, true); w.setUint16(14, 0x21, true); w.setUint32(16, crc, true); w.setUint32(20, corpo.length, true); w.setUint32(24, dados.length, true)
    w.setUint16(28, n.length, true); w.setUint32(42, pos, true); cen.set(n, 46)
    locais.push(cab, corpo); centrais.push(cen)
    pos += cab.length + corpo.length
  }
  const tamCentral = centrais.reduce((s, c) => s + c.length, 0)
  const fim = new Uint8Array(22), f = new DataView(fim.buffer)
  f.setUint32(0, 0x06054b50, true); f.setUint16(8, arquivos.length, true); f.setUint16(10, arquivos.length, true); f.setUint32(12, tamCentral, true); f.setUint32(16, pos, true)
  const tudo = new Uint8Array(pos + tamCentral + 22)
  let o = 0
  for (const p of [...locais, ...centrais, fim]) { tudo.set(p, o); o += p.length }
  return tudo
}

export const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export async function arquivoXlsx(d: DadosPlanilha, compactar = true): Promise<Uint8Array> {
  return zip(partesXlsx(d), compactar)
}

export const nomePlanilha = (titulo: string, quando: number) => {
  const dt = new Date(quando), p2 = (n: number) => String(n).padStart(2, '0')
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 50) || 'relatorio'
  return `${base}-${dt.getFullYear()}-${p2(dt.getMonth() + 1)}-${p2(dt.getDate())}.xlsx`
}
