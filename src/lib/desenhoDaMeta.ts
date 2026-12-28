/*
 * O desenho da apresentação da meta (dono 27/12, modelo A). Uma tela é desenhada num instante `t` (em segundos): a mesma mão faz a
 * apresentação ao vivo, cada página do PDF e o vídeo, para saírem iguais. As cores vêm sempre das variáveis do app (coresDaTela).
 * Vídeo: o quadro é gravado no próprio aparelho, sem mandar nada para fora. MP4 quando o aparelho grava MP4; senão, WebM.
 */
import { mostrar } from './metaCentral'
import { rotulosDaEstrada, tracar, type Previsao } from './analiseMeta'
import { segundos, type TelaMeta } from './slidesDaMeta'

const CORES = {
  fundo: 'var(--fundo)', luz: 'color-mix(in srgb, var(--acento) 25%, var(--fundo))', meio: 'color-mix(in srgb, var(--acento) 9%, var(--fundo))', texto: 'var(--texto)', suave: 'var(--suave)',
  acento: 'var(--acento)', ok: 'var(--ok)', ouro: 'var(--ouro)', alerta: 'var(--alerta)', trilho: 'color-mix(in srgb, var(--acento) 18%, transparent)', linha: 'color-mix(in srgb, var(--acento) 30%, transparent)', veu: 'color-mix(in srgb, var(--fundo) 88%, transparent)', nada: 'color-mix(in srgb, var(--fundo) 0%, transparent)',
}
export type Cores = Record<keyof typeof CORES, string> & { fonte: string }
/** "color(srgb 0.1 0.2 0.3 / 0.5)" vira rgba: nem todo aparelho aceita a forma nova no desenho. */
const emRgb = (t: string) => { const m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/.exec(t); return m ? `rgba(${m.slice(1, 4).map((x) => Math.round(Math.max(0, Math.min(1, Number(x))) * 255)).join(', ')}, ${m[4] ?? 1})` : t }
/** Lê as cores do app de hoje (layout e cores escolhidos), já resolvidas para o desenho. */
export const coresDaTela = (): Cores => resolverCores(CORES)
export function resolverCores<K extends string>(l: Record<K, string>): Record<K, string> & { fonte: string } {
  const el = document.createElement('i'); el.style.display = 'none'; document.body.append(el)
  const c = Object.fromEntries(Object.entries<string>(l).map(([k, v]) => { el.style.color = ''; el.style.color = v; return [k, emRgb(getComputedStyle(el).color)] })) as Record<K, string> & { fonte: string }
  c.fonte = getComputedStyle(document.body).fontFamily || 'sans-serif'
  el.parentNode?.removeChild(el)
  return c
}
export type Fotos = Map<string, HTMLImageElement>
/** Abre as fotos das telas. A que não abrir fica de fora. */
export async function abrirFotos(telas: TelaMeta[]): Promise<Fotos> {
  const urls = [...new Set(telas.flatMap((s) => (s.tipo === 'antes' ? [s.antes.url, s.depois.url] : s.tipo === 'foto' ? [s.foto.url] : [])))], m: Fotos = new Map()
  await Promise.all(urls.map(async (u) => { const im = await abrirFoto(u); if (im) m.set(u, im) }))
  return m
}
/** Uma foto pronta para desenhar. null = não abriu, ou o aparelho não deixa copiar (estragaria o PDF e o vídeo inteiros). */
export async function abrirFoto(u: string): Promise<HTMLImageElement | null> {
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u
    await Promise.race([im.decode(), new Promise((_, nao) => setTimeout(() => nao(new Error('demorou')), 15000))])
    const p = document.createElement('canvas'); p.width = p.height = 1; const g = p.getContext('2d')!; g.drawImage(im, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1)
    return im
  } catch { return null }
}
/** Tela de foto só entra quando a foto abriu. */
export const comFoto = (l: TelaMeta[], f: Fotos) => l.filter((s) => (s.tipo === 'antes' ? f.has(s.antes.url) && f.has(s.depois.url) : s.tipo === 'foto' ? f.has(s.foto.url) : true))

