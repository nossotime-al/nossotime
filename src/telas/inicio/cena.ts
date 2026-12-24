/*
 * O desenho da página principal: uma fita para cada comando. As mesmas fitas se rearrumam de um layout para o outro.
 * Três telas de desenho: brilho (pequena, borrada pelo CSS), fitas (só redesenha quando algo muda) e pulsos (as luzes que andam).
 * Aqui não entra texto: os nomes são botões de verdade, e a cena só diz onde cada um fica.
 */
import type { LayoutInicio } from '../../lib/layoutInicio'

type Cor = [number, number, number]
/** x, y, largura, cor, opacidade */
type Ponto = [number, number, number, Cor, number]
export type Vista = Exclude<LayoutInicio, 'cartoes'>
export type FitaCena = { id: string; /** prazo em dias a partir de agora (negativo = atrasado) */ z: number }
export type Cena = {
  dados: (l: FitaCena[], atual: string) => void
  vista: (v: Vista) => void
  adiantar: (dias: number) => void
  medir: () => void
  fim: () => void
}

const N = 64
const lim = (v: number) => Math.max(0, Math.min(1, v))
const suave = (v: number) => { const x = lim(v); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2 }
const mix = (a: number, b: number, k: number) => a + (b - a) * k
const mix3 = (a: Cor, b: Cor, k: number): Cor => [mix(a[0], b[0], k), mix(a[1], b[1], k), mix(a[2], b[2], k)]
const rgb = (c: Cor) => `rgb(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])})`

/** Faixas da estrada: os primeiros (mais atrasados) no meio, os outros para os lados. */
export const faixa = (i: number) => (i % 2 ? 1 : -1) * (2 * Math.floor(i / 2) + 1)

let jaEntrou = false

