/*
 * Onde fica cada número dos Dados públicos em cada layout, e por onde passa a fita dele (dono 24/12).
 * Só conta de lugar, sem tela: as travas testam que nada sai da tela nem passa por cima de outro.
 */
import type { LayoutDados } from '../../lib/layoutInicio'
import type { Fita } from './fitas'
import { porOnde } from './fitas'
import { lim, mix, N, type Ponto } from './cenaPalco'

export type VistaDados = Exclude<LayoutDados, 'pagina'> | 'pente'
export type AreaDados = { W: number; H: number; u: number; topo: number; piso: number }
/** canto, largura e altura do lugar; f = letra do número, fn = letra do nome, g = vão do número até o nome (é onde a fita passa) */
export type LugarDado = { i: number; x: number; y: number; w: number; h: number; f: number; fn: number; g: number; papel: 'foco' | 'lado' | 'celula'; /** o texto encosta na direita (lado esquerdo da Órbita) */ dir?: boolean; /** quantas linhas o nome e a frase podem ter */ nl?: number; pl?: number; /** Cidade: o prédio dele, com o lado de cada janela e quantas fileiras */ predio?: { w: number; h: number; cel: number; fil: number } }
export type CenaDado = { lugares: LugarDado[]; fitas: Fita[]; /** pontos da história */ pontos: { x: number; y: number; k: number; escrito: boolean; previsto?: boolean; /** de que lado escrever o valor e o mês, para a fita não passar por cima */ jeito?: 'pico' | 'vale' | 'sobe' | 'desce'; /** quanto o último valor, que é maior, sobe para não encostar no vizinho */ sobe?: number }[]; metaY?: number; /** onde o nome da linha fica longe da fita */ metaX?: number; /** os dentes do pente: onde ficam e de que altura a que altura */ dentes?: { x: number; w: number; y1: number; y2: number } }