export type G = CanvasRenderingContext2D
/** O que as letras precisam: o desenho e a fonte do app. */
export type Mao = { g: G; c: { fonte: string } }
export type Folha = { g: G; W: number; H: number; pe: boolean; c: Cores; m: number }
const limite = (v: number) => Math.max(0, Math.min(1, v))
/** 0 a 1 entre `de` e `de + dura`, saindo depressa e chegando devagar. */
const vai = (t: number, de: number, dura: number) => 1 - Math.pow(1 - limite((t - de) / dura), 3)
export const fonte = (f: Mao, tam: number, peso = 700) => { f.g.font = `${peso} ${tam}px ${f.c.fonte}`; f.g.letterSpacing = `${(-tam * (tam > 90 ? 0.05 : tam > 30 ? 0.028 : 0.005)).toFixed(2)}px` }

export function quebrar(f: Mao, texto: string, larg: number): string[] {
  const out: string[] = []; let l = ''
  for (const p of texto.split(/\s+/).filter(Boolean)) { const n = l ? `${l} ${p}` : p; if (l && f.g.measureText(n).width > larg) { out.push(l); l = p } else l = n }
  return l ? [...out, l] : out
}
/** Escreve sem cortar: a letra diminui até caber nas linhas que pode ocupar. Devolve onde terminou. */
export function bloco(f: Mao, texto: string, x: number, y: number, larg: number, tam: number, max: number, cor: string, peso = 700, alt = 1.14): number {
  if (!texto) return y
  let l: string[] = [], s = tam
  for (; s > 14; s *= 0.94) { fonte(f, s, peso); l = quebrar(f, texto, larg); if (l.length <= max && l.every((q) => f.g.measureText(q).width <= larg + 1)) break }
  f.g.fillStyle = cor; f.g.textAlign = 'left'; f.g.textBaseline = 'alphabetic'
  l.forEach((q, k) => f.g.fillText(q, x, y + s * 0.8 + k * s * alt))
  return y + l.length * s * alt
}
/** Entra subindo e clareando. */
function entra(f: Folha, t: number, de: number, faz: () => void, sobe = 26) {
  const p = vai(t, de, 0.8); if (p <= 0) return
  f.g.save(); f.g.globalAlpha *= p; f.g.translate(0, (1 - p) * sobe); faz(); f.g.restore()
}
function fundo(f: Folha, t: number) {
  const { g, W, H, c } = f, d = Math.min(1, t / 8) * W * 0.05, r = g.createLinearGradient(-W * 0.02 + d, 0, W * 0.86 + d, H * 0.72)
  r.addColorStop(0, c.luz); r.addColorStop(0.42, c.meio); r.addColorStop(0.85, c.fundo); g.fillStyle = r; g.fillRect(0, 0, W, H)
}
const caminho = (g: G, p: [number, number][]) => { g.beginPath(); p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))) }
const tamanho = (p: [number, number][]) => p.slice(1).reduce((s, q, k) => s + Math.hypot(q[0] - p[k][0], q[1] - p[k][1]), 0)
/** O pedaço do caminho até a fração `f`. */
function ate(p: [number, number][], fr: number): [number, number][] {
  let falta = tamanho(p) * limite(fr); const out = [p[0]]
  for (let k = 1; k < p.length && falta > 0; k++) { const [a, b] = p[k - 1], [x, y] = p[k], d = Math.hypot(x - a, y - b), u = d ? Math.min(1, falta / d) : 1; out.push([a + (x - a) * u, b + (y - b) * u]); falta -= d }
  return out
}
const COR: Record<string, keyof Cores> = { inicio: 'texto', hoje: 'texto', sub: 'suave', fim: 'ouro', falta: 'alerta', meta: 'ok' }
/** A estrada do número, até a previsão. `so` = só a faixa, para a abertura. */
export function estrada(f: Folha, v: Previsao, cx: { x0: number; x1: number; y0: number; y1: number }, t: number, so = false) {
  const { g, c, W, H } = f, z = f.pe ? 0.92 : 1, tr = tracar(v, cx), anda = vai(t, 0.3, 2.2), l = ate(tr.pontos, anda), chega = v.e === 'chega' || v.e === 'chegou'
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'
  if (!so) { g.save(); g.globalAlpha *= vai(t, 0, 0.8); g.strokeStyle = c.ok; g.lineWidth = 4 * z; g.setLineDash([4 * z, 12 * z]); caminho(g, [[cx.x0 - 8, tr.yAlvo], [Math.min(W - f.m, cx.x1 + 90 * z), tr.yAlvo]]); g.stroke(); g.restore() }
  const larg = (so ? 24 : 16) * z
  if (l.length > 1) {
    g.strokeStyle = c.acento; g.save(); g.globalAlpha *= 0.15; g.lineWidth = larg * 2.75; caminho(g, l); g.stroke(); g.restore()
    g.lineWidth = larg; caminho(g, l); g.stroke()
    if (so) { g.strokeStyle = c.texto; g.lineWidth = 4 * z; g.lineCap = 'butt'; g.setLineDash([17 * z, 38 * z]); g.lineDashOffset = -t * 26; caminho(g, l); g.stroke(); g.setLineDash([]) }
  }
  if (!so) {
    const cor = chega ? c.ok : c.ouro, prev = tr.fim && limite((t - 2.5) / 1.3)
    if (tr.fim && prev) { g.lineCap = 'round'; g.strokeStyle = cor; g.lineWidth = 10 * z; g.setLineDash([1, 21 * z]); caminho(g, ate([tr.hoje, tr.fim], prev)); g.stroke(); g.setLineDash([]) }
    if (tr.falta && t > 3.8 && Math.abs(tr.yAlvo - tr.falta[1]) > 34 * z) { const s = Math.sign(tr.yAlvo - tr.falta[1]) || 1; g.save(); g.globalAlpha *= vai(t, 3.8, 0.6); g.strokeStyle = c.alerta; g.lineWidth = 5 * z; caminho(g, [[tr.falta[0], tr.falta[1] + 24 * z * s], [tr.falta[0], tr.yAlvo - 7 * s]]); g.stroke(); g.restore() }
    const bola = (p: [number, number], x: string, a: number) => { g.save(); g.globalAlpha *= a; g.beginPath(); g.arc(p[0], p[1], 16 * z, 0, 7); g.fillStyle = c.fundo; g.fill(); g.strokeStyle = x; g.lineWidth = 7 * z; g.stroke(); g.restore() }
    if (t > 2.2) bola(tr.hoje, v.e === 'chegou' ? c.ok : c.acento, vai(t, 2.2, 0.5))
    if (tr.fim && t > 3.5) bola(tr.fim, cor, vai(t, 3.5, 0.5))
    let doFim = false
    for (const r of rotulosDaEstrada(v, tr, z * 1.12)) {
      if (r.k === 'fim') doFim = true
      const q = r.k === 'meta' ? 0.4 : r.k === 'inicio' ? 0.5 : doFim || r.k === 'falta' ? 3.7 : 2.3
      entra(f, t, q, () => { fonte(f, r.tam, r.k === 'sub' ? 500 : 700); g.fillStyle = c[r.k === 'fim' && chega ? 'ok' : COR[r.k]]; g.textAlign = r.a === 'start' ? 'left' : r.a === 'end' ? 'right' : 'center'; g.textBaseline = 'alphabetic'; g.fillText(r.t, Math.min(r.x, W - f.m), Math.min(r.y, H - 20)) }, 10)
    }
  }
  g.restore()
}
/** A foto cobre a tela inteira e anda devagar. */
function cobrir(f: Folha, im: HTMLImageElement, t: number, dura: number) {
  const { g, W, H } = f, k = Math.max(W / im.naturalWidth, H / im.naturalHeight) * (1.03 + 0.07 * limite(t / dura)), w = im.naturalWidth * k, h = im.naturalHeight * k
  g.drawImage(im, (W - w) / 2, (H - h) / 2, w, h)
}
function legenda(f: Folha, t: number, a: string, b: string) {
  const { g, W, H, c, m } = f, r = g.createLinearGradient(0, H * 0.5, 0, H); r.addColorStop(0, c.nada); r.addColorStop(1, c.veu); g.fillStyle = r; g.fillRect(0, H * 0.5, W, H * 0.5)
  entra(f, t, 0.4, () => { bloco(f, a, m, H - m - (b ? 118 : 76), W - 2 * m, f.pe ? 40 : 50, 1, c.texto); bloco(f, b, m, H - m - 40, W - 2 * m, 25, 1, c.suave, 500) })
}
/** Desenha uma tela no instante `t`. Com `t` grande, ela está pronta (é assim que vai para o PDF). */
export function desenhar(g: G, s: TelaMeta, t: number, o: { W: number; H: number; c: Cores; fotos: Fotos }) {
  const { W, H, c } = o, pe = H > W, m = pe ? 56 : 90, f: Folha = { g, W, H, pe, c, m }, larg = W - 2 * m
  g.save(); g.clearRect(0, 0, W, H); fundo(f, t)
  if (s.tipo === 'capa') {
    if (s.v) estrada(f, s.v, pe ? { x0: m + 20, x1: W - m - 20, y0: H * 0.66, y1: H * 0.86 } : { x0: W * 0.58, x1: W - m - 30, y0: H * 0.32, y1: H * 0.68 }, t, true)
    const L = pe ? larg : W * 0.5 - m * 0.4, y0 = pe ? H * 0.12 : H * 0.17
    entra(f, t, 0, () => bloco(f, s.cima, m, y0, L, 27, 2, c.suave, 500))
    let y = y0 + (pe ? 90 : 76)
    if (s.v) { const n = s.antes + mostrar({ u: '', casas: s.casas }, s.n * vai(t, 0.3, 1.9)) + s.depois, cheio = s.antes + mostrar({ u: '', casas: s.casas }, s.n) + s.depois
      let tam = pe ? 230 : 260; for (; tam > 60; tam *= 0.94) { fonte(f, tam); if (g.measureText(cheio).width <= L) break }
      entra(f, t, 0.2, () => { fonte(f, tam); g.fillStyle = c.texto; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(n, m - tam * 0.05, y + tam * 0.76) }); y += tam * 0.76 + 62 }
    let y2 = y; entra(f, t, 1, () => { y2 = bloco(f, s.a, m, y, L, pe ? 48 : 54, pe ? 4 : 3, c.texto) })
    entra(f, t, 1.6, () => bloco(f, s.b, m, y2 + 28, L, 26, 4, c.suave, 500, 1.35))
  } else if (s.tipo === 'estrada') {
    let y = m; entra(f, t, 0, () => { y = bloco(f, s.a, m, m, larg, pe ? 50 : 58, 2, s.v.e === 'nao' ? c.ouro : s.v.e === 'venceu' ? c.alerta : c.texto); bloco(f, s.b, m, y + 14, larg, 25, 2, c.suave, 500, 1.3) })
    const desce = s.v.alvo < s.v.base
    estrada(f, s.v, { x0: m + 16, x1: W - m - 170, y0: H * (pe ? 0.34 : 0.38) + (desce ? 20 : 0), y1: H * (pe ? 0.72 : 0.82) - (desce ? 0 : 60) }, t)
  } else if (s.tipo === 'lista') {
    const n = s.itens.length, y0 = pe ? H * 0.12 : m, topo = y0 + 120, alt = Math.min(pe ? 190 : 170, (H - topo - m * 0.7) / Math.max(1, n)), tam = Math.min(pe ? 38 : 44, alt * 0.4)
    entra(f, t, 0, () => bloco(f, s.a, m, y0, larg, pe ? 54 : 64, 1, c.texto))
    s.itens.forEach((x, k) => { const de = 0.7 + k * 1.1, y = topo + k * alt
      entra(f, t, de, () => { g.fillStyle = c.linha; g.fillRect(m, y, larg * vai(t, de, 1.2), 2); bloco(f, `${k + 1}`, m, y + alt * 0.26, 60, tam, 1, c.acento); bloco(f, x, m + 76, y + alt * 0.26, larg - 76, tam, 2, c.texto, 600, 1.18) }) })
  } else if (s.tipo === 'antes') {
    const a = o.fotos.get(s.antes.url), d = o.fotos.get(s.depois.url), p = W * (1 - 0.5 * vai(t, 1.2, 2.4))
    if (a && d) { cobrir(f, d, t, 6); g.save(); g.beginPath(); g.rect(0, 0, p, H); g.clip(); cobrir(f, a, t, 6); g.restore(); g.fillStyle = c.acento; g.fillRect(p - 3, 0, 6, H) }
    const r = g.createLinearGradient(0, H * 0.55, 0, H); r.addColorStop(0, c.nada); r.addColorStop(1, c.veu); g.fillStyle = r; g.fillRect(0, H * 0.55, W, H * 0.45)
    const nome = (t2: number, x: number, k: string, em: number) => entra(f, t, t2, () => { bloco(f, k, x, H - m - 80, W / 2 - m - 20, 46, 1, c.texto); bloco(f, new Date(em).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }), x, H - m - 26, W / 2 - m - 20, 23, 1, c.suave, 500) })
    nome(0.3, m, 'Antes', s.antes.em); nome(2.6, W / 2 + 40, 'Depois', s.depois.em)
  } else if (s.tipo === 'foto') {
    const im = o.fotos.get(s.foto.url); if (im) cobrir(f, im, t, 4)
    legenda(f, t, s.a, s.b)
  } else {
    const y0 = H * (pe ? 0.36 : 0.36); let y = y0
    entra(f, t, 0.1, () => { y = bloco(f, s.a, m, y0, pe ? larg : larg * 0.72, pe ? 62 : 84, 4, c.texto, 700, 1.1) })
    entra(f, t, 0.9, () => bloco(f, s.b, m, y + 30, larg * 0.8, 30, 2, c.suave, 500))
    const x = W - m - (pe ? 130 : 210), base = H - m, alt = pe ? 250 : 430, sobe = vai(t, 0.5, 1.6)
    g.fillStyle = c.trilho; g.beginPath(); g.ellipse(x, base, pe ? 90 : 140, pe ? 16 : 24, 0, 0, 7); g.fill()
    g.strokeStyle = c.texto; g.lineCap = 'round'; g.lineWidth = 9; caminho(g, [[x, base], [x, base - alt]]); g.stroke()
    const by = base - 110 - (alt - 118) * sobe, w = pe ? 118 : 185, o2 = (k: number) => Math.sin(t * 2.4 + k) * 5
    g.fillStyle = s.v?.e === 'venceu' ? c.ouro : c.ok; g.beginPath(); g.moveTo(x, by); g.quadraticCurveTo(x + w / 2, by + o2(0) - 8, x + w, by + o2(1)); g.lineTo(x + w * 0.82, by + 48 + o2(2)); g.lineTo(x + w, by + 98 + o2(3)); g.quadraticCurveTo(x + w / 2, by + 92 + o2(2), x, by + 100); g.closePath(); g.fill()
  }
  g.restore()
}
/** O instante em que a tela já mostrou tudo. */
export const PRONTA = 60

