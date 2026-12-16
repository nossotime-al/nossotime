/*
 * Item 4 da varredura de dados públicos (dono aprovou em 16/12): mortes violentas (CVLI) por bairro de Maceió e por cidade
 * de Alagoas, do boletim mensal da Secretaria de Segurança Pública de Alagoas (SSP-AL), publicado em dados.al.gov.br.
 * Os microdados com bairro (planilha) pararam em agosto de 2024; o boletim mensal em PDF é o dado mais novo e traz:
 *   "CVLI por RISP"      cada cidade: mês do boletim, acumulado do ano (jan até o mês) e a AISP
 *   "Bairros de Maceió"  cada bairro, por AISP (1ª a 8ª): mês do boletim e acumulado do ano
 * Conferido pela leitura do boletim de abril de 2026 (Maceió 1ª AISP: Cruz das Almas 0/2, Ipioca 0/5...).
 * O site dados.al.gov.br só abre de dentro do Brasil: esta fonte roda na coleta de São Paulo (SO_DO_BRASIL em coleta.js).
 *
 * Como o robô lê: acha o boletim mais novo pela API do catálogo (CKAN), baixa o PDF, tira o texto com a posição de cada
 * palavra (pdfjs), monta as linhas e lê as tabelas pelos títulos. Qual número é o mês e qual é o acumulado: o acumulado
 * nunca é menor que o mês, então a ordem é conferida em todas as linhas.
 * Travas (regra do Bloco 1: o último dado bom fica): boletim não achado, tabela de bairros sumida, ordem das colunas
 * misturada ou soma dos bairros que não bate com o total de Maceió = erro claro, sem gravar número errado.
 * Cada boletim novo soma um mês na série de cada bairro (meses), para comparar o bairro com a média dele.
 */
const CATALOGO = 'https://dados.al.gov.br/catalogo/api/3/action/package_search'
const LINK = 'https://dados.al.gov.br/catalogo/dataset/?q=boletim+mensal+cvli'
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const NOMES_MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MAX_MESES = 24

let buscar = (url, op) => fetch(url, op)
let lerPdf = lerPdfReal
/** Só para os testes: troca a internet e a leitura do PDF por versões falsas. */
function _paraTeste({ fetch: f, pdf } = {}) { if (f) buscar = f; if (pdf) lerPdf = pdf }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase())
const chave = (t) => sem(t).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'sem-nome'

/** Mês e ano no nome do boletim: "boletim mensal cvli abril 2026", "boletim cvli mensal novembro 2025", "setemrbo". */
function mesDoNome(nome) {
  const n = sem(nome)
  if (!/mensal/.test(n) || !/cvli/.test(n)) return null
  const ano = (n.match(/\b(20\d{2})\b/) || [])[1]
  const m = n.match(/\b(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-z]*\b/)
  if (!ano || !m) return null
  return { ano: Number(ano), mes: MESES.indexOf(m[1]) + 1 }
}

