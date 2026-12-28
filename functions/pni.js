/*
 * Robô do PNI (B1-10, Saúde): vacinação de rotina.
 *
 * Fonte: "Doses aplicadas pelo Programa Nacional de Imunizações (PNI) - {ano}" no Portal de Dados Abertos do SUS.
 * O robô não guarda endereço fixo de arquivo: pergunta ao próprio portal (API CKAN, package_show) quais arquivos
 * do ano existem (um por mês, CSV zipado, Brasil inteiro, uma linha por dose) e baixa um por um.
 * Os arquivos são enormes, então:
 *  - lê o zip em fluxo (sem carregar na memória) e só fica com as linhas da cidade (ou do estado);
 *  - guarda o resumo de cada mês em .../indicadores/pni_meses/{AAAA-MM} e não baixa de novo um mês já fechado;
 *  - por rodada processa no máximo MAX_MESES meses (o mês corrente sempre é refeito, porque o arquivo cresce).
 * O arquivo vem com todas as vacinas misturadas: o robô separa por vacina e por dose (regra do dono).
 * Colunas achadas pelo cabeçalho (o Ministério muda nomes entre anos): município (do paciente, senão do
 * estabelecimento), vacina (descrição/sigla), dose e idade.
 *
 * Cobertura: doses da dose que conta (ex.: 3ª da Penta) em crianças da idade certa ÷ população-alvo.
 * População-alvo = crianças com menos de 1 ano (ou com 1 ano) no Censo 2022 do IBGE (SIDRA 9514),
 * proporcional aos meses já passados no ano. B1-16 (dono, 06/12): quando o SINASC já foi coletado, a população-alvo passa a ser
 * os NASCIDOS VIVOS, como o Ministério faz (menos de 1 ano = nascidos do último ano; 1 ano = do ano anterior). Censo só se faltar.
 */
const fs = require('fs')
const os = require('os')
const path = require('path')
const readline = require('readline')

const PORTAL = 'https://dadosabertos.saude.gov.br/api/3/action/package_show?id='
const BUSCA = 'https://dadosabertos.saude.gov.br/api/3/action/package_search?rows=20&q='
const VERSAO_LEITURA = 2 // sobe quando muda a forma de contar as doses: os meses guardados são lidos de novo
const MAX_MESES = Number(process.env.PNI_MAX_MESES || 3)
const MAX_VACINAS = 1500 // o PNI tem umas 100 a 300 vacinas; mais que isso é coluna trocada
const MAX_MEMORIA = Number(process.env.PNI_MAX_MEMORIA || 1.2e9) // o job da coleta tem 4 GiB; corta cedo para sobrar para as outras fontes

/** Vacinas do calendário infantil com a dose que conta para a cobertura e a meta do Ministério. */
const VACINAS = [
  { id: 'bcg', nome: 'BCG', busca: /\bbcg\b/, dose: /unica|^dose$|^1/, idade: 0, meta: 90 },
  { id: 'rotavirus', nome: 'Rotavírus', busca: /rota/, dose: /\b2/, idade: 0, meta: 90 },
  { id: 'pneumo10', nome: 'Pneumocócica 10', busca: /pneumo.*10|pncc?10|vpc10/, dose: /\b2/, idade: 0, meta: 95 },
  { id: 'meningo_c', nome: 'Meningocócica C', busca: /meningo.*\bc\b|menc/, dose: /\b2/, idade: 0, meta: 95 },
  { id: 'penta', nome: 'Penta', busca: /penta/, dose: /\b3/, idade: 0, meta: 95 },
  { id: 'polio', nome: 'Poliomielite (VIP)', busca: /\bvip\b|polio.*inativ/, dose: /\b3/, idade: 0, meta: 95 },
  { id: 'febre_amarela', nome: 'Febre amarela', busca: /febre amarela|\bv?fa\b/, dose: /^1|unica|inicial|^dose$/, idade: 0, meta: 95 },
  { id: 'triplice_viral', nome: 'Tríplice viral (1ª dose)', busca: /triplice viral|\bscr\b|sarampo/, dose: /\b1/, idade: 1, meta: 95 },
  { id: 'hepatite_a', nome: 'Hepatite A', busca: /hepatite a\b|\bhepa\b|\bha( ?inf| virossomal)?\b/, dose: /^1|unica|^dose$/, idade: 1, meta: 95 },
]

/* 16/12: no arquivo de 2026 a dose vem em CÓDIGO ("9", "8", "38"...) e a vacina em sigla ("VFA", "BCG"). Antes o "38"
 * (reforço) contava como 3ª dose da Penta, o "9" (dose única) da BCG não contava e a febre amarela (VFA) ficava sem número.
 * Tabela de doses do Ministério (SI-PNI / e-SUS): */
const DOSE_COD = { 1: '1ª dose', 2: '2ª dose', 3: '3ª dose', 4: '4ª dose', 5: '5ª dose', 6: 'reforço R1', 7: 'reforço R2', 8: 'dose', 9: 'dose única',
  10: 'revacinação', 36: 'dose inicial', 37: 'dose adicional', 38: 'reforço', 39: 'reforço R3', 40: 'reforço R4', 41: 'reforço R5', 42: 'reforço R6', 57: 'dose zero', 58: 'reforço zero' }
