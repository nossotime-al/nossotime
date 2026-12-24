/*
 * O movimento das páginas 2 e 3 (dono 24/12): os blocos da pessoa e uma fita para cada um.
 * Cada layout só diz ONDE cada bloco fica (pose); este motor leva bloco e fita juntos de uma pose para a outra.
 */
import type { LayoutPaginas } from '../../lib/layoutInicio'

export type VistaPalco = Exclude<LayoutPaginas, 'cartoes'>
/** centro (x, y), tamanho, giro para o lado, opacidade, altura do cartão (0 = a natural) */
export type Pose = { x: number; y: number; s: number; giro: number; o: number; alt: number; z: number; /** responde ao toque mesmo sem ser o da vez */ perto?: boolean }
export type BlocoMedido = { id: string; /** altura natural do cartão, na largura LARGURA */ h: number }
export type Area = { W: number; H: number; u: number; /** onde os blocos podem ficar */ topo: number; piso: number }
export const LARGURA = 460

export const lim = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
export const mix = (a: number, b: number, k: number) => a + (b - a) * k
export const suave = (v: number) => { const x = lim(v); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }

/** Encaixa a altura: o que passa do espaço vira um cartão mais baixo, que se aperta por dentro. */
const cabe = (h: number, s: number, espaco: number) => (h * s > espaco ? Math.floor(espaco / s) : 0)

export function posesPalco(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, y = (a.topo + a.piso) / 2, n = l.length
  return l.map((b, i) => {
    // a volta mais curta: depois do último vem o primeiro
    let k = i - foco; if (k > n / 2) k -= n; if (k < -n / 2) k += n
    const m = Math.abs(k), lado = Math.sign(k)
    if (!m) { const s = lim(Math.min(alto / b.h, (a.W * 0.44) / LARGURA), 1.04 * a.u, 1.62 * a.u); return { x: a.W / 2, y, s, giro: 0, o: 1, alt: cabe(b.h, s, alto), z: 50 } }
    const s = [0, 0.86, 0.66, 0.4][Math.min(3, m)] * a.u * Math.min(1.15, Math.max(1, a.W / a.u / 1440))
    const x = a.W / 2 + lado * a.W * [0, 0.34, 0.47, 0.5][Math.min(3, m)]
    return { x, y: y + a.u * 6, s, giro: -lado * [0, 30, 42, 60][Math.min(3, m)], o: m > 2 ? 0 : 1, alt: cabe(b.h, s, alto * [0, 0.86, 0.66, 0.5][Math.min(3, m)]), z: 50 - m }
  })
}

/** Todos de uma vez: escolhe o número de colunas em que tudo cabe com a letra maior. */
export function posesMural(l: BlocoMedido[], a: Area): Pose[] {
  const vao = 22 * a.u, margem = 40 * a.u, W = a.W - margem * 2, H = a.piso - a.topo
  let melhor: { nota: number; poses: Pose[] } | null = null
  for (let c = 1; c <= Math.min(5, l.length); c++) {
    const s = Math.min((W - vao * (c - 1)) / c / LARGURA, (l.length === 1 ? 2.1 : 1.5) * a.u)
    if (s < 0.74 * a.u && c > 1) break
    const colunas: number[][] = Array.from({ length: c }, () => []), alturas = Array<number>(c).fill(0)
    // os maiores primeiro, sempre na coluna mais vazia
    for (const i of l.map((_, k) => k).sort((x, y) => l[y].h - l[x].h)) { const k = alturas.indexOf(Math.min(...alturas)); colunas[k].push(i); alturas[k] += l[i].h * s + vao }
    const larg = LARGURA * s, x0 = (a.W - (larg * c + vao * (c - 1))) / 2, poses: Pose[] = []
    let corte = 0
    colunas.forEach((col, k) => {
      const livre = H - vao * (col.length - 1), alt = col.map((i) => l[i].h * s)
      // falta espaço: quem encolhe são os maiores, os pequenos ficam inteiros
      let teto = Infinity, soma = alt.reduce((p, q) => p + q, 0)
      if (soma > livre) { corte += (soma - livre) / livre; const ord = [...alt].sort((p, q) => p - q); let resta = livre; for (let j = 0; j < ord.length; j++) { const t = resta / (ord.length - j); if (ord[j] > t) { teto = t; break } resta -= ord[j] } soma = livre }
      let y = a.topo + Math.max(0, (H - soma - vao * (col.length - 1)) / 2)
      col.sort((p, q) => p - q).forEach((i) => { const h = Math.min(l[i].h * s, teto); poses[i] = { x: x0 + k * (larg + vao) + larg / 2, y: y + h / 2, s, giro: 0, o: 1, alt: h < l[i].h * s - 1 ? Math.floor(h / s) : 0, z: 10 }; y += h + vao })
    })
    const nota = Math.min(s / a.u, 1.3) - corte * 0.9
    if (!melhor || nota > melhor.nota + 0.01) melhor = { nota, poses }
  }
  return melhor?.poses ?? []
}

