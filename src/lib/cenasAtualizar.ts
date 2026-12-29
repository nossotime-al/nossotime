/*
 * As animações novas do Atualizar (dono 29/12: "coloque todos, inclusive o que já tem, toda vez que atualizar ele atualiza com um
 * diferente, usando as 4 existentes"): Órbita, Timi na sala e Amanhecer. A quarta é a de antes (AnimacaoAtualizar).
 * Valem na tela pequena e na grande (dono 11h30). A Órbita é só do celular; no lugar dela, a tela grande usa a cena do layout escolhido
 * (dono 11h32: "conforme o tema que está o layout escolhido"), em cenasDoLayout.ts.
 * Cada quadro é desenhado só pelo tempo, em segundos. No fim fica um nome só, no lugar e tamanho da tela de abertura (Abrindo.tsx).
 */
import nomeSvg from '../assets/nosso-time-escuro.svg'
import salaVazia from '../assets/timi/sala-vazia.webp'
import salaGrande from '../assets/timi/sala-vazia-tela.webp'
import luzTimi from '../assets/timi/vivo/luz.webp'
import corpo from '../assets/timi/vivo/corpo.webp'
import esquerdo from '../assets/timi/vivo/esquerdo.webp'
import direito from '../assets/timi/vivo/direito.webp'
import cabeca from '../assets/timi/vivo/cabeca.webp'
import olhos from '../assets/timi/vivo/olhos.webp'

import { telaDeCelular } from './layoutInicio'
import { estiloDaqui, type Estilo } from './estilo'
import { cenasDoLayout } from './cenasDoLayout'

type Vez = 'primeira' | 'sala' | 'amanhecer' | 'antes'
export type Cena = 'orbita' | 'sala' | 'amanhecer' | `layout-${Estilo}`
/** A de antes vem por último: a primeira atualização já mostra uma nova. */
export const ORDEM: Vez[] = ['primeira', 'sala', 'amanhecer', 'antes']
const CHAVE = 'nt-atualizar-vez'
const lerVez = () => { try { return (Number(localStorage.getItem(CHAVE)) || 0) % ORDEM.length } catch { return 0 } }
/** A cena desta vez, já deixando marcada a próxima (fica guardado no aparelho e vale depois de o app recomeçar). */
export function cenaDaVez(): Cena | 'antes' {
  const n = lerVez()
  try { localStorage.setItem(CHAVE, String((n + 1) % ORDEM.length)) } catch { /* sem guardar: começa da primeira */ }
  const vez = ORDEM[n]
  return vez !== 'primeira' ? vez : telaDeCelular() ? 'orbita' : `layout-${estiloDaqui()}`
}

const PECAS = { nome: nomeSvg, sala: salaVazia, salaGrande, luz: luzTimi, corpo, esquerdo, direito, cabeca, olhos }
type Peca = keyof typeof PECAS
const imagens: Partial<Record<Peca, HTMLImageElement>> = {}
const carregar = (n: Peca) => { if (!imagens[n]) { const i = new Image(); i.src = PECAS[n]; imagens[n] = i } }
const pronta = (n: Peca) => Boolean(imagens[n]?.complete && imagens[n]!.naturalWidth)
const emPe = () => telaDeCelular() && innerHeight > innerWidth
const daSala = () => (Object.keys(PECAS) as Peca[]).filter((n) => n !== (emPe() ? 'salaGrande' : 'sala'))
/** Deixa as figuras da próxima animação prontas antes do toque. */
export function prepararCena() { carregar('nome'); if (ORDEM[lerVez()] === 'sala') daSala().forEach(carregar) }
export const cenaPronta = (c: Cena) => c === 'sala' ? daSala().every(pronta) : pronta('nome')

