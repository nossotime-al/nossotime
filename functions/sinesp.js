/*
 * Sugestão 27 (dono escolheu a opção A, 15/12): segurança pública do Sinesp (Ministério da Justiça e Segurança Pública).
 *
 * Fonte: "Base de Dados e Notas Metodológicas dos Gestores Estaduais - Sinesp VDE", uma planilha por ano no gov.br:
 *   https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/bancovde-{ANO}.xlsx/@@download/file
 * Cada planilha (uns 25 MB, quase 300 MB por dentro) tem o Brasil inteiro, uma linha por estado, cidade, crime e mês:
 *   uf, municipio (nome em maiúsculas; "NÃO INFORMADO" quando o dado é só do estado), evento, data_referencia (número do Excel),
 *   total_vitima, total, abrangencia ("Estadual" = polícias do estado; PF e PRF ficam de fora).
 * Sai uma vez por mês, com uns dois meses de atraso.
 *
 * Como roda (só na coleta diária das 6h; o botão "Atualizar agora" não baixa): a planilha do ano e a do ano anterior são
 * baixadas UMA vez e contadas para todas as cidades e estados; cada cliente pega só o dele (regra do dono: só o cliente).
 * Prefeitura: os números da própria cidade (o Ministério só dá por cidade mortes, tentativas e prisões).
 * Governo do Estado: o estado inteiro e as cidades dele.
 * Travas: planilha que não é planilha, sem as colunas de sempre ou com poucas linhas = o Ministério mudou algo; a fonte falha
 * e o último dado bom continua.
 */
const { StringDecoder } = require('string_decoder')

const PAGINA = 'https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/dados-nacionais-1/base-de-dados-e-notas-metodologicas-dos-gestores-estaduais-sinesp-vde-2022-e-2023'
const arquivoDoAno = (ano) => `https://www.gov.br/mj/pt-br/assuntos/sua-seguranca/seguranca-publica/estatistica/download/dnsp-base-de-dados/bancovde-${ano}.xlsx/@@download/file`
const MIN_LINHAS = 100000
const MIN_BYTES = 1e6

// indicadores: o nome do evento na planilha do Ministério → o que entra em cada um
const EVENTOS = {
  homicidio: ['Homicídio doloso'],
  feminicidio: ['Feminicídio'],
  latrocinio: ['Roubo seguido de morte (latrocínio)'],
  lesao: ['Lesão corporal seguida de morte'],
  tent_hom: ['Tentativa de homicídio'],
  tent_fem: ['Tentativa de feminicídio'],
  mandados: ['Mandado de prisão cumprido'],
  policial: ['Morte por intervenção de Agente do Estado'],
  armas: ['Arma de Fogo Apreendida'],
  roubo_veic: ['Roubo de veículo'],
  furto_veic: ['Furto de veículo'],
  estupro: ['Estupro', 'Estupro de vulnerável'],
  trafico: ['Tráfico de drogas'],
  // 23/12 (varredura): o mesmo arquivo já trazia estes e a página não mostrava
  suicidio: ['Suicídio'],
  esclarecer: ['Mortes a esclarecer (sem indício de crime)'],
  transito: ['Morte no trânsito ou em decorrência dele (exceto homicídio doloso)'],
  desaparecidas: ['Pessoa Desaparecida'],
  localizadas: ['Pessoa Localizada'],
  roubo_carga: ['Roubo de carga'],
  roubo_banco: ['Roubo a instituição financeira'],
  incendios: ['Combate a incêndios'],
  resgates: ['Busca e salvamento'],
}
// mortes violentas (CVLI): homicídio, feminicídio, latrocínio e lesão seguida de morte
const PARTES_CVLI = ['homicidio', 'feminicidio', 'latrocinio', 'lesao']
const INDS = ['cvli', ...Object.keys(EVENTOS)]
// o Ministério só dá por cidade estes; os outros vêm só do estado inteiro
const DA_CIDADE = ['cvli', ...PARTES_CVLI, 'tent_hom', 'tent_fem', 'mandados', 'suicidio', 'esclarecer', 'transito']
const DA_LISTA = ['cvli', 'tent_hom', 'feminicidio', 'tent_fem', 'mandados']
const INDICADOR = new Map()
for (const [id, nomes] of Object.entries(EVENTOS)) for (const nm of nomes) INDICADOR.set(nm, id)

