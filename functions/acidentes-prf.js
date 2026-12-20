/*
 * Mapa da gestão, Mobilidade (dono 20/12): acidentes nas rodovias federais (PRF, dados abertos). A PRF publica um
 * CSV por ano ("Agrupados por ocorrência", datatran{ano}.csv dentro de um zip) no Google Drive, com o link na página
 * de dados abertos (www.gov.br/prf). O robô lê a página, acha o link de cada ano e baixa pelo robô de arquivos
 * (baixa, lê e apaga). Só contagens: acidentes, mortos, feridos, por rodovia, trecho (km), cidade, causa, tipo e mês.
 * Ano corrente comparado com o mesmo período do ano anterior. Prefeitura: a cidade e o estado; Governo: o estado.
 */
const AdmZip = require('adm-zip')
const { baixarLerApagar } = require('./robo-arquivos')

const PAGINA = 'https://www.gov.br/prf/pt-br/acesso-a-informacao/dados-abertos/dados-abertos-da-prf'
const ANOS = 5 // série de 5 anos (cada arquivo zipado tem 3 a 15 MB)
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Links dos arquivos por ocorrência: { ano: idDoDrive }. O link vem logo depois do rótulo "Acidentes AAAA (Agrupados por ocorrência)". */
function linksDaPagina(html) {
  const s = String(html)
  const out = {}
  const re = /Acidentes\s+(20\d{2})\s*\(Agrupados por ocorr[eê]ncia\)/gi
  let m
  while ((m = re.exec(s))) {
    const ano = Number(m[1])
    if (out[ano]) continue
    const depois = s.slice(m.index + m[0].length, m.index + m[0].length + 1500)
    const id = (depois.match(/drive\.google\.com\/file\/d\/([\w-]{20,})/) || [])[1]
    if (id) out[ano] = id
  }
  return out
}
const urlDrive = (id) => `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`