const doseTexto = (d) => { const t = String(d || '').trim(); return /^\d+$/.test(t) ? DOSE_COD[Number(t)] || 'outra dose' : t }
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const NOMES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

/** Arquivos do ano no portal: [{ mes: 1..12, url }]. */
let motivoLista = ''
/** Pergunta ao portal (CKAN) o pacote do ano; se o nome do pacote mudou, procura pelo título. Guarda o motivo da falha. */
async function pacote(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) }).catch((e) => ({ ok: false, status: e.cause?.code || e.name }))
  if (!r.ok) { motivoLista = `o portal respondeu ${r.status}`; return null }
  const j = await r.json().catch(() => null)
  if (!j || !j.result) { motivoLista = 'o portal não respondeu no formato de sempre'; return null }
  return j.result
}
async function arquivosDoAno(ano) {
  motivoLista = ''
  let p = await pacote(PORTAL + `doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-${ano}`)
  if (!p || !(p.resources || []).length) {
    // o Ministério já trocou o nome do pacote entre anos: procura "doses aplicadas" + ano no título
    const busca = await pacote(BUSCA + encodeURIComponent(`doses aplicadas imunizações ${ano}`))
    p = ((busca && busca.results) || []).find((x) => sem(x.title || '').includes('doses aplicadas') && String(x.title || x.name || '').includes(String(ano))) || p
  }
  if (!p) return arquivosPelaPagina(ano)
  const out = []
  for (const res of p.resources || []) {
    const t = sem(`${res.name || ''} ${res.url || ''}`)
    if (!/csv/.test(t) && !/csv/i.test(res.format || '')) continue
    // 20/12: um recurso "CSV" do mês apontava para um PDF (Maceió caiu 2 coletas); PDF nunca entra na lista
    if (ehPdf(res)) continue
    const m = NOMES.findIndex((n) => t.includes(n)) + 1 || MESES.findIndex((n) => new RegExp(`[_\\s-]${n}[_\\s-]`).test(t)) + 1
    if (m && res.url && !out.some((x) => x.mes === m)) out.push({ mes: m, url: res.url })
  }
  if (!out.length) motivoLista = `o pacote ${p.name || ''} não tem arquivo CSV por mês`
  return out.length ? out.sort((a, b) => a.mes - b.mes) : arquivosPelaPagina(ano)
}

/** Recurso que é PDF (formato, nome ou endereço terminando em .pdf), mesmo marcado como CSV no portal. */
const ehPdf = (res) => /pdf/i.test(res.format || '') || /\.pdf(\?|$)/i.test(String(res.url || '')) || /\.pdf\b/i.test(String(res.name || ''))

/** Mês do nome do arquivo ("Vacinação - Março 2026", "vacinacao_mar_2026.csv.zip"): 1..12, ou 0. */
const mesDoNome = (nome) => {
  const t = sem(nome)
  return NOMES.findIndex((n) => t.includes(n)) + 1 || MESES.findIndex((n) => new RegExp(`[_\\s-]${n}[_\\s-]`).test(t)) + 1
}

/** Recursos da página do conjunto: [{ mes, pagina }].
 * 11/12: na página nova os links do recurso são botões ("Explorar", ícone); o nome ("Vacinação - Março 2026") e o
 * formato ficam antes do botão, no mesmo item. Por isso lê o texto entre um recurso e o anterior. Prefere o CSV. */