/** Nome sem acento, sem sinais e em maiúsculas: "Olho d'Água das Flores" e "OLHO D'ÁGUA DAS FLORES" batem. */
const chaveNome = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9]+/g, '')
const NAO_INFORMADO = chaveNome('NÃO INFORMADO')
/** "MARECHAL DEODORO" → "Marechal Deodoro"; "SÃO MIGUEL DOS CAMPOS" → "São Miguel dos Campos". */
function tituloCidade(t) {
  return String(t || '').toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/(^|[\s'-])(\p{L})/gu, (_, a, b) => a + b.toUpperCase())
    .replace(/ (De|Do|Dos|Da|Das|E) /g, (x) => x.toLowerCase()).replace(/ D'/g, " d'")
}
/** Número do Excel → "AAAA-MM" (46023 = 2026-01-01). */
function mesDoExcel(v) {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 20000 || n > 80000) return null
  const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const xml = (t) => String(t).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d))).replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&')
const textoDe = (corpo) => { let s = ''; for (const m of corpo.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)) s += m[1]; return xml(s) }

/** Uma linha <row> da planilha → { coluna: valor }. compartilhadas = textos de sharedStrings.xml (se a planilha usar). */
function lerLinha(row, compartilhadas) {
  const out = {}
  for (const m of row.matchAll(/<c\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const at = m[1], corpo = m[2] || ''
    const col = (/\br="([A-Z]+)\d+"/.exec(at) || [])[1]
    if (!col) continue
    const tipo = (/\bt="([^"]+)"/.exec(at) || [])[1]
    if (tipo === 'inlineStr') out[col] = textoDe(corpo)
    else {
      const v = (/<v>([\s\S]*?)<\/v>/.exec(corpo) || [])[1]
      if (v == null) continue
      out[col] = tipo === 's' ? (compartilhadas[Number(v)] ?? '') : xml(v)
    }
  }
  return out
}

/* ------------------------------------------------------------------ planilha (xlsx = zip) lida em fluxo */
function abrirZip(buf) {
  const yauzl = require('yauzl')
  return new Promise((ok, erro) => yauzl.fromBuffer(buf, { lazyEntries: true, autoClose: false }, (e, z) => {
    if (e) return erro(e)
    const entradas = []
    z.on('entry', (en) => { entradas.push(en); z.readEntry() })
    z.on('end', () => ok({ z, entradas }))
    z.on('error', erro)
    z.readEntry()
  }))
}
const fluxo = (z, en) => new Promise((ok, erro) => z.openReadStream(en, (e, s) => (e ? erro(e) : ok(s))))
async function textoInteiro(z, en) { const pedacos = []; for await (const p of await fluxo(z, en)) pedacos.push(p); return Buffer.concat(pedacos).toString('utf8') }