export function posesIndice(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, esq = a.W * 0.42, larg = a.W - esq - 48 * a.u
  return l.map((b, i) => {
    const s = lim(Math.min(alto / b.h, larg / LARGURA), 1.04 * a.u, 1.75 * a.u), x = esq + larg / 2, y = (a.topo + a.piso) / 2
    if (i === foco) return { x, y, s, giro: 0, o: 1, alt: cabe(b.h, s, alto), z: 50 }
    // os outros esperam atrás, do lado de onde vão entrar
    return { x: x + a.u * 60, y: y + Math.sign(i - foco) * a.H * 0.9, s: s * 0.9, giro: -16, o: 0, alt: cabe(b.h, s, alto), z: 5 }
  })
}

const some = (x: number, y: number, s: number): Pose => ({ x, y, s, giro: 0, o: 0, alt: 0, z: 1 })
/** Origem: os outros, pequenos, de um lado; todos ligados ao bloco grande do outro. */
export function posesOrigemB(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, y = (a.topo + a.piso) / 2, n = l.length, estreito = a.W < 1150 * a.u, k = Math.min(estreito ? 5 : 8, n - 1), c = k > 3 && !estreito ? 2 : 1, r = Math.ceil(k / c), sp = 0.5 * a.u, wp = LARGURA * sp, vao = 14 * a.u, hp = Math.min(230 * a.u, (alto - vao * (r - 1)) / Math.max(1, r))
  const esq = k ? 40 * a.u + c * (wp + vao) + 110 * a.u : 40 * a.u, larg = a.W - esq - 40 * a.u
  return l.map((b, i) => {
    if (i === foco) { const s = lim(Math.min(alto / b.h, larg / LARGURA), 0.98 * a.u, 1.75 * a.u); return { x: esq + larg / 2, y, s, giro: 0, o: 1, alt: cabe(b.h, s, alto), z: 50 } }
    const j = (i - foco - 1 + n) % n; if (j >= k) return some(40 * a.u + wp / 2, y, sp)
    const q = j % c, lin = Math.floor(j / c), naCol = Math.ceil((k - q) / c), y0 = y - (naCol * hp + (naCol - 1) * vao) / 2
    return { x: 40 * a.u + wp / 2 + q * (wp + vao), y: y0 + lin * (hp + vao) + hp / 2, s: sp, giro: 0, o: 1, alt: Math.floor(hp / sp), z: 10 }
  })
}
/** Órbita: um no centro e os outros em volta, presos ao mesmo anel. */
export function posesOrbitaB(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, y = (a.topo + a.piso) / 2, n = l.length, k = Math.min(6, n - 1), dir = Math.ceil(k / 2), sp = (a.W < 1150 * a.u ? 0.4 : 0.52) * a.u, wp = LARGURA * sp, vao = 26 * a.u
  return l.map((b, i) => {
    if (i === foco) { const s = lim(Math.min(alto / b.h, (a.W - 2 * wp - 200 * a.u) / LARGURA), 0.8 * a.u, 1.5 * a.u); return { x: a.W / 2, y, s, giro: 0, o: 1, alt: cabe(b.h, s, alto), z: 50 } }
    const j = (i - foco - 1 + n) % n; if (j >= k) return some(a.W / 2, y, sp)
    const naDir = j < dir, q = naDir ? dir : k - dir, p = naDir ? j : q - 1 - (j - dir), hp = Math.min(200 * a.u, (alto - vao * (q - 1)) / q), t = (p - (q - 1) / 2) * (hp + vao)
    // o do meio fica mais para fora: a volta do anel
    const fora = (1 - Math.abs(t) / (alto * 0.9)) * 26 * a.u, x = a.W / 2 + (naDir ? 1 : -1) * (a.W / 2 - 66 * a.u - wp / 2 + fora)
    return { x, y: y + t, s: sp, giro: 0, o: 1, alt: Math.floor(hp / sp), z: 10 }
  })
}
/** Degraus: um no alto, inteiro, e os outros descendo até o chão. */
export function posesDegrausB(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, n = l.length, sp = 0.6 * a.u, wp = LARGURA * sp, L = a.W - 80 * a.u, k = Math.min(n - 1, Math.max(0, Math.floor((L - 470 * a.u) / wp)), 5), wf = Math.min(L - k * wp, LARGURA * 1.75 * a.u), cai = k ? Math.min((alto * 0.5) / k, 96 * a.u) : 0, x0 = (a.W - wf - k * wp) / 2
  return l.map((_, i) => {
    if (i === foco) { const s = wf / LARGURA; return { x: x0 + wf / 2, y: (a.topo + a.piso) / 2, s, giro: 0, o: 1, alt: Math.floor(alto / s), z: 50 } }
    const j = (i - foco - 1 + n) % n, h = alto - cai * (j + 1); if (j >= k) return some(a.W + wp, a.piso - 60, sp)
    return { x: x0 + wf + wp * (j + 0.5), y: a.piso - h / 2, s: sp, giro: 0, o: 1, alt: Math.floor(h / sp), z: 10 }
  })
}

