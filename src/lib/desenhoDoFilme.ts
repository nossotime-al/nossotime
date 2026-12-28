/*
 * O desenho do filme da gestão (dono 28/12 0h00, modelo B): a foto na tela toda, andando devagar, com as tarjas de cinema e a frase grande.
 * Uma cena é desenhada num instante, e a mesma mão faz o filme na tela, o arquivo de vídeo, a apresentação e o PDF.
 */
import { bloco, fonte, gravar, quebrar, resolverCores, TAM, PRONTA, type Folha, type Fotos, type G } from './desenhoDaMeta'
import { cenaEm, tempos, type Cena } from './filmeDoAno'
import type { Trilha } from './trilhaDoFilme'

const CORES = { preto: 'black', branco: 'white', fumaca: 'color-mix(in srgb, white 86%, black)', veu: 'color-mix(in srgb, black 84%, transparent)', meio: 'color-mix(in srgb, black 46%, transparent)', nada: 'color-mix(in srgb, black 0%, transparent)', luz: 'color-mix(in srgb, var(--acento) 42%, black)', acento: 'var(--acento)' }
export type CoresFilme = Record<keyof typeof CORES, string> & { fonte: string }
export const coresDoFilme = (): CoresFilme => resolverCores(CORES)
type F = Omit<Folha, 'c'> & { c: CoresFilme; barra: number }
const limite = (v: number) => Math.max(0, Math.min(1, v)), suave = (t: number, de: number, dura: number) => 1 - Math.pow(1 - limite((t - de) / dura), 3)
function entra(f: F, t: number, de: number, faz: () => void) { const p = suave(t, de, 1); if (p <= 0) return; f.g.save(); f.g.globalAlpha *= p; f.g.translate(0, (1 - p) * 22); faz(); f.g.restore() }