/** Arquivo da aba com esse nome (a ordem das abas nem sempre é a dos arquivos: vale a ligação em workbook.xml.rels). */
async function arquivoDaAba(z, entradas, nome) {
  const ler = async (f) => { const e = entradas.find((x) => x.fileName === f); return e ? textoInteiro(z, e) : '' }
  const aba = [...(await ler('xl/workbook.xml')).matchAll(/<sheet\s[^>]*>/g)].map((m) => m[0]).find((t) => nome.test(xml((/\bname="([^"]*)"/.exec(t) || [])[1] || '')))
  const id = aba && (/\br:id="([^"]+)"/.exec(aba) || [])[1]
  const rel = id && [...(await ler('xl/_rels/workbook.xml.rels')).matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((t) => t.includes(`Id="${id}"`))
  const alvo = rel && (/\bTarget="([^"]+)"/.exec(rel) || [])[1]
  return alvo ? entradas.find((e) => e.fileName === (alvo.startsWith('/') ? alvo.slice(1) : `xl/${alvo}`)) || null : null
}

/** Linhas da primeira aba da planilha, uma de cada vez, já com o nome da coluna (o cabeçalho é a linha 1). */
async function* linhasDaPlanilha(buf, { aba: nomeAba, filtro } = {}) {
  if (!Buffer.isBuffer(buf) || buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) throw new Error('O arquivo do Sinesp não veio como planilha (o site pode ter mudado). O último dado bom continua.')
  const { z, entradas } = await abrirZip(buf)
  try {
    // 23/12: outra planilha do governo pode pedir a aba pelo nome (RMA do MDS: "Base tratada"); sem nome, a primeira
    const pedida = nomeAba ? await arquivoDaAba(z, entradas, nomeAba) : null
    if (nomeAba && !pedida) throw new Error('A planilha veio sem a aba de sempre. O último dado bom continua.')
    const aba = pedida || entradas.find((e) => e.fileName === 'xl/worksheets/sheet1.xml') || entradas.find((e) => /^xl\/worksheets\/[^/]+\.xml$/.test(e.fileName))
    if (!aba) throw new Error('A planilha do Sinesp veio sem aba. O último dado bom continua.')
    const ss = entradas.find((e) => e.fileName === 'xl/sharedStrings.xml')
    const compartilhadas = ss ? [...(await textoInteiro(z, ss)).matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textoDe(m[1])) : []
    const dec = new StringDecoder('utf8')
    let resto = '', cab = null
    for await (const pedaco of await fluxo(z, aba)) {
      resto += dec.write(pedaco)
      let fim
      while ((fim = resto.indexOf('</row>')) >= 0) {
        const ini = resto.lastIndexOf('<row', fim)
        const row = resto.slice(ini, fim)
        resto = resto.slice(fim + 6)
        if (cab && filtro && !filtro(row)) continue
        const cel = lerLinha(row, compartilhadas)
        if (!cab) { cab = cel; continue }
        const r = {}
        for (const [col, v] of Object.entries(cel)) if (cab[col]) r[cab[col]] = v
        yield r
      }
    }
  } finally { z.close() }
}

const COLUNAS = ['uf', 'municipio', 'evento', 'data_referencia', 'abrangencia']
/** Conta uma planilha inteira: { lugares: Map("AL|*" ou "AL|MACEIO" → { nome, ind: { id: { "AAAA-MM": n } } }), linhas,
 *  meses: { UF: ["AAAA-MM", ...] } }.
 *  Só as polícias do estado ("Estadual"). O estado soma todas as linhas da UF; a cidade, só as dela. */
async function contarLinhas(linhas) {
  const lugares = new Map()
  const meses = new Map() // uf → meses que a UF já mandou (a planilha traz linha com zero em todo mês que fechou)
  let n = 0, conferido = false
  const de = (chave, nome) => { let l = lugares.get(chave); if (!l) lugares.set(chave, (l = { nome, ind: {} })); return l }
  const somar = (l, id, mes, v) => { const x = (l.ind[id] ||= {}); x[mes] = (x[mes] || 0) + v }
  for await (const r of linhas) {
    n++
    if (!conferido) {
      const falta = COLUNAS.find((c) => !(c in r))
      if (falta) throw new Error(`O Ministério da Justiça mudou o formato da base do Sinesp (sem a coluna ${falta}). O último dado bom continua.`)
      conferido = true
    }
    if (r.abrangencia !== 'Estadual') continue
    const id = INDICADOR.get(String(r.evento || '').trim())
    const mes = mesDoExcel(r.data_referencia)
    if (!mes) continue
    const uf = String(r.uf || '').trim().toUpperCase()
    let mu = meses.get(uf)
    if (!mu) meses.set(uf, (mu = new Set()))
    mu.add(mes)
    if (!id) continue
    const bruto = r.total_vitima != null && r.total_vitima !== '' ? r.total_vitima : r.total
    const v = Number(bruto)
    if (!Number.isFinite(v) || v === 0) continue
    const ids = PARTES_CVLI.includes(id) ? [id, 'cvli'] : [id]
    const lugares2 = [de(`${uf}|*`, uf)]
    const cid = chaveNome(r.municipio)
    if (cid && cid !== NAO_INFORMADO) lugares2.push(de(`${uf}|${cid}`, String(r.municipio).trim()))
    for (const l of lugares2) for (const k of ids) somar(l, k, mes, v)
  }
  if (n < MIN_LINHAS) throw new Error(`A planilha do Sinesp veio incompleta (${n} linhas). O último dado bom continua.`)
  return { lugares, linhas: n, meses: Object.fromEntries([...meses].map(([uf, m]) => [uf, [...m].sort()])) }
}

/* ------------------------------------------------------------------ download */
const CABECALHO = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }
/** Anos que têm planilha na página do Ministério (do mais novo para o mais antigo). Se a página falhar, tenta os anos de agora. */
async function anosNaPagina(agora = new Date(), buscar = fetch) {
  const ano = agora.getUTCFullYear()
  try {
    const r = await buscar(PAGINA, { headers: CABECALHO, signal: AbortSignal.timeout(60e3) })
    if (r.ok) {
      const anos = [...new Set([...(await r.text()).matchAll(/bancovde-(\d{4})\.xlsx/g)].map((m) => Number(m[1])))].filter((a) => a <= ano && a >= ano - 3).sort((a, b) => b - a)
      if (anos.length >= 2) return anos
    }
  } catch { /* a página fora do ar não impede: tenta os anos de agora */ }
  return [ano, ano - 1, ano - 2]
}
async function baixarDeVerdade(ano, limiteMs = 10 * 60e3) {
  const r = await fetch(arquivoDoAno(ano), { headers: CABECALHO, signal: AbortSignal.timeout(limiteMs) })
  if (r.status === 404) { const x = new Error(`não há planilha do Sinesp de ${ano}`); x.naoTem = true; throw x }
  if (!r.ok) throw new Error(`a planilha do Sinesp de ${ano} respondeu ${r.status}`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.length < MIN_BYTES || buf.readUInt32LE(0) !== 0x04034b50) throw new Error(`a planilha do Sinesp de ${ano} não veio como planilha (${buf.length} bytes)`)
  return buf
}
// a planilha de cada ano é baixada e contada uma vez só e serve a todos os clientes da coleta (vale 6 horas: um processo
// que fica de pé de um dia para o outro não guarda número velho)
const contas = new Map()
const VALE_MS = 6 * 3600e3
function contarUmaVez(ano, { baixar = baixarDeVerdade, ler = linhasDaPlanilha, limiteMs } = {}) {
  const ja = contas.get(ano)
  if (ja && Date.now() - ja.t < VALE_MS) return ja.p
  // ano que ainda não tem planilha fica lembrado (não pergunta de novo para cada cliente); outra falha tenta de novo
  const p = (async () => contarLinhas(ler(await baixar(ano, limiteMs))))().catch((x) => { if (!x.naoTem) contas.delete(ano); throw x })
  contas.set(ano, { t: Date.now(), p })
  return p
}
const esquecerContas = () => contas.clear()

