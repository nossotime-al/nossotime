/*
 * Mapa da gestão, Saúde (21/12): Vigitel, o inquérito por telefone do Ministério da Saúde sobre fatores de risco de
 * doenças crônicas nas 27 capitais (obesidade, fumo, pressão alta, diabetes, álcool, atividade física, alimentação).
 * Microdados com peso (pesorake) em svs.aids.gov.br/daent/cgdnt/vigitel/: um zip com todos os anos
 * (vigitel-2006-{ano}-peso-rake-csv.zip, ~90 MB, CSV de ~580 MB lido em fluxo). Prevalência = soma(peso × indicador) ÷
 * soma(peso), como na nota de orientação. Só capitais: no governo mostra a capital do estado.
 * Arquivo igual ao da última coleta (nome e data): reaproveita o resultado e não baixa de novo.
 */
const yauzl = require('yauzl')
const readline = require('readline')

const PAGINA = 'https://svs.aids.gov.br/daent/cgdnt/vigitel/'
// ordem do dicionário (variável cidade): 1 Aracaju ... 27 Distrito Federal
const CIDADES = ['Aracaju', 'Belém', 'Belo Horizonte', 'Boa Vista', 'Campo Grande', 'Cuiabá', 'Curitiba', 'Florianópolis', 'Fortaleza', 'Goiânia',
  'João Pessoa', 'Macapá', 'Maceió', 'Manaus', 'Natal', 'Palmas', 'Porto Alegre', 'Porto Velho', 'Recife', 'Rio Branco', 'Rio de Janeiro', 'Salvador',
  'São Luís', 'São Paulo', 'Teresina', 'Vitória', 'Brasília']
// bom: true quando mais é melhor (ranking ao contrário)
const INDICADORES = [
  ['obesid_i', 'Obesidade', false], ['excpeso_i', 'Excesso de peso', false], ['hart', 'Pressão alta (diagnóstico médico)', false],
  ['diab', 'Diabetes (diagnóstico médico)', false], ['depressao', 'Depressão (diagnóstico médico)', false], ['fumante', 'Fumantes', false],
  ['alcabu', 'Consumo abusivo de álcool', false], ['refritl5', 'Refrigerante 5 ou mais dias por semana', false], ['flvreco', 'Comem frutas e hortaliças como recomendado', true],
  ['ativo_livre', 'Atividade física suficiente no lazer', true], ['inativo', 'Fisicamente inativos', false], ['saruim', 'Avaliam a própria saúde como ruim', false],
]
const ANOS_SERIE = 8
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

async function pegar(url, comoTexto) {
  let erro
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(comoTexto ? 60e3 : 15 * 60e3) })
      if (!r.ok) throw new Error(`Vigitel respondeu ${r.status}`)
      return comoTexto ? await r.text() : { buf: Buffer.from(await r.arrayBuffer()), data: r.headers.get('last-modified') || '' }
    } catch (e) { erro = e; await new Promise((ok) => setTimeout(ok, 5000 * (i + 1))) }
  }
  throw erro
}

/** Nome do zip com todos os anos em CSV (o de maior ano final). */
function acharZip(html) {
  const nomes = [...String(html).matchAll(/href="([^"]*vigitel-2006-(\d{4})-peso-rake-csv\.zip)"/gi)].map((m) => ({ nome: m[1], ate: Number(m[2]) }))
  nomes.sort((a, b) => b.ate - a.ate)
  return nomes[0] || null
}

