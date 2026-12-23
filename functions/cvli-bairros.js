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

/**
 * 17/12: a 1ª coleta de São Paulo deu só "fetch failed" (o Node esconde o motivo em x.cause). Site do governo costuma mandar
 * o certificado sem o intermediário (igual ao INEP em 11/12): aí o robô completa a cadeia pelo rede.js, com a verificação
 * ligada. Qualquer outra falha vira erro com o motivo de verdade (código da rede), para a conferência mostrar.
 */
const ERROS_CADEIA = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'])
function comCadeia(fetchFn, baixarFn) {
  return async (url, op) => {
    try { return await fetchFn(url, op) } catch (x) {
      const c = x && x.cause, codigo = (c && (c.code || c.message)) || (x && x.message) || 'sem motivo'
      if (c && ERROS_CADEIA.has(c.code)) {
        const corpo = await baixarFn(url, { timeout: 180000 })
        if (corpo) return { ok: true, status: 200, json: async () => JSON.parse(corpo.toString('utf8')), arrayBuffer: async () => corpo.buffer.slice(corpo.byteOffset, corpo.byteOffset + corpo.byteLength) }
      }
      throw new Error(`O site de dados de Alagoas não respondeu (${codigo}). O último dado bom continua.`)
    }
  }
}
let buscar = comCadeia((url, op) => fetch(url, op), (url, op) => require('./rede').baixar(url, op))
let lerPdf = lerPdfReal
/**
 * 17/12 (dono: "ensine um robô a baixar e coletar do que baixou"): o site de dados de Alagoas corta máquina de nuvem.
 * Quem vê a página pode enviar o PDF do boletim (baixado no navegador) pelo botão da própria página; ele fica no Storage em
 * nossotime/{inst}/{org}/boletins_cvli/ e vale para todos os clientes de Alagoas (é dado público). O robô lê o enviado
 * com a mesma leitura e as mesmas travas do PDF do site.
 */
const BUCKET = 'timeoperacao-eb6d2.firebasestorage.app'
const PASTA_ENVIADOS = 'boletins_cvli'
async function enviadosReal() {
  const admin = require('firebase-admin')
  const [arqs] = await admin.storage().bucket(BUCKET).getFiles({ prefix: 'nossotime/', matchGlob: `nossotime/*/*/${PASTA_ENVIADOS}/*` })
  return arqs.filter((a) => /\.pdf$/i.test(a.name) || a.metadata.contentType === 'application/pdf')
    .sort((a, b) => String(b.metadata.timeCreated).localeCompare(String(a.metadata.timeCreated))).slice(0, 40)
    .map((a) => ({ caminho: a.name, nome: a.name.split('/').pop(), baixar: async () => (await a.download())[0] }))
}
let enviados = enviadosReal

/**
 * 23/12 (dono: "a morte por bairros não está ainda, isso precisa entrar, mesmo com o último dado. Se está por PDF, tem que
 * estar incluso"): o site de Alagoas corta o robô e a página ficava vazia. Aqui estão os números do último boletim oficial
 * publicado (abril de 2026), lidos do próprio PDF da SSP, linha por linha. Passam pela mesma leitura e pelas mesmas travas.
 * Só valem enquanto o robô não consegue um boletim igual ou mais novo (do site ou enviado pela página).
 */
