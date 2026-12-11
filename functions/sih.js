/*
 * Robô do TABNET (DATASUS) para o SIH, internações hospitalares do SUS (B1-13). Uma vez por semana.
 *
 * O TABNET não tem API: é um formulário. O robô faz o que uma pessoa faz na tela:
 *   1. abre o formulário "Morbidade hospitalar do SUS, por local de internação" do estado
 *      (http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sih/cnv/ni{UF}.def);
 *   2. lê as listas da tela (Linha, Coluna, Conteúdo, Períodos, Município) e acha as opções pelo NOME, então
 *      continua funcionando se o DATASUS mudar a ordem ou o código das opções;
 *   3. envia o pedido (tabcgi.exe) em formato texto (prn) e lê a tabela que volta.
 * Pedidos: (a) mês a mês: internações, valor total, valor médio, média de dias, óbitos, taxa de mortalidade;
 *          (b) internações por capítulo da CID-10 (a causa) mês a mês, para as principais causas.
 * Cidade: filtro Município = código IBGE de 6 números. Governo: o estado inteiro (sem filtro).
 * Se o TABNET recusar, a coleta falha e o motor mantém o último dado bom com a data dele.
 * O DATASUS publica com uns 2 meses de atraso (mês de processamento).
 */
const TABNET = 'http://tabnet.datasus.gov.br'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/_/g, ' ').replace(/\s+/g, ' ').trim()
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

async function pegar(url, corpo) {
  let erro
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, {
        method: corpo ? 'POST' : 'GET', signal: AbortSignal.timeout(120000),
        headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)', ...(corpo ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}) },
        body: corpo,
      })
      if (!r.ok) throw new Error(`TABNET respondeu ${r.status}`)
      return new TextDecoder('latin1').decode(await r.arrayBuffer())
    } catch (x) { erro = x; await espera(4000 * (i + 1)) }
  }
  throw erro
}

/* O TABNET escreve acento como entidade HTML (Interna&ccedil;&otilde;es). Sem traduzir, o robô não achava a coluna pelo
 * nome e lia o número da coluna errada (11/12). */
