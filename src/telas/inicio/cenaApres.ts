/*
 * Onde fica cada coisa nas apresentações em cena, e por onde passa a fita (dono 24/12). Só conta de lugar, sem tela:
 * as travas testam que nada sai da tela nem fica por cima de outro.
 */
import type { LayoutApres } from '../../lib/layoutInicio'
import type { Fita } from './fitas'
import { porOnde } from './fitas'
import { peloCaminho } from './cenaDados'
import { mix } from './cenaPalco'

export type VistaApres = Exclude<LayoutApres, 'padrao'>
export type TomApres = '' | 'ruim' | 'atencao' | 'bom'
type Caixa = { x: number; y: number; w: number; h: number }
/** Uma parada é um assunto da apresentação; as de fora da tela não aparecem. */
export type CenaApres = { caixa: Caixa; paradas: (Caixa & { i: number; px: number; py: number })[]; fitas: Fita[] }

/** topo e piso: o espaço livre entre o cabeçalho e os botões; u: o tamanho da tela (1 = 1440 x 750). */
export function posesApres(v: VistaApres, tons: TomApres[], k: number, a: { W: number; H: number; u: number; topo: number; piso: number }): CenaApres {
  const { W, u, topo, piso } = a, n = tons.length, m = 44 * u, cor = String(k)
  if (v === 'parede') {
    // os outros assuntos na lateral, na ordem; a fita sai do assunto de agora e vai até cada um
    const cabem = Math.min(n - 1, Math.max(1, Math.floor((piso - topo) / (78 * u))))
    const outros = tons.map((_, i) => i).filter((i) => i !== k), de = Math.max(0, Math.min(outros.length - cabem, k - Math.floor(cabem / 2)))
    const lado = n > 1 ? outros.slice(de, de + cabem) : [], x = W * 0.72, passo = Math.min(112 * u, (piso - topo) / Math.max(1, lado.length)), y0 = topo + (piso - topo - passo * lado.length) / 2
    const caixa = { x: m, y: topo, w: (lado.length ? W * 0.56 : W - m) - m, h: piso - topo }, meio = (topo + piso) / 2, x1 = caixa.x + caixa.w + 16 * u
    const paradas = lado.map((i, j) => ({ i, x, y: y0 + passo * j, w: W - x - m, h: passo - 8 * u, px: x - 16 * u, py: y0 + passo * (j + 0.5) - 4 * u }))
    const fitas: Fita[] = paradas.map((p, j) => { const yc = meio + (j - (paradas.length - 1) / 2) * 9 * u; return { id: 'l' + p.i, cor: String(p.i), pts: porOnde([[x1, yc, 7 * u, 0.15], [x1 + 14 * u, yc, 7 * u, 0.9], [p.px - 12 * u, p.py, 7 * u, 0.9], [p.px, p.py, 7 * u, 0.9]]) } })
    return { caixa, paradas, fitas }
  }
  if (v === 'manchete') {
    // a fita embaixo enche conforme a reunião anda
    const y = piso - 34 * u, ate = n > 1 ? mix(W * 0.06, W * 0.94, k / (n - 1)) : W * 0.94, onda = (x: number) => y + Math.sin((x / W) * Math.PI * 3) * 12 * u
    const passa = (x0: number, x1: number, l: number, o: number) => peloCaminho(Array.from({ length: 12 }, (_, i) => { const x = mix(x0, x1, i / 11); return [x, onda(x)] as [number, number] }), l, o)
    const paradas = tons.map((_, i) => { const x = n > 1 ? mix(W * 0.06, W * 0.94, i / (n - 1)) : ate, l = Math.min(44 * u, (W * 0.88) / Math.max(1, n)); return { i, x: x - l / 2, y: onda(x) - 22 * u, w: l, h: 44 * u, px: x, py: onda(x) } })
    return { caixa: { x: W * 0.07, y: topo, w: W * 0.86, h: piso - topo - 84 * u }, paradas, fitas: [...(k < n - 1 ? [{ id: 'falta', cor, pts: passa(ate, W + 40, 10 * u, 0.3) }] : []), { id: 'feito', cor, pts: passa(-40, ate, 26 * u, 1) }] }
  }
  // O caminho: cada assunto é uma parada; a de agora fica sempre no mesmo lugar e a estrada é que anda
  const alto = Math.min(230 * u, (piso - topo) * 0.36), base = piso - alto, passo = Math.max(230 * u, W * 0.21), x0 = W * 0.17
  const nivel = (i: number) => base + 26 * u + ({ bom: 0, '': 0.35, atencao: 0.55, ruim: 1 } as const)[tons[Math.max(0, Math.min(n - 1, i))]] * (alto - 128 * u)
  const xx = (i: number) => x0 + (i - k) * passo, pt = (i: number): [number, number] => [xx(i), nivel(i)]
  const fim = Math.ceil((W - x0) / passo) + 1, atras = [-1, 0].map((j) => pt(k + j)), frente = Array.from({ length: Math.min(fim, Math.max(0, n - 1 - k)) + 1 }, (_, j) => pt(k + j))
  if (atras[0][0] > -40) atras.unshift([-60, atras[0][1]])
  const paradas = tons.map((_, i) => i).filter((i) => i >= k && xx(i) + passo * 0.42 <= W).map((i) => ({ i, x: Math.max(m, xx(i) - passo * 0.45), y: nivel(i) + 26 * u, w: passo * 0.45 + Math.min(passo * 0.45, xx(i) - m), h: 72 * u, px: xx(i), py: nivel(i) }))
  return { caixa: { x: m, y: topo, w: W - 2 * m, h: base - topo - 8 * u }, paradas, fitas: [...(frente.length > 1 ? [{ id: 'frente', cor, pts: peloCaminho(frente, 14 * u, 0.4) }] : []), { id: 'atras', cor, pts: peloCaminho(atras, 30 * u) }] }
}