function recursosDaPagina(html) {
  const h = String(html)
  const achados = [...h.matchAll(/<a\b([^>]*?)href="([^"]*\/dataset\/[^"]+\/resource\/([0-9a-f-]{36}))"([^>]*)>([\s\S]*?)<\/a>/gi)]
  const vistos = new Map()
  let fim = 0
  const mesDe = (t) => mesDoNome((t.match(/vacina[^|]{0,40}?(janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)/i) || [])[0] || t)
  for (const m of achados) {
    const id = m[3]
    const antes = h.slice(fim, m.index).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
    fim = m.index + m[0].length
    if (vistos.has(id)) continue
    // página antiga: o nome está no próprio link (title ou texto); página nova: antes do botão
    const proprio = `${(`${m[1]} ${m[4]}`.match(/title="([^"]*)"/) || [])[1] || ''} ${m[5].replace(/<[^>]+>/g, ' ')}`
    const mes = mesDe(proprio) || mesDe(antes)
    vistos.set(id, { mes, pagina: m[2], csv: /\bcsv\b/i.test(`${proprio} ${antes}`) })
  }
  const porMes = {}
  for (const r of vistos.values()) {
    if (!r.mes) continue
    const ja = porMes[r.mes]
    if (!ja || (!ja.csv && r.csv)) porMes[r.mes] = r
  }
  return Object.values(porMes).map(({ mes, pagina }) => ({ mes, pagina })).sort((a, b) => a.mes - b.mes)
}
/** Endereço do arquivo na página de um recurso (o botão de baixar leva ao .zip ou .csv). */
const arquivoDaPagina = (html) => (String(html).match(/href="(https?:\/\/[^"]+\.(?:zip|csv)(?:\?[^"]*)?)"/i) ||
  [...String(html).matchAll(/href="(https?:\/\/[^"]*(?:amazonaws\.com|\/download\/)[^"]*)"/gi)].find((m) => !ehPdf({ url: m[1] })) || [])[1] || null

/** 11/12: de São Paulo a API do portal respondeu 404; a página do conjunto continua no ar. Lê os recursos por ela. */
async function arquivosPelaPagina(ano) {
  const site = 'https://dadosabertos.saude.gov.br'
  const ler = async (u) => {
    const r = await fetch(u.startsWith('http') ? u : site + u, { signal: AbortSignal.timeout(60000) }).catch(() => null)
    return r && r.ok ? r.text() : null
  }
  const html = await ler(`/dataset/doses-aplicadas-pelo-programa-de-nacional-de-imunizacoes-pni-${ano}`)
  if (!html) { motivoLista += '; a página do conjunto também não abriu'; return null }
  const out = []
  const recursos = recursosDaPagina(html)
  for (const r of recursos) {
    const pag = await ler(r.pagina)
    const url = arquivoDaPagina(pag)
    if (url) out.push({ mes: r.mes, url })
    else if (pag && !out.length) {
      const i = pag.search(/baixar|download|\.zip|\.csv/i)
      console.log(`PNI recurso ${ano}-${r.mes}: sem link do arquivo; trecho: ${pag.slice(Math.max(0, i - 300), i + 300).replace(/\s+/g, ' ')}`)
    }
  }
  if (!recursos.length) console.log(`PNI página ${ano}: nenhum recurso com mês no nome`)
  if (!out.length) {
    // pista para o próximo conserto: o que a página trouxe (é dado público; vai só para o registro da coleta)
    const h = String(html)
    const i = h.search(/resource/i)
    console.log(`PNI página ${ano}: ${h.length} caracteres, título "${(h.match(/<title>([^<]*)/i) || [])[1] || ''}", ${(h.match(/\/resource\//g) || []).length} links de recurso, trecho: ${h.slice(Math.max(0, i - 200), i + 300).replace(/\s+/g, ' ')}`)
    motivoLista += '; a página do conjunto não mostrou arquivos por mês'
  }
  return out
}

// um arquivo baixado serve para todos os clientes da rodada (cidade e estado leem o mesmo arquivo); apaga no fim
const baixados = new Map()
process.once('exit', () => { for (const p of baixados.values()) { try { fs.unlinkSync(p) } catch { /* já foi */ } } })
async function baixarParaDisco(url) {
  if (!baixados.has(url)) baixados.set(url, baixarDeVerdade(url).catch((e) => { baixados.delete(url); throw e }))
  return baixados.get(url)
}
async function baixarDeVerdade(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(40 * 60000) })
  if (!r.ok) throw new Error(`arquivo do PNI respondeu ${r.status}`)
  const arq = path.join(os.tmpdir(), `pni-${Date.now()}${/\.zip/i.test(url) ? '.zip' : '.csv'}`)
  const { Readable } = require('stream')
  const { pipeline } = require('stream/promises')
  await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(arq))
  return arq
}

/** Fluxo de texto do CSV (de dentro do zip, se for zip). */
/* 11/12: no Google (Cloud Run) a pasta temporária fica na memória: baixar o arquivo do mês para o disco estourou os
 * 2 GiB e derrubou a coleta inteira. Lá o arquivo é lido direto da rede, em fluxo, sem guardar nada. */
const LER_DA_REDE = Boolean(process.env.CLOUD_RUN_JOB || process.env.PNI_FLUXO === '1')
async function fluxoDaRede(url) {
  const zlib = require('zlib')
  const { Readable, PassThrough } = require('stream')
  const r = await fetch(url, { signal: AbortSignal.timeout(40 * 60000) })
  if (!r.ok) throw new Error(`arquivo do PNI respondeu ${r.status}`)
  const corpo = Readable.fromWeb(r.body)
  const saida = new PassThrough()
  let cab = Buffer.alloc(0), pronto = false, destino = null
  corpo.on('data', (p) => {
    if (pronto) return
    cab = Buffer.concat([cab, p])
    if (cab.length < 30) return
    if (cab.readUInt32LE(0) !== 0x04034b50) { pronto = true; destino = saida; saida.write(cab); corpo.pipe(saida); return } // CSV puro
    const ini = 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28)
    if (cab.length < ini) return
    const metodo = cab.readUInt16LE(8)
    console.log(`PNI zip: primeiro arquivo ${cab.subarray(30, 30 + cab.readUInt16LE(26)).toString('latin1')}, método ${metodo}`)
    if (metodo !== 8 && metodo !== 0) { corpo.destroy(); saida.destroy(new Error('zip do PNI com compressão diferente da esperada')); return }
    pronto = true
    destino = metodo === 8 ? zlib.createInflateRaw() : new PassThrough()
    destino.on('error', (e) => saida.destroy(e))
    destino.pipe(saida)
    destino.write(cab.subarray(ini))
    corpo.pipe(destino)
  })
  corpo.on('error', (e) => saida.destroy(e))
  saida.on('close', () => { if (!corpo.destroyed) corpo.destroy() }) // leitura cortada: para o download também
  corpo.on('end', () => { if (!pronto) saida.end() })
  return saida
}