const ENT = { nbsp: ' ', amp: '&', quot: '"', lt: '<', gt: '>', apos: "'", ordf: 'ª', ordm: 'º', deg: '°' }
for (const [l, b] of [['a', 'aáàâãä'], ['e', 'eéèêẽë'], ['i', 'iíìîĩï'], ['o', 'oóòôõö'], ['u', 'uúùûũü'], ['c', 'cç'], ['n', 'nñ']]) {
  const nomes = { 1: 'acute', 2: 'grave', 3: 'circ', 4: 'tilde', 5: 'uml' }
  for (let i = 1; i < b.length; i++) {
    const nome = l === 'c' ? 'cedil' : l === 'n' ? 'tilde' : nomes[i]
    ENT[l + nome] = b[i]; ENT[l.toUpperCase() + nome] = b[i].toUpperCase()
  }
}
const entidades = (t) => String(t || '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, k) => (k[0] === '#' ? String.fromCharCode(k[1].toLowerCase() === 'x' ? parseInt(k.slice(2), 16) : Number(k.slice(1))) : ENT[k] != null ? ENT[k] : m))

/** Lê o formulário: { acao, campos: { nome: [{ valor, texto }] } }. Os valores já vêm codificados como o TABNET quer. */
function lerFormulario(html) {
  const acao = (html.match(/<form[^>]*action\s*=\s*["']?([^"'\s>]+)/i) || [])[1]
  const campos = {}
  // nome entre aspas pode ter espaço ("PAno competencia", "SMunic.de residencia" na tela nova): lê até a aspa (11/12)
  const reSel = /<select[^>]*\bname\s*=\s*(?:"([^"]*)"|'([^']*)'|([^"'\s>]+))[^>]*>([\s\S]*?)<\/select>/gi
  let m
  while ((m = reSel.exec(html))) {
    const ops = []
    const reOp = /<option([^>]*)>([^<]*)/gi
    let o
    while ((o = reOp.exec(m[4]))) {
      // valor entre aspas pode ter espaço ("Munic.de residencia"): lê até a aspa que fecha (11/12)
      const v = (o[1].match(/value\s*=\s*"([^"]*)"/i) || o[1].match(/value\s*=\s*'([^']*)'/i) || o[1].match(/value\s*=\s*([^"'\s>]+)/i) || [])[1]
      ops.push({ valor: v != null ? entidades(v) : entidades(o[2]).trim(), texto: entidades(o[2]).trim() })
    }
    campos[m[1] ?? m[2] ?? m[3]] = ops
  }
  return { acao, campos }
}
const decod = (v) => String(v).replace(/\+/g, ' ').replace(/%([0-9A-F]{2})/gi, (x, h) => String.fromCharCode(parseInt(h, 16))) // latin1, como o TABNET
/** Acha a opção pelo nome (sem acento, sem maiúscula). */
function opcao(ops, ...nomes) {
  for (const n of nomes) {
    const alvo = sem(n)
    const achou = (ops || []).find((o) => sem(o.texto) === alvo || sem(decod(o.valor)) === alvo) || (ops || []).find((o) => sem(o.texto).startsWith(alvo) || sem(decod(o.valor)).startsWith(alvo))
    if (achou) return achou
  }
  return null
}
const campo = (campos, nome) => campos[Object.keys(campos).find((k) => sem(decod(k)) === sem(nome)) || ''] && Object.keys(campos).find((k) => sem(decod(k)) === sem(nome))

/** Lê a resposta em formato texto: [cabecalho, ...linhas] com números já convertidos. */
function lerTabela(html) {
  const pre = (html.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i) || [])[1]
  if (!pre) {
    const aviso = (html.replace(/[<>]/g, ' ').match(/(nenhum registro[^.]*|erro[^.]*|não[^.]*selecionad[^.]*)/i) || [])[1]
    throw new Error(aviso ? `TABNET: ${aviso.trim()}` : 'TABNET não devolveu a tabela')
  }
  const linhas = entidades(pre.replace(/<[^>]*>/g, ' ')).split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes(';'))
  const num = (t) => {
    t = String(t).replace(/"/g, '').trim()
    if (t === '-' || t === '') return 0
    if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
    const n = Number(t)
    return Number.isFinite(n) ? n : t
  }
  return linhas.map((l, i) => l.split(';').map((c, j) => (i === 0 || j === 0 ? c.replace(/"/g, '').trim() : num(c))))
}
/** "2024 Out", "Out/2024", "2024/10" → "2024-10". */
function mesDe(t) {
  const s = sem(t)
  const ab = MESES.findIndex((m) => new RegExp(`(^|[^a-z])${m}`).test(s))
  const a = s.match(/(?:19|20)\d\d/)
  if (a && ab >= 0) return `${a[0]}-${String(ab + 1).padStart(2, '0')}`
  const x = s.match(/((?:19|20)\d\d)[/-](\d{1,2})(?!\d)/) || s.match(/(?<!\d)(\d{1,2})[/-]((?:19|20)\d\d)/)
  if (!x) return null
  const [ano, mes] = x[1].length === 4 ? [x[1], x[2]] : [x[2], x[1]]
  return Number(mes) >= 1 && Number(mes) <= 12 ? `${ano}-${String(mes).padStart(2, '0')}` : null
}

/** Monta o corpo do pedido com os nomes e valores exatamente como estão no formulário. */
function corpo(form, { linha, coluna, conteudos, arquivos, filtroMunicipio, filtros = {} }) {
  const c = form.campos
  const kLinha = campo(c, 'Linha'), kColuna = campo(c, 'Coluna'), kInc = campo(c, 'Incremento'), kArq = campo(c, 'Arquivos')
  if (!kLinha || !kInc || !kArq) throw new Error('O formulário do TABNET mudou (sem Linha, Conteúdo ou Períodos)')
  const partes = [`${kLinha}=${linha.valor}`, `${kColuna || 'Coluna'}=${coluna ? coluna.valor : '--N%E3o-Ativa--'}`]
  for (const x of conteudos) partes.push(`${kInc}=${x.valor}`)
  for (const a of arquivos) partes.push(`${kArq}=${a.valor}`)
  // filtros: todos em "todas as categorias", menos o município quando é cidade
  for (const k of Object.keys(c)) {
    if (!/^S/.test(k) || c[k].length < 2) continue
    const todas = c[k].find((o) => /TODAS_AS_CATEGORIAS/i.test(o.valor)) || c[k][0]
    const ehMun = sem(decod(k)).startsWith('smunicipio')
    const escolhido = filtros[k] || (ehMun && filtroMunicipio)
    partes.push(`${k}=${escolhido ? escolhido.valor : todas.valor}`)
  }
  partes.push('formato=prn', 'mostre=Mostra')
  return partes.map(latin1).join('&')
}
/* O TABNET lê o pedido em latin1, como o navegador manda. Sem isto, "Internações" ia em UTF-8 e o TABNET
 * não achava a opção e devolvia a tela sem tabela (erro "TABNET não devolveu a tabela", 11/12).
 * Mantém o que já vem codificado (%E3) e codifica o resto: espaço vira +, acento vira %XX do latin1. */
function latin1(par) {
  const i = par.indexOf('=')
  const cod = (t) => String(t).replace(/%(?![0-9A-Fa-f]{2})|[^A-Za-z0-9_.\-*%/()]/g, (ch) => {
    if (ch === ' ') return '+'
    const n = ch.charCodeAt(0)
    return n < 256 ? '%' + n.toString(16).toUpperCase().padStart(2, '0') : encodeURIComponent(ch)
  })
  return i < 0 ? cod(par) : `${cod(par.slice(0, i))}=${cod(par.slice(i + 1))}`
}

async function coletarSih(lugar) {
  const uf = String(lugar.uf || '').toLowerCase()
  if (!uf) throw new Error('Sem estado para o TABNET')
  const def = `sih/cnv/ni${uf}.def`
  const form = lerFormulario(await pegar(`${TABNET}/cgi/deftohtm.exe?${def}`))
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kArq = campo(c, 'Arquivos'), kMun = campo(c, 'SMunicípio')
  if (!kArq) throw new Error('O formulário do TABNET mudou (sem Períodos)')
  // períodos: um arquivo por mês (niAL2410.dbf); os mais novos primeiro
  const arquivos = c[kArq].filter((o) => /\d{4}\.dbf/i.test(o.valor)).sort((a, b) => b.valor.slice(-8).localeCompare(a.valor.slice(-8)))
  if (!arquivos.length) throw new Error('TABNET sem períodos disponíveis')
  let filtroMunicipio = null
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    filtroMunicipio = (c[kMun] || []).find((o) => o.texto.startsWith(cod6))
    if (!filtroMunicipio) throw new Error(`Município ${cod6} não está na lista do TABNET`)
  }
  const kLinha = campo(c, 'Linha'), kInc = campo(c, 'Incremento')
  const linhaMes = opcao(c[kLinha], 'Ano/mês processamento', 'Ano/mes processamento')
  if (!linhaMes) throw new Error('TABNET sem a opção "Ano/mês processamento"')
  const INC = [
    ['internacoes', 'Internações'], ['valor_total', 'Valor total'], ['valor_medio', 'Valor médio intern', 'Valor médio AIH'],
    ['media_dias', 'Média permanência'], ['obitos', 'Óbitos'], ['taxa_mortalidade', 'Taxa mortalidade'],
  ].map(([id, ...nomes]) => ({ id, op: opcao(c[kInc], ...nomes) })).filter((x) => x.op)
  if (!INC.find((x) => x.id === 'internacoes')) throw new Error('TABNET sem o conteúdo "Internações"')

  // (a) mês a mês, últimos 24 meses
  const t1 = lerTabela(await pegar(acao, corpo(form, { linha: linhaMes, conteudos: INC.map((x) => x.op), arquivos: arquivos.slice(0, 24), filtroMunicipio })))
  const cab = t1[0].map(sem)
  const col = (id) => { const nome = sem(INC.find((x) => x.id === id) ? INC.find((x) => x.id === id).op.texto : ''); return cab.findIndex((h) => h && nome && (h === nome || h.startsWith(nome.slice(0, 12)))) }
  const meses = t1.slice(1).map((l) => ({ mes: mesDe(l[0]), l })).filter((x) => x.mes).map(({ mes, l }) => {
    const o = { mes }
    for (const x of INC) { const j = col(x.id); o[x.id] = j > 0 && typeof l[j] === 'number' ? l[j] : null }
    return o
  }).sort((a, b) => a.mes.localeCompare(b.mes))
  if (!meses.length) throw new Error('TABNET devolveu a tabela sem meses')

  // (b) causas (capítulo da CID-10) mês a mês, últimos 13 meses
  let causas = []
  const linhaCap = opcao(c[kLinha], 'Capítulo CID-10', 'Capitulo CID-10')
  const kCol = campo(c, 'Coluna')
  const colMes = kCol && opcao(c[kCol], 'Ano/mês processamento', 'Ano/mes processamento')
  if (linhaCap && colMes) {
    try {
      await espera(1500)
      const t2 = lerTabela(await pegar(acao, corpo(form, { linha: linhaCap, coluna: colMes, conteudos: [INC.find((x) => x.id === 'internacoes').op], arquivos: arquivos.slice(0, 13), filtroMunicipio })))
      const mesesCol = t2[0].map((h) => mesDe(h))
      causas = t2.slice(1).filter((l) => !/^total/i.test(l[0])).map((l) => {
        const serie = mesesCol.map((m, j) => (m ? { mes: m, n: typeof l[j] === 'number' ? l[j] : 0 } : null)).filter(Boolean).sort((a, b) => a.mes.localeCompare(b.mes))
        const ult = serie[serie.length - 1]
        const ant = serie.slice(0, -1)
        const media = ant.length ? Math.round((ant.reduce((s, x) => s + x.n, 0) / ant.length) * 10) / 10 : null
        const nome = String(l[0]).replace(/^[IVXL]+\.?\s*/, '').replace(/^\d+\s+/, '').trim()
        return { nome: nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase(), ultimo: ult ? ult.n : 0, media, serie,
          acima: Boolean(media && ult && ult.n >= 30 && ult.n >= media * 1.2) }
      }).filter((x) => x.serie.length).sort((a, b) => b.ultimo - a.ultimo)
    } catch (x) { causas = [] }
  }

  const ult = meses[meses.length - 1]
  const mesmoAnoPassado = meses.find((m) => m.mes === `${Number(ult.mes.slice(0, 4)) - 1}-${ult.mes.slice(5)}`) || null
  const antes12 = meses.slice(-13, -1)
  const mediaTaxa = antes12.length ? antes12.reduce((s, m) => s + (m.taxa_mortalidade || 0), 0) / antes12.length : null
  const rot = (m) => `${MES_NOME[Number(m.slice(5)) - 1]} de ${m.slice(0, 4)}`
  return {
    valor: ult.internacoes, unidade: 'internações', fonte: 'DATASUS · TABNET (SIH, morbidade hospitalar)',
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    ultimo: { ...ult, mes_rotulo: rot(ult.mes) },
    mesmo_mes_ano_passado: mesmoAnoPassado ? { ...mesmoAnoPassado, mes_rotulo: rot(mesmoAnoPassado.mes) } : null,
    media_taxa_mortalidade: mediaTaxa != null ? Math.round(mediaTaxa * 100) / 100 : null,
    mortalidade_acima: Boolean(mediaTaxa && ult.taxa_mortalidade && ult.taxa_mortalidade >= mediaTaxa * 1.15),
    serie: meses.slice(-24),
    causas: causas.slice(0, 12),
    causas_acima: causas.filter((x) => x.acima).map((x) => x.nome),
    aviso: 'Mês de processamento do SUS: o DATASUS publica com uns 2 meses de atraso.',
  }
}

module.exports = { entidades, latin1, coletarSih, lerFormulario, lerTabela, mesDe, corpo, opcao, campo, pegar, TABNET, decod, sem }