/* ------------------------------------------------------------------ o que é do cliente */
const mesesEntre = (de, ate) => { const out = []; let [a, m] = de.split('-').map(Number); const [a2, m2] = ate.split('-').map(Number); while (a < a2 || (a === a2 && m <= m2)) { out.push(`${a}-${String(m).padStart(2, '0')}`); if (++m > 12) { m = 1; a++ } } return out }

/** Monta o que vai para o banco: os meses de janeiro do ano anterior até o mais novo, e (governo) as cidades do estado. */
function doCliente(lugar, contagens) {
  const uf = String(lugar.uf || '').toUpperCase()
  const estado = lugar.tipo === 'estado'
  const chave = estado ? `${uf}|*` : `${uf}|${chaveNome(lugar.nome)}`
  // mês mais novo que o estado já mandou ao Ministério
  const ultimo = contagens.flatMap((c) => (c.meses && c.meses[uf]) || []).sort().pop()
  if (!ultimo) throw new Error(`A base do Sinesp não trouxe ${uf}. O último dado bom continua.`)
  const meses = mesesEntre(`${Number(ultimo.slice(0, 4)) - 1}-01`, ultimo)
  const dele = contagens.map((c) => c.lugares.get(chave)).filter(Boolean)
  if (!estado && !dele.length) throw new Error(`Não achei ${lugar.nome} na base do Sinesp de ${uf}. O último dado bom continua.`)
  const serie = (ls, id) => meses.map((m) => ls.reduce((t, l) => t + ((l.ind[id] && l.ind[id][m]) || 0), 0))
  const ind = {}
  for (const id of estado ? INDS : DA_CIDADE) ind[id] = serie(dele, id)
  const out = {
    fonte: 'Sinesp VDE, Ministério da Justiça e Segurança Pública (polícias do estado)',
    escopo: estado ? 'estado' : 'municipio', uf, mes_mais_novo: ultimo, meses, ind,
  }
  // total do ano até o mês mais novo (a) e do mesmo período do ano anterior (b): é o que a tela e a IA comparam
  const ano = ultimo.slice(0, 4), antes = String(Number(ano) - 1)
  const doAno = meses.filter((m) => m.startsWith(ano)), doAntes = doAno.map((m) => antes + m.slice(4))
  const kAno = doAno.map((m) => meses.indexOf(m)), kAntes = doAntes.map((m) => meses.indexOf(m))
  const tot = (a, ks) => ks.reduce((t, k) => t + (k >= 0 ? a[k] || 0 : 0), 0)
  out.resumo = { ano: Number(ano), de: `${ano}-01`, ate: ultimo, ind: Object.fromEntries(Object.entries(ind).map(([id, a]) => [id, [tot(a, kAno), tot(a, kAntes)]])) }
  if (estado) {
    // cidades do estado: total do ano (a) e do mesmo período do ano anterior (b), de quem teve algum caso
    const cid = new Map()
    for (const c of contagens) for (const [k, l] of c.lugares) {
      if (!k.startsWith(`${uf}|`) || k.endsWith('|*')) continue
      const x = cid.get(k) || { nome: tituloCidade(l.nome), ls: [] }
      x.ls.push(l); cid.set(k, x)
    }
    const soma = (ls, id, ms) => ms.reduce((t, m) => t + ls.reduce((s, l) => s + ((l.ind[id] && l.ind[id][m]) || 0), 0), 0)
    out.cidades = [...cid.values()].map(({ nome, ls }) => {
      const o = { nome }
      for (const id of DA_LISTA) o[id] = [soma(ls, id, doAno), soma(ls, id, doAntes)]
      return o
    }).filter((o) => DA_LISTA.some((id) => o[id][0] || o[id][1])).sort((x, y) => y.cvli[0] - x.cvli[0] || y.cvli[1] - x.cvli[1] || x.nome.localeCompare(y.nome))
  }
  return out
}