/** Largura do número escrito, em letras de tamanho 1 (negrito, algarismos de largura fixa; ↑ é o lugar da seta). */
export const larguraDe = (t: string) => [...t].reduce((s, c) => s + (c === '↑' ? 0.78 : /[.,:;'|il ]/.test(c) ? 0.27 : /[%mMW]/.test(c) ? 0.9 : 0.6), 0) || 0.6
const cabeEm = (t: string, w: number) => w / larguraDe(t)

/** Nascente: o número principal à esquerda; as fitas passam por baixo dele e abrem, uma para cada outro número. */
export function posesNascente(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo
  const k = Math.min(n - 1, 7, Math.floor(alto / (92 * u))), w = W * 0.42, x = 40 * u
  const esp = k ? lim((66 * u) / k, 6 * u, 15 * u) : 20 * u, vao = 3 * u, g = Math.max(1, k) * (esp + vao) + 20 * u
  const f = lim(Math.min(cabeEm(valores[foco], w * 0.96), alto * 0.3), 30 * u, 178 * u)
  const y = Math.max(a.topo, a.topo + (alto - f - g - 252 * u) * 0.42)
  const lugares: LugarDado[] = [{ i: foco, x, y, w, h: a.piso - y, f, fn: 25 * u, g, papel: 'foco' }], fitas: Fita[] = []
  const base = y + f + 10 * u, xl = W * 0.655, passo = k ? Math.min(alto / k, 132 * u) : 0, y0 = a.topo + (alto - passo * k) / 2
  if (!k) fitas.push({ id: String(foco), cor: String(foco), pts: porOnde([[-30, base + esp / 2, esp, 1], [W * 0.5, base + esp / 2, esp, 1], [W + 30, a.topo + alto * 0.4, esp * 1.5, 1]]) })
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, wl = W - xl - 36 * u, fl = Math.min(44 * u, passo * 0.46, cabeEm(valores[i] || '0', wl)), yl = y0 + passo * j + (passo - fl - 46 * u) / 2, yb = base + j * (esp + vao) + esp / 2, yf = yl + fl * 0.52
    lugares.push({ i, x: xl, y: yl, w: wl, h: fl + 46 * u, f: fl, fn: 16 * u, g: 3 * u, papel: 'lado' })
    fitas.push({ id: String(i), cor: String(i), pts: porOnde([[-30, yb, esp, 1], [x + w * 0.98, yb, esp, 1], [xl - 24 * u, yf, esp, 1], [xl - 16 * u, yf, esp, 1]]) })
  }
  return { lugares, fitas, pontos: [] }
}

/** Quantos casos o pente mostra de uma vez. */
export const casosNoPente = (a: AreaDados) => Math.max(1, Math.min(6, Math.floor((a.piso - a.topo) / (92 * a.u))))
/** O pente: o primeiro item é o total. A fita de cada caso tem a grossura do dinheiro dele, passa pelos dentes e se separa. */
export function posesPente(valores: string[], pesos: number[], inicio: number, a: AreaDados): CenaDado {
  const { W, u } = a, alto = a.piso - a.topo, quais = valores.map((_, i) => i).slice(1 + inicio, 1 + inicio + casosNoPente(a)), k = quais.length, soma = quais.reduce((s, i) => s + (pesos[i] || 0), 0) || 1
  const faixa = Math.min(118 * u, alto * 0.2), vao = 4 * u, esp = quais.map((i) => Math.max(3.5 * u, ((pesos[i] || 0) / soma) * faixa)), g = (k ? esp.reduce((s, e) => s + e + vao, 0) : 22 * u) + 20 * u
  const x = 40 * u, w = W * 0.4, f = lim(Math.min(cabeEm(valores[0], w * 0.96), alto * 0.27), 30 * u, 150 * u), y = Math.max(a.topo, a.topo + (alto - f - g - 170 * u) * 0.45)
  const lugares: LugarDado[] = [{ i: 0, x, y, w, h: a.piso - y, f, fn: 25 * u, g, papel: 'foco' }], fitas: Fita[] = []
  const xl = W * 0.66, passo = k ? Math.min(alto / k, 132 * u) : 0, y0 = a.topo + (alto - passo * k) / 2, wl = W - xl - 36 * u, xd = W * 0.455, base = y + f + 10 * u
  let yb = base
  quais.forEach((i, j) => {
    const fl = Math.min(40 * u, passo * 0.44, cabeEm(valores[i] || '0', wl)), yl = y0 + passo * j + (passo - fl - 46 * u) / 2, yf = yl + fl * 0.52, e = esp[j], m = yb + e / 2, fino = Math.min(e, 30 * u)
    lugares.push({ i, x: xl, y: yl, w: wl, h: fl + 46 * u, f: fl, fn: 16 * u, g: 3 * u, papel: 'lado' })
    fitas.push({ id: String(i), cor: String(i), pts: Array.from({ length: N }, (_, q) => {
      // quase todos os pontos ficam na curva: é onde a fita afina, e assim ela sai lisa
      const t = lim((q - 3) / (N - 4)), s = t * t * (3 - 2 * t), x0 = xd + 40 * u
      return [q < 3 ? mix(-30, x0, q / 3) : mix(x0, xl - 14 * u - fino / 2, t), mix(m, yf, s), mix(e, fino, s), 1] as Ponto
    }) })
    yb += e + vao
  })
  return { lugares, fitas, pontos: [], dentes: k ? { x: xd - 14 * u, w: 56 * u, y1: base - 34 * u, y2: yb + 30 * u } : undefined }
}

/** Passa por todos os pontos, sem subir nem descer além deles (a fita não inventa valor entre um e outro). */
export function peloCaminho(p: [number, number][], larg: number, o = 1): Ponto[] {
  const n = p.length, d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])), m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i])))
  // cada ponto do dado cai em cima de um ponto da fita
  const em = p.map((_, i) => Math.round((i * (N - 1)) / (n - 1)))
  return Array.from({ length: N }, (_, j) => {
    let i = 0; while (i < n - 2 && j > em[i + 1]) i++
    const t = (j - em[i]) / (em[i + 1] - em[i]), h = p[i + 1][0] - p[i][0], t2 = t * t, t3 = t2 * t
    return [p[i][0] + h * t, (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1], larg, o] as Ponto
  })
}

