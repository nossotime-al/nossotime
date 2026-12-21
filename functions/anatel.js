/*
 * Mapa da gestão, Economia e infraestrutura (21/12): internet fixa (banda larga) da Anatel, dados abertos.
 * Um zip de ~1 GB (www.anatel.gov.br/dadosabertos/paineis_de_dados/acessos/acessos_banda_larga_fixa.zip) com um CSV por
 * ano; o robô lê só o índice do zip e baixa por pedaço (Range) dois arquivos: Densidade_Banda_Larga_Fixa.csv (acessos por
 * 100 domicílios, por mês, de cada cidade, UF e Brasil) e o do ano corrente "_Colunas" (acessos por empresa, meio de
 * acesso e velocidade, um mês por coluna). Só contagens; CNPJ das empresas não é guardado.
 */
const zlib = require('zlib')
const ZIP = 'https://www.anatel.gov.br/dadosabertos/paineis_de_dados/acessos/acessos_banda_larga_fixa.zip'
const LEITURA = 1
const num = (t) => { const n = Number(String(t || '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
const numPonto = (t) => { const n = Number(String(t || '').replace(',', '.')); return Number.isFinite(n) ? n : null }

async function intervalo(ini, fim) {
  let erro
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(ZIP, { headers: { Range: `bytes=${ini}-${fim}` }, signal: AbortSignal.timeout(10 * 60e3) })
      if (r.status !== 206 && r.status !== 200) throw new Error(`a Anatel respondeu ${r.status}`)
      return { buf: Buffer.from(await r.arrayBuffer()), total: Number(String(r.headers.get('content-range') || '').split('/')[1]) || null, data: r.headers.get('last-modified') || '' }
    } catch (e) { erro = e; await new Promise((ok) => setTimeout(ok, 5000 * t)) }
  }
  throw erro
}

/** Índice do zip: [{ nome, comp, off, metodo, nLen }] e a data do arquivo. */
async function indice() {
  const { lerIndice } = require('./enem')
  const cab = await intervalo(0, 0)
  const total = cab.total
  if (!total) throw new Error('a Anatel não disse o tamanho do arquivo')
  const ini = Math.max(0, total - 300000)
  const fim = await intervalo(ini, total - 1)
  let r = lerIndice(fim.buf, ini)
  if (r.precisa) { const cd = await intervalo(r.precisa.ini, r.precisa.ini + r.precisa.tam - 1); r = { entradas: require('./enem').entradas(cd.buf) } }
  return { entradas: r.entradas, data: cab.data, total }
}

/** Baixa e descomprime uma entrada do zip. */
async function entrada(e) {
  const { buf } = await intervalo(e.off, e.off + 30 + e.nLen + 1024 + e.comp)
  const ini = 30 + buf.readUInt16LE(26) + buf.readUInt16LE(28)
  const corpo = buf.subarray(ini, ini + e.comp)
  return (e.metodo === 8 ? zlib.inflateRawSync(corpo) : corpo).toString('utf8').replace(/^\uFEFF/, '')
}

/** Densidade (acessos por 100 domicílios): último mês da cidade, UF e Brasil, ranking no estado e série anual. */
function lerDensidade(texto, uf, cod) {
  const linhas = texto.split(/\r?\n/)
  const h = linhas[0].split(';').map((x) => x.trim().toLowerCase())
  const p = (re) => h.findIndex((x) => re.test(x))
  const ix = { ano: p(/^ano$/), mes: p(/^m[eê]s$/), uf: p(/^uf$/), mun: p(/munic/), cod: p(/ibge/), dens: p(/^densidade$/), nivel: p(/n[ií]vel/) }
  if (Object.values(ix).some((i) => i < 0)) throw new Error(`colunas da densidade da Anatel não reconhecidas: ${linhas[0].slice(0, 160)}`)
  let ultimo = 0
  const linhasOk = []
  for (let i = 1; i < linhas.length; i++) {
    const c = linhas[i].split(';')
    if (c.length < 7) continue
    const per = Number(c[ix.ano]) * 100 + Number(c[ix.mes])
    const nivel = c[ix.nivel].trim().toLowerCase()
    const ehUf = nivel === 'uf' && c[ix.uf] === uf
    const ehBr = nivel === 'brasil'
    const ehMunUf = nivel.startsWith('munic') && c[ix.uf] === uf
    if (!ehUf && !ehBr && !ehMunUf) continue
    if (per > ultimo) ultimo = per
    linhasOk.push({ per, nivel: ehBr ? 'br' : ehUf ? 'uf' : 'mun', cod: c[ix.cod], nome: c[ix.mun].replace(/^"|"$/g, ''), v: numPonto(c[ix.dens]) })
  }
  const doUltimo = linhasOk.filter((l) => l.per === ultimo)
  const cidades = doUltimo.filter((l) => l.nivel === 'mun' && l.v != null).sort((a, b) => b.v - a.v)
  const eu = cod ? cidades.find((l) => l.cod === String(cod)) : null
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10)
  const serieDe = (filtro) => {
    const porAno = new Map()
    for (const l of linhasOk.filter(filtro)) { const a = Math.floor(l.per / 100); if (!porAno.has(a) || porAno.get(a).per < l.per) porAno.set(a, l) }
    // 21/12: o arquivo tem buracos (2023-2025 sem a cidade) e meses quase zerados (dez/2025 a mar/2026): ficam de fora
    const pontos = [...porAno.entries()].sort((a, b) => a[0] - b[0]).map(([ano, l]) => ({ ano, valor: r1(l.v) }))
    const maior = Math.max(0, ...pontos.map((x) => x.valor || 0))
    return pontos.filter((x) => x.valor != null && x.valor >= 0.1 * maior).slice(-8)
  }
  return {
    periodo: ultimo,
    cidade: eu ? r1(eu.v) : null,
    posicao: eu ? cidades.indexOf(eu) + 1 : null, cidades: cidades.length,
    estado: r1((doUltimo.find((l) => l.nivel === 'uf') || {}).v),
    brasil: r1((doUltimo.find((l) => l.nivel === 'br') || {}).v),
    maiores: cidades.slice(0, 5).map((l) => ({ nome: l.nome, valor: r1(l.v) })),
    menores: cidades.slice(-5).reverse().map((l) => ({ nome: l.nome, valor: r1(l.v) })),
    serie: serieDe(cod ? (l) => l.nivel === 'mun' && l.cod === String(cod) : (l) => l.nivel === 'uf'),
  }
}