export function criarCena(raiz: HTMLElement, celular: boolean, avisar: { dia: (d: number) => void; escondidos: (n: number) => void }): Cena {
  const q = <T extends HTMLElement = HTMLElement>(s: string) => raiz.querySelector<T>(s)
  const [brilho, base, luz] = ['.ini-brilho', '.ini-fitas', '.ini-luz'].map((s) => q<HTMLCanvasElement>(s)!)
  const [cb, cf, cl] = [brilho, base, luz].map((c) => c.getContext('2d')!)
  const parado = matchMedia('(prefers-reduced-motion: reduce)').matches

  let W = 0, H = 0, D = 1, escala = 1
  let cores = { r: [255, 111, 111] as Cor, y: [244, 191, 80] as Cor, g: [79, 227, 157] as Cor, a: [92, 184, 247] as Cor, t: [255, 255, 255] as Cor }
  let lista: FitaCena[] = [], atual = ''
  let vista: Vista = (raiz.dataset.vista as Vista) || 'estrada'
  let agora: Ponto[][] = [], antes: Ponto[][] | null = null, inicioTroca = 0
  let alvo = 0, d = parado || jaEntrou ? 0 : -7, diaDito = 0
  let pesoEstrada = vista === 'estrada' ? 1 : 0, mudou = true, escondidosDitos = 0
  // estrada
  let horizonte = 0, chao = 0, passo = 88
  type Rot = { el: HTMLElement; w: number; h: number; o: number; dy: number }
  let rotulos = new Map<string, Rot>()
  let obstaculos: [number, number, number, number][] = []
  // celular
  let topoCel = 0, pisoCel = 0
  // origem e um por vez: pontos medidos na tela
  let ancoras = new Map<string, DOMRect>()
  let passosX: { x: number; y: number }[] = [], iPrazo = 3, iHoje = 4

  const corDe = (z: number): Cor => (z < 0 ? mix3(cores.y, cores.r, lim(-z * 2.5)) : z < 4 ? cores.y : mix3(cores.y, cores.g, lim((z - 4) / 2)))
  const prof = (z: number) => (z >= 0 ? 1 / (1 + z / 7) : 1 + 0.27 * (1 - Math.exp(z / 5)))
  const PY = (z: number) => horizonte + (chao - horizonte) * prof(z)
  const PX = (l: number, z: number) => W / 2 + l * passo * prof(z)
  const g = () => Math.max(0.72, Math.min(W / 1440, H / 810, 2.2))

  const corLida = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 1
    const x = c.getContext('2d', { willReadFrequently: true })!
    return (nome: string, volta: Cor): Cor => {
      const el = q('.ini-cor-' + nome); if (!el) return volta
      x.clearRect(0, 0, 1, 1); x.fillStyle = getComputedStyle(el).color; x.fillRect(0, 0, 1, 1)
      const p = x.getImageData(0, 0, 1, 1).data
      return p[3] ? [p[0], p[1], p[2]] : volta
    }
  })()

  // letra fora do ponto inteiro da tela sai borrada (dono 24/12 10h38)
  const firme = (v: number) => Math.round(v * D) / D
  /** posição de um elemento dentro da tela, já descontado o zoom das telas grandes */
  const caixa = (el: Element): DOMRect => {
    const r = el.getBoundingClientRect(), o = raiz.getBoundingClientRect()
    return new DOMRect((r.left - o.left) / escala, (r.top - o.top) / escala, r.width / escala, r.height / escala)
  }

  function medir() {
    W = raiz.clientWidth; H = raiz.clientHeight
    if (!W || !H) return
    escala = raiz.getBoundingClientRect().width / W || 1
    D = Math.min(2, (window.devicePixelRatio || 1) * escala)
    for (const c of [base, luz]) { const w = Math.round(W * D), h = Math.round(H * D); if (c.width !== w || c.height !== h) { c.width = w; c.height = h } }
    brilho.width = Math.ceil(W / 4); brilho.height = Math.ceil(H / 4)
    cores = { r: corLida('r', cores.r), y: corLida('y', cores.y), g: corLida('g', cores.g), a: corLida('a', cores.a), t: corLida('t', cores.t) }
    const pe = q('.ini-pe-estrada'), cab = q('.ini-cab-estrada'), bts = q('.ini-botoes')
    const tp = pe ? caixa(pe).top : H * 0.9
    obstaculos = []
    for (const el of [cab, bts]) if (el) { const r = caixa(el); obstaculos.push([r.left - 6, r.top - 6, r.right + 6, r.bottom + 4]) }
    if (celular) {
      topoCel = Math.max(...[cab, bts].map((el) => (el ? caixa(el).bottom : 0))) + 10; pisoCel = tp - 8
    } else {
      const alto = Math.max(0, ...[...raiz.querySelectorAll<HTMLElement>('.ini-rot')].map((e) => e.offsetHeight))
      horizonte = Math.max(H * 0.195, (cab ? caixa(cab).bottom : 0) + 34)
      chao = horizonte + (tp - Math.max(96, alto + 34) - horizonte) / 1.27
      const lw = q('.ini-rot')?.offsetWidth ?? 160
      passo = Math.max(lw * 0.54, Math.min(W / 1440, 1.9) * 88)
      const h = q('.ini-hoje'); if (h) { h.style.transform = `translate(${firme(W / 2 - h.offsetWidth / 2)}px,${firme(chao - h.offsetHeight * 1.25)}px)`; const r = caixa(h); obstaculos.push([r.left, r.top, r.right, r.bottom]) }
    }
    const velhos = rotulos
    rotulos = new Map([...raiz.querySelectorAll<HTMLElement>('[data-rot]')].map((el) => { const v = velhos.get(el.dataset.rot!); return [el.dataset.rot!, { el, w: el.offsetWidth, h: el.offsetHeight, o: v?.o ?? 0, dy: v?.dy ?? 0 }] }))
    ancoras = new Map([...raiz.querySelectorAll<HTMLElement>('[data-anc]')].map((el) => [el.dataset.anc!, caixa(el)]))
    const ps = [...raiz.querySelectorAll<HTMLElement>('[data-passo]')]
    passosX = ps.map((el) => { const r = caixa(el); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })
    iPrazo = Math.max(0, ps.findIndex((e) => e.dataset.passo === 'prazo')); iHoje = Math.max(0, ps.findIndex((e) => e.dataset.passo === 'hoje'))
    mudou = true
  }

  // ---------- estrada
  function estrada(i: number): Ponto[] {
    const z = lista[i].z - d, l = faixa(i), longe = z < 0 ? 5 * lim(-z) + 0.01 : z, o: Ponto[] = [], c = corDe(z), G = g(), cheia = lim(-z)
    for (let j = 0; j < N; j++) {
      const p = j / (N - 1)
      const Z = z < 0 ? (p < 0.55 ? 1 / mix(1 / (longe + 7), 1 / 7, p / 0.55) - 7 : mix(0, z, (p - 0.55) / 0.45)) : 1 / mix(1 / (z + 7), 1 / 7, p) - 7
      const s = prof(Z)
      o.push([PX(l, Z), PY(Z), (z < 0 ? mix(11, 25, cheia) : 11) * s * G, c, z < 0 && p < 0.55 ? p / 0.55 : 1])
    }
    return o
  }
  /** no celular: uma linha por comando, crescendo na direção de quem olha; a linha do hoje sobe entre elas */
  function linhas() {
    const ord = lista.map((_, i) => i).sort((a, b) => lista[b].z - lista[a].z)
    const passou = (i: number) => lim(-(lista[i].z - d) * 2.5)
    const pesos = ord.map((i, k) => 1 + 0.55 * passou(i) + 0.04 * k), vao = 30, soma = pesos.reduce((a, b) => a + b, 0) || 1
    const un = Math.min(66, (pisoCel - topoCel - vao) / soma), sobra = (pisoCel - topoCel - vao - un * soma) * 0.5
    const hoje = topoCel + sobra + ord.reduce((s, i, k) => s + pesos[k] * un * (1 - passou(i)), 0) + vao * 0.62
    let y = topoCel + sobra
    const r = new Map<number, { y: number; alto: number }>()
    ord.forEach((i, k) => { const alto = pesos[k] * un; r.set(i, { y: y + alto + vao * passou(i), alto }); y += alto })
    return { r, hoje }
  }
  function estradaCel(i: number, L: ReturnType<typeof linhas>): Ponto[] {
    const z = lista[i].z - d, { y } = L.r.get(i)!, p = (y - topoCel) / Math.max(1, pisoCel - topoCel), meia = mix(W * 0.1, W / 2 - 18, Math.min(1, p)), c = corDe(z)
    const larg = mix(3.5, 7, p) + 5 * lim(-z)
    return Array.from({ length: N }, (_, j) => [W / 2 - meia + (j / (N - 1)) * 2 * meia, y - larg / 2 - 2, larg, c, 1] as Ponto)
  }

  // ---------- origem
  const meio = (r: DOMRect) => r.top + r.height / 2
  function origem(i: number): Ponto[] {
    const f = lista[i], c = corDe(f.z), no = ancoras.get('no:' + dono.get(f.id)), li = ancoras.get('li:' + f.id), gr = ancoras.get('gr:' + (grupoDaFita.get(f.id) ?? '')), rit = ancoras.get('ritmo')
    if (!no || !gr) return Array.from({ length: N }, () => [W / 2, H / 2, 1, c, 0] as Ponto)
    const irmaos = lista.filter((x) => dono.get(x.id) === dono.get(f.id)), pos = irmaos.indexOf(f) - (irmaos.length - 1) / 2
    const doGrupo = lista.filter((x) => grupoDaFita.get(x.id) === grupoDaFita.get(f.id)), pg = doGrupo.indexOf(f) - (doGrupo.length - 1) / 2
    if (celular) {
      const w = Math.min(9, 60 / Math.max(1, irmaos.length)), A = [no.left + no.width / 2 + pos * (w + 3), no.bottom + 4], B = [gr.left + gr.width / 2 + pg * Math.min(w + 4, (gr.width - 24) / Math.max(1, doGrupo.length)), gr.top + 4]
      return Array.from({ length: N }, (_, j) => { const t = j / (N - 1); return [mix(A[0], B[0], t * t * (3 - 2 * t)), mix(A[1], B[1], t), w, c, 1] as Ponto })
    }
    const G = g(), w = Math.min(14 * G, (no.height - 14) / Math.max(1, irmaos.length))
    const pts: [number, number][] = [[no.right - 4, meio(no) + pos * (w + 5)], [gr.left + 2, li ? meio(li) : meio(gr) + pg * (w + 6)], [gr.right - 2, meio(gr) + pg * Math.min(w + 3, (gr.height - 20) / Math.max(1, doGrupo.length))], [rit ? rit.left - 18 : W * 0.75, (rit ? meio(rit) : H / 2) + pg * 3]]
    return Array.from({ length: N }, (_, j) => {
      const t = j / (N - 1), [a, b, k] = t < 0.42 ? [pts[0], pts[1], t / 0.42] : t < 0.58 ? [pts[1], pts[2], (t - 0.42) / 0.16] : [pts[2], pts[3], (t - 0.58) / 0.42]
      return [mix(a[0], b[0], k), mix(a[1], b[1], k * k * (3 - 2 * k)), w, c, 1] as Ponto
    })
  }

  // ---------- um por vez
  function um(i: number): Ponto[] {
    const f = lista[i], c = corDe(f.z)
    if (f.id === atual && passosX.length > 1) {
      const a = passosX[0], b = passosX[passosX.length - 1], ph = passosX[iHoje], pp = passosX[iPrazo], G = celular ? 0.6 : g(), corte = f.z < 0 ? pp : ph
      return Array.from({ length: N }, (_, j) => {
        const t = j / (N - 1), x = mix(a.x, b.x, t), y = mix(a.y, b.y, t), depois = celular ? y > corte.y : x > corte.x
        return [x, y, (depois ? (f.z < 0 ? 34 : 9) : 17) * G, depois ? c : cores.a, depois && f.z >= 0 ? 0.55 : 1] as Ponto
      })
    }
    const p = ancoras.get('prox:' + f.id)
    return Array.from({ length: N }, (_, j) => { const t = j / (N - 1); return (p ? [p.left + t * p.width, p.top, 5, c, 1] : [mix(W * 0.03, W * 0.97, t), H + 40, 5, c, 0]) as Ponto })
  }

  // ---------- desenho
  function tira(c: CanvasRenderingContext2D, o: Ponto[], f: number, w: number) {
    c.lineJoin = 'round'
    for (let j = 0; j < N - 1; j++) {
      const a = o[j], b = o[j + 1]; if (a[4] < 0.03) continue
      const cheio = a[4] > 0.97
      c.globalAlpha = cheio ? 1 : a[4]; c.lineCap = cheio ? 'round' : 'butt'
      c.strokeStyle = rgb(a[3]); c.lineWidth = ((a[2] + b[2]) / 2) * w
      c.beginPath(); c.moveTo(a[0] * f, a[1] * f); c.lineTo(b[0] * f, b[1] * f)
      // trecho com a mesma largura e a mesma cor vai de uma vez só: a borda fica lisa
      while (j < N - 2 && o[j + 1][2] === a[2] && o[j + 2][2] === a[2] && o[j + 1][4] === a[4] && o[j + 1][3].every((v, k) => v === a[3][k])) { j++; c.lineTo(o[j + 1][0] * f, o[j + 1][1] * f) }
      c.stroke()
    }
    c.globalAlpha = 1
  }
  function bandeira(x: number, y: number, s: number, cor: string, o: number) {
    cf.save(); cf.globalAlpha = o; cf.translate(x, y); cf.scale(s, s); cf.fillStyle = cor; cf.beginPath()
    cf.moveTo(-1.5, 0); cf.lineTo(-1.5, -58); cf.lineTo(30, -58); cf.lineTo(23, -48); cf.lineTo(30, -38); cf.lineTo(1.5, -38); cf.lineTo(1.5, 0); cf.fill(); cf.restore()
  }
  function pista(o: number) {
    const claro = rgb(mix3(cores.a, cores.t, 0.35)), nl = Math.ceil(W / 2 / passo) + 4
    cf.save(); cf.lineWidth = 1.2
    const gr = cf.createLinearGradient(0, horizonte, 0, H * 0.87)
    const a = cores.a.map(Math.round).join(',')
    gr.addColorStop(0, `rgba(${a},0)`); gr.addColorStop(0.35, `rgba(${a},.3)`); gr.addColorStop(1, `rgba(${a},.04)`)
    cf.globalAlpha = o; cf.strokeStyle = gr
    for (let l = -nl - (nl % 2); l <= nl; l += 2) { cf.beginPath(); cf.moveTo(W / 2 + l * passo * 0.06, mix(horizonte, chao, 0.06)); cf.lineTo(PX(l, -9), PY(-9)); cf.stroke() }
    cf.strokeStyle = claro
    for (let z = -8; z < 40; z++) { const Z = z - (((d % 1) + 1) % 1); cf.globalAlpha = o * 0.16 * lim(prof(Z) * 1.3) * (Z < 0 ? 0.6 : 1); cf.beginPath(); cf.moveTo(PX(-nl, Z), PY(Z)); cf.lineTo(PX(nl, Z), PY(Z)); cf.stroke() }
    cf.globalAlpha = o; cf.strokeStyle = rgb(cores.t); cf.lineWidth = 2.5; cf.beginPath(); cf.moveTo(W * 0.04, chao); cf.lineTo(W * 0.96, chao); cf.stroke(); cf.restore()
  }
  function pistaCel(o: number, hoje: number) {
    cf.save(); cf.globalAlpha = o
    const gr = cf.createLinearGradient(0, topoCel, 0, pisoCel), a = cores.a.map(Math.round).join(',')
    gr.addColorStop(0, `rgba(${a},0)`); gr.addColorStop(0.5, `rgba(${a},.4)`); gr.addColorStop(1, `rgba(${a},.1)`)
    cf.strokeStyle = gr; cf.lineWidth = 1.5
    for (const k of [-1, -0.5, 0, 0.5, 1]) { cf.beginPath(); cf.moveTo(W / 2 + k * W * 0.08, topoCel); cf.lineTo(W / 2 + k * (W / 2 - 14), pisoCel); cf.stroke() }
    cf.strokeStyle = rgb(cores.t); cf.lineWidth = 2; cf.beginPath(); cf.moveTo(14, hoje); cf.lineTo(W - 14, hoje); cf.stroke(); cf.restore()
  }

  /** nomes ao lado de cada bandeira; o que bateria em outro fica escondido até abrir espaço */
  function nomes(dt: number): boolean {
    let mexe = false, fora = 0
    const postos = [...obstaculos], bate = (r: number[]) => postos.some((p) => r[0] < p[2] && r[2] > p[0] && r[1] < p[3] && r[3] > p[1]) || r[0] < 6 || r[2] > W - 6
    const ord = lista.map((_, i) => i).sort((a, b) => lista[a].z - lista[b].z)
    for (const i of ord) {
      const r = rotulos.get(lista[i].id); if (!r) continue
      const z = lista[i].z - d, zz = Math.min(0, z), x = PX(faixa(i), zz < 0 ? zz : z), s = prof(z), abaixo = PY(z) + (z < 0 ? 26 : 13) * Math.max(0.8, g()), acima = PY(z) - 64 * s * g() - r.h
      let y = z < 0 ? abaixo : acima, ve = true
      const cx = (yy: number): [number, number, number, number] => [x - r.w / 2 + 6, yy, x + r.w / 2 - 6, yy + r.h - 2]
      if (bate(cx(y))) { if (z >= 0 && !bate(cx(abaixo))) y = abaixo; else ve = false }
      if (ve) postos.push(cx(y)); else fora++
      const dy = y - PY(z), k = parado ? 1 : 1 - Math.exp(-dt * 9), oAlvo = ve && d > -0.6 ? 1 : 0
      if (!r.o) r.dy = dy
      r.o = mix(r.o, oAlvo, k); r.dy = mix(r.dy, dy, k)
      if (Math.abs(r.o - oAlvo) > 0.01 || Math.abs(r.dy - dy) > 0.5) mexe = true; else { r.o = oAlvo; r.dy = dy }
      r.el.style.transform = `translate(${firme(x - r.w / 2)}px,${firme(PY(z) + r.dy)}px)`
      r.el.style.opacity = r.o.toFixed(2); r.el.style.visibility = r.o < 0.02 ? 'hidden' : ''
    }
    if (!mexe && Math.abs(d) < 0.01 && fora !== escondidosDitos) { escondidosDitos = fora; avisar.escondidos(fora) }
    return mexe
  }
  function nomesCel(L: ReturnType<typeof linhas>) {
    lista.forEach((f, i) => {
      const r = rotulos.get(f.id), l = L.r.get(i); if (!r || !l) return
      r.el.style.transform = `translateY(${(l.y - l.alto).toFixed(1)}px)`; r.el.style.height = l.alto.toFixed(1) + 'px'; r.el.style.opacity = String(lim(1 + d))
    })
    const h = q('.ini-hoje'); if (h) h.style.transform = `translateY(${L.hoje.toFixed(1)}px) translateY(-108%)`
  }

  let L: ReturnType<typeof linhas> | null = null
  function desenhar(t: number, dt: number) {
    const k = antes ? (t - inicioTroca) / 1.35 : 1
    L = celular ? linhas() : null
    const f = vista === 'estrada' ? (i: number) => (L ? estradaCel(i, L) : estrada(i)) : vista === 'origem' ? origem : um
    agora = lista.map((_, i) => {
      const novo = f(i), kk = suave(k * 1.25 - i * 0.03), v = antes?.[i]
      return !v || kk >= 1 ? novo : novo.map((p, j) => { const a = v[j]; return [mix(a[0], p[0], kk), mix(a[1], p[1], kk), mix(a[2], p[2], kk), mix3(a[3], p[3], kk), mix(a[4], p[4], kk)] as Ponto })
    })
    const alvoE = vista === 'estrada' ? 1 : 0
    pesoEstrada = !antes ? alvoE : alvoE ? lim(k * 1.4 - 0.2) : lim(1 - k * 1.8)
    if (k >= 1.05) antes = null
    cf.setTransform(D, 0, 0, D, 0, 0); cf.clearRect(0, 0, W, H); cb.clearRect(0, 0, brilho.width, brilho.height)
    if (pesoEstrada > 0.01) { if (L) pistaCel(pesoEstrada, L.hoje); else pista(pesoEstrada) }
    for (let i = agora.length - 1; i >= 0; i--) { tira(cb, agora[i], 0.25, 2.9 * 0.25); tira(cf, agora[i], 1, 1) }
    const eb = lim((pesoEstrada - 0.72) / 0.28)
    let mexe = false
    if (!celular) {
      if (eb > 0.01) for (let i = agora.length - 1; i >= 0; i--) {
        const z = lista[i].z - d
        if (z >= 0) bandeira(PX(faixa(i), z), PY(z) + 2, Math.max(0.5, prof(z) * 1.05) * g(), rgb(corDe(z)), eb)
        else { const b = agora[i][N - 1]; cf.globalAlpha = eb; cf.fillStyle = rgb(corDe(z)); cf.beginPath(); cf.arc(b[0], b[1], 18 * prof(z) * g(), 0, 7); cf.fill(); cf.globalAlpha = 1 }
      }
      if (vista === 'estrada') mexe = nomes(dt)
    } else if (L) nomesCel(L)
    return mexe || Boolean(antes)
  }
  function luzes(t: number) {
    cl.setTransform(D, 0, 0, D, 0, 0); cl.clearRect(0, 0, W, H); cl.lineCap = 'round'; cl.strokeStyle = rgb(cores.t)
    agora.forEach((o, i) => {
      for (let a = 0; a < 3; a++) {
        const p = ((t * 0.16 + a / 3 + i * 0.13) % 1) * (N - 3), j = Math.floor(p), f = p - j, u = o[j], v = o[j + 1], w = o[j + 2]
        if (u[4] < 0.5) continue
        cl.globalAlpha = 0.95; cl.lineWidth = Math.max(1.5, u[2] * 0.42)
        cl.beginPath(); cl.moveTo(mix(u[0], v[0], f), mix(u[1], v[1], f)); cl.lineTo(mix(v[0], w[0], f * 0.6), mix(v[1], w[1], f * 0.6)); cl.stroke()
      }
      const z = lista[i].z - d
      if (!celular && z < 0 && pesoEstrada > 0.8) {
        const b = o[N - 1], pu = (t * 0.7 + i * 0.3) % 1, G = g()
        cl.save(); cl.globalAlpha = (1 - pu) * 0.7; cl.lineWidth = 2.5; cl.strokeStyle = rgb(cores.r); cl.beginPath(); cl.ellipse(b[0], b[1], (22 + pu * 34) * G, (12 + pu * 18) * G, 0, 0, 7); cl.stroke(); cl.restore()
      }
    })
    cl.globalAlpha = 1
  }

  let raf = 0, ultimo = 0, ultimaLuz = 0
  function quadro(ms: number) {
    raf = requestAnimationFrame(quadro)
    if (document.hidden || !W) return
    const t = ms / 1000, dt = Math.min(0.1, t - ultimo || 0.016); ultimo = t
    if (Math.abs(alvo - d) > 0.002) { d = parado ? alvo : d < -0.02 ? Math.min(0, d + Math.max(0.12, -d * 1.9) * dt) : mix(d, alvo, 1 - Math.exp(-dt * 5)); if (Math.abs(alvo - d) <= 0.002) d = alvo; if (d >= -0.02) jaEntrou = true; mudou = true }
    const dito = Math.max(0, Math.round(d)); if (dito !== diaDito) { diaDito = dito; avisar.dia(dito) }
    if (mudou) mudou = desenhar(t, dt)
    if (!parado && t - ultimaLuz > 0.03) { ultimaLuz = t; luzes(t) }
  }
  // quem é dono de cada fita na Origem (secretaria ou pessoa) e em que grupo ela está: vem escrito na tela
  let dono = new Map<string, string>(), grupoDaFita = new Map<string, string>()
  const lerDonos = () => {
    dono = new Map(); grupoDaFita = new Map()
    for (const el of raiz.querySelectorAll<HTMLElement>('[data-fitas]')) { const [tipo, k] = [el.dataset.anc!.slice(0, 2), el.dataset.anc!.slice(3)]; for (const id of el.dataset.fitas!.split(' ')) if (id) (tipo === 'no' ? dono : grupoDaFita).set(id, k) }
  }

  const ro = new ResizeObserver(() => { medir() }); ro.observe(raiz)
  const mo = new MutationObserver(() => { setTimeout(medir, 60) }); mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ap', 'data-tema-banco', 'style', 'class'] })
  void document.fonts?.ready.then(() => medir())
  raf = requestAnimationFrame(quadro)

  const trocar = () => { if (agora.length && !parado) { antes = agora; inicioTroca = performance.now() / 1000 } }
  return {
    dados: (l, at) => {
      const iguais = l.length === lista.length && l.every((x, i) => x.id === lista[i].id)
      const guardados = new Map(lista.map((x, i) => [x.id, agora[i]]))
      if ((!iguais || at !== atual) && agora.length && !parado) { antes = l.map((x) => guardados.get(x.id) ?? Array.from({ length: N }, () => [W / 2, H + 40, 2, cores.a, 0] as Ponto)); inicioTroca = performance.now() / 1000 }
      lista = l; atual = at; lerDonos(); medir()
    },
    vista: (v) => { if (v === vista) return; trocar(); vista = v; medir() },
    adiantar: (n) => { alvo = n; mudou = true },
    medir,
    fim: () => { cancelAnimationFrame(raf); ro.disconnect(); mo.disconnect() },
  }
}