/** Cidade: os blocos são prédios na mesma rua, o maior no meio. */
export function posesCidadeB(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const alto = a.piso - a.topo, n = l.length, sp = 0.6 * a.u, wp = LARGURA * sp, vao = 14 * a.u, L = a.W - 80 * a.u, k = Math.min(n - 1, 4, Math.max(0, Math.floor((L - 470 * a.u) / (wp + vao)))), wf = Math.min(L - k * (wp + vao), LARGURA * 1.6 * a.u), esq = Math.floor(k / 2)
  const x0 = (a.W - wf - k * (wp + vao)) / 2 + esq * (wp + vao)
  return l.map((_, i) => {
    if (i === foco) { const s = wf / LARGURA; return { x: x0 + wf / 2, y: (a.topo + a.piso) / 2, s, giro: 0, o: 1, alt: Math.floor(alto / s), z: 50 } }
    const j = (i - foco - 1 + n) % n; if (j >= k) return some(a.W + wp, a.piso - 60, sp)
    const h = alto * [0.78, 0.64, 0.56, 0.84][j], d = Math.floor(j / 2), x = j % 2 ? x0 - (wp + vao) * (d + 1) + wp / 2 : x0 + wf + vao + (wp + vao) * d + wp / 2
    return { x, y: a.piso - h / 2, s: sp, giro: 0, o: 1, alt: Math.floor(h / sp), z: 10 }
  })
}
/** Capa: a matéria principal numa coluna larga e as outras em colunas ao lado, todas começando na mesma linha. */
export function posesCapaB(l: BlocoMedido[], foco: number, a: Area): Pose[] {
  const topo = a.topo + 26 * a.u, alto = a.piso - topo, n = l.length, vao = 34 * a.u, L = a.W - 80 * a.u, k = Math.min(n - 1, 3, Math.max(0, Math.floor((L - 480 * a.u) / (300 * a.u)))), wf = k ? Math.min(L * [1, 0.56, 0.46, 0.4][k], LARGURA * 1.7 * a.u) : Math.min(L, LARGURA * 1.7 * a.u), w = k ? Math.min((L - wf - vao * k) / k, LARGURA * 1.1 * a.u) : 0
  const x0 = 40 * a.u
  return l.map((_, i) => {
    if (i === foco) { const s = wf / LARGURA; return { x: x0 + wf / 2, y: topo + alto / 2, s, giro: 0, o: 1, alt: Math.floor(alto / s), z: 50 } }
    const j = (i - foco - 1 + n) % n, s = (w || 200) / LARGURA; if (j >= k) return some(a.W + 300, topo + alto / 2, s)
    return { x: x0 + wf + vao + (w + vao) * j + w / 2, y: topo + alto / 2, s, giro: 0, o: 1, alt: Math.floor(alto / s), z: 10 }
  })
}

