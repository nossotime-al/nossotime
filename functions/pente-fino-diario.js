/*
 * Pente-fino, Diário Oficial do Estado de Alagoas (dono 21/12: "se tiver outros dados também de outros sites que tem
 * essa transparência, coloque também"; "inclua o Diário Oficial"). O portal da transparência de AL não entregou a lista
 * de contratos com fiscal; o Diário Oficial publica os extratos dos contratos e as portarias que nomeiam o fiscal.
 *
 * Fonte pública, sem chave: diario.imprensaoficial.al.gov.br/apinova/api/editions/downloadPdf/{id} (uma edição por id,
 * ids em sequência). Roda na coleta de São Paulo, como o portal de AL.
 *
 * Leitura em partes (dono 21/12: "a porcentagem que leu, tal dia que leu, em tantos dias termina"): cada rodada lê as
 * edições novas e, no tempo que sobrar, as mais antigas dos 12 meses, da mais nova para a mais velha. Cada edição lida
 * fica guardada só com o que interessa (extratos e fiscais), então nunca é baixada de novo.
 */
const BASE = 'https://diario.imprensaoficial.al.gov.br/apinova/api/editions'
const LINK = 'https://diario.imprensaoficial.al.gov.br/'
const SEMENTE = 51503 // edição de 17/04/2026 (conferida): ponto de partida para achar a mais nova
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const sem = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const reaisNum = (t) => { const m = String(t || '').match(/R\$\s*([\d.]+,\d{2})/); return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : 0 }