/** A foto cobre a área e anda: uma vez chega perto, na outra vai para o lado. */
function cobrir(f: F, im: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, u: number, jeito: number) {
  const iw = (im as HTMLImageElement).naturalWidth || im.width, ih = (im as HTMLImageElement).naturalHeight || im.height, z = 1.05 + 0.09 * (jeito % 2 ? 1 - u : u), k = Math.max(w / iw, h / ih) * z, W = iw * k, H = ih * k, lado = (jeito % 3 - 1) * 0.6 * (u - 0.5)
  f.g.save(); f.g.beginPath(); f.g.rect(x, y, w, h); f.g.clip(); f.g.drawImage(im, x + (w - W) / 2 + ((W - w) / 2) * lado, y + (h - H) / 2, W, H); f.g.restore()
}
/** A mesma foto bem borrada, para o fundo da foto em pé. Guardada: faz uma vez só. */
const borradas = new WeakMap<HTMLImageElement, HTMLCanvasElement>()
function borrada(im: HTMLImageElement): HTMLCanvasElement {
  let c = borradas.get(im); if (c) return c
  c = document.createElement('canvas'); c.width = 24; c.height = Math.max(4, Math.round((24 * im.naturalHeight) / im.naturalWidth)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height)
  borradas.set(im, c); return c
}
/** Devolve a largura livre para a letra: a foto em pé fica inteira à direita e o texto ganha o lado esquerdo. */
function quadro(f: F, im: HTMLImageElement | undefined, u: number, jeito: number, forca = 1): number {
  const { g, W, H, c, m, pe } = f, cheia = W - 2 * m
  if (!im) { const r = g.createRadialGradient(W * (0.72 - 0.1 * u), H * 0.3, 0, W * 0.6, H * 0.4, W * 0.85); r.addColorStop(0, c.luz); r.addColorStop(1, c.preto); g.fillStyle = r; g.fillRect(0, 0, W, H); return cheia }
  const emPe = !pe && im.naturalHeight > im.naturalWidth * 0.95
  if (emPe) {
    const h = H - 2 * f.barra, w = Math.min(W * 0.46, (h * im.naturalWidth) / im.naturalHeight), x = W - m * 0.6 - w
    cobrir(f, borrada(im), 0, 0, W, H, 0, 1); g.fillStyle = c.meio; g.fillRect(0, 0, W, H); cobrir(f, im, x, f.barra, w, h, u, 0)
    return x - m - 50
  }
  cobrir(f, im, 0, 0, W, H, u, jeito)
  if (forca) { g.globalAlpha *= forca; const b = g.createLinearGradient(0, H, 0, H * (pe ? 0.3 : 0.22)); b.addColorStop(0, c.veu); b.addColorStop(1, c.nada); g.fillStyle = b; g.fillRect(0, 0, W, H); if (!pe) { const l = g.createLinearGradient(0, 0, W * 0.75, 0); l.addColorStop(0, c.meio); l.addColorStop(1, c.nada); g.fillStyle = l; g.fillRect(0, 0, W, H) } g.globalAlpha /= forca }
  return cheia
}
/** Mede antes de escrever: a frase nasce de baixo para cima e nunca passa da tarja. */
function linhas(f: F, texto: string, larg: number, tam: number, max: number, peso = 700) { let s = tam, n = 1; for (; s > 14; s *= 0.94) { fonte(f, s, peso); const l = quebrar(f, texto, larg); n = l.length; if (n <= max && l.every((q) => f.g.measureText(q).width <= larg + 1)) break } return { s, alt: n * s * 1.08 } }
function meio(f: F, texto: string, y: number, tam: number, cor: string, peso = 700): number { f.g.shadowColor = f.c.veu; f.g.shadowBlur = 26; const L = f.W - 2 * f.m; let s = tam; for (; s > 16; s *= 0.94) { fonte(f, s, peso); if (f.g.measureText(texto).width <= L) break } f.g.fillStyle = cor; f.g.textAlign = 'center'; f.g.textBaseline = 'alphabetic'; f.g.fillText(texto, f.W / 2, y + s * 0.78); return s }
/** Frase embaixo, à esquerda, com o número gigante em cima quando tem. */
function dizer(f: F, t: number, a: string, b: string, larg: number, numero = '', tam = f.pe ? 74 : 104) {
  const { H, m, c } = f, chao = H - f.barra - (f.pe ? 64 : 58), sub = b ? linhas(f, b, larg, f.pe ? 32 : 30, 2, 500) : { s: 0, alt: 0 }, tit = linhas(f, a, Math.min(larg, f.pe ? larg : 1180), numero ? tam * 0.68 : tam, numero ? 2 : 3)
  f.g.shadowColor = c.veu; f.g.shadowBlur = 26
  const yb = chao - sub.alt, ya = yb - tit.alt - (b ? 20 : 0)
  if (numero) { let s = f.pe ? 260 : 320; for (; s > 70; s *= 0.94) { fonte(f, s, 780); if (f.g.measureText(numero).width <= larg && s * 0.76 < ya - f.barra - 60) break }
    entra(f, t, 0.35, () => { fonte(f, s, 780); f.g.fillStyle = c.branco; f.g.textAlign = 'left'; f.g.textBaseline = 'alphabetic'; f.g.fillText(numero, m - s * 0.05, ya - 34) }) }
  entra(f, t, numero ? 0.75 : 0.45, () => { bloco(f, a, m, ya, Math.min(larg, f.pe ? larg : 1180), tit.s, numero ? 2 : 3, c.branco, 700, 1.08) })
  if (b) entra(f, t, numero ? 1.15 : 0.9, () => { bloco(f, b, m, yb, larg, sub.s, 2, c.fumaca, 500, 1.08) })
}
/** Desenha a cena no instante `t`, de `dura` segundos. */
export function desenharCena(g: G, s: Cena, t: number, dura: number, jeito: number, o: { W: number; H: number; c: CoresFilme; fotos: Fotos }) {
  const { W, H, c, fotos } = o, pe = H > W, f: F = { g, W, H, pe, c, m: pe ? 56 : 92, barra: pe ? 0 : Math.round(H * 0.092) }, u = limite(t / dura), im = 'foto' in s && s.foto ? fotos.get(s.foto.url) : undefined
  g.save(); g.globalAlpha = 1; g.fillStyle = c.preto; g.fillRect(0, 0, W, H); g.textAlign = 'left'
  if (s.tipo === 'dupla') {
    const [a, b] = s.fotos.map((x) => fotos.get(x.url)), v = pe ? H / 2 : W / 2, d = 3
    if (a) cobrir(f, a, 0, 0, pe ? W : v - d, pe ? v - d : H, u, 0); if (b) cobrir(f, b, pe ? 0 : v + d, pe ? v + d : 0, pe ? W : v - d, pe ? v - d : H, u, 1)
    const r = g.createLinearGradient(0, H, 0, H * 0.4); r.addColorStop(0, c.veu); r.addColorStop(1, c.nada); g.fillStyle = r; g.fillRect(0, H * 0.4, W, H * 0.6)
    dizer(f, t, s.a, s.b, W - 2 * f.m, '', pe ? 60 : 76)
  } else if (s.tipo === 'nomes') {
    quadro(f, undefined, u, 0); const n = s.nomes.length, alt = Math.min(pe ? 118 : 74, (H - 2 * f.barra - 210) / n), y0 = (H - (n * alt + 84)) / 2
    entra(f, t, 0.1, () => { meio(f, s.a, y0, 30, c.fumaca, 500) }); s.nomes.forEach((x, k) => entra(f, t, 0.5 + k * 0.25, () => { meio(f, x, y0 + 84 + k * alt, alt * 0.72, c.branco) }))
  } else if (s.tipo === 'abre' || s.tipo === 'ano' || s.tipo === 'conta' || s.tipo === 'fim') {
    const grande = s.tipo === 'abre' || s.tipo === 'ano'
    if (im) { quadroCheio(f, im, u, jeito); g.fillStyle = c.meio; g.fillRect(0, 0, W, H) } else quadro(f, undefined, u, jeito)
    let tam = grande ? (pe ? 300 : 340) : s.tipo === 'conta' ? 128 : 84; for (; tam > 40; tam *= 0.94) { fonte(f, tam, grande ? 780 : 700); if (g.measureText(s.a).width <= W - 2 * f.m) break }
    const y = H / 2 - (tam * 0.78 + (s.b ? 92 : 0)) / 2
    entra(f, t, 0.3, () => { meio(f, s.a, y, tam, c.branco, grande ? 780 : 700) }); if (s.b) entra(f, t, 1, () => { meio(f, s.b, y + tam * 0.78 + 58, 36, c.fumaca, 500) })
  } else {
    const larg = quadro(f, im, u, jeito)
    dizer(f, t, s.a, s.b, larg, s.tipo === 'meta' ? s.numero : '', s.tipo === 'foto' ? (pe ? 60 : 76) : undefined)
  }
  if (f.barra) { g.shadowBlur = 0; g.fillStyle = c.preto; g.fillRect(0, 0, W, f.barra); g.fillRect(0, H - f.barra, W, f.barra) }
  g.restore()
}
/** Fundo de abertura: aqui a foto em pé também cobre tudo, porque o texto fica no meio. */
function quadroCheio(f: F, im: HTMLImageElement, u: number, jeito: number) { cobrir(f, im, 0, 0, f.W, f.H, u, jeito) }