export type Ponto = [x: number, y: number, larg: number, o: number]
export const N = 44
/** Uma fita: k é o tamanho do desenho (o brilho é feito pequeno e borrado) */
export function faixa(c: CanvasRenderingContext2D, f: Ponto[], cor: string, k: number, engorda: number) {
  c.strokeStyle = cor; c.lineJoin = 'round'
  for (let j = 0; j < N - 1; j++) {
    const p = f[j], q = f[j + 1]; if (p[3] < 0.03) continue
    c.globalAlpha = p[3]; c.lineCap = p[3] > 0.97 ? 'round' : 'butt'; c.lineWidth = Math.max(0.6, ((p[2] + q[2]) / 2) * k * engorda)
    c.beginPath(); c.moveTo(p[0] * k, p[1] * k); c.lineTo(q[0] * k, q[1] * k)
    while (j < N - 2 && f[j + 1][2] === p[2] && f[j + 2][2] === p[2] && f[j + 1][3] === p[3]) { j++; c.lineTo(f[j + 1][0] * k, f[j + 1][1] * k) }
    c.stroke()
  }
  c.globalAlpha = 1
}
/** As luzes que andam por dentro das fitas. */
export function pulsos(c: CanvasRenderingContext2D, fitas: Iterable<Ponto[]>, t: number, cor: string) {
  c.lineCap = 'round'; c.strokeStyle = cor
  let i = 0
  for (const f of fitas) {
    i++
    for (let n = 0; n < 2; n++) {
      const p = ((t * 0.13 + n / 2 + i * 0.17) % 1) * (N - 3), j = Math.floor(p), r = p - j, u = f[j], v = f[j + 1], w = f[j + 2]
      if (u[3] < 0.4) continue
      c.globalAlpha = 0.85 * u[3]; c.lineWidth = Math.max(1.4, Math.min(9, u[2] * 0.34))
      c.beginPath(); c.moveTo(mix(u[0], v[0], r), mix(u[1], v[1], r)); c.lineTo(mix(v[0], w[0], r * 0.6), mix(v[1], w[1], r * 0.6)); c.stroke()
    }
  }
  c.globalAlpha = 1
}
export type CenaPalco = { ir: (p: { ids: string[]; hs: number[]; poses: Pose[]; vista: VistaPalco; foco: number; area: Area; nomes: ({ x: number; y: number } | null)[] }) => void; cores: () => void; fim: () => void }