/** Acessos do último mês com dado (cidade ou estado): total, % fibra, % acima de 34 Mbps, empresas e as maiores. */
function lerAcessos(texto, uf, cod) {
  const linhas = texto.split(/\r?\n/)
  const h = linhas[0].split(';').map((x) => x.trim())
  const meses = h.map((x, i) => [x, i]).filter(([x]) => /^\d{4}-\d{2}$/.test(x))
  const p = (re) => h.findIndex((x) => re.test(x.toLowerCase()))
  const ix = { uf: p(/^uf$/), cod: p(/ibge/), meio: p(/meio de acesso/), faixa: p(/faixa de velocidade/), grupo: p(/grupo econ/), empresa: p(/^empresa$/) }
  if (!meses.length || Object.values(ix).some((i) => i < 0)) throw new Error(`colunas de acessos da Anatel não reconhecidas: ${linhas[0].slice(0, 160)}`)
  const somaMes = new Array(meses.length).fill(0)
  const linhasLugar = []
  for (let i = 1; i < linhas.length; i++) {
    const c = linhas[i].split(';')
    if (c[ix.uf] !== uf || (cod && c[ix.cod] !== String(cod))) continue
    linhasLugar.push(c)
    meses.forEach(([, j], k) => { somaMes[k] += num(c[j]) || 0 })
  }
  let k = meses.length - 1
  while (k > 0 && somaMes[k] === 0) k--
  const col = meses[k][1]
  let total = 0, fibra = 0, rapida = 0
  const grupos = new Map()
  for (const c of linhasLugar) {
    const n = num(c[col]) || 0
    if (!n) continue
    total += n
    if (/fibra/i.test(c[ix.meio])) fibra += n
    if (/>\s*34/.test(c[ix.faixa])) rapida += n
    const g = (c[ix.grupo] && !/^outros$/i.test(c[ix.grupo].trim()) ? c[ix.grupo] : c[ix.empresa]).trim()
    grupos.set(g, (grupos.get(g) || 0) + n)
  }
  const pct = (v) => (total ? Math.round((1000 * v) / total) / 10 : null)
  const top = [...grupos.entries()].sort((a, b) => b[1] - a[1])
  return {
    mes: meses[k][0], total, fibra_pct: pct(fibra), acima_34_pct: pct(rapida), empresas: top.length,
    maiores: top.slice(0, 5).map(([nome, n]) => ({ nome, acessos: n, pct: pct(n) })),
    inicio_ano: k > 0 ? { mes: meses[0][0], total: somaMes[0] } : null,
  }
}

async function coletarAnatel(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const idx = await indice()
  const chave = `${idx.total}|${idx.data}`
  if (antigo && antigo.arquivo === chave && antigo.leitura === LEITURA && antigo.densidade) return { ...antigo }
  const dens = idx.entradas.find((e) => /^densidade_banda_larga_fixa\.csv$/i.test(e.nome))
  const anos = idx.entradas.map((e) => (e.nome.match(/_(\d{4})_colunas\.csv$/i) || [])[1]).filter(Boolean).map(Number)
  const ano = Math.max(...anos)
  const col = idx.entradas.find((e) => new RegExp(`_${ano}_colunas\\.csv$`, 'i').test(e.nome))
  if (!dens || !col) throw new Error(`o zip da Anatel mudou (arquivos: ${idx.entradas.map((e) => e.nome).slice(-6).join(', ')})`)
  const cod = lugar.tipo === 'municipio' ? String(lugar.codigo) : null
  const densidade = lerDensidade(await entrada(dens), lugar.uf, cod)
  const acessos = lerAcessos(await entrada(col), lugar.uf, cod)
  const per = String(densidade.periodo)
  return {
    valor: cod ? densidade.cidade : densidade.estado, unidade: 'acessos por 100 domicílios', arquivo: chave, leitura: LEITURA,
    fonte: 'Anatel, dados abertos de banda larga fixa', ano: Number(per.slice(0, 4)),
    periodo_rotulo: `${per.slice(4)}/${per.slice(0, 4)}`, rotulo: `Internet fixa em ${lugar.nome}`,
    densidade, acessos,
  }
}

module.exports = { coletarAnatel, lerDensidade, lerAcessos }