/** História: um número por vez. Com série, a fita é o caminho do número; sem série, ela leva de um número ao outro. */
export function posesHistoria(valores: string[], foco: number, a: AreaDados, serie?: number[], previsto?: number, meta?: number): CenaDado {
  const { W, u } = a, alto = a.piso - a.topo, n = valores.length, x = 40 * u
  const f = lim(Math.min(cabeEm(valores[foco], W * 0.44), alto * 0.24), 30 * u, 150 * u)
  const lugares: LugarDado[] = [{ i: foco, x, y: a.topo, w: W - 80 * u, h: f + 92 * u, f, fn: 23 * u, g: 18 * u, papel: 'foco' }]
  const y1 = a.topo + f + 156 * u, y2 = a.piso - 44 * u
  if (serie && serie.length > 1) {
    const todos = [...serie, ...(previsto != null ? [previsto] : []), ...(meta != null ? [meta] : [])], mi = Math.min(...todos), ma = Math.max(...todos)
    const passos = serie.length - 1 + (previsto != null ? 1 : 0), xi = 84 * u, xf = W - 96 * u, yy = (v: number) => (ma === mi ? (y1 + y2) / 2 : y2 - ((v - mi) / (ma - mi)) * (y2 - y1))
    const p = serie.map((v, i) => [xi + ((xf - xi) * i) / passos, yy(v)] as [number, number]), cada = Math.max(1, Math.ceil((106 * u) / ((xf - xi) / passos))), ult = serie.length - 1
    const pontos: CenaDado['pontos'] = p.map(([px, py], i) => ({ x: px, y: py, k: i, escrito: (ult - i) % cada === 0 }))
    pontos.forEach((q, i) => {
      const dy = [p[i - 1]?.[1], p[i + 1]?.[1] ?? (previsto != null ? yy(previsto) : undefined)].map((v) => (v == null ? 0 : v - q.y)), alto = dy.map((v) => v < -40 * u), baixo = dy.map((v) => v > 40 * u)
      q.jeito = alto.some(Boolean) ? (baixo[0] ? 'sobe' : baixo[1] ? 'desce' : 'vale') : baixo.some(Boolean) ? 'pico' : undefined
    })
    const viz = pontos[ult - cada], cai = viz ? pontos[ult].y - viz.y : 99 * u
    if (viz && viz.jeito !== 'vale' && viz.x > pontos[ult].x - 150 * u && cai > -30 * u && cai < 30 * u) pontos[ult].sobe = Math.max(0, cai + 20 * u)
    const fitas: Fita[] = [{ id: 'serie', cor: String(foco), pts: peloCaminho(p, 20 * u) }], fita = fitas[0].pts
    if (previsto != null) { const q: [number, number] = [xf, yy(previsto)]; pontos.push({ x: q[0], y: q[1], k: -1, escrito: true, previsto: true }); fitas.push({ id: 'prev', cor: String(foco), pts: peloCaminho([p[ult], q], 20 * u, 0.34) }) }
    if (meta == null) return { lugares, fitas, pontos }
    // o nome da linha vai para o trecho em que a fita e os valores passam mais longe dele
    const yt = yy(meta) - 14 * u, folga = (c: number) => Math.min(150 * u, ...[...fita, ...pontos.filter((q) => q.escrito).map((q) => [q.x, q.y + (q.jeito === 'vale' ? 26 : -26) * u])].filter((q) => Math.abs(q[0] - c) < 105 * u).map((q) => Math.abs(q[1] - yt)))
    const onde = Array.from({ length: 41 }, (_, i) => mix(110 * u, W - 130 * u, i / 40)), metaX = onde.reduce((m, c) => (folga(c) > folga(m) + 1 ? c : m), onde[0])
    return { lugares, fitas, pontos, metaY: yy(meta), metaX }
  }
  // reta embaixo de cada número (não corta o nome) e a curva só no vão entre um e outro
  const k = Math.min(n - 1, Math.max(1, Math.floor((W - 80 * u) / (270 * u)))), cw = (W - 80 * u) / Math.max(1, k), nos: Ponto[] = [[-30, y1 + (y2 - y1) * 0.5, 18 * u, 1]]
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, w = cw * 0.72, fl = Math.min(54 * u, cabeEm(valores[i] || '0', w)), y = y1 + Math.max(0, y2 - y1 - fl - 74 * u) * (j % 2 ? 0.62 : 0.3), xi = x + cw * j + cw * 0.16
    lugares.push({ i, x: xi, y, w, h: fl + 80 * u, f: fl, fn: 16.5 * u, g: 36 * u, papel: 'lado' })
    nos.push([xi - 10 * u, y + fl + 20 * u, 18 * u, 1], [xi + w, y + fl + 20 * u, 18 * u, 1])
  }
  nos.push([W + 30, y1 + (y2 - y1) * 0.2, 18 * u, 1])
  return { lugares, fitas: [{ id: 'serie', cor: String(foco), pts: porOnde(nos) }], pontos: [] }
}