export function criarCenaPalco(raiz: HTMLElement): CenaPalco {
  const [brilho, base, luz] = ['.ini-brilho', '.ini-fitas', '.ini-luz'].map((s) => raiz.querySelector<HTMLCanvasElement>(s)!)
  const [cb, cf, cl] = [brilho, base, luz].map((c) => c.getContext('2d')!)
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches
  let alvo: Parameters<CenaPalco['ir']>[0] | null = null
  let de = new Map<string, { p: Pose; f: Ponto[] }>(), agora = new Map<string, { p: Pose; f: Ponto[] }>()
  let t0 = 0, mexendo = false, D = 1, corDe = new Map<string, string>(), texto = 'white', acento = 'white'

  const cores = () => {
    corDe = new Map([...raiz.querySelectorAll<HTMLElement>('[data-corfita]')].map((e) => [e.dataset.corfita!, getComputedStyle(e).color]))
    texto = getComputedStyle(raiz).color; const a = raiz.querySelector('.ini-cor-a'); if (a) acento = getComputedStyle(a).color
    mexendo = true
  }

  /** por onde a fita de cada bloco passa, em cada layout */
  function fita(i: number, p: Pose): Ponto[] {
    const { area: a, vista, foco, nomes, ids, hs } = alvo!, no = i === foco
    if (vista === 'palco') {
      // nasce no horizonte, passa por baixo do bloco e segue na direção de quem olha
      const hx = a.W / 2 + (p.x - a.W / 2) * 0.05, hy = a.topo * 0.92, fim = a.H + 40, fx = a.W / 2 + (p.x - a.W / 2) * 1.5
      return Array.from({ length: N }, (_, j) => { const t = j / (N - 1), k = t * t; return [mix(hx, fx, k), mix(hy, fim, k), mix(1.5, no ? 64 : 34, k) * a.u, p.o ? lim(t * 5) : 0] as Ponto })
    }
    if (vista === 'mural') {
      // corre por trás dos blocos, de um lado ao outro, e entra no seu
      const y0 = mix(a.topo, a.piso, (i + 0.5) / ids.length), g = 13 * a.u
      return Array.from({ length: N }, (_, j) => { const t = j / (N - 1), x = mix(-20, a.W + 20, t), d = lim(1 - Math.abs(x - p.x) / (a.W * 0.3)); return [x, mix(y0, p.y, d * d * (3 - 2 * d)), g, 0.95] as Ponto })
    }
    if (vista === 'capa') {
      // a régua da capa em cima da matéria principal, e um traço da cor em cima de cada chamada
      const w = (LARGURA * p.s) / 2, y = p.y - (p.alt * p.s) / 2 - 15 * a.u
      return Array.from({ length: N }, (_, j) => [no ? mix(40 * a.u, a.W - 40 * a.u, j / (N - 1)) : p.x - w + mix(0, 72 * a.u, j / (N - 1)), no ? y : y + 15 * a.u, 9 * a.u, p.o * 0.96] as Ponto)
    }
    if (vista === 'degraus' || vista === 'cidade') {
      // a borda de cima de cada bloco: a escada
      const w = (LARGURA * p.s) / 2, t = p.y - ((p.alt || hs[i]) * p.s) / 2
      return Array.from({ length: N }, (_, j) => [mix(p.x - w, p.x + w, j / (N - 1)), t, 13 * a.u, p.o] as Ponto)
    }
    if (vista === 'origem') {
      const f = alvo!.poses[foco], w = (LARGURA * p.s) / 2, hf = f ? ((f.alt || hs[foco]) * f.s) / 2 : 0, fx = f ? f.x - (LARGURA * f.s) / 2 + 10 : a.W / 2, y1 = f ? f.y + lim((p.y - f.y) * 0.5, -hf * 0.8, hf * 0.8) : p.y
      if (no) return Array.from({ length: N }, (_, j) => [mix(fx - 4, fx, j / (N - 1)), mix(p.y - hf + 18 * a.u, p.y + hf - 18 * a.u, j / (N - 1)), 14 * a.u, 1] as Ponto)
      return Array.from({ length: N }, (_, j) => { const t = j / (N - 1), k = t * t * (3 - 2 * t); return [mix(p.x + w - 8, fx, t), mix(p.y, y1, k), 13 * a.u, p.o] as Ponto })
    }
    if (vista === 'orbita') {
      // um anel só, por trás de todos, com um pedaço para cada bloco
      const ao = ids.length < 2 ? 0 : (i - foco + ids.length) % ids.length, q = Math.max(1, ids.length), rx = a.W / 2 - 150 * a.u, ry = (a.piso - a.topo) * 0.47, t0 = -Math.PI / 2 + (2 * Math.PI * (ao - 0.5)) / q
      return Array.from({ length: N }, (_, j) => { const t = t0 + ((2 * Math.PI) / q) * mix(0.02, 0.98, j / (N - 1)); return [a.W / 2 + Math.cos(t) * rx, (a.topo + a.piso) / 2 + Math.sin(t) * ry, 14 * a.u, 1] as Ponto })
    }
    const n = nomes[i] ?? { x: a.W * 0.3, y: a.H / 2 }, foc = alvo!.poses[foco], bx = foc ? foc.x - (LARGURA * foc.s) / 2 + 12 : a.W * 0.45
    // anda reto até passar do nome mais comprido e só então faz a curva: a fita nunca risca um nome
    const reto = Math.min(bx - 40, Math.max(...nomes.map((q) => q?.x ?? 0)))
    const by = foc ? foc.y + (no ? 0 : lim(((i - foco) / Math.max(1, ids.length - 1)) * 1.6, -0.82, 0.82) * ((foc.alt || hs[foco]) * foc.s) / 2) : a.H / 2
    return Array.from({ length: N }, (_, j) => { const t = j / (N - 1), v = lim((t - 0.2) / 0.8), k = v * v * (3 - 2 * v); return [t < 0.2 ? mix(n.x, reto, t / 0.2) : mix(reto, bx, v), mix(n.y, by, k), (no ? mix(12, 34, k) : 4) * a.u, no ? 1 : 0.5] as Ponto })
  }

  function vestir(id: string, p: Pose, h: number) {
    const el = raiz.querySelector<HTMLElement>(`[data-bloco="${CSS.escape(id)}"]`); if (!el) return
    const alt = p.alt || h
    // parado de frente, o bloco fica no ponto inteiro da tela e sem a volta em 3D: as duas coisas borram a letra (dono 24/12 10h38)
    const de = Math.abs(p.giro) < 0.05, px = p.x - LARGURA / 2, py = p.y - alt / 2
    el.style.transform = `translate(${de ? Math.round(px) : px.toFixed(2)}px,${de ? Math.round(py) : py.toFixed(2)}px)${de ? '' : ` perspective(1500px) rotateY(${p.giro.toFixed(2)}deg)`} scale(${p.s.toFixed(4)})`
    el.style.opacity = p.o.toFixed(3); el.style.zIndex = String(Math.round(p.z)); el.style.visibility = p.o < 0.02 ? 'hidden' : 'visible'
  }

  /** o chão do Palco: linhas que vêm do horizonte */
  function chao(o: number) {
    const { W, H, topo } = alvo!.area, hy = topo * 0.92
    const g = cf.createLinearGradient(0, hy, 0, H); g.addColorStop(0, 'transparent'); g.addColorStop(0.5, acento); g.addColorStop(1, 'transparent')
    cf.save(); cf.strokeStyle = g; cf.lineWidth = 1.2; cf.globalAlpha = o * 0.32
    for (let l = -11; l <= 11; l++) { cf.beginPath(); cf.moveTo(W / 2 + l * W * 0.008, hy); cf.lineTo(W / 2 + l * W * 0.16, H); cf.stroke() }
    for (let j = 1; j < 9; j++) { const y = mix(hy, H, (j / 9) ** 2); cf.beginPath(); cf.moveTo(0, y); cf.lineTo(W, y); cf.stroke() }
    cf.restore()
  }

  let peso = 0
  function desenhar(t: number) {
    const a = alvo!, k = parado ? 1 : (t - t0) / 1.15
    const querChao = a.vista === 'palco' ? 1 : 0; peso = k >= 1 ? querChao : mix(peso, querChao, 0.12)
    cf.setTransform(D, 0, 0, D, 0, 0); cf.clearRect(0, 0, a.area.W, a.area.H); cb.clearRect(0, 0, brilho.width, brilho.height)
    if (peso > 0.02) chao(peso)
    const novo = new Map<string, { p: Pose; f: Ponto[] }>()
    a.ids.forEach((id, i) => {
      const q = a.poses[i], v = de.get(id), kk = suave(k * 1.2 - i * 0.03)
      let p = q, f = fita(i, q)
      if (v && kk < 1) {
        const w = v.p; p = { x: mix(w.x, q.x, kk), y: mix(w.y, q.y, kk), s: mix(w.s, q.s, kk), giro: mix(w.giro, q.giro, kk), o: mix(w.o, q.o, kk), alt: q.alt, z: kk < 0.5 ? w.z : q.z }
        f = f.map((b, j) => { const c = v.f[j]; return [mix(c[0], b[0], kk), mix(c[1], b[1], kk), mix(c[2], b[2], kk), mix(c[3], b[3], kk)] as Ponto })
      } else if (!v && kk < 1) { p = { ...q, y: q.y + (1 - kk) * a.area.H * 0.5, s: q.s * mix(0.6, 1, kk), o: q.o * kk }; f = f.map((b, j) => [b[0], b[1], b[2], b[3] * lim(kk * 2 - j / N)] as Ponto) }
      novo.set(id, { p, f }); vestir(id, p, a.hs[i])
    })
    agora = novo
    const ord = a.ids.map((id, i) => ({ id, z: a.poses[i].z })).sort((x, y) => x.z - y.z)
    for (const { id } of ord) { const f = agora.get(id)!.f, c = corDe.get(id) ?? acento; faixa(cb, f, c, 0.25, 2.4); faixa(cf, f, c, 1, 1) }
    return k * 1.2 - a.ids.length * 0.03 < 1
  }
  function luzes(t: number) {
    cl.setTransform(D, 0, 0, D, 0, 0); cl.clearRect(0, 0, luz.width, luz.height)
    pulsos(cl, [...agora.values()].map((x) => x.f), t, texto)
  }

  let raf = 0, ultimaLuz = 0
  const quadro = (ms: number) => {
    raf = requestAnimationFrame(quadro); if (document.hidden || !alvo) return
    const t = ms / 1000
    if (mexendo) mexendo = desenhar(t)
    if (!parado && t - ultimaLuz > 0.03) { ultimaLuz = t; luzes(t) }
  }
  raf = requestAnimationFrame(quadro)
  const mo = new MutationObserver(() => setTimeout(cores, 60)); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ap', 'data-tema-banco', 'style', 'class'] })
  return {
    ir: (p) => {
      const { W, H } = p.area, escala = raiz.getBoundingClientRect().width / (raiz.clientWidth || 1) || 1
      D = Math.min(2, (window.devicePixelRatio || 1) * escala)
      for (const c of [base, luz]) { const w = Math.round(W * D), h = Math.round(H * D); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } }
      brilho.width = Math.ceil(W / 4); brilho.height = Math.ceil(H / 4)
      const mudouTela = alvo && (alvo.area.W !== W || alvo.area.H !== H)
      de = agora; alvo = p; cores()
      // tela mudou de tamanho: vai direto para o lugar novo, sem passeio
      t0 = performance.now() / 1000 - (mudouTela ? 9 : 0)
    },
    cores,
    fim: () => { cancelAnimationFrame(raf); mo.disconnect() },
  }
}