/** A edição existe? Só os cabeçalhos: o corpo não é baixado. */
async function existe(id, buscar) {
  try {
    const r = await buscar(`${BASE}/downloadPdf/${id}`, { signal: AbortSignal.timeout(30e3), headers: { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' } })
    try { if (r.body && r.body.cancel) await r.body.cancel() } catch { /* nada */ }
    return r.ok && !/html|json/i.test(String(r.headers && r.headers.get ? r.headers.get('content-type') : ''))
  } catch { return false }
}
/** Id da edição mais nova: anda para frente dobrando o passo e depois aperta (aceita buracos de até 8 ids). */
async function maisNova(desde, buscar) {
  let ok = desde
  let passo = 16
  for (let k = 0; k < 14; k++) {
    let achou = false
    for (let b = 0; b < 8 && !achou; b++) if (await existe(ok + passo + b, buscar)) { ok = ok + passo + b; achou = true }
    if (!achou) break
    passo *= 2
  }
  // aperta de 1 em 1 até 8 ids seguidos sem edição
  for (let falhas = 0, id = ok + 1; falhas < 8; id++) { if (await existe(id, buscar)) { ok = id; falhas = 0 } else falhas++ }
  return ok
}

/** Texto do PDF inteiro (todas as páginas). */
async function textoDoPdf(buf) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // pdfjs 6: o documento não tem mais destroy(); quem fecha é a tarefa de abrir (21/12: 395 edições falharam assim)
  const tarefa = getDocument({ data: new Uint8Array(buf), isEvalSupported: false, useSystemFonts: false, verbosity: 0 })
  const doc = await tarefa.promise
  try {
    const partes = []
    for (let pg = 1; pg <= doc.numPages; pg++) {
      const page = await doc.getPage(pg)
      const tc = await page.getTextContent()
      partes.push(tc.items.map((i) => (i.str || '') + (i.hasEOL ? '\n' : ' ')).join(''))
      page.cleanup() // solta a página da memória (a rodada de 21/12 passou de 5 GB lendo edições)
    }
    return partes.join('\n')
  } finally { await tarefa.destroy() }
}

/** Data da edição pelo cabeçalho ("Maceió - quinta-feira, 26 de março de 2026"). */
/**
 * Data esperada pela numeração (52097 = 21/12/2026 e 51503 = 17/04/2026, conferidos: ~2,4 edições por dia).
 * 22/12: uma edição com outra data no começo do texto (uma lei citada, por exemplo) encurtou a janela dos 12 meses
 * para 201 edições. Agora a data lida só vale se bate com a numeração (até 45 dias de diferença).
 */
const DIA_MS = 864e5
const diaEsperado = (id) => new Date(Date.UTC(2026, 11, 21) - ((52097 - id) / 2.4) * DIA_MS).toISOString().slice(0, 10)
/** Número estimado da primeira edição de um dia (o inverso de diaEsperado). */
const idDoDia = (dia) => Math.round(52097 - ((Date.UTC(2026, 11, 21) - Date.parse(dia)) / DIA_MS) * 2.4)
const dataConfere = (id, dia) => Boolean(dia) && Math.abs(Date.parse(dia) - Date.parse(diaEsperado(id))) <= 45 * DIA_MS
function dataDaEdicao(texto) {
  const m = sem(texto.slice(0, 4000)).toLowerCase().match(/(\d{1,2})\s+de\s+(janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s+de\s+(20\d\d)/)
  if (!m) return null
  return `${m[3]}-${String(MESES.indexOf(m[2]) + 1).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`
}

/** Rótulos que encerram um campo do extrato (lista fechada: nome de empresa em maiúsculas não corta o campo). */
const ROTULOS = 'OBJETO DO CONTRATO|OBJETO DA ATA|VIGÊNCIA DO CONTRATO|VALOR DO CONTRATO|VALOR CONTRATADO|VALOR TOTAL DA ARP|VALIDADE DA ATA|DATA DA ASSINATURA|DATA DE ASSINATURA|SIGNATÁRIOS|DOTAÇÃO ORÇAMENTÁRIA|BASE LEGAL|ORGANIZAÇÃO DA SOCIEDADE CIVIL|PROCESSO ADMINISTRATIVO|LOCADORA|LOCADOR|LOCATÁRIA|LOCATÁRIO|LOCATARIA|LOCATARIO|CONVENENTE|CONCEDENTE|DETENTORA|FORNECEDORA|INTERVENIENTE|PERÍODO|PERIODO|CONTRATANTE|CONTRATADA|CONTRATADO|EMPRESA CONTRATADA|FORNECEDOR|OBJETO|VALOR GLOBAL|VALOR TOTAL|VALOR|VIGÊNCIA|VIGENCIA|PRAZO|FISCAL DO CONTRATO|GESTOR E FISCAL|GESTOR/FISCAL|FISCAL|GESTOR|DATA DA ASSINATURA|DATA|FUNDAMENTO LEGAL|FUNDAMENTAÇÃO|DOTAÇÃO ORÇAMENTÁRIA|DOTAÇÃO|PROCESSO|SIGNATÁRIOS|ASSINATURA|ÓRGÃO|ORGAO|FONTE|PROGRAMA DE TRABALHO|ELEMENTO DE DESPESA'
/** Versão do leitor: subiu, todas as edições guardadas são relidas pelo texto guardado (diario-textos.js). */
const VERSAO_LEITOR = 3
/** Campo "RÓTULO: valor" dentro de um bloco, até o próximo rótulo conhecido. */
function campo(bloco, rotulos) {
  for (const r of rotulos) {
    const m = bloco.match(new RegExp(`(?:^|\\s)${r}(?:\\s?\\((?:[AOS]|AS|OS|ES)\\))?\\s*[:\\-–]\\s*([\\s\\S]{2,600}?)(?=\\s(?:${ROTULOS})(?:\\s?\\((?:[AOS]|AS|OS|ES)\\))?\\s*[:\\-–]|$)`, 'i'))
    if (m) return curto(m[1], 400)
  }
  return ''
}

/**
 * Títulos de publicação de contrato (30/12: medido nos textos guardados de dez/2025 a dez/2026). Além de "EXTRATO DO CONTRATO":
 * "EXTRATO DO TERMO DE CONTRATO", "EXTRATO DO QUINTO TERMO ADITIVO", "SÚMULA DO 1º TERMO DE APOSTILAMENTO", "SÚMULA DO EXTRATO DO
 * TERMO DO CONTRATO", "EXTRATO: Nº 1/2026 PROCESSO: ... ATA DE RP" (AMGESP) e "EXTRATO: Nº 1/2026 CONTRATANTE: ...".
 */
const DE = '(?:(?:D[OAE]S?|AO)\\s+)?'
const ORDINAL = '(?:(?:\\d\\S{0,14}(?:\\s+\\(?[A-ZÀ-Ú]{4,20}\\)?)?|(?:CENT[ÉE]SIMO|D[ÉE]CIMO|[A-Z]{3,9}G[ÉE]SIMO)(?:[\\s-]+[A-ZÀ-Ú]+[ºª]?){0,2}?|PRIMEIRO|SEGUNDO|TERCEIRO|QUARTO|QUINTO|SEXTO|S[ÉE]TIMO|OITAVO|NONO)\\s*)?'
const TITULO = new RegExp(`(?:EXTRATO|S[ÚU]MULA)\\s*(?::\\s*)?(?:EXTRATO\\s+)?${DE}(?:EXTRATO\\s+${DE})?(?:${ORDINAL}(CONTRATUAL|CONTRATO|TERMO\\s+ADITIVO|ADITIVO|(?:TERMO\\s+)?${DE}APOSTIL\\w+|TERMO\\s+${DE}CONTRATOS?|TERMO\\s+${DE}(?:FOMENTO|COLABORA[ÇC][ÃA]O|CONV[ÊE]NIO|CREDENCIAMENTO|LOCA[ÇC][ÃA]O|RESCIS[ÃA]O)|CONV[ÊE]NIO|RESCIS[ÃA]O|ATA\\s+DE\\s+REGISTRO)|N[º°o.]*\\s*\\d\\S*\\s*(?:-\\s*)?(?=PROCESSO|CONTRATANTE|${DE}CONTRATO))`, 'gi')
const tipoDoTitulo = (x) => (/APOSTIL/i.test(x) ? 'apostila' : /RESCIS/i.test(x) ? 'rescisao' : /ADITIVO/i.test(x) ? 'aditivo' : /\bATA\s+DE\s+(?:REGISTRO|RP)\b/i.test(x) ? 'ata' : 'contrato')
/** Quem assina pelo poder público não é a contratada. */
const PUBLICO = /^(?:O\s+|A\s+)?(?:MUNIC[ÍI]PIO|ESTADO D|PREFEITURA|GOVERNO|SECRETARIA|AG[ÊE]NCIA D|FUNDO (?:MUNICIPAL|ESTADUAL)|ADMINISTRA[ÇC][ÃA]O P|UNI[ÃA]O(?:\s+FEDERAL|\s*[,(]|$))/i
const EMPRESARIAL = '(?:LTDA|EIRELI|EPP|S\\.?\\/?A|ME)\\b'
const N1 = 'A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9'
/** Limpa o nome: sem "A empresa", sem CNPJ, endereço nem "doravante". */
function limparNome(x) {
  const n = String(x || '').split(/,?\s*\(?(?:CNPJ|inscrit|com o CNPJ|com sede|sediad|estabelecid|pessoa jur|doravante|neste ato|representad|portador|brasileir|credenciad[ao] para|CPF)/i)[0]
    .replace(/^[\s:.\-–]+/, '').replace(/^(?:e\s+)?(?:a|o)\s+(?=(?:empresa|grupo|sr|senhor|organiza))/i, '').replace(/^(?:empresa|senhora?|sr[ªaº°]?\.?|organiza[çc][ãa]o da sociedade civil)\s*:?\s+/i, '').replace(/[\s,;.\-–]+$/, '')
  return n.length >= 3 && !PUBLICO.test(n) ? curto(n, 140) : ''
}
/** Nome da empresa (ou entidade) de uma publicação: pelo rótulo, pelo "e a empresa X" ou pelo fim de "DAS PARTES". */
function nomeDaContratada(bloco) {
  for (const r of ['CONTRATADA', 'CONTRATADO', 'EMPRESA CONTRATADA', 'FORNECEDORA', 'FORNECEDOR', 'FORNECEDOR\\/REGISTRADO', 'FORNECEDOR REGISTRADO', 'DETENTORA', 'LOCADORA', 'LOCADOR', 'EXECUTANTE', 'CREDENCIADA', 'CREDENCIADO', 'EMPRESA', 'ORGANIZAÇÃO DA SOCIEDADE CIVIL(?: \\(OSC\\))?', 'OSC', 'CONVENENTE', 'PATROCINAD[AO]']) {
    const n = limparNome(campo(bloco, [r]))
    if (n) return n
    // o próximo rótulo não apareceu: vale o começo do campo
    const m = bloco.match(new RegExp(`(?:^|\\s)${r}(?:\\s?\\((?:[AOS]|AS|OS|ES)\\))?\\s*:\\s*([\\s\\S]{5,300})`))
    const c = m && /inscrit|CNPJ|com sede|pessoa jur|doravante|representad/i.test(m[1]) ? limparNome(m[1]) : ''
    if (c) return c
  }
  const tenta = (re) => { for (const m of bloco.matchAll(re)) { const n = limparNome(m[1].split(/\s+E\s+[AO]\s+(?:EMPRESA\s+)?/).pop()); if (n) return n } return '' }
  return tenta(new RegExp(`\\b(?:empresa|EMPRESA|Empresa)\\s+([${N1}][${N1}&.,\\-' ]{3,140}?\\b${EMPRESARIAL})`, 'g'))
    // "..., CNPJ nº 1, e a FULANO, inscrita no CNPJ" e "CELEBRAM O ESTADO ..., E A FULANO LTDA, PARA"
    || tenta(new RegExp(`[\\s,](?:e|E)\\s+(?:[ao]|[AO])\\s+(?:empresa\\s+|EMPRESA\\s+)?([${N1}][^,;:]{3,140}?),?\\s*(?=\\(?(?:inscrit|CNPJ|com o CNPJ|doravante))`, 'g'))
    || tenta(new RegExp(`(?:^|[\\s,;:])([${N1}][${N1}&.\\-' ]{3,100}?\\s(?:LTDA|EIRELI|EPP)\\b)`, 'g'))
    // sem LTDA nem CNPJ: "CELEBRAM O INSTITUTO X E A SRª FULANA PARA", "DAS PARTES: O MUNICÍPIO ... e o CONSÓRCIO Y DO OBJETO"
    || tenta(new RegExp(`(?<=(?:PARTES|CELEBRA[MD]|celebra[md])[\\s\\S]{0,700}\\s)(?:e|E)\\s+(?:[ao]|[AO])\\s+([${N1}][^;:]{3,200}?)[\\s,.]*(?=\\(?(?:inscrit|CNPJ|portador|brasileir)|\\b(?:D[OA] OBJETO|DA FUNDAMENTA|OBJETO|PROCESSO|Processo|PARA|TENDO|VISANDO|COM VIST)\\b|\\s*$)`, 'g'))
}
/** Convênio entre governo e prefeitura: o outro lado é o município. */
const municipioDoConvenio = (b) => curto((([...b.matchAll(/\bMUNIC[ÍI]PIO\s+D[EAO]\s+(?!MACEI)([A-ZÀ-Ú][A-Za-zÀ-ú' ]{2,40}?)(?=\s*(?:[-–,/.;:]|\d|Rua|Av|CNPJ|inscrit|PARA|OBJETO|O ESTADO|Processo))/gi)][0] || [])[0] || ''), 80)
/** CNPJ da contratada: o que vem depois do nome dela; sem isso, o último do texto só se houver um. */
function cnpjDe(bloco, nome) {
  const CNPJ = /\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/g
  const todos = [...bloco.matchAll(CNPJ)].map((m) => ({ i: m.index, n: m[0].replace(/\D/g, '') }))
  for (let i = bloco.indexOf(nome); i >= 0; i = bloco.indexOf(nome, i + 1)) { const p = todos.find((c) => c.i > i && c.i - i < nome.length + 120); if (p) return p.n }
  return todos.length === 1 ? todos[0].n : ''
}

/**
 * Extratos de contrato e de aditivo, e portarias que nomeiam fiscal, de uma edição.
 * Devolve { extratos: [{ tipo, numero, contratante, contratada, cnpj, objeto, valor, vigencia, fiscal }], fiscais: [{ contrato, nome }],
 * conferir: [{ numero, motivo, trecho }] }. Dono 29/12 ("Não gostei dessa notícia que ele pula quando não entende"): publicação
 * de contrato que o leitor não entende vai para conferir, com o começo do texto. Nunca some.
 */
function lerEdicao(texto, tam = 300) {
  const t = String(texto || '').replace(/\r/g, '')
  const extratos = [], conferir = []
  const inicios = []
  for (let m; (m = TITULO.exec(t));) {
    // no meio da frase ("publicação do extrato contratual no Diário Oficial") não é título
    if (m[0][0] === 'e' || !/^(?:EXTRATO|S[ÚU]MULA)/.test(m[0]) && /\b(?:do|o|deste|presente|d[oe] presente)\s+$/.test(t.slice(Math.max(0, m.index - 14), m.index)) || /^\s*n[oa]\s+(?:D[OI]|Di[áa]rio|Portal|imprensa)/.test(t.slice(m.index + m[0].length, m.index + m[0].length + 20))) continue
    const tipo = tipoDoTitulo(m[1] || t.slice(m.index, m.index + 160))
    // "EXTRATO DA ATA ... Nº 5" seguido de "EXTRATO: Nº 5 PROCESSO: ..." é uma publicação só: fica o segundo, com o tipo do primeiro
    const ant = inicios[inicios.length - 1]
    if (ant && m.index - ant.i < 160 && !/CELEBRA|CONTRATAD|EMPRESA\s*:|PARTES|OBJETO|R\$/i.test(t.slice(ant.i, m.index))) { ant.e = m.index + m[0].length; continue }
    inicios.push({ i: m.index, e: m.index + m[0].length, tipo })
  }
  for (let k = 0; k < inicios.length; k++) {
    const fim = Math.min(k + 1 < inicios.length ? inicios[k + 1].i : t.length, inicios[k].i + 3000)
    const bloco = t.slice(inicios[k].i, fim).replace(/\s+/g, ' '), { tipo } = inicios[k]
    const num = (bloco.match(/(?:CONTRATO|ADITIVO)(?:(?!PROCESSO)[^0-9]){0,40}?([\d]{1,6}\s*\/\s*20\d\d)/i) || bloco.slice(0, 260).match(/N[º°o.]*\s*:?\s*([\d]{1,6}\s*\/\s*20\d\d)/i) || [])[1] || ''
    const contratada = nomeDaContratada(bloco) || (/CONV[ÊE]NIO/i.test(bloco.slice(0, 120)) ? municipioDoConvenio(bloco) : '')
    if (!contratada) { conferir.push({ numero: num.replace(/\s+/g, ''), motivo: 'não achei o nome da empresa', trecho: curto(bloco, tam) }); continue }
    const cnpj = cnpjDe(bloco, contratada)
    const valorTxt = campo(bloco, ['VALOR GLOBAL', 'VALOR TOTAL(?: DA ARP| DO CONTRATO)?', 'VALOR CONTRATADO', 'VALOR(?: DO CONTRATO)?', 'PREÇO'])
    extratos.push({
      tipo, numero: num.replace(/\s+/g, ''),
      contratante: campo(bloco, ['CONTRATANTE', 'LOCATÁRIA', 'LOCATÁRIO', 'LOCATARIA', 'LOCATARIO', 'CONCEDENTE', 'ÓRGÃO GERENCIADOR', 'ADMINISTRAÇÃO PÚBLICA(?: ESTADUAL)?', 'ÓRGÃO', 'ORGAO']) || (bloco.match(/PARTES\s*:?\s*O?\s*(MUNIC[ÍI]PIO[\s\S]{5,260}?)(?=,? inscrit|,? e (?:a|o)s? )/i) || [])[1] || '',
      contratada, cnpj,
      objeto: (tipo === 'ata' ? 'Ata de registro de preços: ' : '') + campo(bloco, ['OBJETO DA ATA', 'OBJETO DO CONTRATO', 'OBJETO']),
      // apostila e rescisão citam o valor de antes e o de depois: não somam ao contrato
      valor: tipo === 'apostila' || tipo === 'rescisao' ? 0 : reaisNum(valorTxt || bloco) || reaisNum(`R$ ${(valorTxt.match(/\d[\d.]*,\d{2}/) || [])[0] || ''}`), vigencia: campo(bloco, ['VIGÊNCIA(?: DO CONTRATO)?', 'VIGENCIA', 'VALIDADE DA ATA', 'PRAZO', 'PERÍODO', 'PERIODO']),
      fiscal: curto(campo(bloco, ['FISCAL DO CONTRATO', 'FISCAL', 'GESTOR E FISCAL', 'GESTOR/FISCAL']).split(/,?\s*(?:matr|cpf)/i)[0], 100),
    })
  }
  // título de extrato ou súmula fora do padrão acima (ex.: "EXTRATO CONTRATUAL", "EXTRATO DE DISPENSA"): também vai para conferir
  const outros = /(?:EXTRATO|S[ÚU]MULA)\b[^\n]{0,80}/g
  for (let m; (m = outros.exec(t));) {
    if (inicios.some((x) => m.index >= x.i && m.index < x.e)) continue
    const trecho = curto(t.slice(m.index, m.index + 600), 300)
    if (!/CONTRAT|ADITIVO|DISPENSA|INEXIGIBILIDADE|CONV[ÊE]NIO|FOMENTO|REGISTRO DE PRE[ÇC]O|LOCA[ÇC][ÃA]O|FORNECIMENTO/i.test(trecho) || !/R\$|CNPJ|OBJETO|N[º°]\s*\d/i.test(trecho)) continue
    conferir.push({ numero: '', motivo: 'título fora do padrão', trecho })
  }
  // portarias: "... designar FULANO DE TAL, matrícula ..., para atuar como fiscal do Contrato nº 12/2026"
  const fiscais = []
  const rf = /designa[r]?\s*(?:o\s+servidor|a\s+servidora|os\s+servidores)?\s*([A-ZÁÉÍÓÚÂÊÔÃÕÇ][A-ZÁÉÍÓÚÂÊÔÃÕÇ' ]{5,80}?)[, ]+(?:matr[ií]cula|cpf|ocupante|para)[\s\S]{0,300}?fiscal[\s\S]{0,80}?contrato\s*(?:n[º°o.]*\s*)?(\d{1,6}\s*\/\s*20\d\d)/gi
  for (let m; (m = rf.exec(t));) fiscais.push({ contrato: m[2].replace(/\s+/g, ''), nome: curto(m[1], 100) })
  return { extratos, fiscais, conferir }
}

/**
 * Lê o Diário Oficial em partes. cache = { mais_nova, mais_velha_janela, edicoes: { id: { dia, extratos, fiscais } } }.
 * Nunca lança: devolve { ok, erro } para o vigia, como o portal.
 */
/** Memória usada pela coleta (MB). A coleta de São Paulo tem 8 GB; o Diário para antes de 5,5 GB e continua amanhã. */
const memoriaMb = () => Math.round(process.memoryUsage().rss / 1048576)
/** Tudo o que as edições guardadas têm; cada extrato leva o número da edição: "Ver na fonte" abre a edição do Diário de onde veio (dono 22/12). */
function juntar(edicoes) {
  const de = (k) => Object.entries(edicoes).flatMap(([id, e]) => Object.values(e[k] || {}).map((x) => ({ ...x, edicao: Number(id), dia: e.dia || '' })))
  return { extratos: de('extratos'), conferir: de('conferir').map((x) => ({ ...x, link: `${BASE}/viewPdf/${x.edicao}` })), fiscais: Object.values(edicoes).flatMap((e) => Object.values(e.fiscais || {})) }
}
const ultimoDia = (edicoes) => Object.values(edicoes).reduce((m, e) => (e.dia > m ? e.dia : m), '')
async function coletarDiario({ buscar = fetch, cache = {}, agora = Date.now(), ate = Infinity, baixar, _texto, salvar, memMax = 5500, _mem = memoriaMb, pausa429 = 30e3, pausa = 800, guardarTexto, so_cache = false } = {}) {
  const lerTexto = _texto || textoDoPdf
  const tentado_em = Date.now()
  const base = { nome: 'Diário Oficial do Estado de Alagoas', link: LINK, tentado_em }
  const pegar = baixar || (async (id) => {
    const r = await buscar(`${BASE}/downloadPdf/${id}`, { signal: AbortSignal.timeout(180e3), headers: { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' } })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  })
  const edicoes = { ...(cache.edicoes || {}) }
  // histórico desde 01/12/2025 (dono 22/12): a janela não perde mais as edições que passam dos 12 meses
  const limite = '2025-12-01'
  let lidasAgora = 0
  let falhas = 0
  const motivos = new Map()
  let msBaixar = 0
  let parcial = false
  // leitura guardada, sem ir ao site: já procurou hoje (so_cache) ou o site não abriu. Os contratos já lidos continuam valendo.
  const doCache = (aviso) => {
    const nova = Number(cache.mais_nova), velha = Number(cache.mais_velha_janela)
    const { extratos, fiscais, conferir } = juntar(edicoes)
    console.log(`[pente_fino] Diário Oficial de AL: ${aviso || 'já procurou edição nova hoje'}; vale a leitura guardada (edições ${velha} a ${nova}, a mais nova de ${ultimoDia(edicoes) || 'data não lida'}), ${extratos.length} extratos, ${conferir.length} para conferir`)
    return { ...base, ok: true, so_cache: true, visto_em: cache.visto_em || 0, ...(aviso ? { aviso } : {}), mais_nova: nova, mais_velha_janela: velha, janela_conferida: Boolean(cache.janela_conferida), historico: cache.historico || null, edicoes, total: Math.max(1, nova - velha + 1), lidas: Object.keys(edicoes).filter((id) => Number(id) >= velha && Number(id) <= nova).length, lidas_agora: 0, parcial: false, extratos, fiscais, conferir, ultima: ultimoDia(edicoes) }
  }
  const temCache = Number(cache.mais_nova) > 0 && Number(cache.mais_velha_janela) > 0 && Object.keys(edicoes).length > 0
  if (so_cache && temCache) return doCache('')
  try {
    const conhecida = Math.max(Number(cache.mais_nova) || 0, SEMENTE)
    const nova = await maisNova(conhecida, buscar)
    // 29/12: site fora do ar parecia "nenhuma edição nova"; agora confere se a última conhecida ainda abre
    if (nova === conhecida && temCache && !(await existe(conhecida, buscar))) return doCache('o site do Diário não abriu nesta rodada')
    // janela de 12 meses: começa do ponto já conhecido; senão, estima (2 edições por dia útil) e confere a data
    // janela de 12 meses: começa do ponto já conhecido; senão, estima pelo ritmo do Diário (~2,4 edições por dia:
    // 51503 = 17/04/2026 e 52097 = 21/12/2026, conferidos) sem baixar nada; a data de cada edição lida acerta o fim
    let velha = Number(cache.mais_velha_janela) || 0
    // janela guardada curta demais (12 meses são ~880 edições) veio de uma data errada: volta para a estimativa
    // (as janelas guardadas depois da correção levam janela_conferida e ficam como estão)
    const alvo = idDoDia(limite)
    // cache de antes do histórico (sem a marca historico) vai uma vez até 01/12/2025
    if (!velha || cache.historico !== limite || (!cache.janela_conferida && nova - velha < 700)) velha = Math.max(1, alvo)
    // da mais nova para a mais velha; o que já foi lido não é baixado de novo
    for (let id = nova; id >= velha; id--) {
      if (edicoes[id]) continue
      if (Date.now() > ate) { parcial = true; break }
      if (_mem() > memMax) { parcial = true; motivos.set('memória cheia, continua amanhã', 1); break }
      try {
        const t0 = Date.now()
        let buf
        try { buf = await pegar(id) } catch (e) {
          // o Diário limita pedidos seguidos (HTTP 429): espera 30 s e tenta de novo uma vez
          if (!/HTTP 429/.test(String(e && e.message))) throw e
          await espera(pausa429); buf = await pegar(id)
        }
        msBaixar += Date.now() - t0
        const tx = await lerTexto(buf)
        const dia = dataDaEdicao(tx)
        if (dia && dia < limite && dataConfere(id, dia)) { velha = id + 1; break }
        const r = lerEdicao(tx)
        edicoes[id] = { dia: dia && dataConfere(id, dia) ? dia : '', extratos: r.extratos, fiscais: r.fiscais, conferir: r.conferir, v: VERSAO_LEITOR }
        if (guardarTexto) { try { await guardarTexto(id, tx); edicoes[id].txt = true } catch { /* o serviço de fundo guarda depois */ } }
        lidasAgora++
        // guarda o que já leu a cada 10 edições: se a coleta cair no meio, amanhã não começa do zero (21/12: 0 edições)
        if (salvar && lidasAgora % 10 === 0) {
          console.log(`[pente_fino] Diário Oficial de AL: ${lidasAgora} edições lidas nesta rodada (até a ${id}), ${_mem()} MB`)
          try { await salvar({ mais_nova: nova, mais_velha_janela: velha, janela_conferida: true, historico: limite, edicoes }) } catch { /* salva no fim */ }
        }
      } catch (e) {
        if (/HTTP 404/.test(String(e && e.message))) edicoes[id] = { dia: '', vazio: true }
        else { parcial = true; falhas++; const m = curto((e && e.message) || e, 60); motivos.set(m, (motivos.get(m) || 0) + 1) }
      }
      await espera(pausa)
    }
    if (!lidasAgora && falhas && !Object.keys(edicoes).length) throw new Error('nenhuma edição abriu')
    // edições que saíram da janela de 12 meses
    for (const [id, e] of Object.entries(edicoes)) if (Number(id) < velha || (e.dia && e.dia < limite && dataConfere(Number(id), e.dia))) delete edicoes[id]
    const total = Math.max(1, nova - velha + 1)
    const lidas = Object.keys(edicoes).filter((id) => Number(id) >= velha && Number(id) <= nova).length
    const { extratos, fiscais, conferir } = juntar(edicoes)
    console.log(`[pente_fino] Diário Oficial de AL: edições ${velha} a ${nova}, ${lidas} de ${total} lidas (${lidasAgora} nesta rodada), ${extratos.length} extratos, ${fiscais.length} fiscais nomeados, ${conferir.length} para conferir, a mais nova de ${ultimoDia(edicoes) || 'data não lida'}${lidasAgora ? `, ${Math.round(msBaixar / lidasAgora / 1000)} s por edição para baixar` : ''}${falhas ? `, ${falhas} falhas (${[...motivos].slice(0, 3).map(([m, n]) => `${n}x ${m}`).join('; ')})` : ''}${parcial ? ', parcial' : ''}`)
    return { ...base, ok: true, mais_nova: nova, mais_velha_janela: velha, janela_conferida: true, historico: limite, edicoes, total, lidas, lidas_agora: lidasAgora, parcial, extratos, fiscais, conferir, ultima: ultimoDia(edicoes), visto_em: parcial ? 0 : tentado_em }
  } catch (e) {
    if (temCache) return doCache(`o site do Diário não abriu nesta rodada (${curto((e && e.message) || e, 60)})`)
    return { ...base, ok: false, erro: `O Diário Oficial não respondeu (${curto((e && e.message) || e, 80)}).`, edicoes, lidas_agora: 0 }
  }
}

/**
 * Extratos viram contratos no formato do portal (comprasDoPortal), com o fiscal da portaria quando o extrato não traz.
 * Aditivos somam ao contrato da mesma empresa e número. Contrato sem fiscal achado no Diário fica marcado, mas não
 * vira alerta "sem fiscal" (a portaria pode ter saído antes dos 12 meses): só o portal confirma falta de fiscal.
 */
function contratosDoDiario(d) {
  if (!d || !d.ok) return []
  const fiscal = new Map(d.fiscais.map((f) => [f.contrato, f.nome]))
  const porChave = new Map(), vistos = new Set()
  for (const e of d.extratos) {
    // cada conselho escolar tem o seu contrato nº 1 com a mesma cooperativa: são contratos diferentes
    const orgao = sem(e.contratante).toLowerCase().replace(/[^a-z0-9]/g, '')
    const escola = /(?:conselho|caixa)escolar/.test(orgao) ? `-${orgao.replace(/^.*?(?:conselho|caixa)escolar/, '').slice(0, 24)}` : ''
    const k = `${e.numero}|${sem(e.contratada).toLowerCase()}${escola}`
    // o Diário do Município (SIGPub) manda o arquivo da edição em e.link; o do Estado abre pelo número da edição
    const c = porChave.get(k) || { fonte: 'diario', ...(e.tipo === 'ata' ? { ata: true } : {}), ...(e.tipo === 'ata' || /CONSELHO ESCOLAR|AGRICULTURA FAMILIAR|CAIXA ESCOLAR/i.test(`${e.contratante} ${e.objeto}`) ? { nao_picada: true } : {}), link: e.link || (e.edicao ? `${BASE}/viewPdf/${e.edicao}` : LINK), cod: `doe-${e.numero || porChave.size}-${sem(e.contratada).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 16)}${escola}`, numero: e.numero, ano: (e.numero.split('/')[1] || ''), credor: e.contratada + (e.cnpj ? `, CNPJ ${e.cnpj}` : ''), objeto: e.objeto, ini: '', fim: '', assinado: e.dia || '', valor: 0, orgao: e.contratante || 'Outros órgãos', fiscal: '', fiscal_desconhecido: true, fonte: 'diario' }
    // o mesmo contrato publicado de novo (republicado por incorreção) soma uma vez só; aditivo de mesmo valor continua somando
    const igual = `${k}|${orgao.slice(0, 40)}|${e.valor}`
    if (!(e.numero && e.valor && /^(?:contrato|ata)$/.test(e.tipo) && vistos.has(igual))) c.valor += e.valor || 0
    if (/^(?:contrato|ata)$/.test(e.tipo)) vistos.add(igual)
    // dia da publicação: o filtro de período da Mesa usa (sem ele o extrato aparecia em qualquer período)
    if (e.dia && (!c.assinado || e.dia < c.assinado)) c.assinado = e.dia
    if (!c.objeto && e.objeto) c.objeto = e.objeto
    const f = e.fiscal || fiscal.get(e.numero) || ''
    if (f) { c.fiscal = f; c.fiscal_desconhecido = false }
    porChave.set(k, c)
  }
  return [...porChave.values()]
}

/** O que a página mostra do Diário: abriu, quanto já foi lido (leitura em partes) e o que achou. */
function vigiaDiario(d, antes) {
  if (!d) return null
  if (!d.ok) return { nome: d.nome, fonte_nome: d.fonte_nome || 'Diário Oficial do Estado', link: d.link, ok: false, tentado_em: d.tentado_em, erro: d.erro, fechado_desde: (antes && antes.fechado_desde) || d.tentado_em, lido_em: antes && antes.lido_em }
  // rodada que só usou a leitura guardada não conta como leitura nova; a hora é a da última vez que abriu o site
  const anteriores = Object.values((antes && antes.leitura && antes.leitura.rodadas) || {}).map((r) => ({ dia: r.dia, edicoes: r.edicoes ?? r.meses ?? 0 }))
  const rodadas = (d.so_cache ? anteriores : [...anteriores, { dia: d.tentado_em, edicoes: d.lidas_agora }]).slice(-15)
  const lido_em = d.so_cache ? d.visto_em || (antes && antes.lido_em) || d.tentado_em : d.tentado_em
  const conferir = [...(d.conferir || [])].sort((a, b) => String(b.dia).localeCompare(String(a.dia)))
  const ritmo = rodadas.slice(-5).map((r) => r.edicoes).filter((n) => n > 0)
  const porDia = ritmo.length ? ritmo.reduce((a, b) => a + b, 0) / ritmo.length : 0
  const faltam = Math.max(0, d.total - d.lidas)
  return {
    nome: d.nome, fonte_nome: d.fonte_nome || 'Diário Oficial do Estado', link: d.link, ok: true, tentado_em: d.tentado_em, lido_em, ...(d.ultima ? { ultima: d.ultima } : {}), ...(d.aviso ? { aviso: d.aviso } : {}),
    ...(conferir.length ? { conferir: { total: conferir.length, itens: conferir.slice(0, 200).map(({ dia, link, trecho, motivo }) => ({ dia, link, trecho, motivo })) } } : {}), contratos: d.extratos.length, fiscais: d.fiscais.length, parcial: d.parcial,
    leitura: { unidade: d.unidade || 'edições', total: d.total, lidos: d.lidas, pct: Math.round((d.lidas / d.total) * 100), pct_dia: Math.round((porDia / d.total) * 100), rodadas: rodadas.map((r) => ({ dia: r.dia, meses: r.edicoes })), dias_para_terminar: faltam <= 0 ? 0 : porDia > 0 ? Math.ceil(faltam / porDia) : null },
  }
}

/** O que o serviço de fundo relê no Diário do Estado: edições sem texto guardado ou lidas por versão antiga, da mais nova para a mais velha. */
function pendentesDoDiario(edicoes, { pegar, gravar }) {
  return Object.keys(edicoes).filter((id) => !edicoes[id].vazio && (!edicoes[id].txt || edicoes[id].v !== VERSAO_LEITOR)).map(Number).sort((a, b) => b - a)
    .map((id) => ({ id, tem_texto: Boolean(edicoes[id].txt), pegar: () => pegar(id), gravar: (l) => gravar(id, { dia: edicoes[id].dia || '', ...l }) }))
}
/** Uma edição de antes da janela por vez, para trás até `desde` (a data é a estimada pela numeração). */
function antigosDoDiario(velha, desde, pegar) {
  return async (est) => {
    const id = (Number(est.id) || velha) - 1
    if (id < 1 || diaEsperado(id) < desde) return null
    const estado = { id, dia: diaEsperado(id) }
    if (est.pular) return { achadas: [], estado }
    try { return { achadas: [{ id, buf: await pegar(id) }], estado } } catch (e) { if (/HTTP 404/.test(String(e && e.message))) return { achadas: [], estado }; throw e }
  }
}
/** Baixa uma edição (PDF). */
const baixarEdicao = (buscar) => async (id) => {
  const r = await buscar(`${BASE}/downloadPdf/${id}`, { signal: AbortSignal.timeout(60e3), headers: { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' } })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}

module.exports = { VERSAO_LEITOR, pendentesDoDiario, antigosDoDiario, baixarEdicao, ultimoDia, BASE, textoDoPdf, idDoDia, diaEsperado, dataConfere, coletarDiario, lerEdicao, dataDaEdicao, contratosDoDiario, vigiaDiario, maisNova, LINK }
