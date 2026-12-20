/*
 * Ler mapa por cidade de dentro de um PDF (dono 19/12: "o robô não consegue tirar print e separar por cidade?").
 * Os boletins trazem mapas pintados por faixa (ex.: incidência de dengue "100 a 299,9") sem o nome das cidades.
 * O robô:
 *  1) tira a imagem do mapa de dentro do PDF (os pontos da figura, como um print);
 *  2) encaixa por cima o mapa oficial do IBGE com as cidades do estado (procura o tamanho e a posição em que as divisas
 *     do IBGE caem em cima das linhas escuras da figura);
 *  3) lê a cor do miolo de cada cidade e acha a faixa da legenda (as caixinhas coloridas da própria figura, de cima
 *     para baixo, na mesma ordem dos rótulos da legenda).
 * Se o encaixe ficar ruim ou a legenda não tiver o número de caixinhas esperado, não grava nada (melhor sem dado do
 * que dado errado). Sem IA e sem custo: só a malha gratuita do IBGE (servicodados.ibge.gov.br).
 */
const IBGE = 'https://servicodados.ibge.gov.br/api/v3/malhas'

const cacheMalha = new Map()
/** Cidades do estado (código IBGE de 2 números) com o contorno: [{ codigo, aneis: [[[lon, lat]...]...] }] */
async function malhaDoEstado(ufCodigo, buscar = fetch) {
  if (cacheMalha.has(ufCodigo)) return cacheMalha.get(ufCodigo)
  const p = (async () => {
    const r = await buscar(`${IBGE}/estados/${ufCodigo}?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=intermediaria`, { signal: AbortSignal.timeout(60000) })
    if (!r.ok) throw new Error(`Malha do IBGE respondeu ${r.status}`)
    return deGeoJson(await r.json())
  })()
  cacheMalha.set(ufCodigo, p)
  p.catch(() => cacheMalha.delete(ufCodigo))
  return p
}
function deGeoJson(g) {
  return (g.features || []).map((f) => {
    const geo = f.geometry || {}
    const polys = geo.type === 'Polygon' ? [geo.coordinates] : geo.type === 'MultiPolygon' ? geo.coordinates : []
    return { codigo: String(f.properties && f.properties.codarea), aneis: polys.map((p) => p[0]) }
  }).filter((c) => c.aneis.length)
}

/* ------------------------------------------------------------------ imagem */
/** Imagens grandes de uma página do PDF, na ordem em que são desenhadas: [{ largura, altura, rgb(x, y) }] */
async function imagensDaPagina(doc, pagina, { minLargura = 400 } = {}) {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const page = await doc.getPage(pagina)
  const ops = await page.getOperatorList()
  const saida = []
  for (let i = 0; i < ops.fnArray.length; i++) {
    if (ops.fnArray[i] !== pdfjs.OPS.paintImageXObject) continue
    const nome = ops.argsArray[i][0]
    const img = await new Promise((ok) => page.objs.get(nome, ok)).catch(() => null)
    if (!img || !img.data || img.width < minLargura) continue
    const canais = img.data.length / (img.width * img.height)
    if (canais !== 3 && canais !== 4) continue
    saida.push(comoImagem(img.width, img.height, img.data, canais))
  }
  return saida
}
function comoImagem(largura, altura, data, canais = 3) {
  return { largura, altura, rgb: (x, y) => { const i = (y * largura + x) * canais; return [data[i], data[i + 1], data[i + 2]] } }
}

// linha de divisa: escura e cinza (a cor de uma cidade pode ser escura, como o verde de "mais de 500", sem ser linha)
const escuro = (c) => Math.max(c[0], c[1], c[2]) < 120 && Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 45
// para o encaixe: qualquer ponto escuro (as bordas das linhas borram com a cor da cidade)
const linha = (c) => Math.max(c[0], c[1], c[2]) < 120
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/* ------------------------------------------------------------------ legenda */
/**
 * Caixinhas da legenda: retângulos pequenos com borda escura e miolo de uma cor só, empilhados na vertical.
 * Devolve as cores de cima para baixo.
 */