/* ------------------------------------------------------------------ vídeo */
export const TAM = { W: 1600, H: 900 }
type Aparelho = typeof globalThis & { MediaRecorder?: typeof MediaRecorder }
const TIPOS = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
const COM_SOM = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
export type Som = { saida: MediaStreamTrack[]; tocar: (de: number) => void; parar: () => void; esperar: () => void; seguir: () => void }
export const tipoDeVideo = (som = false): string | null => { const M = (globalThis as Aparelho).MediaRecorder; return M && typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype ? (som ? COM_SOM : TIPOS).find((t) => M.isTypeSupported(t)) ?? null : null }
/** A última tela do vídeo leva quem gerou, como no PDF (dono 15/12). */
function assinar(g: G, c: Cores, quem: string) { const { W, H } = TAM; g.save(); g.globalAlpha = 0.75; g.font = `500 17px ${c.fonte}`; g.fillStyle = c.suave; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(quem, W / 2, H - 22, W - 120); g.restore() }
/**
 * Grava as telas em tempo real no próprio aparelho. Se a pessoa sai da janela, a gravação espera e continua quando ela volta.
 * `parar.aborted` desiste. Devolve o arquivo pronto.
 */
export function gravarVideo(telas: TelaMeta[], fotos: Fotos, c: Cores, quem: string, anda: (feito: number) => void, parar: AbortSignal): Promise<Blob> {
  const dura = telas.map(segundos), total = dura.reduce((s, x) => s + x, 0), TROCA = 0.45
  return gravar(total, (g, t) => {
    let k = 0, x = t; while (k < telas.length - 1 && x >= dura[k]) x -= dura[k++]
    desenhar(g, telas[k], x, { ...TAM, c, fotos })
    if (k === telas.length - 1) assinar(g, c, quem)
    // escurece na saída e clareia na entrada, para uma tela não pular para a outra
    const a = Math.max(k < telas.length - 1 ? limite(1 - (dura[k] - x) / TROCA) : 0, k > 0 ? limite(1 - x / TROCA) : 0)
    if (a > 0) { g.globalAlpha = a; g.fillStyle = c.fundo; g.fillRect(0, 0, TAM.W, TAM.H); g.globalAlpha = 1 }
  }, anda, parar)
}
/** A gravação em si: `desenha` pinta o segundo `t`. Com `som`, a música entra no mesmo arquivo. */
export async function gravar(total: number, desenha: (g: G, t: number) => void, anda: (feito: number) => void, parar: AbortSignal, som?: Som | null): Promise<Blob> {
  const tipo = tipoDeVideo(Boolean(som)); if (!tipo) throw new Error('Este aparelho não grava vídeo. Use o computador ou baixe em PDF.')
  const tela = document.createElement('canvas'); tela.width = 1920; tela.height = 1080
  const g = tela.getContext('2d', { alpha: false })!, z = tela.width / TAM.W, quadro = (t: number) => { g.setTransform(z, 0, 0, z, 0, 0); desenha(g, t) }
  quadro(0)
  const fluxo = tela.captureStream(30); som?.saida.forEach((x) => fluxo.addTrack(x))
  const rec = new MediaRecorder(fluxo, { mimeType: tipo, videoBitsPerSecond: 8_000_000 }), partes: Blob[] = []
  rec.ondataavailable = (e) => { if (e.data.size) partes.push(e.data) }
  const fim = new Promise<void>((ok, nao) => { rec.onstop = () => ok(); rec.onerror = () => nao(new Error('A gravação parou. Tente de novo ou baixe em PDF.')) })
  try {
    rec.start(1000); som?.tocar(0)
    await new Promise<void>((ok, nao) => {
      let t = 0, ant = performance.now()
      const passo = () => {
        if (parar.aborted) return nao(new DOMException('Parado', 'AbortError'))
        const agora = performance.now(), d = (agora - ant) / 1000; ant = agora
        if (document.hidden || d > 1) { if (rec.state === 'recording') { rec.pause(); som?.esperar() } setTimeout(() => { ant = performance.now(); passo() }, 250); return }
        if (rec.state === 'paused') { rec.resume(); som?.seguir() }
        t += d; quadro(Math.min(t, total - 0.01)); anda(Math.min(1, t / total))
        if (t >= total) ok(); else requestAnimationFrame(passo)
      }
      requestAnimationFrame(passo)
    })
    rec.stop(); await fim
  } finally { if (rec.state !== 'inactive') rec.stop(); som?.parar(); fluxo.getTracks().forEach((x) => x.stop()) }
  if (!partes.length) throw new Error('O vídeo não ficou pronto. Tente de novo ou baixe em PDF.')
  return new Blob(partes, { type: tipo.split(';')[0] })
}
/** Uma imagem por tela, para o PDF. */
export async function fotografarTelas(telas: TelaMeta[], fotos: Fotos, c: Cores): Promise<Blob[]> {
  const tela = document.createElement('canvas'); tela.width = 1920; tela.height = 1080
  const g = tela.getContext('2d', { alpha: false })!, z = tela.width / TAM.W, out: Blob[] = []
  for (const s of telas) { g.setTransform(z, 0, 0, z, 0, 0); desenhar(g, s, PRONTA, { ...TAM, c, fotos }); out.push(await new Promise<Blob>((ok, nao) => tela.toBlob((b) => (b ? ok(b) : nao(new Error('sem imagem'))), 'image/jpeg', 0.9))) }
  return out
}