/** Coleta do cliente. baixar e anos podem ser trocados nos testes. */
async function coletarSinesp(lugar, { limiteMs = 30 * 60e3, baixar = baixarDeVerdade, ler = linhasDaPlanilha, anos = anosNaPagina, agora = new Date() } = {}) {
  if (!lugar || !lugar.uf) throw new Error('Falta o estado do cliente para ler o Sinesp')
  const lista = await anos(agora)
  const contagens = []
  for (const ano of lista) {
    if (contagens.length === 2) break
    try { contagens.push(await contarUmaVez(ano, { baixar, ler, limiteMs: limiteMs * 0.4 })) } catch (x) {
      // o ano novo pode ainda não ter planilha (janeiro e fevereiro): passa para o anterior; o resto é falha de verdade
      if (x.naoTem && !contagens.length) continue
      throw x
    }
  }
  if (contagens.length < 2) throw new Error('Não consegui as duas planilhas do Sinesp (ano e ano anterior). O último dado bom continua.')
  return doCliente(lugar, contagens)
}

module.exports = { coletarSinesp, doCliente, contarLinhas, linhasDaPlanilha, lerLinha, mesDoExcel, chaveNome, tituloCidade, mesesEntre, anosNaPagina, contarUmaVez, esquecerContas, arquivoDoAno, INDS, DA_CIDADE, PARTES_CVLI, EVENTOS, PAGINA }