export const FUNDE = 0.7
/** O filme no segundo `T`: a cena nova clareia por cima da anterior; abre e fecha no preto. */
export function desenharFilme(g: G, l: Cena[], ts: number[], T: number, o: { W: number; H: number; c: CoresFilme; fotos: Fotos }, camada: HTMLCanvasElement) {
  const { k, x } = cenaEm(ts, T), m = g.getTransform()
  if (k > 0 && x < FUNDE) {
    desenharCena(g, l[k - 1], ts[k - 1] + x, ts[k - 1] + FUNDE, k - 1, o)
    if (camada.width !== g.canvas.width || camada.height !== g.canvas.height) { camada.width = g.canvas.width; camada.height = g.canvas.height }
    const h = camada.getContext('2d')!; h.setTransform(m); desenharCena(h, l[k], x, ts[k] + FUNDE, k, o)
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = limite(x / FUNDE); g.drawImage(camada, 0, 0); g.restore()
  } else desenharCena(g, l[k], x, ts[k] + FUNDE, k, o)
  const preto = Math.max(k === 0 ? 1 - x / 0.9 : 0, k === l.length - 1 ? 1 - (ts[k] - x) / 0.9 : 0)
  if (preto > 0) { g.save(); g.globalAlpha = limite(preto); g.fillStyle = o.c.preto; g.fillRect(0, 0, o.W, o.H); g.restore() }
}
/** Grava o filme no próprio aparelho, com a música quando a pessoa quer. A última cena leva quem gerou (dono 15/12). */
export function gravarFilme(l: Cena[], fotos: Fotos, c: CoresFilme, quem: string, trilha: Trilha | null, anda: (feito: number) => void, parar: AbortSignal): Promise<Blob> {
  const ts = tempos(l), total = ts.reduce((s, x) => s + x, 0), camada = document.createElement('canvas'), ultima = total - (ts[ts.length - 1] ?? 0)
  return gravar(total, (g, T) => {
    desenharFilme(g, l, ts, T, { ...TAM, c, fotos }, camada)
    if (T >= ultima) { g.save(); g.globalAlpha = 0.8 * limite((T - ultima) / 0.8); g.font = `500 17px ${c.fonte}`; g.fillStyle = c.fumaca; g.textAlign = 'center'; g.fillText(quem, TAM.W / 2, TAM.H - 34, TAM.W - 120); g.restore() }
  }, anda, parar, trilha)
}
/** Uma imagem por cena, para o PDF da apresentação. */
export async function fotografarCenas(l: Cena[], fotos: Fotos, c: CoresFilme): Promise<Blob[]> {
  const tela = document.createElement('canvas'); tela.width = 1920; tela.height = 1080
  const g = tela.getContext('2d', { alpha: false })!, z = tela.width / TAM.W, out: Blob[] = []
  for (const [k, s] of l.entries()) { g.setTransform(z, 0, 0, z, 0, 0); desenharCena(g, s, PRONTA, PRONTA * 2, k, { ...TAM, c, fotos }); out.push(await new Promise<Blob>((ok, nao) => tela.toBlob((b) => (b ? ok(b) : nao(new Error('sem imagem'))), 'image/jpeg', 0.88))) }
  return out
}