function legenda(img) {
  const { largura: W, altura: H } = img
  const achadas = []
  for (let y = 2; y < H - 2; y++) {
    // trechos da linha com a mesma cor (14 a 50 pontos) com cor bem diferente logo antes e logo depois (a borda da
    // caixinha: escura na caixa clara, mais clara na caixa escura)
    let ini = 0
    const lim = Math.floor(W * 0.45)
    for (let x = 1; x <= lim; x++) {
      if (x < lim && dist(img.rgb(x, y), img.rgb(x - 1, y)) <= 35) continue
      const larg = x - ini
      if (larg >= 14 && larg <= 50 && ini >= 2) {
        const meio = img.rgb(ini + Math.floor(larg / 2), y)
        const borda = (a, b) => Math.max(dist(img.rgb(a, y), meio), dist(img.rgb(b, y), meio)) > 30
        if (borda(ini - 1, ini - 2) && borda(Math.min(W - 1, x), Math.min(W - 1, x + 1))) achadas.push({ x: ini, y, larg, cor: meio })
      }
      ini = x
    }
  }
  // junta as linhas da mesma caixinha (mesmo x, mesma largura, linhas seguidas)
  const caixas = []
  for (const a of achadas) {
    const c = caixas.find((b) => Math.abs(b.x - a.x) <= 3 && Math.abs(b.larg - a.larg) <= 4 && a.y - b.y2 <= 3 && dist(b.cor, a.cor) < 40)
    if (c) { c.y2 = a.y; c.cores.push(a.cor) } else caixas.push({ x: a.x, larg: a.larg, y1: a.y, y2: a.y, cor: a.cor, cores: [a.cor] })
  }
  // cor da caixinha: a do meio (as linhas de cima e de baixo borram junto da borda)
  for (const c of caixas) c.cor = [0, 1, 2].map((q) => c.cores.map((k) => k[q]).sort((u, v) => u - v)[Math.floor(c.cores.length / 2)])
  const boas = caixas.filter((c) => c.y2 - c.y1 >= 3 && c.y2 - c.y1 <= 25 && c.y2 - c.y1 < c.larg)
  // a legenda é a maior pilha de caixas alinhadas pela esquerda
  const pilhas = new Map()
  for (const c of boas) { const k = [...pilhas.keys()].find((x) => Math.abs(x - c.x) <= 3) ?? c.x; (pilhas.get(k) || pilhas.set(k, []).get(k)).push(c) }
  // a legenda é a pilha com mais cores diferentes (pilhas de branco puro são vãos entre letras ou cidades brancas)
  const cores = (l) => l.reduce((u, c) => (u.some((k) => dist(k, c.cor) < 25) ? u : [...u, c.cor]), []).length
  const pilha = [...pilhas.values()].sort((a, b) => cores(b) - cores(a) || b.length - a.length)[0] || []
  // a mesma caixinha partida em duas (uma linha borrada no meio) vira uma só
  return pilha.sort((a, b) => a.y1 - b.y1).map((c) => c.cor).filter((c, i, l) => i === 0 || dist(c, l[i - 1]) >= 25)
}

/* ------------------------------------------------------------------ encaixe */
function projetar(cidades) {
  let lat0 = 0, n = 0
  for (const c of cidades) for (const a of c.aneis) for (const p of a) { lat0 += p[1]; n++ }
  const k = Math.cos(((lat0 / n) * Math.PI) / 180)
  return cidades.map((c) => ({ codigo: c.codigo, aneis: c.aneis.map((a) => a.map(([lon, lat]) => [lon * k, -lat])) }))
}
/** Máscara das linhas escuras engrossada (raio r) para o encaixe tolerar 1 ou 2 pontos de diferença. */
function mascara(img, r) {
  const { largura: W, altura: H } = img
  const m = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (linha(img.rgb(x, y))) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const X = x + dx, Y = y + dy
      if (X >= 0 && Y >= 0 && X < W && Y < H) m[Y * W + X] = 1
    }
  }
  return m
}
function pontosDasDivisas(proj, passo) {
  const pts = []
  for (const c of proj) for (const a of c.aneis) for (let i = 1; i < a.length; i++) {
    const [x0, y0] = a[i - 1], [x1, y1] = a[i]
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / passo))
    for (let t = 0; t < n; t++) pts.push([x0 + ((x1 - x0) * t) / n, y0 + ((y1 - y0) * t) / n])
  }
  return pts
}
/** Procura escala e posição em que as divisas do IBGE caem nas linhas escuras. Devolve { s, tx, ty, nota } (nota 0 a 1). */
function encaixar(img, proj) {
  const { largura: W, altura: H } = img
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const c of proj) for (const a of c.aneis) for (const [x, y] of a) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
  const larguraGeo = maxX - minX, alturaGeo = maxY - minY
  const todos = pontosDasDivisas(proj, larguraGeo / 600)
  const amostra = (n) => { const p = []; const d = Math.max(1, Math.floor(todos.length / n)); for (let i = 0; i < todos.length; i += d) p.push(todos[i]); return p }
  const nota = (m, pts, s, tx, ty, a) => {
    let ok = 0
    for (const [x, y] of pts) { const X = Math.round((x - minX) * s + tx), Y = Math.round((y - minY) * s * a + ty); if (X >= 0 && Y >= 0 && X < W && Y < H && m[Y * W + X]) ok++ }
    return ok / pts.length
  }
  // 1) grosso: máscara grossa, poucos pontos, passos de 4
  const m3 = mascara(img, 3)
  const p1 = amostra(300)
  let melhor = { n: -1 }
  const sMin = (W * 0.5) / larguraGeo, sMax = Math.min(W / larguraGeo, H / alturaGeo) * 1.02
  // o mapa pode ter sido feito em outra projeção: a altura pode esticar ou encolher um pouco (a)
  for (let a = 0.9; a <= 1.12; a += 0.02) for (let s = sMin; s <= sMax; s *= 1.015) {
    const w = larguraGeo * s, h = alturaGeo * s * a
    for (let tx = 0; tx + w <= W + 4; tx += 4) for (let ty = 0; ty + h <= H + 4; ty += 4) {
      const n = nota(m3, p1, s, tx, ty, a)
      if (n > melhor.n) melhor = { n, s, tx, ty, a }
    }
  }
  // 2) fino: máscara fina, mais pontos, passos de 1 em volta do melhor
  const m1 = mascara(img, 1)
  const p2 = amostra(2000)
  let fino = { n: -1 }
  for (let a = melhor.a - 0.015; a <= melhor.a + 0.015; a += 0.005) for (let s = melhor.s / 1.02; s <= melhor.s * 1.02; s *= 1.004) {
    for (let tx = melhor.tx - 6; tx <= melhor.tx + 6; tx++) for (let ty = melhor.ty - 6; ty <= melhor.ty + 6; ty++) {
      const n = nota(m1, p2, s, tx, ty, a)
      if (n > fino.n) fino = { n, s, tx, ty, a }
    }
  }
  return { s: fino.s, a: fino.a, tx: fino.tx, ty: fino.ty, nota: fino.n, grosso: melhor.n, minX, minY }
}