const ULTIMO_LIDO = {
  ano: 2026, mes: 4, nome: 'Boletim mensal CVLI abril 2026', lido: true,
  url: 'https://dados.al.gov.br/catalogo/dataset/5d98a785-6509-4236-b174-0c9dae5e3b0e/resource/b5e4cae0-0423-4a7b-8834-36fcaf9c83ec/download/boletim-mensal-cvli-abril-2026.pdf',
  estado: { mes: 65, ano: 289 },
  aviso: 'No boletim de abril de 2026, a tabela das cidades diz 29 mortes em Maceió no mês e 120 no ano; a soma dos bairros dá 25 no mês e 107 no ano, e o texto do mesmo boletim também diz 25 em abril. A SSP não explica a diferença.',
  linhas: ['CVLI por RISP', 'CIDADE ABRIL JAN-ABR AISP', 'MACEIÓ 29 120 01ª a 08ª', 'Bairros de Maceió', 'BAIRRO ABRIL JAN-ABR',
    '1ª AISP', 'CRUZ DAS ALMAS 0 2', 'IPIOCA 0 5', 'JATIÚCA 0 2', 'PONTA DA TERRA 0 1', 'RIACHO DOCE 0 2',
    '2ª AISP', 'LEVADA 0 1', 'PONTA GROSSA 1 1', 'PONTAL DA BARRA 0 2', 'TRAPICHE DA BARRA 1 1', 'VERGEL DO LAGO 1 4',
    '3ª AISP', 'CANAÃ 0 2', 'FAROL 0 1', 'GRUTA DE LOURDES 1 3', 'OURO PRETO 0 1',
    '4ª AISP', 'BEBEDOURO 1 3', 'PETRÓPOLIS 0 1', 'RIO NOVO 1 1', 'SANTA AMÉLIA 0 2',
    '5ª AISP', 'FEITOSA 0 1', 'JACINTINHO 3 10', 'SÃO JORGE 2 3', 'SERRARIA 0 2',
    '6ª AISP', 'ANTARES 0 5', 'BENEDITO BENTES 10 23',
    '7ª AISP', 'CIDADE UNIVERSITÁRIA 0 4', 'SANTOS DUMONT 1 2',
    '8ª AISP', 'CLIMA BOM 0 6', 'SANTA LÚCIA 0 3', 'TABULEIRO DO MARTINS 3 13'],
}
/** Só para os testes: troca a internet, a leitura do PDF e os arquivos enviados por versões falsas. */
function _paraTeste({ fetch: f, pdf, enviados: e } = {}) { if (f) buscar = f; if (pdf) lerPdf = pdf; if (e) enviados = e }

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

/** Mês do boletim pelo texto do próprio PDF (arquivo enviado com outro nome): "BOLETIM MENSAL CVLI ABRIL 2026". */
function mesDoTexto(linhas) {
  for (const l of linhas.slice(0, 40)) {
    const n = sem(l)
    if (!/cvli/.test(n) || /anual/.test(n)) continue
    const m = mesDoNome(/mensal/.test(n) ? n : `mensal ${n}`)
    if (m) return m
  }
  return null
}

/** Boletins enviados pela página (PDF lido aqui, para saber o mês). Arquivo que não é boletim mensal de CVLI fica de fora. */
async function acharEnviados() {
  const out = []
  for (const a of await enviados()) {
    try {
      const linhas = await lerPdf(await a.baixar())
      const m = mesDoNome(a.nome.replace(/^\d+-/, '').replace(/[_-]+/g, ' ')) || mesDoTexto(linhas)
      if (m && !out.some((x) => x.ano === m.ano && x.mes === m.mes)) out.push({ ...m, nome: a.nome.replace(/^\d+-/, ''), url: `enviado:${a.caminho}`, enviado: true, linhas })
    } catch { /* arquivo estragado: ignora */ }
  }
  return out
}