/** Separa uma linha de CSV (aspas só quando precisa). */
function campos(linha) {
  if (!linha.includes('"')) return linha.split(',')
  const out = []; let cur = '', q = false
  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i]
    if (q) { if (ch === '"') { if (linha[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += ch }
    else if (ch === '"') q = true
    else if (ch === ',') { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out
}

/** Soma peso × indicador por ano e cidade (e no conjunto das capitais). linhas: iterável assíncrono de strings. */
async function somar(linhas, anoMin) {
  let ix = null
  const soma = {} // soma[ind][ano][cidade] = [Σ w·x, Σ w]
  const add = (k, a, c, w, x) => { const p = (((soma[k] ||= {})[a] ||= {})[c] ||= [0, 0]); p[0] += w * x; p[1] += w }
  for await (const linha of linhas) {
    if (!ix) {
      const h = campos(linha).map((x) => x.trim().toLowerCase())
      const pos = (n) => h.indexOf(n)
      const peso = h.findIndex((x) => /^pesorake/.test(x))
      ix = { ano: pos('ano'), cidade: pos('cidade'), peso, ind: INDICADORES.map(([k]) => [k, pos(k)]).filter(([, i]) => i >= 0) }
      if (ix.ano < 0 || ix.cidade < 0 || ix.peso < 0) throw new Error('O arquivo do Vigitel mudou (faltam ano, cidade ou peso).')
      continue
    }
    const c = campos(linha)
    const ano = Number(c[ix.ano])
    if (!(ano >= anoMin)) continue
    const w = Number(c[ix.peso]); const cid = Number(c[ix.cidade])
    if (!(w > 0) || !(cid >= 1 && cid <= 27)) continue
    for (const [k, i] of ix.ind) {
      const v = c[i]
      if (v === '' || v === undefined) continue
      const x = Number(v)
      if (!Number.isFinite(x)) continue
      add(k, ano, cid, w, x); add(k, ano, 0, w, x)
    }
  }
  if (!ix) throw new Error('O arquivo do Vigitel veio vazio.')
  return soma
}

/** Monta o resultado da capital (código 1..27) a partir das somas. */
function resumir(soma, cid) {
  const pct = (p) => (p && p[1] > 0 ? Math.round((1000 * p[0]) / p[1]) / 10 : null)
  const indicadores = []
  let anoFinal = 0
  for (const [k, nome, bom] of INDICADORES) {
    const porAno = soma[k] || {}
    const anos = Object.keys(porAno).map(Number).filter((a) => pct(porAno[a][cid]) != null).sort((a, b) => a - b)
    if (!anos.length) continue
    const ano = anos[anos.length - 1]
    anoFinal = Math.max(anoFinal, ano)
    const todas = CIDADES.map((n, i) => ({ nome: n, v: pct(porAno[ano][i + 1]) })).filter((x) => x.v != null)
    todas.sort((a, b) => (bom ? b.v - a.v : a.v - b.v)) // 1º = melhor
    const eu = pct(porAno[ano][cid])
    const antes = anos.length > 1 ? anos[anos.length - 2] : null
    indicadores.push({
      id: k, nome, bom, ano, valor: eu, capitais: pct(porAno[ano][0]),
      posicao: todas.findIndex((x) => x.nome === CIDADES[cid - 1]) + 1, de: todas.length,
      melhor: todas[0] || null, pior: todas[todas.length - 1] || null,
      antes: antes ? { ano: antes, valor: pct(porAno[antes][cid]) } : null,
      serie: anos.slice(-ANOS_SERIE).map((a) => ({ ano: a, valor: pct(porAno[a][cid]), capitais: pct(porAno[a][0]) })),
    })
  }
  return { ano: anoFinal, indicadores }
}

function capitalDe(lugar) {
  const { CAPITAIS } = require('./impostos-comparados')
  const cod = lugar.tipo === 'estado'
    ? Object.keys(CAPITAIS).find((c) => c.slice(0, 2) === String(lugar.codigo).slice(0, 2))
    : String(lugar.codigo)
  const nome = cod && CAPITAIS[cod]
  if (!nome) return null
  const i = CIDADES.findIndex((n) => sem(n) === sem(nome))
  return i >= 0 ? { cid: i + 1, nome: CIDADES[i] } : null
}

async function coletarVigitel(lugar, { antigo } = {}) {
  const cap = capitalDe(lugar)
  if (!cap) throw new Error(`O Vigitel só pesquisa as 27 capitais; ${lugar.nome} não é capital.`)
  const zip = acharZip(await pegar(PAGINA, true))
  if (!zip) throw new Error('Não achei o arquivo de microdados do Vigitel na página do Ministério.')
  const url = new URL(zip.nome, PAGINA).toString()
  let soma
  if (antigo && antigo.arquivo === url && antigo.somas) soma = antigo.somas
  const base = { fonte: 'Ministério da Saúde, Vigitel (microdados com peso)', arquivo: url }
  if (!soma) {
    const { buf } = await pegar(url, false)
    const stream = await new Promise((ok, erro) => yauzl.fromBuffer(buf, { lazyEntries: true }, (e, z) => {
      if (e) return erro(e)
      z.on('entry', (en) => {
        if (!/\.csv$/i.test(en.fileName)) return z.readEntry()
        z.openReadStream(en, (e2, s) => (e2 ? erro(e2) : ok(s)))
      })
      z.on('end', () => erro(new Error('O zip do Vigitel veio sem CSV.')))
      z.readEntry()
    }))
    stream.setEncoding('latin1')
    soma = await somar(readline.createInterface({ input: stream, crlfDelay: Infinity }), zip.ate - ANOS_SERIE - 1)
  }
  const r = resumir(soma, cap.cid)
  if (!r.indicadores.length) throw new Error(`O Vigitel não trouxe dados de ${cap.nome}.`)
  const ob = r.indicadores.find((i) => i.id === 'obesid_i') || r.indicadores[0]
  return {
    ...base, valor: ob.valor, unidade: '%', ano: r.ano, capital: cap.nome, indicadores: r.indicadores,
    rotulo: `Fatores de risco em ${cap.nome} (Vigitel)`, periodo_rotulo: `${r.ano}, adultos de ${cap.nome}`,
    ...(lugar.tipo === 'estado' ? { aviso: `O Vigitel só pesquisa as capitais; os números são de ${cap.nome}.` } : {}),
    somas: soma,
  }
}

module.exports = { coletarVigitel, acharZip, campos, somar, resumir, capitalDe, CIDADES, INDICADORES }