/** Quantos números cabem de uma vez em Números, com letra que se lê de longe. */
function grade(n: number, a: AreaDados) {
  const alto = a.piso - a.topo, larg = a.W - 80 * a.u, cm = Math.min(6, Math.max(1, Math.floor(larg / (232 * a.u)))), rm = Math.max(1, Math.floor(alto / (162 * a.u)))
  const na = Math.min(n, cm * rm)
  let c = cm; for (let k = 1; k <= cm; k++) { const r = Math.ceil(na / k); if (r <= rm && larg / k / (alto / r) < 2.6) { c = k; break } }
  return { c, r: Math.max(1, Math.ceil(na / c)), cabem: c * Math.max(1, Math.min(rm, Math.ceil(na / c))) }
}
export const porTela = (n: number, a: AreaDados) => Math.max(1, grade(n, a).cabem)

/** Números: todos grandes. Em cada linha as fitas entram juntas e cada uma termina embaixo do seu número. */
export function posesNumeros(valores: string[], inicio: number, a: AreaDados): CenaDado {
  const { c, r, cabem } = grade(valores.length, a), { u } = a, ate = Math.min(valores.length, inicio + cabem), lugares: LugarDado[] = [], fitas: Fita[] = []
  const cw = (a.W - 80 * u) / c, ch = (a.piso - a.topo) / r, w = cw - 30 * u, esp = lim((26 * u) / c, 4 * u, 10 * u), g = c * (esp + 2 * u) + 14 * u
  // um tamanho só para todos os números: quem manda é o mais comprido
  const f = lim(Math.min(ch - g - 62 * u, ...valores.slice(inicio, ate).map((v) => cabeEm(v || '0', w))), 20 * u, 96 * u), folga = Math.max(0, (ch - f - g - 62 * u) / 2)
  for (let i = inicio; i < ate; i++) {
    const j = (i - inicio) % c, l = Math.floor((i - inicio) / c), x = 40 * u + cw * j, y = a.topo + ch * l + folga, yb = y + f + 6 * u + (c - 1 - j) * (esp + 2 * u) + esp / 2
    lugares.push({ i, x, y, w, h: f + g + 60 * u, f, fn: 16 * u, g, papel: 'celula' })
    fitas.push({ id: String(i), cor: String(i), pts: porOnde([[-30, yb, esp, 1], [x + w * 0.4, yb, esp, 1], [x + w * 0.86, yb, esp, 1]]) })
  }
  return { lugares, fitas, pontos: [] }
}

/** Origem: cada número é uma caixa à esquerda; as fitas saem delas e se juntam no número principal, à direita. */
export function posesOrigem(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, k = Math.min(n - 1, 8, Math.floor(alto / (74 * u)))
  const x = W * (k ? 0.6 : 0.1), w = W - x - 40 * u, f = lim(Math.min(cabeEm(valores[foco], w), alto * 0.3), 30 * u, 190 * u), y = a.topo + Math.max(0, (alto - f - 250 * u) * 0.4)
  const lugares: LugarDado[] = [{ i: foco, x, y, w, h: a.piso - y, f, fn: 26 * u, g: 14 * u, papel: 'foco' }], fitas: Fita[] = []
  const passo = k ? Math.min(alto / k, 104 * u) : 0, y0 = a.topo + (alto - passo * k) / 2, wl = W * 0.33, h = passo - 14 * u, esp = k ? lim((f * 0.86) / k - 3 * u, 5 * u, 15 * u) : 18 * u
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, yl = y0 + passo * j + 7 * u, ym = yl + h / 2, yf = y + f / 2 + (j - (k - 1) / 2) * (esp + 3 * u)
    lugares.push({ i, x: 40 * u, y: yl, w: wl, h, f: Math.min(36 * u, h * 0.52, cabeEm(valores[i] || '0', wl * 0.46)), fn: 16.5 * u, g: 0, papel: 'lado', nl: h > 58 * u ? 2 : 1 })
    fitas.push({ id: String(i), cor: String(i), pts: porOnde([[40 * u + wl, ym, esp, 1], [40 * u + wl + 26 * u, ym, esp, 1], [x - 40 * u, yf, esp, 1], [x - 22 * u, yf, esp, 1]]) })
  }
  if (!k) fitas.push({ id: String(foco), cor: String(foco), pts: porOnde([[-30, y + f / 2, esp, 1], [x - 50 * u, y + f / 2, esp, 1], [x - 22 * u, y + f / 2, esp, 1]]) })
  return { lugares, fitas, pontos: [] }
}

