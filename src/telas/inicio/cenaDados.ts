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
export type LugarDado = { i: number; x: number; y: number; w: number; h: number; f: number; fn: number; g: number; papel: 'foco' | 'lado' | 'celula' }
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