export type Cor = [number, number, number]
const TAU = Math.PI * 2
export const VD: Cor = [79, 227, 161], VM: Cor = [255, 107, 107], BR: Cor = [234, 243, 255], SUAVE: Cor = [169, 190, 223], NOITE: Cor = [3, 8, 23], SOL: Cor = [255, 199, 101]
export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), f = (t: number, a: number, b: number) => cl((t - a) / (b - a)), mix = (a: number, b: number, k: number) => a + (b - a) * k
export const out = (k: number) => 1 - Math.pow(1 - k, 3), io = (k: number) => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
export const css = (c: Cor, a = 1) => `rgba(${c.map(Math.round).join(',')},${a})`, entre = (a: Cor, b: Cor, k: number) => a.map((v, i) => mix(v, b[i], k)) as Cor
export const parte = (t: number) => { const k = f(t, .4, 2.35); return k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2 }
const palavra = (p: number) => p >= 100 ? 'Tudo em dia' : p >= 70 ? 'Painel' : p >= 36 ? 'Reuniões' : 'Comandos'
/** Segundo em que o nome já está inteiro na tela. */
export const NOME_INTEIRO = 4.4

/** As cores são as do app, inclusive quando a pessoa escolheu outra. */
function corDoApp(nome: string, reserva: Cor): Cor {
  const s = document.createElement('i'); s.style.cssText = `display:none;color:var(${nome})`; document.body.appendChild(s)
  const c = getComputedStyle(s).color; s.remove()
  const q = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); if (!q || !c) return reserva
  q.fillStyle = c; q.fillRect(0, 0, 1, 1); const d = q.getImageData(0, 0, 1, 1).data
  return d[3] ? [d[0], d[1], d[2]] : reserva
}

/** Prepara o desenho nesta tela e devolve a função que pinta o quadro do segundo t. */
/** O que as cenas do layout usam para desenhar. */
export type Pincel = {
  g: CanvasRenderingContext2D; W: number; H: number; AZ: Cor; OU: Cor
  luz: (x: number, y: number, r: number, c: Cor, a: number) => void
  fita: (p: [number, number][], w: number, c: Cor, a?: number, brilho?: number) => void
  txt: (s: string, x: number, y: number, t: number, peso: number, c: Cor, a: number, lado?: CanvasTextAlign) => void
  numero: (t: number, x: number, y: number, tam: number, a: number) => void
}