async function fluxoCsv(arq) {
  if (arq && typeof arq === 'object' && arq.url) return fluxoDaRede(arq.url)
  if (!arq.endsWith('.zip')) return fs.createReadStream(arq)
  const yauzl = require('yauzl')
  const zip = await new Promise((ok, erro) => yauzl.open(arq, { lazyEntries: true }, (e, z) => (e ? erro(e) : ok(z))))
  return new Promise((ok, erro) => {
    zip.on('entry', (en) => {
      if (!/\.csv$/i.test(en.fileName)) return zip.readEntry()
      zip.openReadStream(en, (e, s) => (e ? erro(e) : ok(s)))
    })
    zip.on('end', () => erro(new Error('zip do PNI sem CSV')))
    zip.readEntry()
  })
}

function campos(linha, sep) {
  const out = []
  let cur = '', aspas = false
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]
    if (ch === '"') { if (aspas && linha[i + 1] === '"') { cur += '"'; i++ } else aspas = !aspas }
    else if (ch === sep && !aspas) { out.push(cur.trim()); cur = '' }
    else cur += ch
  }
  out.push(cur.trim())
  return out
}
const coluna = (cab, ...padroes) => { for (const p of padroes) { const i = cab.findIndex((c) => p.test(c)); if (i >= 0) return i } return -1 }