/** Quantos painéis pequenos cabem ao lado do grande no Mural. */
const noMural = (n: number, a: AreaDados) => { const r = Math.max(1, Math.floor((a.piso - a.topo) / (128 * a.u))), k = Math.min(n - 1, r * 3), c = k <= 0 ? 0 : Math.max(1, Math.min(3, Math.ceil(k / r), k <= 2 ? 1 : k <= 6 ? 2 : 3)); return { k, c: Math.max(c, Math.ceil(k / r)), r: c ? Math.ceil(k / Math.max(c, Math.ceil(k / r))) : 0 } }
/** Mural: a parede inteira de painéis cheios de cor, um grande e os outros encaixados ao lado, sem sobrar buraco. */
export function posesMuralDados(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, vao = 14 * u, m = 40 * u, L = W - 2 * m, { k, c, r } = noMural(n, a)
  const w = k ? L * [0, 0.62, 0.46, 0.36][c] : L, f = lim(Math.min(cabeEm(valores[foco], w - 56 * u), alto * 0.34), 30 * u, 190 * u)
  const lugares: LugarDado[] = [{ i: foco, x: m, y: a.topo, w, h: alto, f, fn: 27 * u, g: 14 * u, papel: 'foco' }], x0 = m + w + vao, lr = L - w - vao, h = (alto - vao * (r - 1)) / Math.max(1, r)
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, l = Math.floor(j / c), q = l === r - 1 ? k - c * (r - 1) : c, cw = (lr - vao * (q - 1)) / q
    lugares.push({ i, x: x0 + (j % c) * (cw + vao), y: a.topo + l * (h + vao), w: cw, h, f: lim(Math.min(cabeEm(valores[i] || '0', cw - 36 * u), h * 0.38), 16 * u, 60 * u), fn: 16 * u, g: 5 * u, papel: 'lado' })
  }
  return { lugares, fitas: [], pontos: [] }
}

