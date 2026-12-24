/*
 * Onde fica cada coisa nas apresentações em cena, e por onde passa a fita (dono 24/12). Só conta de lugar, sem tela:
 * as travas testam que nada sai da tela nem fica por cima de outro.
 */
import type { LayoutApres } from '../../lib/layoutInicio'
import type { Fita } from './fitas'
import { porOnde } from './fitas'
import { peloCaminho } from './cenaDados'
import { mix, N } from './cenaPalco'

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
  if (v === 'origem') {
    // os assuntos à esquerda, cada um numa caixa; as fitas saem deles e chegam no de agora
    const cabem = Math.min(n - 1, Math.max(1, Math.floor((piso - topo) / (76 * u)))), outros = tons.map((_, i) => i).filter((i) => i !== k), de = Math.max(0, Math.min(outros.length - cabem, k - Math.floor(cabem / 2))), lado = n > 1 ? outros.slice(de, de + cabem) : []
    const x = lado.length ? W * 0.41 : m, passo = Math.min(104 * u, (piso - topo) / Math.max(1, lado.length)), y0 = topo + (piso - topo - passo * lado.length) / 2, meio = (topo + piso) / 2
    const paradas = lado.map((i, j) => ({ i, x: m, y: y0 + passo * j + 5 * u, w: W * 0.24, h: passo - 10 * u, px: m + W * 0.24, py: y0 + passo * (j + 0.5) }))
    return { caixa: { x, y: topo, w: W - x - m, h: piso - topo }, paradas, fitas: paradas.map((p, j) => { const yc = meio + (j - (paradas.length - 1) / 2) * 15 * u; return { id: 'l' + p.i, cor: String(p.i), pts: porOnde([[p.px, p.py, 12 * u, 1], [p.px + 22 * u, p.py, 12 * u, 1], [x - 44 * u, yc, 12 * u, 1], [x - 26 * u, yc, 12 * u, 1]]) } }) }
  }
  if (v === 'mural') {
    // o assunto de agora num painel cheio; todos os outros encaixados ao lado, sem sobrar buraco
    const alto = piso - topo, vao = 12 * u, r = Math.max(1, Math.floor(alto / (104 * u))), c = n > r ? 2 : 1, cabem = r * c, de = Math.floor(k / cabem) * cabem, lado = n > 1 ? tons.map((_, i) => i).slice(de, de + cabem) : []
    const w = lado.length ? W * (c > 1 ? 0.56 : 0.66) : W - 2 * m, x0 = m + w + vao, lr = W - m - x0, lin = Math.ceil(lado.length / c), h = (alto - vao * (lin - 1)) / Math.max(1, lin)
    return { caixa: { x: m, y: topo, w, h: alto }, fitas: [], paradas: lado.map((i, j) => { const l = Math.floor(j / c), q = l === lin - 1 ? lado.length - c * (lin - 1) : c, cw = (lr - vao * (q - 1)) / q, x = x0 + (j % c) * (cw + vao), y = topo + l * (h + vao); return { i, x, y, w: cw, h, px: x, py: y } }) }
  }
  if (v === 'orbita') {
    // um grande anel na beira da tela: os assuntos giram por ele, e o de agora fica sempre no meio
    const alto = piso - topo, meio = (topo + piso) / 2, R = alto * 0.62, cx = -R * 0.42, passo = 0.31, xx = (t: number) => cx + Math.cos(t) * R, yy = (t: number) => meio + Math.sin(t) * R, l = 210 * u
    const quais = tons.map((_, i) => i).filter((i) => Math.abs(i - k) * passo < 0.85), ang = (i: number) => (i - k) * passo, x = xx(0) + l + 74 * u
    const arco = (id: string, c: string, t0: number, t1: number, e: number, o: number): Fita => ({ id, cor: c, pts: Array.from({ length: N }, (_, j) => { const t = mix(t0, t1, j / (N - 1)); return [xx(t), yy(t), e, o] }) })
    return { caixa: { x, y: topo, w: W - x - m, h: alto }, paradas: quais.map((i) => { const t = ang(i), h = Math.min(76 * u, R * passo * 0.92); return { i, x: xx(t) + 24 * u, y: yy(t) - h / 2, w: l, h, px: xx(t), py: yy(t) } }),
      fitas: [...(k < n - 1 ? [arco('falta', cor, 0, Math.min(1.5, (n - 1 - k) * passo), 12 * u, 0.4)] : []), ...(k > 0 ? [arco('foi', cor, -Math.min(1.5, k * passo), 0, 26 * u, 1)] : [arco('foi', cor, -0.02, 0, 26 * u, 1)])] }
  }
  if (v === 'degraus') {
    // a reunião sobe: um degrau por assunto, até o último, no alto
    const alto = (piso - topo) * 0.34, cabem = Math.min(n, Math.max(1, Math.floor((W - 2 * m) / (170 * u)))), de = Math.max(0, Math.min(n - cabem, k - Math.floor(cabem / 2))), w = (W - 2 * m) / cabem, sobe = cabem > 1 ? (alto - 84 * u) / (cabem - 1) : 0
    const paradas = tons.map((_, i) => i).slice(de, de + cabem).map((i, j) => { const x = m + w * j, y = piso - 84 * u - sobe * j; return { i, x, y, w, h: piso - y, px: x, py: y } })
    return { caixa: { x: m, y: topo, w: W - 2 * m, h: piso - alto - topo - 14 * u }, paradas, fitas: paradas.map((p) => ({ id: 'd' + p.i, cor: String(p.i), pts: porOnde([[p.x, p.y, 13 * u, p.i <= k ? 1 : 0.45], [p.x + w / 2, p.y, 13 * u, p.i <= k ? 1 : 0.45], [p.x + w, p.y, 13 * u, p.i <= k ? 1 : 0.45]]) })) }
  }
  if (v === 'cidade') {
    // a rua acende: um prédio por assunto; os que já passaram ficam acesos e o de agora é o mais alto
    const alto = (piso - topo) * 0.36, cabem = Math.min(n, Math.max(1, Math.floor((W - 2 * m) / (158 * u)))), de = Math.max(0, Math.min(n - cabem, k - Math.floor(cabem / 2))), w = (W - 2 * m) / cabem, vao = Math.min(18 * u, w * 0.1)
    const paradas = tons.map((_, i) => i).slice(de, de + cabem).map((i, j) => { const h = Math.max(82 * u, alto * (i === k ? 1 : [0.7, 0.56, 0.78, 0.62][i % 4])), x = m + w * j + vao / 2; return { i, x, y: piso - h, w: w - vao, h, px: x, py: piso - h } }), meio = m + w * (k - de + 0.5)
    const rua = (id: string, x0: number, x1: number, e: number, o: number): Fita => ({ id, cor, pts: porOnde([[x0, piso + 3 * u, e, o], [x1, piso + 3 * u, e, o]]) })
    return { caixa: { x: m, y: topo, w: W - 2 * m, h: piso - Math.max(alto, 82 * u) - topo - 14 * u }, paradas, fitas: [rua('falta', meio, W + 30, 5 * u, 0.4), rua('feito', -30, meio, 7 * u, 0.96)] }
  }
  if (v === 'capa') {
    // a régua do alto anda com a reunião; os outros assuntos são as chamadas de baixo
    const cabem = Math.min(n, Math.max(1, Math.min(6, Math.floor((W - 2 * m) / (205 * u))))), de = Math.max(0, Math.min(n - cabem, k - Math.floor(cabem / 2))), w = (W - 2 * m) / cabem, hc = 116 * u, y = topo + 5 * u, ate = mix(m, W - m, (k + 1) / Math.max(1, n))
    const regua = (id: string, x0: number, x1: number, o: number): Fita => ({ id, cor, pts: porOnde([[x0, y, 10 * u, o], [x1, y, 10 * u, o]]) })
    return { caixa: { x: m, y: topo + 30 * u, w: W - 2 * m, h: piso - topo - 30 * u - hc - 18 * u }, fitas: [...(k < n - 1 ? [regua('falta', ate, W - m, 0.3)] : []), regua('feito', m, ate, 0.96)],
      paradas: tons.map((_, i) => i).slice(de, de + cabem).map((i, j) => ({ i, x: m + w * j, y: piso - hc, w: w - 18 * u, h: hc, px: m + w * j, py: piso - hc })) }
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