/* ------------------------------------------------------------------ cor de cada cidade */
function dentro(px, py, anel) {
  let d = false
  for (let i = 0, j = anel.length - 1; i < anel.length; j = i++) {
    const [xi, yi] = anel[i], [xj, yj] = anel[j]
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) d = !d
  }
  return d
}
function distSeg(px, py, [x0, y0], [x1, y1]) {
  const dx = x1 - x0, dy = y1 - y0
  const t = dx || dy ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy))) : 0
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy))
}
/** Ponto bem no miolo da cidade (longe das divisas), em pontos da imagem, e quanto de folga ele tem. */
function miolo(aneisImg) {
  const anel = aneisImg.slice().sort((a, b) => b.length - a.length)[0]
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  for (const [x, y] of anel) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y) }
  let melhor = null
  const passo = Math.max(0.5, Math.min(maxX - minX, maxY - minY) / 12)
  for (let y = minY; y <= maxY; y += passo) for (let x = minX; x <= maxX; x += passo) {
    if (!dentro(x, y, anel)) continue
    let d = Infinity
    for (const a of aneisImg) for (let i = 1; i < a.length; i++) d = Math.min(d, distSeg(x, y, a[i - 1], a[i]))
    if (!melhor || d > melhor.folga) melhor = { x, y, folga: d }
  }
  return melhor
}
function corNoMiolo(img, x, y, r) {
  const cs = []
  for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    const X = Math.round(x + dx), Y = Math.round(y + dy)
    if (X < 0 || Y < 0 || X >= img.largura || Y >= img.altura) continue
    const c = img.rgb(X, Y)
    if (!escuro(c)) cs.push(c)
  }
  if (!cs.length) return null
  return [0, 1, 2].map((k) => cs.map((c) => c[k]).sort((a, b) => a - b)[Math.floor(cs.length / 2)])
}

/**
 * Lê um mapa: faixa de cada cidade. rotulos = textos da legenda de cima para baixo.
 * Devolve { cidades: [{ codigo, faixa, rotulo }], nota, lidas, sem_cor } ou lança erro (encaixe ruim, legenda diferente).
 */
function lerMapa(img, cidadesGeo, rotulos, { notaMinima = 0.5 } = {}) {
  const cores = legenda(img)
  if (cores.length !== rotulos.length) throw new Error(`A legenda do mapa tem ${cores.length} faixas e o robô esperava ${rotulos.length}`)
  const proj = projetar(cidadesGeo)
  const e = encaixar(img, proj)
  if (e.nota < notaMinima) throw new Error(`O mapa do boletim não encaixou no mapa do IBGE (acerto de ${Math.round(e.nota * 100)}%)`)
  const paraImg = ([x, y]) => [(x - e.minX) * e.s + e.tx, (y - e.minY) * e.s * e.a + e.ty]
  const cidades = []
  let semCor = 0
  for (const c of proj) {
    const aneis = c.aneis.map((a) => a.map(paraImg))
    const m = miolo(aneis)
    const cor = m && corNoMiolo(img, m.x, m.y, Math.max(1, Math.min(3, Math.floor(m.folga) - 1)))
    if (!cor) { semCor++; continue }
    const dists = cores.map((k) => dist(k, cor))
    const i = dists.indexOf(Math.min(...dists))
    if (dists[i] > 45) { semCor++; continue }
    cidades.push({ codigo: c.codigo, faixa: i, rotulo: rotulos[i] })
  }
  if (cidades.length < proj.length * 0.9) throw new Error(`O robô só leu a cor de ${cidades.length} de ${proj.length} cidades no mapa`)
  return { cidades, nota: Math.round(e.nota * 1000) / 1000, lidas: cidades.length, sem_cor: semCor }
}

module.exports = { malhaDoEstado, deGeoJson, imagensDaPagina, comoImagem, legenda, lerMapa, _paraTeste: { encaixar, projetar, miolo, dentro } }