/** Boletins mensais no catálogo de dados abertos de Alagoas, do mais novo para o mais velho. */
async function acharBoletins() {
  const r = await buscar(`${CATALOGO}?${new URLSearchParams({ q: 'boletim mensal cvli', rows: '100', sort: 'metadata_modified desc' })}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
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
  return achados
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
 * Lê as tabelas das linhas do boletim. Devolve { cidades: [{nome, a, b}], bairros: [{cidade, nome, aisp, a, b}] } com os
 * dois números na ordem em que vieram (a ordem certa é decidida em ordemColunas).
 * O que o boletim traz (conferido no de abril de 2026, e pela outra conversa que leu o mesmo PDF):
 *  - a cidade de cada bloco de bairros vem no título "Bairros de Maceió" ou na frase "Maceió detém cerca de 38,4%...";
 *    Maceió e Arapiraca têm bairros; cada tabela de bairros vem por AISP ("1ª AISP");
 *  - às vezes duas tabelas ficam lado a lado e o PDF junta numa linha só ("CRUZ DAS ALMAS 0 2 JACINTINHO 3 10");
 *  - a tabela das cidades ("CIDADE ABRIL JAN-ABR AISP") tem a AISP no fim da linha ("09ª", "01ª a 08ª").
 */
function lerTabelas(linhas) {
  const cidades = [], bairros = []
  let tabela = null, cidade = null, aisp = null
  for (const bruta of linhas) {
    const l = String(bruta).replace(/\s+/g, ' ').trim()
    const n = sem(l)
    let m
    if ((m = n.match(/^bairros de ([a-z ]+)$/))) { cidade = chave(m[1]); aisp = null; tabela = 'bairro'; continue }
    if ((m = n.match(/^([a-z ]+?) detem cerca de/))) { cidade = chave(m[1]); aisp = null; continue }
    if (/cvli por risp/.test(n) || /^\d{1,2}\s*[aª°º]?\s*risp\b/.test(n)) { tabela = 'cidade'; continue }
    if ((m = n.match(/^(\d{1,2})\s*[aª°º]?\s*aisp\b/)) && !/\d+\s+\d+/.test(n)) { aisp = `${Number(m[1])}ª`; if (cidade) tabela = 'bairro'; continue }
    // cabeçalho é linha sem par de números no fim ("CIDADE UNIVERSITÁRIA 3 9" é bairro de Maceió, não o título da
    // tabela das cidades; "CIDADE ABRIL/2026 JAN-ABR/2026" é título)
    const dado = /\s\d{1,5}\s+\d{1,5}(\s|$)/.test(n)
    if (/^bairro\b/.test(n) && !dado) { tabela = 'bairro'; continue }
    if (/^(cidade|municipio)\b/.test(n) && !dado) { tabela = 'cidade'; continue }
    // outra tabela (aspectos gerais, homicídios por local, vítimas, tipos...): para de ler
    if (/^(dos |aspectos|mortes em|homicid|feminic|latroc|lesao|obito|vitima|agente|tipo|cvli com|cvli por tipo|cvli por dia|instrumento|ambiente|sexo|faixa|raca)/.test(n)) { tabela = null; continue }
    if (!tabela) continue
    const sl = tabela === 'cidade' ? l.replace(/\s+\d{1,2}\s*ª(\s*a\s*\d{1,2}\s*ª)?$/u, '') : l
    const pares = [...sl.matchAll(/(\p{L}[\p{L} .'\-/()]*?)\s+(\d{1,4})\s+(\d{1,5})(?=\s|$)/gu)]
    if (!pares.length || pares.map((x) => x[0]).join(' ') !== sl) continue
    for (const p of pares) {
      if (/^total\b/.test(sem(p[1]))) continue
      if (tabela === 'cidade') cidades.push({ nome: p[1].trim(), a: Number(p[2]), b: Number(p[3]) })
      else bairros.push({ cidade: cidade || 'maceio', nome: p[1].trim(), aisp: aisp || null, a: Number(p[2]), b: Number(p[3]) })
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

/** Lê o boletim inteiro e confere as somas de cada cidade com bairros. */
function lerBoletim(linhas, ref) {
  const { cidades, bairros } = lerTabelas(linhas)
  const deMaceio = bairros.filter((x) => x.cidade === 'maceio').length
  if (deMaceio < 20) throw new Error(`O boletim de CVLI de ${NOMES_MES[ref.mes - 1]} de ${ref.ano} veio sem a tabela de bairros de Maceió (achei ${deMaceio} bairros). O último dado bom continua.`)
  const ordem = ordemColunas([...bairros, ...cidades], ref.mes)
  const cs = []
  for (const x of cidades) { const k = chave(x.nome); if (!cs.some((c) => c.chave === k)) cs.push({ nome: titulo(x.nome), chave: k, ...separar(x, ordem) }) }
  const porCidade = {}
  for (const x of bairros) {
    const c = (porCidade[x.cidade] ||= { chave: x.cidade, bairros: [] })
    const k = chave(x.nome)
    if (!c.bairros.some((b) => b.chave === k)) c.bairros.push({ nome: titulo(x.nome), chave: k, aisp: x.aisp, ...separar(x, ordem) })
  }
  for (const c of Object.values(porCidade)) {
    const tot = cs.find((x) => x.chave === c.chave)
    const soma = c.bairros.reduce((t, x) => ({ mes: t.mes + x.mes, ano: t.ano + x.ano }), { mes: 0, ano: 0 })
    c.nome = tot ? tot.nome : titulo(c.chave.replace(/-/g, ' '))
    // trava: os bairros não podem passar do total da cidade, nem ficar muito abaixo (bairro "não informado" é pouco)
    if (tot && (soma.ano > tot.ano || soma.ano < tot.ano * 0.85)) {
      throw new Error(`No boletim de CVLI, a soma dos bairros de ${c.nome} (${soma.ano}) não bate com o total da cidade (${tot.ano}). O último dado bom continua.`)
    }
    c.total = tot ? { mes: tot.mes, ano: tot.ano } : soma
  }
  return { cidades: cs, porCidade, ordem }
}

/** Junta o mês novo na série de cada bairro (chave "cidade__bairro"), guardando até 24 meses. */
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
const nomeCidade = (lugar) => chave(sem(lugar.nome).replace(/^prefeitura (municipal )?de /, ''))

async function baixar(ref) {
  if (ref.linhas) return lerBoletim(ref.linhas, ref)
  const r = await buscar(ref.url, { signal: AbortSignal.timeout(120000) })
  if (!r.ok) throw new Error(`O boletim de CVLI de ${NOMES_MES[ref.mes - 1]} de ${ref.ano} não baixou (o site respondeu ${r.status})`)
  return lerBoletim(await lerPdf(Buffer.from(await r.arrayBuffer())), ref)
}

/**
 * Coleta do cliente. lugar = { tipo, codigo, nome, uf }. Só Alagoas tem esse boletim. Maceió e Arapiraca têm bairros;
 * as outras cidades só o total delas; o Governo vê todas as cidades e os bairros das duas. Cada número vem com o do mesmo
 * mês do ano anterior (boletim do ano passado), quando o catálogo tiver.
 */
async function coletarCvliBairros(lugar, { antigo } = {}) {
  if (lugar.uf !== 'AL') return { valor: null, aviso: 'O boletim de mortes violentas por bairro é da Segurança Pública de Alagoas; não há um igual para este estado.', fonte: 'SSP-AL' }
  // site de Alagoas + boletins enviados pela página; o mesmo mês enviado vale mais (não depende do site)
  let site = [], erroSite = null
  try { site = await acharBoletins() } catch (x) { erroSite = x }
  const env = await acharEnviados().catch(() => [])
  const lista = [...env, ...site.filter((x) => !env.some((e) => e.ano === x.ano && e.mes === x.mes))].sort((a, b) => b.ano - a.ano || b.mes - a.mes)
  // nada igual ou mais novo que o último boletim já lido: usa ele, sem voltar para trás do que a página já mostra
  const maisNovo = lista[0] && lista[0].ano * 100 + lista[0].mes
  const jaTem = Number(String((antigo && antigo.mes_ref) || '0').replace('-', ''))
  if ((maisNovo || 0) < ULTIMO_LIDO.ano * 100 + ULTIMO_LIDO.mes && jaTem <= ULTIMO_LIDO.ano * 100 + ULTIMO_LIDO.mes) lista.unshift(ULTIMO_LIDO)
  if (!lista.length) throw erroSite || new Error('Não achei nenhum boletim mensal de CVLI no catálogo de dados de Alagoas')
  let ref = lista[0]
  let chaveMes = `${ref.ano}-${String(ref.mes).padStart(2, '0')}`
  // mesmo boletim da última coleta: não baixa de novo
  if (antigo && antigo.mes_ref === chaveMes && antigo.boletim && antigo.boletim.url === ref.url && Array.isArray(antigo.bairros_cidades)) {
    const { coletado_em, tentativa_em, erro, falhas_seguidas, falhou_desde, ...resto } = antigo
    return resto
  }
  let b
  try { b = await baixar(ref) } catch (x) {
    // o boletim está no catálogo mas o PDF não baixou: fica o último lido, se a página ainda não mostra um mais novo.
    // PDF que baixou e veio com a tabela errada continua sendo erro (não esconde boletim que mudou de formato)
    if (!/não baixou|não respondeu/.test(x.message) || jaTem > ULTIMO_LIDO.ano * 100 + ULTIMO_LIDO.mes) throw x
    erroSite = erroSite || x
    ref = ULTIMO_LIDO; chaveMes = `${ref.ano}-${String(ref.mes).padStart(2, '0')}`
    b = await baixar(ref)
  }
  const refVelho = lista.find((x) => x.ano === ref.ano - 1 && x.mes === ref.mes)
  const velho = refVelho ? await baixar(refVelho).catch(() => null) : null
  const estado = lugar.tipo === 'estado'
  const minha = nomeCidade(lugar)
  const comAnterior = (x, anterior) => ({ ...x, mes_ano_passado: anterior ? anterior.mes : null, ano_ano_passado: anterior ? anterior.ano : null })
  // bairros: as duas cidades (Governo) ou só a do cliente
  const alvo = Object.values(b.porCidade).filter((c) => estado || c.chave === minha)
  const todos = alvo.flatMap((c) => c.bairros.map((x) => ({ ...x, chave: `${c.chave}__${x.chave}` })))
  const serie = juntarSerie(antigo && antigo.serie_bairros, chaveMes, todos)
  const bairrosCidades = alvo.map((c) => {
    const vc = velho && velho.porCidade[c.chave]
    const bairros = c.bairros.map((x) => {
      const media = mediaAntes(serie, chaveMes, `${c.chave}__${x.chave}`)
      return { ...comAnterior(x, vc && vc.bairros.find((y) => y.chave === x.chave)), ...(media != null ? { media: Math.round(media * 10) / 10 } : {}) }
    }).sort((x, y) => y.ano - x.ano || y.mes - x.mes || x.nome.localeCompare(y.nome))
    const porAisp = {}
    for (const x of bairros) if (x.aisp) { const a = (porAisp[x.aisp] ||= { aisp: x.aisp, mes: 0, ano: 0, bairros: 0 }); a.mes += x.mes; a.ano += x.ano; a.bairros++ }
    return { chave: c.chave, nome: c.nome, total: comAnterior(c.total, vc && vc.total), bairros, aisps: Object.values(porAisp).sort((x, y) => x.aisp.localeCompare(y.aisp, 'pt', { numeric: true })) }
  }).sort((x, y) => (x.chave === 'maceio' ? -1 : y.chave === 'maceio' ? 1 : 0))
  const cidades = b.cidades.map((c) => comAnterior(c, velho && velho.cidades.find((y) => y.chave === c.chave))).sort((x, y) => y.ano - x.ano || y.mes - x.mes)
  const out = {
    fonte: 'Secretaria de Segurança Pública de Alagoas (boletim mensal de CVLI)', link: LINK,
    boletim: { nome: ref.nome, url: ref.url, ...(ref.enviado ? { enviado: true } : {}), ...(ref.lido ? { lido: true } : {}) }, mes_ref: chaveMes,
    ...(erroSite ? { site_fora: String(erroSite.message || erroSite).slice(0, 200) } : {}),
    mes_rotulo: `${NOMES_MES[ref.mes - 1]} de ${ref.ano}`, periodo_rotulo: ref.mes === 1 ? `janeiro de ${ref.ano}` : `janeiro a ${NOMES_MES[ref.mes - 1]} de ${ref.ano}`,
    comparado_com: velho ? `${NOMES_MES[ref.mes - 1]} de ${ref.ano - 1}` : null,
    bairros_cidades: bairrosCidades, serie_bairros: serie,
  }
  if (estado) {
    const soma = (l) => l.reduce((t, x) => ({ mes: t.mes + x.mes, ano: t.ano + x.ano }), { mes: 0, ano: 0 })
    out.cidades = cidades
    out.estado = { ...soma(cidades), ...(velho ? { mes_ano_passado: soma(velho.cidades).mes, ano_ano_passado: soma(velho.cidades).ano } : {}) }
    // o boletim já lido só traz aqui Maceió: o total do estado é o que ele informa, não a soma das cidades
    if (ref.lido) { Object.assign(out.estado, ref.estado); delete out.cidades }
    out.valor = out.estado.mes; out.unidade = 'mortes no mês'
  } else {
    const c = cidades.find((x) => x.chave === minha)
    if (!c) throw new Error(`${lugar.nome} não aparece no boletim de CVLI de ${out.mes_rotulo}.`)
    Object.assign(out, { valor: c.mes, unidade: 'mortes no mês', cidade: c })
    if (!bairrosCidades.length) out.aviso = 'O boletim da SSP só separa por bairro Maceió e Arapiraca; aqui aparece o total da cidade.'
  }
  if (ref.lido && !out.aviso) out.aviso = ref.aviso
  return JSON.parse(JSON.stringify(out))
}

module.exports = { ULTIMO_LIDO, coletarCvliBairros, comCadeia, mesDoTexto, PASTA_ENVIADOS, mesDoNome, lerTabelas, ordemColunas, lerBoletim, juntarSerie, mediaAntes, LINK, _paraTeste }