/** Uma linha do CSV com ";" e aspas (o campo "tracado_via" tem ";" dentro das aspas). */
function partes(l) {
  const out = []
  let cur = '', q = false
  for (let i = 0; i < l.length; i++) {
    const ch = l[i]
    if (ch === '"') { if (q && l[i + 1] === '"') { cur += '"'; i++ } else q = !q } else if (ch === ';' && !q) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out
}
const n = (v) => { const x = Number(String(v || '').replace(',', '.')); return Number.isFinite(x) ? x : 0 }

/** Lê o CSV do ano e devolve as linhas do estado já reduzidas (data, br, km, cidade, causa, tipo, mortos, feridos graves...). */
function lerAno(buf, uf) {
  const zip = new AdmZip(buf)
  const e = zip.getEntries().find((x) => /\.csv$/i.test(x.entryName))
  if (!e) throw new Error('o arquivo da PRF não tem CSV dentro')
  const linhas = e.getData().toString('latin1').split(/\r?\n/)
  const cab = partes(linhas.shift() || '').map((c) => c.trim().toLowerCase())
  const i = (k) => cab.indexOf(k)
  const ix = { data: i('data_inversa'), uf: i('uf'), br: i('br'), km: i('km'), mun: i('municipio'), causa: i('causa_acidente'), tipo: i('tipo_acidente'),
    classe: i('classificacao_acidente'), mortos: i('mortos'), graves: i('feridos_graves'), feridos: i('feridos') }
  if (ix.data < 0 || ix.uf < 0 || ix.mortos < 0 || ix.mun < 0) throw new Error(`as colunas do arquivo da PRF mudaram: ${cab.join(', ').slice(0, 300)}`)
  const out = []
  for (const l of linhas) {
    if (!l) continue
    const c = partes(l)
    if (String(c[ix.uf]).trim() !== uf) continue
    const d = String(c[ix.data]).trim()
    // o formato da data já mudou entre anos (AAAA-MM-DD e DD/MM/AAAA)
    const iso = /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : /^\d{2}\/\d{2}\/\d{4}/.test(d) ? `${d.slice(6, 10)}-${d.slice(3, 5)}-${d.slice(0, 2)}` : null
    if (!iso) continue
    out.push({ d: iso, br: String(c[ix.br]).trim(), km: Math.floor(n(c[ix.km])), mun: sem(c[ix.mun]), causa: String(c[ix.causa] || '').trim(), tipo: String(c[ix.tipo] || '').trim(),
      mortos: n(c[ix.mortos]), graves: n(c[ix.graves]), feridos: n(c[ix.feridos]) })
  }
  return out
}

function somar(lista) {
  return lista.reduce((s, x) => ({ acidentes: s.acidentes + 1, mortos: s.mortos + x.mortos, graves: s.graves + x.graves, feridos: s.feridos + x.feridos, com_morte: s.com_morte + (x.mortos > 0 ? 1 : 0) }),
    { acidentes: 0, mortos: 0, graves: 0, feridos: 0, com_morte: 0 })
}
function top(lista, chave, quantos = 10) {
  const g = {}
  for (const x of lista) { const k = chave(x); if (!k) continue; const a = (g[k] ||= { nome: k, acidentes: 0, mortos: 0, graves: 0 }); a.acidentes++; a.mortos += x.mortos; a.graves += x.graves }
  return Object.values(g).sort((a, b) => b.mortos - a.mortos || b.acidentes - a.acidentes).slice(0, quantos)
}

/** Resumo de um lugar (estado inteiro ou uma cidade) com os anos lidos. */
function resumir(porAno, filtro) {
  const anos = Object.keys(porAno).map(Number).sort((a, b) => a - b)
  const atual = anos[anos.length - 1]
  const doAno = (a) => (porAno[a] || []).filter(filtro)
  const agora = doAno(atual)
  const ate = agora.reduce((m, x) => (x.d > m ? x.d : m), '')
  const mmdd = ate.slice(5)
  const antesMesmo = doAno(atual - 1).filter((x) => x.d.slice(5) <= mmdd)
  const meses = {}
  for (const x of agora) { const m = x.d.slice(0, 7); const a = (meses[m] ||= { mes: m, acidentes: 0, mortos: 0 }); a.acidentes++; a.mortos += x.mortos }
  return {
    ano: atual, ate, ...somar(agora), mesmo_periodo_antes: antesMesmo.length ? somar(antesMesmo) : null,
    serie: anos.map((a) => ({ ano: a, ...somar(doAno(a)), completo: a < atual })),
    meses: Object.values(meses).sort((a, b) => a.mes.localeCompare(b.mes)),
    rodovias: top(agora, (x) => (x.br ? `BR-${x.br}` : null)),
    trechos: top(agora, (x) => (x.br ? `BR-${x.br}, km ${Math.floor(x.km / 10) * 10} a ${Math.floor(x.km / 10) * 10 + 10}` : null), 10),
    causas: top(agora, (x) => x.causa, 8),
    tipos: top(agora, (x) => x.tipo, 8),
  }
}

const lidos = new Map() // um download por ano serve os clientes da rodada
async function anoDoEstado(ano, id, uf, buscar) {
  const k = `${ano}|${id}|${uf}`
  if (!lidos.has(k)) {
    lidos.set(k, baixarLerApagar({ fonte: `acidentes_prf_${ano}`, url: urlDrive(id), buscar, tentativas: 4, ler: (buf) => lerAno(buf, uf), resumo: (l) => `${l.length} acidentes em ${uf} (${ano})` })
      .catch((x) => { lidos.delete(k); throw x }))
    setTimeout(() => lidos.delete(k), 30 * 60e3).unref()
  }
  return lidos.get(k)
}

async function coletarAcidentesPrf(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const uf = String(lugar.uf).toUpperCase()
  const r = await buscar(PAGINA, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`a página de dados abertos da PRF respondeu ${r.status}`)
  const links = linksDaPagina(await r.text())
  const anos = Object.keys(links).map(Number).sort((a, b) => b - a).slice(0, ANOS)
  if (!anos.length) throw new Error('a página da PRF não mostrou os arquivos de acidentes por ocorrência')
  const porAno = {}
  for (const a of anos) {
    try { porAno[a] = await anoDoEstado(a, links[a], uf, buscar) } catch (x) { if (a === anos[0]) throw x } // ano velho que falha só sai da série
  }
  const estado = resumir(porAno, () => true)
  const nomeCidade = lugar.tipo === 'municipio' ? sem(lugar.nome) : null
  const cidades = top(porAno[estado.ano], (x) => x.mun, 10)
  const cidade = nomeCidade ? resumir(porAno, (x) => x.mun === nomeCidade) : null
  if (cidade) cidade.posicao_mortos = cidades.findIndex((x) => x.nome === nomeCidade) + 1 || null
  return {
    uf, estado, cidade, cidades,
    periodo_rotulo: `${estado.ano} até ${estado.ate.split('-').reverse().join('/')} (rodovias federais)`,
    fonte: 'Polícia Rodoviária Federal, dados abertos (acidentes por ocorrência)',
    aviso: 'Só acidentes atendidos pela PRF nas rodovias federais (BRs). Ruas e rodovias estaduais ficam de fora; mortes de todo o trânsito estão na página Mortes no trânsito.',
  }
}

module.exports = { coletarAcidentesPrf, linksDaPagina, lerAno, resumir, partes, _url: urlDrive }