/** Órbita: o principal dentro do círculo, e os outros em volta, cada um com o seu pedaço do anel. */
export function posesOrbita(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, cx = W / 2, cy = (a.topo + a.piso) / 2, R = Math.min(alto * 0.49, W * 0.24), esp = 17 * u
  const porLado = Math.max(1, Math.min(4, Math.floor(alto / (116 * u)))), k = Math.min(n - 1, porLado * 2), dir = Math.ceil(k / 2), w0 = R * 1.36, f = lim(Math.min(cabeEm(valores[foco], w0), R * 0.46), 26 * u, 130 * u)
  const h0 = Math.min(R * 1.7, f + 190 * u), lugares: LugarDado[] = [{ i: foco, x: cx - w0 / 2, y: cy - h0 / 2, w: w0, h: h0, f, fn: 20 * u, g: 9 * u, papel: 'foco', pl: R > 250 * u ? 2 : 1 }], fitas: Fita[] = []
  const arco = (t0: number, t1: number): Ponto[] => Array.from({ length: N }, (_, j) => { const t = mix(t0, t1, j / (N - 1)); return [cx + Math.cos(t) * R, cy + Math.sin(t) * R, esp, 1] as Ponto })
  const G = 0.045
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, naDir = j < dir, q = naDir ? dir : k - dir, p = naDir ? j : q - 1 - (j - dir), passo = Math.min(alto / q, 178 * u), yc = cy + (p - (q - 1) / 2) * passo
    const dx = Math.sqrt(Math.max(0, R * R - Math.max(0, Math.abs(yc - cy) - 49 * u) ** 2)), xr = cx + (naDir ? 1 : -1) * (Math.max(dx, R * 0.62) + 34 * u), w = naDir ? W - 40 * u - xr : xr - 40 * u, fl = Math.min(50 * u, passo * 0.4, cabeEm(valores[i] || '0', w)), h = fl + 48 * u
    lugares.push({ i, x: naDir ? xr : 40 * u, y: yc - h / 2, w, h, f: fl, fn: 16.5 * u, g: 4 * u, papel: 'lado', dir: !naDir })
    // cada um tem um pedaço igual do anel, do lado dele
    const t = naDir ? [-Math.PI / 2 + (Math.PI * p) / q, -Math.PI / 2 + (Math.PI * (p + 1)) / q] : [(Math.PI * 3) / 2 - (Math.PI * p) / q, (Math.PI * 3) / 2 - (Math.PI * (p + 1)) / q]
    fitas.push({ id: String(i), cor: String(i), pts: arco(t[0] + (naDir ? G : -G), t[1] - (naDir ? G : -G)) })
  }
  if (k < 2) fitas.push({ id: 'anel', cor: String(foco), pts: arco(k ? Math.PI / 2 + G : -Math.PI / 2, (Math.PI * 3) / 2 - (k ? G : 0)) })
  return { lugares, fitas, pontos: [] }
}

/** Degraus: o principal no degrau mais alto, e os outros descendo um a um. */
export function posesDegraus(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, L = W - 80 * u, um = 210 * u, k = Math.min(n - 1, 5, Math.max(0, Math.floor((L - 390 * u) / um))), w = k ? Math.max(390 * u, L - k * Math.max(um, L * 0.145)) : L, cw = k ? (L - w) / k : 0
  const cai = k ? Math.min((alto * 0.56) / k, 92 * u) : 0, f = lim(Math.min(cabeEm(valores[foco], w - 62 * u), alto * 0.32), 30 * u, 190 * u), lugares: LugarDado[] = [{ i: foco, x: 40 * u, y: a.topo, w, h: alto, f, fn: 26 * u, g: 14 * u, papel: 'foco' }]
  const fitas: Fita[] = [{ id: String(foco), cor: String(foco), pts: porOnde([[40 * u, a.topo, 13 * u, 1], [40 * u + w / 2, a.topo, 13 * u, 1], [40 * u + w, a.topo, 13 * u, 1]]) }]
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, x = 40 * u + w + cw * j, y = a.topo + cai * (j + 1)
    lugares.push({ i, x, y, w: cw, h: a.piso - y, f: lim(Math.min(cabeEm(valores[i] || '0', cw - 38 * u), 60 * u), 16 * u, 60 * u), fn: 16.5 * u, g: 6 * u, papel: 'lado' })
    fitas.push({ id: String(i), cor: String(i), pts: porOnde([[x, y, 13 * u, 1], [x + cw / 2, y, 13 * u, 1], [x + cw, y, 13 * u, 1]]) })
  }
  return { lugares, fitas, pontos: [] }
}