/** Lê um mês e devolve { vacinas: {nome: {total, doses: {dose: n}}}, alvo: {id: n}, linhas } da cidade/estado. */
async function resumirMes(arq, lugar) {
  const bruto = await fluxoCsv(arq)
  // o Ministério já publicou em latin1 e em UTF-8: decide pelo primeiro pedaço do arquivo
  const { isUtf8 } = require('buffer')
  const { PassThrough } = require('stream')
  const entrada = new PassThrough()
  let cod = null
  bruto.on('data', (c) => { if (!cod) { cod = isUtf8(c.subarray(0, Math.max(0, c.length - 4))) ? 'utf8' : 'latin1'; entrada.setEncoding(cod) } if (!entrada.write(c)) { bruto.pause(); entrada.once('drain', () => bruto.resume()) } })
  bruto.on('end', () => entrada.end())
  bruto.on('error', (e) => entrada.destroy(e))
  const rl = readline.createInterface({ input: entrada, crlfDelay: Infinity })
  let cab = null, sep = ';', iMun, iMunEst, iVac, iSig, iDose, iIdade, iUf
  const cod6 = String(lugar.codigo).slice(0, 6)
  const estado = lugar.tipo === 'estado', temUf = new RegExp(`(?:^|[;,"\\s])${lugar.uf}(?:$|[;,"\\s])`)
  const vacinas = {}, alvo = {}
  // 28/12 (dono: todo dado da capital tem que existir para os outros municípios): na leitura do estado, a mesma passada
  // também separa por município de quem se vacinou. Assim o arquivo gigante é baixado uma vez só para todas as cidades.
  const cidades = {}
  let linhas = 0, nVacinas = 0
  // 11/12: no arquivo novo (2026) o cabeçalho veio quebrado em mais de uma linha ("...;co_etnia" + "_indigena_paciente;...").
  // Junta as primeiras linhas até aparecer a coluna da vacina.
  let cabTxt = '', cabPartes = []
  // 19/12: mesmo com a trava por linha, a coleta morreu (137) 2 minutos depois de abrir o PNI do estado de jan/2026: a memória
  // cresce fora do laço (download mais rápido que a leitura). Vigia de relógio: a cada segundo confere a memória do processo e
  // corta só este arquivo; a cada 15 s escreve no registro quanto já leu, para achar a causa.
  let lidas = 0, falhaMem = null, tique = 0
  const vigia = setInterval(() => {
    const rss = process.memoryUsage().rss
    if (rss > MAX_MEMORIA && !falhaMem) {
      falhaMem = new Error(`leitura do PNI passou de ${Math.round(MAX_MEMORIA / 1e9 * 10) / 10} GB de memória (${lidas} linhas lidas); parou para não derrubar a coleta`)
      rl.close(); entrada.destroy(); bruto.destroy()
    }
    if (++tique % 15 === 0) console.log(`PNI ${lugar.uf || lugar.codigo}: ${Math.round(rss / 1e6)} MB, ${lidas} linhas lidas, ${linhas} do lugar`)
  }, 1000)
  try {
  for await (const bruta of rl) {
    lidas++
    if (falhaMem) throw falhaMem
    if (!cab) {
      cabTxt += bruta; cabPartes.push(bruta)
      if (/^\s*%PDF/.test(cabTxt)) throw new Error('o arquivo do PNI deste mês é um PDF, não a planilha (o Ministério trocou o arquivo)')
      if (!/vacina/i.test(cabTxt) && cabPartes.length < 4) continue
      sep = (cabTxt.match(/;/g) || []).length >= (cabTxt.match(/,/g) || []).length ? ';' : ','
      cab = campos(cabTxt, sep).map(sem)
      iMun = coluna(cab, /^co_municipio_paciente$/, /municipio.*paciente/, /^co_ibge_paciente/)
      iMunEst = coluna(cab, /^co_municipio_estabelecimento$/, /municipio.*estabelecimento/)
      iUf = coluna(cab, /^sg_uf_paciente$/, /uf.*paciente/, /^sg_uf_estabelecimento$/)
      iVac = coluna(cab, /^ds_vacina$/, /^no_vacina$/, /descricao.*vacina/, /vacina_nome/, /^(ds|no)_imunobiologico$/, /imunobiologico.*(ds|desc|nome)/, /^(ds|no)_imuno/)
      iSig = coluna(cab, /^sg_vacina$/, /sigla.*vacina/, /^sg_imunobiologico$/, /^sg_imuno/)
      iDose = coluna(cab, /^ds_dose_vacina$/, /dose.*vacina.*(ds|descricao|nome)/, /^ds_dose/, /dose/)
      iIdade = coluna(cab, /^nu_idade_paciente$/, /idade/)
      if (iVac < 0 && iSig < 0) for (let k = 0; k < cabTxt.length && k < 4000; k += 250) console.log('PNI cabeçalho ' + k + ': ' + cabTxt.slice(k, k + 250))
      if (iVac < 0 && iSig < 0) throw new Error(`arquivo do PNI sem coluna de vacina (${cab.length} colunas; a lista inteira vai no registro da coleta)`)
      if (iMun < 0 && iMunEst < 0) throw new Error('arquivo do PNI sem coluna de município')
      continue
    }
    // filtro rápido antes de dividir a linha
    if (!estado && !bruta.includes(cod6)) continue
    // 28/12: no estado também (antes abria os 28 milhões de linhas do mês, coluna por coluna; a leitura levava 3 vezes mais que a da cidade)
    if (estado && iUf >= 0 && !temUf.test(bruta)) continue
    const v = campos(bruta, sep)
    const mun = (iMun >= 0 ? v[iMun] : '') || (iMunEst >= 0 ? v[iMunEst] : '')
    if (estado) { if (!(iUf >= 0 ? v[iUf] === lugar.uf : String(mun).startsWith(String(lugar.codigo)))) continue }
    else if (!String(mun).startsWith(cod6)) continue
    linhas++
    const nome = String((iVac >= 0 ? v[iVac] : '') || (iSig >= 0 ? v[iSig] : '') || 'Sem nome').slice(0, 120)
    const dose = doseTexto((iDose >= 0 ? v[iDose] : '') || 'Dose').slice(0, 80)
    // 19/12: a coleta inteira morreu sem memória lendo o PNI do estado (jan/2026). Coluna trocada faz cada linha virar uma
    // "vacina" nova e a memória cresce sem fim. Trava: vacina/dose demais ou memória alta = erro claro só desta fonte.
    if (!vacinas[nome] && ++nVacinas > MAX_VACINAS) throw new Error(`arquivo do PNI com mais de ${MAX_VACINAS} vacinas diferentes: colunas trocadas (vacina = "${nome.slice(0, 40)}")`)
    if ((linhas & 0xffff) === 0 && process.memoryUsage().rss > MAX_MEMORIA) throw new Error(`leitura do PNI passou de ${Math.round(MAX_MEMORIA / 1e9 * 10) / 10} GB de memória; parou para não derrubar a coleta`)
    const x = (vacinas[nome] ||= { total: 0, doses: {} })
    if (!(dose in x.doses) && Object.keys(x.doses).length >= 60) throw new Error(`arquivo do PNI com doses demais na vacina "${nome.slice(0, 40)}": colunas trocadas`)
    x.total++
    x.doses[dose] = (x.doses[dose] || 0) + 1
    let cid = null
    if (estado && /^\d{6}/.test(mun) && mun.startsWith(String(lugar.codigo))) {
      cid = (cidades[mun.slice(0, 6)] ||= { vacinas: {}, alvo: {}, linhas: 0 })
      cid.linhas++
      const y = (cid.vacinas[nome] ||= { total: 0, doses: {} })
      y.total++
      y.doses[dose] = (y.doses[dose] || 0) + 1
    }
    // dose que conta para a cobertura, na idade certa
    const nv = sem(`${nome} ${iSig >= 0 ? v[iSig] : ''}`), nd = sem(dose)
    const idade = iIdade >= 0 ? Number(v[iIdade]) : null
    for (const k of VACINAS) {
      if (!k.busca.test(nv) || !k.dose.test(nd)) continue
      if (idade != null && Number.isFinite(idade) && idade !== k.idade) continue
      alvo[k.id] = (alvo[k.id] || 0) + 1
      if (cid) cid.alvo[k.id] = (cid.alvo[k.id] || 0) + 1
    }
  }
  } finally { clearInterval(vigia); if (!bruto.destroyed) bruto.destroy() } // parou no meio: para de baixar
  if (falhaMem) throw falhaMem
  return { vacinas, alvo, linhas, ...(estado ? { cidades } : {}) }
}