/** O boletim mensal mais novo no catálogo de dados abertos de Alagoas. */
async function acharBoletim() {
  const r = await buscar(`${CATALOGO}?${new URLSearchParams({ q: 'boletim mensal cvli', rows: '50', sort: 'metadata_modified desc' })}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`O catálogo de dados de Alagoas respondeu ${r.status}`)
  const j = await r.json()
  const pacotes = (j && j.result && j.result.results) || null
  if (!Array.isArray(pacotes)) throw new Error('O catálogo de dados de Alagoas mudou o formato da resposta')
  const achados = []
  for (const p of pacotes) for (const res of p.resources || []) {
    if (!/pdf/i.test(res.format || '') && !/\.pdf($|\?)/i.test(res.url || '')) continue
    const m = mesDoNome(res.name || res.url)
    if (m) achados.push({ ...m, nome: res.name || '', url: res.url })
  }
  if (!achados.length) throw new Error('Não achei nenhum boletim mensal de CVLI no catálogo de dados de Alagoas')
  achados.sort((a, b) => b.ano - a.ano || b.mes - a.mes)
  return achados[0]
}

/** Texto do PDF em linhas (palavras na mesma altura viram uma linha, da esquerda para a direita). */
async function lerPdfReal(buf) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, verbosity: 0 }).promise
  const linhas = []
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent()
    const porY = new Map()
    for (const it of tc.items) {
      const s = String(it.str || '').trim()
      if (!s) continue
      const y = Math.round(it.transform[5] / 3) * 3
      if (!porY.has(y)) porY.set(y, [])
      porY.get(y).push({ x: it.transform[4], s })
    }
    for (const y of [...porY.keys()].sort((a, b) => b - a)) linhas.push(porY.get(y).sort((a, b) => a.x - b.x).map((c) => c.s).join(' ').replace(/\s+/g, ' '))
  }
  return linhas
}

/**
 * Lê as tabelas das linhas do boletim. Devolve { cidades: [{nome, a, b, aisp}], bairros: [{nome, aisp, a, b}] }
 * com os dois números na ordem em que vieram (a ordem certa é decidida em ordemColunas).
 */
function lerTabelas(linhas) {
  const cidades = [], bairros = []
  let secao = null, aisp = null
  for (const l of linhas) {
    const n = sem(l)
    if (/^bairros de maceio/.test(n)) { secao = 'bairros'; aisp = null; continue }
    if (/cvli por risp/.test(n)) { secao = 'cidades'; continue }
    if (secao === 'bairros') {
      const a = n.match(/^(\d{1,2})\s*[aª°º]?\s*aisp\b/)
      if (a) { aisp = `${Number(a[1])}ª`; continue }
      // outra tabela depois dos bairros (homicídios, vítimas, RISP...): para de ler bairros
      if (/^(cvli|homicid|feminic|latroc|lesao|morte|obito|vitima|agente|tipo|risp|\d{1,2}\s*[aª°º]?\s*risp)/.test(n)) { secao = /risp/.test(n) ? 'cidades' : null; continue }
      const m = l.match(/^(.+?)\s+(\d+)\s+(\d+)$/)
      if (m && aisp && !/^total/i.test(sem(m[1]))) bairros.push({ nome: m[1].trim(), aisp, a: Number(m[2]), b: Number(m[3]) })
    } else if (secao === 'cidades') {
      const m = l.match(/^(.+?)\s+(\d+)\s+(\d+)\s+(\d{1,2}ª.*)$/)
      if (m && !/^total/i.test(sem(m[1]))) cidades.push({ nome: m[1].trim(), a: Number(m[2]), b: Number(m[3]), aisp: m[4].trim() })
    }
  }
  return { cidades, bairros }
}

/** Qual coluna é o mês: o acumulado do ano nunca é menor. Linhas que discordam = tabela mudou. */
function ordemColunas(linhas, mes) {
  if (mes === 1) return 'igual' // janeiro: mês e acumulado são o mesmo número
  const ab = linhas.every((x) => x.a <= x.b), ba = linhas.every((x) => x.a >= x.b)
  if (ab && !ba) return 'mes_primeiro'
  if (ba && !ab) return 'ano_primeiro'
  if (ab && ba) return 'igual'
  throw new Error('As colunas do boletim de CVLI mudaram (mês e acumulado do ano não batem). O último dado bom continua.')
}
const separar = (x, ordem) => (ordem === 'ano_primeiro' ? { mes: x.b, ano: x.a } : { mes: x.a, ano: x.b })

/** Lê o boletim inteiro e confere as somas. */
function lerBoletim(linhas, ref) {
  const { cidades, bairros } = lerTabelas(linhas)
  if (bairros.length < 20) throw new Error(`O boletim de CVLI de ${NOMES_MES[ref.mes - 1]} de ${ref.ano} veio sem a tabela de bairros de Maceió (achei ${bairros.length} bairros). O último dado bom continua.`)
  const ordem = ordemColunas([...bairros, ...cidades], ref.mes)
  const bs = bairros.map((x) => ({ nome: titulo(x.nome), chave: chave(x.nome), aisp: x.aisp, ...separar(x, ordem) }))
  const cs = cidades.map((x) => ({ nome: titulo(x.nome), chave: chave(x.nome), aisp: x.aisp, ...separar(x, ordem) }))
  const mcz = cs.find((c) => c.chave === 'maceio')
  const soma = bs.reduce((t, x) => ({ mes: t.mes + x.mes, ano: t.ano + x.ano }), { mes: 0, ano: 0 })
  // trava: os bairros não podem passar do total de Maceió, nem ficar muito abaixo (bairro "não informado" é pouco)
  if (mcz && (soma.ano > mcz.ano || soma.ano < mcz.ano * 0.85)) {
    throw new Error(`No boletim de CVLI, a soma dos bairros (${soma.ano}) não bate com o total de Maceió (${mcz.ano}). O último dado bom continua.`)
  }
  return { cidades: cs, bairros: bs, maceio: mcz ? { mes: mcz.mes, ano: mcz.ano } : soma, ordem }
}

/** Junta o mês novo na série de cada bairro (e de cada cidade), guardando até 24 meses. */
function juntarSerie(antiga, chaveMes, itens) {
  const s = { ...(antiga || {}) }
  s[chaveMes] = Object.fromEntries(itens.map((x) => [x.chave, x.mes]))
  const ks = Object.keys(s).sort().slice(-MAX_MESES)
  return Object.fromEntries(ks.map((k) => [k, s[k]]))
}
/** Média dos meses anteriores do bairro (sem o mês do boletim). null com menos de 3 meses. */
function mediaAntes(serie, chaveMes, k) {
  const vs = Object.keys(serie || {}).filter((m) => m < chaveMes).map((m) => serie[m][k]).filter((v) => typeof v === 'number')
  return vs.length >= 3 ? vs.reduce((t, v) => t + v, 0) / vs.length : null
}

/**
 * Coleta do cliente. lugar = { tipo, codigo, nome, uf }. Só Alagoas tem esse boletim; Maceió tem os bairros,
 * as outras cidades só o total delas; o Governo vê todas as cidades e os bairros da capital.
 */
async function coletarCvliBairros(lugar, { antigo } = {}) {
  if (lugar.uf !== 'AL') return { valor: null, aviso: 'O boletim de mortes violentas por bairro é da Segurança Pública de Alagoas; não há um igual para este estado.', fonte: 'SSP-AL' }
  const ref = await acharBoletim()
  const chaveMes = `${ref.ano}-${String(ref.mes).padStart(2, '0')}`
  // mesmo boletim da última coleta: não baixa de novo
  if (antigo && antigo.mes_ref === chaveMes && antigo.boletim && antigo.boletim.url === ref.url && Array.isArray(antigo.bairros)) {
    const { coletado_em, tentativa_em, erro, falhas_seguidas, falhou_desde, ...resto } = antigo
    return resto
  }
  const r = await buscar(ref.url, { signal: AbortSignal.timeout(120000) })
  if (!r.ok) throw new Error(`O boletim de CVLI não baixou (o site respondeu ${r.status})`)
  const b = await lerBoletim(await lerPdf(Buffer.from(await r.arrayBuffer())), ref)
  const estado = lugar.tipo === 'estado'
  const ehMaceio = sem(lugar.nome).replace(/^prefeitura (municipal )?de /, '') === 'maceio' || String(lugar.codigo) === '2704302'
  const serieBairros = juntarSerie(antigo && antigo.serie_bairros, chaveMes, b.bairros)
  const bairros = b.bairros.map((x) => {
    const media = mediaAntes(serieBairros, chaveMes, x.chave)
    return { ...x, ...(media != null ? { media: Math.round(media * 10) / 10 } : {}) }
  }).sort((x, y) => y.ano - x.ano || y.mes - x.mes || x.nome.localeCompare(y.nome))
  const porAisp = {}
  for (const x of bairros) { const a = (porAisp[x.aisp] ||= { aisp: x.aisp, mes: 0, ano: 0, bairros: 0 }); a.mes += x.mes; a.ano += x.ano; a.bairros++ }
  const out = {
    fonte: 'Secretaria de Segurança Pública de Alagoas (boletim mensal de CVLI)', link: LINK,
    boletim: { nome: ref.nome, url: ref.url }, mes_ref: chaveMes,
    mes_rotulo: `${NOMES_MES[ref.mes - 1]} de ${ref.ano}`, periodo_rotulo: ref.mes === 1 ? `janeiro de ${ref.ano}` : `janeiro a ${NOMES_MES[ref.mes - 1]} de ${ref.ano}`,
  }
  if (estado || ehMaceio) {
    Object.assign(out, { valor: b.maceio.mes, unidade: 'mortes no mês', maceio: b.maceio, bairros, aisps: Object.values(porAisp).sort((x, y) => x.aisp.localeCompare(y.aisp, 'pt', { numeric: true })), serie_bairros: serieBairros })
  }
  if (estado) {
    out.cidades = b.cidades.sort((x, y) => y.ano - x.ano || y.mes - x.mes)
    out.estado = b.cidades.reduce((t, x) => ({ mes: t.mes + x.mes, ano: t.ano + x.ano }), { mes: 0, ano: 0 })
  } else if (!ehMaceio) {
    const c = b.cidades.find((x) => x.chave === chave(sem(lugar.nome).replace(/^prefeitura (municipal )?de /, '')))
    if (!c) throw new Error(`${lugar.nome} não aparece no boletim de CVLI de ${out.mes_rotulo}.`)
    Object.assign(out, { valor: c.mes, unidade: 'mortes no mês', cidade: c, aviso: 'O boletim da SSP só separa por bairro a capital; aqui aparece o total da cidade.' })
  }
  return out
}

module.exports = { coletarCvliBairros, mesDoNome, lerTabelas, ordemColunas, lerBoletim, juntarSerie, mediaAntes, LINK, _paraTeste }
