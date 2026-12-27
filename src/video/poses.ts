/*
 * Onde fica cada pessoa na sala, em cada layout da tela grande (dono 27/12 9h55: "cada layout vai ter o seu modelo").
 * Só conta de lugar, sem tela: as travas conferem que ninguém sai da área nem fica por cima de outro.
 * A primeira é quem está em destaque; as que não couberem viram "+N".
 */
import type { VistaDados } from '../telas/inicio/cenaDados'
import { N, type Ponto } from '../telas/inicio/cenaPalco'
import { porOnde, type Fita } from '../telas/inicio/fitas'

export type VistaSala = Exclude<VistaDados, 'pente'>
export type Area = { W: number; H: number; u: number; topo: number; piso: number }
export type Lugar = { x: number; y: number; w: number; h: number; redondo?: boolean; /** Cidade: a altura do prédio embaixo da pessoa */ predio?: number }
export type CenaSala = { lugares: Lugar[]; fitas: Fita[] }

/** tela: alguém está mostrando a tela, que fica em destaque e inteira (nunca cortada em círculo nem pequena). */
export function posesSala(vista: VistaSala, n: number, a: Area, tela = false): CenaSala {
  const { W, u, topo, piso } = a, alto = piso - topo, m = 40 * u, L = W - 2 * m, v = 14 * u, lugares: Lugar[] = [], fitas: Fita[] = []
  const fita = (i: number, ...p: Ponto[]) => fitas.push({ id: 'f' + i, cor: String(i % 5), pts: porOnde(p) })
  const cabe = (w: number, h: number, r = 16 / 9) => (w / h > r ? { w: h * r, h } : { w, h: w / r }) // o maior quadro na proporção
  const so = () => { const q = cabe(L, alto - 60 * u); lugares.push({ x: (W - q.w) / 2, y: topo + (alto - q.h) / 2, ...q }) }
  if (n < 1) return { lugares, fitas }
  const k = n - 1
  if (tela && vista === 'numeros') { const c = posesSala('mural', n, { ...a, topo: topo + 22 * u }); c.lugares.forEach((l, j) => fita(j, [l.x, topo + 9 * u, l.y > topo + 30 * u ? 0 : 9 * u, 1], [l.x + l.w, topo + 9 * u, l.y > topo + 30 * u ? 0 : 9 * u, 1])); return { lugares: c.lugares, fitas: fitas.filter((f) => f.pts[0][2] > 0) } }
  if (vista === 'numeros') { // todos do mesmo tamanho, cada um com a barra dele em cima
    let c = 1, t = 0
    for (let j = 1; j <= Math.min(n, 6); j++) { const l = Math.min(4, Math.ceil(n / j)), w = (L - v * (j - 1)) / j, h = (alto - 30 * u * l) / l, q = cabe(w, h, 1.6), s = q.w * q.h * Math.min(n, j * l); if (s > t) { t = s; c = j } }
    const l = Math.min(4, Math.ceil(n / c)), w = (L - v * (c - 1)) / c, h = Math.min((alto - 30 * u * l) / l, w / 1.5), y0 = topo + (alto - (h + 30 * u) * l) / 2
    for (let j = 0; j < Math.min(n, c * l); j++) { const x = m + (j % c) * (w + v), y = y0 + Math.floor(j / c) * (h + 30 * u) + 22 * u; lugares.push({ x, y, w, h }); fita(j, [x, y - 13 * u, 9 * u, 1], [x + w, y - 13 * u, 9 * u, 1]) }
    return { lugares, fitas }
  }
  if (vista === 'mural') { // a parede inteira, sem buraco
    if (!k) return { lugares: [{ x: m, y: topo, w: L, h: alto }], fitas }
    const g = 10 * u, q = Math.min(k, 8), c = q <= 2 ? 1 : 2, l = Math.ceil(q / c), wg = L * (c === 1 ? 0.68 : 0.58), w = (L - wg - g * c) / c, h = (alto - g * (l - 1)) / l
    lugares.push({ x: m, y: topo, w: wg, h: alto })
    for (let j = 0; j < q; j++) { const larga = c === 2 && q % 2 === 1 && j === q - 1; lugares.push({ x: m + wg + g + (j % c) * (w + g), y: topo + Math.floor(j / c) * (h + g), w: larga ? w * 2 + g : w, h }) }
    return { lugares, fitas }
  }
  if (vista === 'orbita') { // um no centro, os outros em volta
    const cx = W / 2, cy = (topo + piso) / 2, R = tela ? Math.min(W * 0.31, (alto - 30 * u) * 8 / 9) : Math.min(alto * 0.48, W * 0.23), r = R - 24 * u, q = Math.min(k, 8), lado = Math.ceil(q / 2)
    const pedacos = Math.max(1, q)
    if (tela) { const h = (r * 9) / 8; lugares.push({ x: cx - r, y: cy - h / 2, w: r * 2, h }); for (const s of [-1, 1]) fita(s + 1, [cx - r * 0.7, cy + s * (h / 2 + 11 * u), 10 * u, 1], [cx + r * 0.7, cy + s * (h / 2 + 11 * u), 10 * u, 1]) }
    else lugares.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, redondo: true })
    if (!tela) for (let j = 0; j < pedacos; j++) { const t0 = -Math.PI / 2 + (2 * Math.PI * j) / pedacos + 0.07, t1 = -Math.PI / 2 + (2 * Math.PI * (j + 1)) / pedacos - 0.07; fitas.push({ id: 'f' + j, cor: String(j % 5), pts: Array.from({ length: N }, (_, i) => { const t = t0 + ((t1 - t0) * i) / (N - 1); return [cx + Math.cos(t) * R, cy + Math.sin(t) * R, 13 * u, 1] as Ponto }) }) }
    for (let j = 0; j < q; j++) {
      const dir = j < lado, nl = dir ? lado : q - lado, p = dir ? j : j - lado, passo = alto / nl, d = Math.min(passo - 34 * u, (W / 2 - R - m) * 0.6, 170 * u), yc = topo + passo * (p + 0.5) - 12 * u
      const longe = R + 44 * u + (nl > 1 ? (1 - Math.abs((p + 0.5) / nl - 0.5) * 2) : 0.5) * Math.max(0, W / 2 - m - R - d - 60 * u) * 0.5
      lugares.push({ x: dir ? cx + longe : cx - longe - d, y: yc - d / 2, w: d, h: d, redondo: true })
    }
    return { lugares, fitas }
  }
  if (vista === 'cidade') { // cada pessoa no alto do prédio dela
    const q = Math.min(k, 6, Math.max(1, Math.floor((L * 0.52) / (96 * u)))), wg = q ? L * 0.48 : Math.min(L, alto * 1.5), hg = Math.min(alto * 0.78, wg / 1.5), x0 = q ? m : (W - wg) / 2
    lugares.push({ x: x0, y: topo + 8 * u, w: wg, h: hg, predio: alto - hg - 8 * u })
    const xl = m + wg + 26 * u, cw = q ? (W - m - xl) / q : 0, w = Math.min(cw - 14 * u, 190 * u)
    for (let j = 0; j < q; j++) { const y = topo + 8 * u + alto * [0.16, 0.32, 0.06, 0.24, 0.38, 0.12][j], h = Math.min(w * 1.25, alto * 0.42); lugares.push({ x: xl + cw * j, y, w, h, predio: piso - y - h }) }
    fitas.push({ id: 'rua', cor: '0', pts: porOnde([[-30, piso + 3 * u, 5 * u, 1], [W + 30, piso + 3 * u, 5 * u, 1]]) })
    return { lugares, fitas }
  }
  if (!k) { so(); const y = topo + alto / 2; if (vista !== 'capa') { fita(0, [-30, y, 14 * u, 1], [lugares[0].x, y, 14 * u, 1]); fita(1, [lugares[0].x + lugares[0].w, y, 14 * u, 1], [W + 30, y - 60 * u, 14 * u, 1]) } return { lugares, fitas } }
  if (vista === 'degraus') { // o principal no alto, os outros descendo
    const q = Math.min(k, 5, Math.max(1, Math.floor((L * 0.54) / (110 * u)))), wg = L * 0.46, w = (L - wg) / q - v, desce = Math.min(70 * u, (alto * 0.55) / q)
    lugares.push({ x: m, y: topo + 12 * u, w: wg, h: alto - 12 * u }); fita(0, [m, topo + 4 * u, 9 * u, 1], [m + wg, topo + 4 * u, 9 * u, 1])
    for (let j = 0; j < q; j++) { const x = m + wg + v + j * (w + v), y = topo + 12 * u + desce * (j + 1); lugares.push({ x, y, w, h: piso - y }); fita(j + 1, [x, y - 8 * u, 9 * u, 1], [x + w, y - 8 * u, 9 * u, 1]) }
    return { lugares, fitas }
  }
  if (vista === 'historia' || vista === 'capa') { // o principal em cima; os outros na linha (História) ou em colunas (Capa)
    const q = Math.min(k, vista === 'capa' ? 5 : 7), hp = Math.min(alto * 0.28, 170 * u), w = Math.min((L - v * (q - 1)) / q, hp * 1.6), hg = alto - hp - (vista === 'capa' ? 34 : 52) * u
    const g = cabe(L, hg, vista === 'capa' ? 2.4 : 1.9), larg = vista === 'capa' ? (L - v * (q - 1)) / q : w
    lugares.push({ x: (W - g.w) / 2, y: topo + (hg - g.h) / 2, ...g })
    const x0 = vista === 'capa' ? m : (W - (larg * q + v * (q - 1))) / 2, yl = topo + hg + (vista === 'capa' ? 17 : 26) * u
    for (let j = 0; j < q; j++) lugares.push({ x: x0 + j * (larg + v), y: piso - hp, w: larg, h: hp })
    if (vista === 'capa') fita(0, [m, yl, 5 * u, 1], [W - m, yl, 5 * u, 1]); else fita(0, [-30, yl, 12 * u, 1], [W * 0.3, yl + 5 * u, 12 * u, 1], [W * 0.7, yl - 5 * u, 12 * u, 1], [W + 30, yl, 12 * u, 1])
    return { lugares, fitas }
  }
  // Nascente (e Cockpit): as fitas passam por trás do principal e abrem para cada um. Origem: elas chegam nele
  const inverso = vista === 'origem', q = Math.min(k, 6), h = Math.min((alto - v * (q - 1)) / q, 150 * u), w = h * 1.75, y0 = topo + (alto - (h + v) * q + v) / 2
  const g = cabe(L - w - 190 * u, alto, 1.45), xg = inverso ? W - m - g.w : m + 30 * u, yg = topo + (alto - g.h) / 2, xp = inverso ? m : W - m - w, e = Math.min(14 * u, (g.h * 0.5) / q)
  lugares.push({ x: xg, y: yg, ...g })
  for (let j = 0; j < q; j++) {
    const y = y0 + j * (h + v), ym = y + h / 2, yf = yg + g.h / 2 + (j - (q - 1) / 2) * (e + 12 * u)
    lugares.push({ x: xp, y, w, h })
    if (inverso) fita(j, [xp + w, ym, e, 1], [xp + w + 20 * u, ym, e, 1], [xg - 16 * u, yf, e, 1], [xg, yf, e, 1])
    else { fita(j, [xg + g.w, yf, e, 1], [xg + g.w + 16 * u, yf, e, 1], [xp - 20 * u, ym, e, 1], [xp, ym, e, 1]); fitas.push({ id: 'e' + j, cor: String(j % 5), pts: porOnde([[-30, yf, e, 1], [xg, yf, e, 1]]) }) }
  }
  return { lugares, fitas }
}