/** Cidade: cada número é um prédio na mesma rua. O principal na frente, com o número por cima, e os outros ao lado, um mais alto que o outro. */
export function posesCidade(valores: string[], foco: number, a: AreaDados): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, m = 40 * u, wp = W * 0.27, xl = m + wp + 34 * u, k = Math.min(n - 1, 5, Math.max(0, Math.floor((W - m - xl) / (150 * u))))
  const f = lim(Math.min(cabeEm(valores[foco], W * 0.44), alto * 0.24), 30 * u, 150 * u), h0 = f + 88 * u
  const predio = (w: number, h: number, ideal: number) => { const cel = w / Math.max(3, Math.round(w / ideal)); return { w, h, cel, fil: Math.max(1, Math.floor((h - 26 * u) / (cel * 1.2))) } }
  const lugares: LugarDado[] = [{ i: foco, x: m, y: a.topo, w: W - 2 * m, h: h0, f, fn: 25 * u, g: 10 * u, papel: 'foco', predio: predio(wp, alto - h0 - 8 * u, 25 * u) }], cw = k ? (W - m - xl) / k : 0, w = cw - 24 * u
  for (let j = 0; j < k; j++) {
    const i = (foco + 1 + j) % n, fl = Math.max(14 * u, Math.min(cabeEm(valores[i] || '0', w), 48 * u)), nome = fl + 62 * u, h = (alto - h0 - 14 * u - nome) * [1, 0.72, 0.88, 0.58, 0.76][j]
    lugares.push({ i, x: xl + cw * j, y: a.piso - h - nome, w, h: h + nome, f: fl, fn: 16.5 * u, g: 5 * u, papel: 'lado', predio: predio(w, h, 20 * u) })
  }
  const rua = (id: string, y: number, e: number, o: number, volta?: boolean): Fita => ({ id, cor: String(foco), pts: porOnde(volta ? [[W + 30, y, e, o], [-30, y, e, o]] : [[-30, y, e, o], [W + 30, y, e, o]]) })
  return { lugares, fitas: [rua('rua', a.piso + 2 * u, 5 * u, 0.96), rua('volta', a.piso + 11 * u, 2.5 * u, 0.5, true)], pontos: [] }
}

/** Capa: a manchete é o número principal com o nome dele, enorme; as chamadas ficam em colunas embaixo. Com título na tela, a manchete é o título e todos vão para as colunas. */
export function posesCapa(valores: string[], foco: number, a: AreaDados, nomes: string[] = [], comTitulo = false): CenaDado {
  const { W, u } = a, n = valores.length, alto = a.piso - a.topo, m = 40 * u, L = W - 2 * m, vao = 40 * u, lugares: LugarDado[] = []
  const coluna = (i: number, x: number, w: number, y: number, papel: LugarDado['papel']) => lugares.push({ i, x, y, w, h: a.piso - y, f: Math.max(14 * u, Math.min(cabeEm(valores[i] || '0', w), 64 * u)), fn: 21 * u, g: 9 * u, papel })
  if (comTitulo) {
    const k = Math.min(n - 1, 4, Math.max(0, Math.floor((L - 330 * u) / (210 * u)))), w0 = k ? Math.max(330 * u, L * 0.3) : L, cw = k ? (L - w0) / k : 0, y = Math.max(a.topo, a.piso - 330 * u)
    coluna(foco, m, k ? w0 - vao : L, y, 'foco')
    for (let j = 0; j < k; j++) coluna((foco + 1 + j) % n, m + w0 + cw * j, cw - (j < k - 1 ? vao : 0), y, 'lado')
    return { lugares, fitas: [{ id: 'regua', cor: String(foco), pts: porOnde([[m, 80 * u, 9 * u, 0.96], [W - m, 80 * u, 9 * u, 0.96]]) }], pontos: [] }
  }
  const k = Math.min(n - 1, 5, Math.max(0, Math.floor(L / (225 * u)))), hc = k ? Math.min(204 * u, alto * 0.38) : 0, w = Math.min(L, W * 0.78), y = a.topo + 24 * u, livre = alto - 24 * u - hc - 150 * u, tudo = larguraDe(valores[foco] + ' ' + (nomes[foco] ?? ''))
  let f = Math.min(132 * u, cabeEm(valores[foco], w)); while (f > 30 * u && Math.ceil((tudo * f * 1.06) / w) * f > livre) f -= 2 * u
  lugares.push({ i: foco, x: m, y, w, h: alto - 24 * u - hc - (k ? 14 * u : 0), f, fn: f, g: 0, papel: 'foco' })
  const cw = k ? L / k : 0
  for (let j = 0; j < k; j++) coluna((foco + 1 + j) % n, m + cw * j, cw - vao, a.piso - hc, 'lado')
  return { lugares, fitas: [{ id: 'regua', cor: String(foco), pts: porOnde([[m, a.topo + 5 * u, 9 * u, 0.96], [W - m, a.topo + 5 * u, 9 * u, 0.96]]) }], pontos: [] }
}