export function pintor(tela: HTMLCanvasElement, cena: Cena): (t: number) => void {
  const g = tela.getContext('2d')!, vw = tela.clientWidth || innerWidth, vh = tela.clientHeight || innerHeight, dpr = Math.min(2, devicePixelRatio || 1), fone = emPe()
  // medidas do desenho: o celular em pé tem 786 de largura; a tela deitada, 900 de altura; a tela grande em pé, 1080 de largura
  const W = fone ? 786 : vw / vh >= 1.2 ? 900 * vw / vh : 1080
  tela.width = Math.round(vw * dpr); tela.height = Math.round(vh * dpr)
  const esc = tela.width / W, u = W / vw, H = vh * u
  const AZ = corDoApp('--acento', [91, 184, 245]), OU = corDoApp('--ouro', [231, 184, 75])
  // o nome, na mesma conta do .aa-logo: 76% da largura (até 300 px), 16 px de espaço e a linha de 64 x 4 px
  const NW = Math.min(300, vw * .76) * u, NH = NW * 82.6 / 461.6, NX = (W - NW) / 2, NY = H / 2 - (NH + 20 * u) / 2, LY = NY + NH + 18 * u
  const papel = document.createElement('canvas'); papel.width = tela.width; papel.height = Math.ceil((NH + 120) * esc)

  const grad = (r: CanvasGradient, p: [number, string][]) => { p.forEach(([k, c]) => r.addColorStop(k, c)); return r }
  const fundo = (a: number) => { g.save(); g.globalAlpha *= a; g.fillStyle = grad(g.createRadialGradient(W / 2, 150, 0, W / 2, 150, Math.max(1150, W * .7)), [[0, '#173f94'], [.35, '#0b2160'], [.75, '#050d26'], [1, '#030817']]); g.fillRect(0, 0, W, H); g.restore() }
  const luz = (x: number, y: number, r: number, c: Cor, a: number) => { if (r <= 0 || a <= 0) return; g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = grad(g.createRadialGradient(x, y, 0, x, y, r), [[0, css(c, a)], [.35, css(c, a * .35)], [1, css(c, 0)]]); g.fillRect(x - r, y - r, 2 * r, 2 * r); g.restore() }
  const fita = (p: [number, number][], w: number, c: Cor, a = 1, brilho = 1) => {
    if (p.length < 2 || a <= 0) return
    g.save(); g.lineCap = g.lineJoin = 'round'; g.globalAlpha *= a; g.strokeStyle = g.shadowColor = css(c); g.lineWidth = w; g.shadowBlur = w * 1.9 * brilho * esc
    g.beginPath(); p.forEach(([x, y], j) => j ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); g.restore()
  }
  const txt = (s: string, x: number, y: number, t: number, peso: number, c: Cor, a: number, lado: CanvasTextAlign = 'center') => { if (a <= 0) return; g.save(); g.globalAlpha *= a; g.fillStyle = css(c); g.font = `${peso} ${t}px Inter, system-ui, -apple-system, sans-serif`; g.textAlign = lado; g.fillText(s, x, y); g.restore() }
  const numero = (t: number, x: number, y: number, tam: number, a: number) => { const p = Math.round(100 * parte(t)), ok = p >= 100; txt(p + '%', x, y, tam, 800, ok ? VD : BR, a); txt(palavra(p), x, y + tam * .44, 38, 600, ok ? BR : SUAVE, a) }

  /** Acende o nome da esquerda para a direita ou do centro para os lados. */
  const nome = (k: number, centro: boolean) => {
    const i = imagens.nome; if (k <= 0 || !i) return
    const e = out(k), L = centro ? W / 2 - NW / 2 * e : NX, R = centro ? W / 2 + NW / 2 * e : NX + NW * e, q = papel.getContext('2d')!
    if (k >= 1) { g.drawImage(i, NX, NY, NW, NH); return }
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.clearRect(0, 0, papel.width, papel.height); q.setTransform(esc, 0, 0, esc, 0, 0)
    q.drawImage(i, NX, 60, NW, NH); q.globalCompositeOperation = 'destination-in'; const p = 60 / (R - L + 120)
    q.fillStyle = grad(q.createLinearGradient(L - 60, 0, R + 60, 0), [[0, centro ? 'transparent' : '#000'], [centro ? p * 2 : 0, '#000'], [1 - p * 2, '#000'], [1, 'transparent']]); q.fillRect(0, 0, W, NH + 120)
    g.drawImage(papel, 0, NY - 60, W, papel.height / esc)
    for (const x of centro ? [L, R] : [R]) luz(x, NY + NH / 2, 150 * Math.sin(k * Math.PI), [159, 214, 255], .9)
  }
  const linha = (k: number) => { const w = 30 * u * k; if (k > 0) fita([[W / 2 - w, LY], [W / 2 + w, LY]], 4 * u, AZ) }
  // o fim de todas fica no fundo da tela de abertura, para nada piscar quando o app recomeça
  const fimDaCena = (t: number) => { const k = f(t, 3.5, 4.3); if (k > 0) { g.save(); g.globalAlpha = k; g.fillStyle = css(NOITE); g.fillRect(0, 0, W, H); const r = 420 * u; g.fillStyle = grad(g.createRadialGradient(W / 2, H * .45, 0, W / 2, H * .45, r), [[0, css([8, 32, 72], .9)], [1, css([3, 10, 24], .94)]]); g.fillRect(0, 0, W, H); g.restore() } }

  /* 1. Órbita: as fitas do painel giram, ficam verdes uma a uma e viram a linha do nome */
  const FITAS = [VM, VM, VM, OU, OU, VD, VD, VD], n = FITAS.length
  const orbita = (t: number) => {
    const v = f(t, 0, .45); fundo(v); fimDaCena(t)
    const cy = H / 2 - 60, R = 306, p = 100 * parte(t), gira = Math.pow(f(t, .1, 2.5), 1.5) * TAU * 1.25, feito = f(t, 2.4, 2.7), junta = io(f(t, 2.95, 3.55))
    luz(W / 2, cy, 620, [47, 107, 255], .28 * v * (1 - junta))
    if (feito > 0) {
      luz(W / 2, cy, 900 * out(f(t, 2.4, 2.9)), VD, .42 * (1 - f(t, 2.4, 3.2)))
      const k = out(f(t, 2.4, 3.1)); if (k < 1) { g.save(); g.globalAlpha = (1 - k) * .8; g.strokeStyle = css(VD); g.lineWidth = 6 * (1 - k) + 1; g.beginPath(); g.arc(W / 2, cy, R + 420 * k, 0, TAU); g.stroke(); g.restore() }
    }
    if (junta < 1) FITAS.forEach((base, i) => {
      const ok = cl((p - i * 100 / n) / (100 / n)), a0 = -Math.PI / 2 + (i + .5) * TAU / n + gira, meia = TAU / n * .36, abre = Math.sin(f(t, .1 + i * .03, .8 + i * .03) * Math.PI), r = (R + 60 * abre) * (1 + .05 * Math.sin(feito * Math.PI)), P: [number, number][] = []
      const jk = io(cl(junta * 1.3 - i * .035))
      for (let s = 0; s <= 20; s++) { const q = s / 10 - 1, a = a0 + q * meia * (1 + .5 * abre); P.push([mix(W / 2 + Math.cos(a) * r, W / 2 + (i - 3.5 + q * .5) * 7.5 * u, jk), mix(cy + Math.sin(a) * r, LY, jk)]) }
      fita(P, mix(mix(i ? 22 : 34, 24, v) + 8 * Math.sin(ok * Math.PI), 4 * u, junta), entre(entre(base, VD, out(ok)), AZ, junta), v, 1 + ok * .6)
      if (junta <= 0) { const a = a0 + (((t * 1.4 + i * .31) % 1) * 1.5 - .75) * meia; g.save(); g.globalAlpha = .85 * v; g.strokeStyle = '#fff'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.arc(W / 2, cy, r, a - .028, a + .028); g.stroke(); g.restore() }
    })
    const z = 1 + .12 * Math.sin(feito * Math.PI); g.save(); g.translate(W / 2, cy); g.scale(z, z); numero(t, 0, 44, 150, f(t, .15, .45) * (1 - f(t, 2.8, 3.05))); g.restore()
    if (junta >= 1) linha(1)
    luz(W / 2, LY, 500, AZ, .7 * f(t, 3.45, 3.55) * (1 - f(t, 3.55, 4.2))); nome(f(t, 3.55, 4.2), true)
  }

  /* 2. Timi na sala: os anéis enchem, ele comemora e a câmera entra na tela do rosto, onde acende o nome */
  const peca = (i: HTMLImageElement, x: number, y: number, w: number, ang = 0, ox = .466, oy = .6) => { const h = w * 1045 / 667; g.save(); g.translate(x + w * ox, y + h * oy); g.rotate(ang); g.drawImage(i, -w * ox, -h * oy, w, h); g.restore() }
  const timi = (cx: number, topo: number, w: number, t: number, cara: number, festa: number) => {
    const h = w * 1045 / 667, s = Math.sin, x = cx - w * .466, y = topo - Math.abs(s(festa * TAU)) * h * .09 + s(t * 2) * h * .01, I = imagens as Record<Peca, HTMLImageElement>
    peca(I.luz, x, topo, w); peca(I.esquerdo, x, y, w, s(t * 3) * .08 + festa * (.5 + .3 * s(t * 17)), .2); peca(I.corpo, x, y, w); peca(I.direito, x, y, w, -s(t * 3) * .08 - festa * (.4 + .3 * s(t * 17)), .71, .7)
    g.save(); g.translate(x + w * .466, y + h * .519); g.rotate(s(t * 2.2) * .035 * (1 - f(t, 2.8, 3))); g.translate(-w * .466, -h * .519); g.drawImage(I.cabeca, 0, 0, w, h)
    const ow = I.olhos.naturalWidth / 8; g.globalAlpha *= 1 - f(t, 3.1, 3.35); g.drawImage(I.olhos, ow * cara, 0, ow, I.olhos.naturalHeight, w * .0885, h * .1847, w * .5952, h * .2555); g.restore()
  }
  const sala = (t: number) => {
    const v = f(t, 0, .5), p = 100 * parte(t), feito = f(t, 2.4, 2.65), zoom = Math.pow(f(t, 2.9, 3.65), 2.6), S = Math.max(W / 1920, H / 1081), tw = fone ? 430 : 319 * S, e0 = tw / 430, tx = W / 2, th = tw * 1045 / 667, sobe = fone ? Math.min(0, (H - 1704) * .45) : 0, ty = fone ? 400 : (H - 1081 * S) / 2 + 165 * S
    fundo(v)
    const fx = tx - tw * .466 + tw * .386, fy = ty + th * .312, Z = (1 + .05 * f(t, .1, 2.9)) * Math.pow(26, zoom), m = Math.min(1, zoom * 4)
    g.save(); g.globalAlpha = v; g.translate(mix(fx, W / 2, m), mix(fy + sobe, H / 2, m)); g.scale(Z, Z); g.translate(-fx, -fy)
    if (fone) {
      const i = imagens.sala!, sw = W + 24, sh = sw * i.naturalHeight / i.naturalWidth, sx = (W - sw) / 2, px = (q: number) => sx + q * sw / 880, py = (q: number) => 40 + q * sw / 880
      g.drawImage(i, 0, 0, i.naturalWidth, 4, sx, -200, sw, 242); g.drawImage(i, sx, 40, sw, sh)
      g.fillStyle = grad(g.createLinearGradient(0, 1150, 0, 1560), [[0, css(NOITE, 0)], [1, css(NOITE)]]); g.fillRect(-100, 1150, W + 200, 1400)
      const arco: [number, number][] = []; for (let k = 0; k <= 16; k++) { const q = k / 16; arco.push([mix(px(200), px(690), q), py(369 + 11 * Math.sin(q * Math.PI))]) } fita(arco, 13, [98, 216, 255], 1, .8)
    } else { const sw = 1920 * S, sh = 1081 * S; g.drawImage(imagens.salaGrande!, (W - sw) / 2, (H - sh) / 2, sw, sh) }
    luz(tx, ty + th * .45, 560 * e0, [47, 123, 255], .35)
    const ANEIS: [number, number, Cor][] = [[330, 82, AZ], [268, 64, OU], [392, 102, VD]]
    const aneis = (frente: boolean) => ANEIS.forEach(([rx, ry, c0], k) => {
      const e = out(f(t, .2 + k * .12, .8 + k * .12)), y = ty + th * .72 + ((k - 1) * 74 - Math.sin(t * 2 + k) * 8) * e0, g0 = t * (k % 2 ? -2.4 : 2.1) + k * 2, tam = mix(.9, TAU, cl((p - k * 25) / 50)), c = entre(c0, VD, feito); let P: [number, number][] = []
      const solta = () => { fita(P, (frente ? 13 : 8) * Math.sqrt(e0), c, e * (frente ? 1 : .55), 1.2); P = [] }
      for (let j = 0; j <= 72; j++) { const a = g0 + tam * j / 72; if (Math.sin(a) >= 0 === frente) P.push([tx - 14 * e0 + Math.cos(a) * rx * e * e0, y + Math.sin(a) * ry * e * e0]); else solta() } solta()
    })
    const perto = zoom > .5
    if (!perto) aneis(false)
    timi(tx, ty, tw, t, feito > 0 ? 4 : Math.floor(t * 10) % 23 === 0 ? 3 : 2, feito * (1 - f(t, 3, 3.1)))
    if (!perto) aneis(true)
    if (feito > 0 && !perto) { const k = out(f(t, 2.4, 3.2)); for (let q = 0; q < 26; q++) { const a = q * 2.4, r = ((200 + (q % 5) * 70) * k + 60) * e0, x = tx + Math.cos(a) * r, y = ty + th * .35 + Math.sin(a) * r * 1.1, d = 26 * (1 - k); fita([[x, y], [x + Math.cos(a) * d, y + Math.sin(a) * d]], 7, [OU, VD, AZ][q % 3], 1 - k) } }
    g.restore()
    numero(t, W / 2, fone ? Math.min(1395 + sobe, H - 150) : H * .86, fone ? 150 : 120, f(t, .2, .5) * (1 - f(t, 2.8, 3)))
    const e = f(t, 3.4, 3.68); if (e > 0) { g.save(); g.globalAlpha = e; g.fillStyle = css([2, 5, 13]); g.fillRect(0, 0, W, H); g.restore() } if (t > 3.5) fimDaCena(t)
    nome(f(t, 3.65, 4.3), false); linha(out(f(t, 4.05, 4.4)))
  }

  /* 3. Amanhecer: as fitas correm para o horizonte, a luz sobe com a porcentagem e o sol acende o nome */
  const PISTAS = [VD, AZ, OU, VM, OU, AZ, VD]
  const amanhecer = (t: number) => {
    const v = f(t, 0, .45), k = parte(t), p = 100 * k, feito = f(t, 2.4, 2.9), hz = H * .622, some = 1 - io(f(t, 3.05, 3.95)) * .9, claro = v * (.15 + .85 * k), sobe = 60 * out(f(t, 2.35, 3.3))
    g.save(); g.globalAlpha = v; g.fillStyle = css([2, 6, 17]); g.fillRect(0, 0, W, H); g.globalAlpha = claro * .85 * some
    g.fillStyle = grad(g.createLinearGradient(0, 0, 0, hz), [[0, '#02081c'], [.55, '#0a2f86'], [.85, '#2f8df0'], [1, '#ffd98a']]); g.fillRect(0, 0, W, hz); g.restore()
    g.save(); g.beginPath(); g.rect(0, 0, W, hz); g.clip()
    luz(W / 2, hz, mix(200, 900, k), [62, 139, 255], .55 * v * some); luz(W / 2, hz - sobe, mix(90, 560, k), SOL, .75 * claro * some)
    // raios macios: três leques finos, um dentro do outro (o Safari não desfoca o desenho)
    if (k > .05) { g.globalCompositeOperation = 'lighter'; const l = mix(200, 1500, k); for (let i = 0; i < 17; i++) { const a = -Math.PI * (i + .5) / 17 + Math.sin(t * .7 + i) * .03, w = .034 + .02 * Math.sin(i * 3 + t * 2); g.fillStyle = grad(g.createRadialGradient(W / 2, hz, 60, W / 2, hz, l), [[0, css([255, 220, 150], .055 * k * some)], [1, css([90, 170, 255], 0)]]); for (const q of [1, .75, .5, .25]) { g.beginPath(); g.moveTo(W / 2, hz); g.lineTo(W / 2 + Math.cos(a - w * q) * l, hz + Math.sin(a - w * q) * l); g.lineTo(W / 2 + Math.cos(a + w * q) * l, hz + Math.sin(a + w * q) * l); g.fill() } } g.globalCompositeOperation = 'source-over' }
    const rs = fone ? 130 : 100, sy = hz + rs + 20 - (rs + 60) * k - sobe * (fone ? 1 : .6) + 330 * io(f(t, 3.05, 3.8)); g.globalAlpha = v * some; g.fillStyle = grad(g.createRadialGradient(W / 2, sy, 10, W / 2, sy, rs), [[0, '#FFFDF2'], [.7, '#FFE3A0'], [1, css(SOL)]]); g.beginPath(); g.arc(W / 2, sy, rs, 0, TAU); g.fill(); g.restore()
    // o chão e as fitas
    g.save(); g.beginPath(); g.rect(0, hz, W, H - hz); g.clip(); g.globalAlpha = v; g.fillStyle = css([2, 7, 19]); g.fillRect(0, hz, W, H - hz)
    g.fillStyle = grad(g.createLinearGradient(0, hz, 0, H), [[0, css([255, 205, 120], .5 * claro * some)], [.12, css([50, 120, 240], .35 * claro * some)], [1, css(NOITE, 0)]]); g.fillRect(0, hz, W, H - hz)
    PISTAS.forEach((c0, i) => {
      const x1 = W / 2 + (i - 3) * (fone ? 300 : W * .2), x0 = W / 2 + (i - 3) * 9, ok = cl((p - i * 12) / 20), pt = (z: number): [number, number] => [mix(x1, x0, z), mix(H + 60, hz, z)], cab = out(f(t, .1 + i * .05, 1 + i * .05)), [bx, by] = pt(cab)
      const faixa = (m: number, a: number) => { g.globalAlpha = v * some * a; const w = mix(26, 1.2, cab) * m; g.beginPath(); g.moveTo(x1 - 26 * m, H + 60); g.lineTo(bx - w, by); g.lineTo(bx + w, by); g.lineTo(x1 + 26 * m, H + 60); g.fill() }
      g.fillStyle = css(entre(c0, VD, feito)); g.globalCompositeOperation = 'lighter'; faixa(2.6, .09); faixa(1.8, .14); g.globalCompositeOperation = 'source-over'; faixa(1, .45 + .55 * ok)
      for (let j = 0; j < 4; j++) { const q = (t * (1.1 + feito) + j / 4 + i * .13) % 1, z = 1 - Math.pow(1 - q, 2.4), z2 = 1 - Math.pow(1 - Math.min(1, q + .06), 2.4); if (z2 > cab) continue; const [ax, ay] = pt(z), [cx, cy] = pt(z2), w = mix(11, .6, z); g.globalAlpha = v * some * .9; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(ax - w, ay); g.lineTo(cx - w * .7, cy); g.lineTo(cx + w * .7, cy); g.lineTo(ax + w, ay); g.fill() }
    }); g.restore()
    const lw = W * .6 * out(v); fita([[W / 2 - lw, hz], [W / 2 + lw, hz]], 4, [207, 233, 255], v * some, 2)
    numero(t, W / 2, fone ? H * .33 : H * .25, fone ? 190 : 140, f(t, .15, .45) * (1 - f(t, 2.85, 3.1)))
    luz(W / 2, mix(hz, H / 2, f(t, 3, 3.4)), 1500 * f(t, 2.95, 3.35), [111, 180, 255], .75 * f(t, 2.95, 3.3) * (1 - f(t, 3.25, 3.7)))
    fimDaCena(t); nome(f(t, 3.6, 4.3), true); linha(out(f(t, 3.95, 4.4)))
  }

  /** A cena do layout: no fim ela se recolhe na linha do nome, e o nome abre a partir dela. */
  const doLayout = (e: Estilo) => {
    const cenaDele = cenasDoLayout({ g, W, H, AZ, OU, luz, fita, txt, numero })[e]
    return (t: number) => {
      const v = f(t, 0, .45), k = io(f(t, 2.95, 3.6)); fundo(v); fimDaCena(t)
      if (k < 1) { g.save(); g.globalAlpha = v; g.translate(W / 2, LY); g.scale(mix(1, 64 * u / W, k), mix(1, .004, k)); g.translate(-W / 2, -LY); cenaDele(t, f(t, 2.4, 2.75), 1 - f(t, 2.85, 3.1)); g.restore() }
      linha(f(t, 3.5, 3.6)); luz(W / 2, LY, 60 + 500 * k, AZ, .7 * f(t, 3.3, 3.6) * (1 - f(t, 3.6, 4.25))); nome(f(t, 3.6, 4.25), true)
    }
  }

  const desenho = cena === 'orbita' ? orbita : cena === 'sala' ? sala : cena === 'amanhecer' ? amanhecer : doLayout(cena.slice(7) as Estilo)
  return (t) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, tela.width, tela.height); g.setTransform(esc, 0, 0, esc, 0, 0); desenho(t) }
}