/** Posição do último ano completo na série do SINASC: o ano mais novo costuma vir pela metade (o Ministério fecha o ano
 *  com 1 a 2 anos de atraso). Completo = pelo menos 85% da média dos anos anteriores. */
function anoCompletoSinasc(sn) {
  for (let i = sn.length - 1; i >= 0; i--) {
    const antes = sn.slice(Math.max(0, i - 3), i).map((x) => x.nascidos)
    if (!antes.length) return i
    const media = antes.reduce((t, x) => t + x, 0) / antes.length
    if (sn[i].nascidos >= media * 0.85) return i
  }
  return sn.length - 1
}

/** Crianças com menos de 1 ano e com 1 ano (Censo 2022, SIDRA 9514). */
async function populacaoAlvo(lugar) {
  const nivel = lugar.tipo === 'estado' ? 'n3' : 'n6'
  const url = `https://apisidra.ibge.gov.br/values/t/9514/${nivel}/${lugar.codigo}/v/93/p/2022/c2/6794/c287/6557,6558/c286/113635`
  const r = await fetch(url, { signal: AbortSignal.timeout(30000) }).catch(() => null)
  const j = r && r.ok ? await r.json().catch(() => null) : null
  const out = {}
  for (const l of (Array.isArray(j) ? j.slice(1) : [])) {
    const n = Number(l.V)
    if (!Number.isFinite(n)) continue
    // conferido em 06/12/2026: Maceió tem 12.071 crianças com menos de 1 ano (6557) e 11.708 com 1 ano (6558)
    if (l.D5C === '6557') out[0] = n
    else if (l.D5C === '6558') out[1] = n
  }
  return out
}

/**
 * 19/12: no Google cada mês é lido num processo filho (pni-mes.js) com memória própria. Passou de MAX_MEMORIA, travou
 * mais de 20 minutos ou morreu: só o filho morre e a mensagem diz "de memória" (o mês fica de fora 7 dias).
 */
function lerMesSeparado(arq, lugar, { limite = MAX_MEMORIA, prazoMs = 20 * 60e3 } = {}) {
  const { fork } = require('child_process')
  const mb = Math.max(256, Math.round(limite / 1e6))
  return new Promise((ok, falha) => {
    const filho = fork(path.join(__dirname, 'pni-mes.js'), [], { execArgv: [`--max-old-space-size=${mb}`], env: { ...process.env, PNI_MAX_MEMORIA: String(limite) }, stdio: ['ignore', 'inherit', 'inherit', 'ipc'] })
    let fim = false
    const acabar = (f) => { if (fim) return; fim = true; clearInterval(vigia); clearTimeout(prazo); if (filho.exitCode === null) filho.kill('SIGKILL'); f() }
    const memDoFilho = () => { try { return Number((fs.readFileSync(`/proc/${filho.pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/) || [])[1] || 0) * 1024 } catch { return 0 } }
    const vigia = setInterval(() => { const m = memDoFilho(); if (m > limite) acabar(() => falha(new Error(`leitura do PNI passou de ${Math.round(limite / 1e8) / 10} GB de memória (processo separado); parou para não derrubar a coleta`))) }, 1000)
    const prazo = setTimeout(() => acabar(() => falha(new Error('leitura do PNI travou 20 minutos sem memória livre; parou para não derrubar a coleta'))), prazoMs)
    filho.on('message', (m) => acabar(() => (m && m.ok ? ok(m.ok) : falha(new Error((m && m.erro) || 'leitura do PNI sem resposta')))))
    filho.on('exit', (cod, sinal) => acabar(() => falha(new Error(`leitura do PNI caiu sem memória (processo separado, ${sinal || cod}); parou para não derrubar a coleta`))))
    filho.on('error', (e) => acabar(() => falha(e)))
    filho.send({ arq, lugar })
  })
}

/**
 * coletar(lugar, { antigo, gravarMes, mesesFeitos }): o motor passa os meses já resumidos para não baixar de novo.
 */
async function coletarPni(lugar, { mesesFeitos = {}, gravarMes, gravarCidades, nascidos } = {}) {
  const hoje = new Date()
  const ano = hoje.getFullYear()
  let lista = await arquivosDoAno(ano)
  let anoUsado = ano
  if (!lista || !lista.length) { lista = await arquivosDoAno(ano - 1); anoUsado = ano - 1 }
  if (!lista || !lista.length) throw new Error(`O portal do Ministério não listou os arquivos de vacinação do ano (${motivoLista || 'lista vazia'}).`)
  const meses = { ...mesesFeitos }
  const ultimoMes = lista[lista.length - 1].mes
  let feitos = 0
  for (const a of lista) {
    const chave = `${anoUsado}-${String(a.mes).padStart(2, '0')}`
    // 16/12: mês lido antes da tabela de códigos de dose (versão 1) é lido de novo
    const fechado = meses[chave] && meses[chave].versao === VERSAO_LEITURA && a.mes !== ultimoMes
    if (fechado) continue
    // 19/12: mês que estourou a memória fica de fora por 7 dias (os outros meses seguem); a coleta não cai por causa dele
    if (meses[chave] && meses[chave].pulado_em && Date.now() - meses[chave].pulado_em < 7 * 86400e3) continue
    if (feitos >= MAX_MESES) break
    const arq = LER_DA_REDE ? { url: a.url } : await baixarParaDisco(a.url)
    let r
    try { r = LER_DA_REDE ? await lerMesSeparado(arq, lugar) : await resumirMes(arq, lugar) } catch (x) {
      // 20/12: mês que veio em PDF também fica de fora (1 dia, o Ministério pode corrigir); os outros meses seguem
      const pdf = /é um PDF/.test(String(x.message))
      if (!/de memória/.test(String(x.message)) && !pdf) throw x
      console.log(`PNI ${chave} (${lugar.uf || lugar.codigo}) pulado por ${pdf ? '1 dia' : '7 dias'}: ${x.message}`)
      meses[chave] = { pulado_em: Date.now() - (pdf ? 6 * 86400e3 : 0), erro: String(x.message).slice(0, 200), url: a.url }
      if (gravarMes) await gravarMes(chave, meses[chave])
      continue
    }
    meses[chave] = await guardarMes(chave, r, a.url, { gravarMes, gravarCidades })
    feitos++
  }
  return montarPni(lugar, { meses, anoUsado, lista, nascidos })
}

/** Guarda o mês do lugar e, na leitura do estado, o mês de cada município (por_cidade marca que já foi separado). */
async function guardarMes(chave, { cidades, ...r }, url, { gravarMes, gravarCidades }) {
  const base = { url, lido_em: Date.now(), versao: VERSAO_LEITURA }
  // falhou a parte dos municípios: o mês do estado é guardado do mesmo jeito, e a separação fica para a próxima vez
  const separou = Boolean(cidades && gravarCidades) && await gravarCidades(chave, Object.fromEntries(Object.entries(cidades).map(([c, m]) => [c, { ...m, ...base }])))
    .then(() => true, (x) => { console.log(`PNI ${chave}: não guardou os municípios: ${String(x.message || x).slice(0, 200)}`); return false })
  const mes = { ...r, ...base, ...(separou ? { por_cidade: VERSAO_LEITURA } : {}) }
  if (gravarMes) await gravarMes(chave, mes)
  return mes
}

/** Meses do estado já lidos, mas ainda sem a separação por município: lê de novo, um por vez, até o prazo (ms). */
async function separarMeses(lugar, { mesesFeitos = {}, gravarMes, gravarCidades, ate = Infinity, max = Infinity, log = console.log } = {}) {
  const faltam = Object.entries(mesesFeitos).filter(([, m]) => m && m.url && m.versao === VERSAO_LEITURA && m.por_cidade !== VERSAO_LEITURA).sort().reverse()
  let feitos = 0
  const ano = faltam.length ? Number(faltam[0][0].slice(0, 4)) : 0
  const novos = ano ? (await arquivosDoAno(ano).catch(() => null)) || [] : []
  for (const [chave, m] of faltam) {
    if (Date.now() >= ate || feitos >= max) break
    // o endereço do arquivo muda quando o Ministério publica de novo: vale o da lista de hoje
    const url = (chave.startsWith(String(ano)) && (novos.find((x) => x.mes === Number(chave.slice(5))) || {}).url) || m.url
    try {
      const arq = LER_DA_REDE ? { url } : await baixarParaDisco(url)
      const r = LER_DA_REDE ? await lerMesSeparado(arq, lugar) : await resumirMes(arq, lugar)
      const m2 = await guardarMes(chave, r, url, { gravarMes, gravarCidades })
      if (!m2.por_cidade) continue
      feitos++
      log(`PNI ${chave} (${lugar.uf}): separado por município (${Object.keys(r.cidades || {}).length} cidades)`)
    } catch (x) { log(`PNI ${chave} (${lugar.uf}) não separou por município: ${String(x.message || x).slice(0, 200)}`) }
  }
  return { feitos, faltam: faltam.length - feitos }
}

/** Vacinação de um município só com os meses que a leitura do estado já separou: não baixa nada. */
async function montarPniCidade(lugar, { mesesFeitos = {}, mesesDoEstado = [], nascidos } = {}) {
  const chaves = Object.keys(mesesFeitos).filter((k) => mesesFeitos[k].versao === VERSAO_LEITURA).sort()
  if (!chaves.length) throw new Error('A vacinação deste município ainda não foi separada do arquivo do estado.')
  const anoUsado = Number(chaves[chaves.length - 1].slice(0, 4))
  const lista = [...new Set([...mesesDoEstado, ...chaves])].filter((k) => k.startsWith(String(anoUsado))).sort().map((k) => ({ mes: Number(k.slice(5)) }))
  const d = await montarPni(lugar, { meses: mesesFeitos, anoUsado, lista, nascidos })
  return { ...d, lido_em: Math.max(...chaves.map((k) => mesesFeitos[k].lido_em || 0)) }
}

async function montarPni(lugar, { meses, anoUsado, lista, nascidos }) {
  const doAno = Object.entries(meses).filter(([k, m]) => k.startsWith(String(anoUsado)) && m && m.versao === VERSAO_LEITURA).sort()
  if (!doAno.length) throw new Error('Nenhum mês de vacinação lido ainda.')
  const vacinas = {}, alvo = {}
  for (const [, m] of doAno) {
    for (const [nome, v] of Object.entries(m.vacinas || {})) {
      const x = (vacinas[nome] ||= { total: 0, doses: {} })
      x.total += v.total
      for (const [d, n] of Object.entries(v.doses || {})) x.doses[d] = (x.doses[d] || 0) + n
    }
    for (const [k, n] of Object.entries(m.alvo || {})) alvo[k] = (alvo[k] || 0) + n
  }
  const mesesLidos = doAno.map(([k]) => Number(k.slice(5)))
  const ateMes = Math.max(...mesesLidos)
  const faltando = lista.filter((a) => { const m = meses[`${anoUsado}-${String(a.mes).padStart(2, '0')}`]; return !m || m.versao !== VERSAO_LEITURA }).map((a) => a.mes)
  // nascidos vivos (SINASC) quando já coletados; senão o Censo 2022
  let pop = {}, base_alvo = 'Censo 2022 (IBGE)'
  const sn = nascidos && Array.isArray(nascidos.serie) ? nascidos.serie.filter((x) => x && x.nascidos) : []
  if (sn.length) {
    // 16/12 (dono): a cobertura passava de 100% (Maceió: rotavírus 154%) porque a conta usava os nascidos de 2026, ano
    // ainda incompleto no SINASC (8 mil de uns 13 mil). Agora usa o último ano COMPLETO (o ano que chegou perto dos anteriores).
    const i = anoCompletoSinasc(sn)
    const u = sn[i], a = i > 0 ? sn[i - 1] : u
    pop = { 0: u.nascidos, 1: a.nascidos }
    base_alvo = `nascidos vivos (SINASC ${u.ano})`
  } else pop = await populacaoAlvo(lugar)
  const cobertura = {}
  for (const k of VACINAS) {
    const base = pop[k.idade]
    const doses = alvo[k.id] || 0
    // sem nenhuma dose no arquivo: não dá para afirmar cobertura zero (pode ser nome diferente no arquivo); fica sem número
    // proporcional aos meses que entraram na conta (iguais a janeiro..ateMes quando nenhum faltou)
    const pct = base && doses ? Math.round((doses / (base * (mesesLidos.length / 12))) * 1000) / 10 : null
    cobertura[k.id] = { nome: k.nome, meta: k.meta, doses, cobertura: pct, abaixo: pct != null && pct < k.meta }
  }
  const temCobertura = Object.values(cobertura).some((c) => c.cobertura != null)
  const total = Object.values(vacinas).reduce((t, v) => t + v.total, 0)
  // Firebase não aceita ".", "/", "#", "$", "[", "]" nas chaves: o nome da vacina vira item de lista
  const listaVacinas = Object.entries(vacinas).map(([nome, v]) => ({ nome, total: v.total, doses: Object.entries(v.doses).map(([dose, n]) => ({ dose, n })).sort((a, b) => b.n - a.n) }))
    .sort((a, b) => b.total - a.total)
  return {
    valor: total, unidade: 'doses', ano: anoUsado, ate_mes: ateMes, meses_lidos: mesesLidos, ...(faltando.length ? { meses_faltando: faltando } : {}),
    fonte: 'SI-PNI · Ministério da Saúde', vacinas: listaVacinas.slice(0, 80), cobertura,
    populacao_alvo: pop, base_alvo,
    ...(temCobertura ? {} : { aviso: 'A cobertura por vacina não veio: falta a população-alvo (nascidos vivos ou Censo). Mostrando só as doses.' }),
    // 16/12: meses do ano ainda por ler: a coleta continua amanhã (antes esperava 7 dias e ficava em jan a mar)
    ...(faltando.length ? { parcial: true } : {}),
    ...(faltando.length ? { aviso_meses: `Ainda lendo os arquivos do ano: faltam ${faltando.length} mês(es), que entram nas próximas rodadas.` } : {}),
  }
}

module.exports = { separarMeses, montarPniCidade, VERSAO_LEITURA, ehPdf, lerMesSeparado, doseTexto, anoCompletoSinasc, coletarPni, resumirMes, VACINAS, arquivosDoAno, recursosDaPagina, arquivoDaPagina, fluxoCsv }
