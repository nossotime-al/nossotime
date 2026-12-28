/*
 * O desenho do livro da gestão (dono 27/12, modelo A). A mesma mão faz a página que passa na tela, o PDF para ler e o da gráfica.
 * A página mede 900 x 1200 e tem a sangria em volta: o fundo e as fotos passam do corte. As cores nascem das variáveis do app, mas o papel é
 * sempre claro e a noite é sempre escura, porque o livro impresso não muda com o tema.
 */
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { abrirFoto, bloco, estrada, fonte, PRONTA, quebrar, resolverCores, type Cores, type Folha, type Fotos, type G } from './desenhoDaMeta'
import { mostrar } from './metaCentral'
import { fotosDaPagina, LIVRO, lombada, mesAno, quandoFoi, resultadoDe, type Pagina, type Parada } from './livroDaGestao'
import { carimbarBordas, textoDoPdf } from './pdfDaFolha'

export const PAG = { W: 900, H: 1200 }
const { W, H } = PAG, M = 84
/** A sangria na medida do desenho. */
export const SANGRIA = (W * LIVRO.sangria) / LIVRO.larg
const NOITE = 'color-mix(in srgb, color-mix(in srgb, var(--acento) 30%, navy) 27%, black)'
const CORES = {
  fundo: NOITE, luz: `color-mix(in srgb, var(--acento) 30%, ${NOITE})`, meio: `color-mix(in srgb, var(--acento) 11%, ${NOITE})`, texto: 'white', suave: `color-mix(in srgb, var(--acento) 34%, lightgray)`, acento: 'var(--acento)',
  ok: 'color-mix(in srgb, var(--ok) 80%, white)', ouro: 'color-mix(in srgb, var(--ouro) 85%, white)', alerta: 'color-mix(in srgb, var(--alerta) 80%, white)', trilho: 'color-mix(in srgb, var(--acento) 22%, transparent)', linha: 'color-mix(in srgb, var(--acento) 30%, transparent)', veu: `color-mix(in srgb, ${NOITE} 88%, transparent)`, nada: `color-mix(in srgb, ${NOITE} 0%, transparent)`,
  papel: 'color-mix(in srgb, var(--acento) 1%, white)', tinta: `color-mix(in srgb, var(--acento) 4%, ${NOITE})`, cinza: `color-mix(in srgb, ${NOITE} 66%, white)`, fio: `color-mix(in srgb, ${NOITE} 16%, white)`, forte: `color-mix(in srgb, var(--acento) 48%, ${NOITE})`,
  bom: 'color-mix(in srgb, var(--ok) 62%, black)', medio: 'color-mix(in srgb, var(--ouro) 58%, black)', mau: 'color-mix(in srgb, var(--alerta) 72%, black)',
}
export type CoresLivro = Cores & Record<keyof typeof CORES, string>
export const coresDoLivro = (): CoresLivro => resolverCores(CORES)
const doRes = (c: CoresLivro, r: string) => (r === 'cumprida' ? c.bom : r === 'parte' ? c.medio : c.mau)

type F = Omit<Folha, 'c'> & { c: CoresLivro }
type Ponto = [number, number]
/** Pinta a página toda, com a sangria. */
function encher(f: F, cor: string | CanvasGradient, x = -SANGRIA, larg = W + 2 * SANGRIA) { f.g.fillStyle = cor; f.g.fillRect(x, -SANGRIA, larg, H + 2 * SANGRIA) }
function noite(f: F, vira = false) { const r = f.g.createLinearGradient(vira ? W : 0, 0, vira ? W * 0.35 : W * 0.65, H * 0.8); r.addColorStop(0, f.c.luz); r.addColorStop(0.5, f.c.meio); r.addColorStop(1, f.c.fundo); encher(f, r) }
/** A pista, com a luz em volta e a faixa no meio. */
function pista(f: F, p: Ponto[], larg: number, faixa = f.c.texto) {
  const { g, c } = f, risca = () => { g.beginPath(); p.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke() }
  g.save(); g.lineJoin = 'round'; g.lineCap = 'butt'; g.strokeStyle = c.acento
  g.globalAlpha = 0.17; g.lineWidth = larg * 2.3; risca(); g.globalAlpha = 1; g.lineWidth = larg; risca()
  g.strokeStyle = faixa; g.lineWidth = Math.max(3, larg * 0.13); g.setLineDash([larg * 0.75, larg * 0.95]); risca(); g.restore()
}
const curva = (de: Ponto, ate: Ponto, onda: number, voltas = 1.5): Ponto[] => Array.from({ length: 121 }, (_, k) => { const u = k / 120; return [de[0] + (ate[0] - de[0]) * u, de[1] + (ate[1] - de[1]) * u + Math.sin(u * Math.PI * 2 * voltas) * onda] })
/** A estrada da capa e a da contracapa são uma só: chegam retas e na mesma altura à dobra. */
const daCapa = (contra: boolean): Ponto[] => Array.from({ length: 141 }, (_, k) => { const u = -0.1 + (1.2 * k) / 140; return [(contra ? 1 - u : u) * W, H * (0.975 - 0.34 * Math.max(0, u)) + (u > 0 ? Math.sin(u * Math.PI * 3) * 42 : 0)] })
function bola(f: F, [x, y]: Ponto, cor: string, dentro: string, r = 19) { const { g } = f; g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = dentro; g.fill(); g.strokeStyle = cor; g.lineWidth = r * 0.46; g.stroke() }
/** Número grande que nunca passa da largura. Devolve onde terminou. */
function gigante(f: F, t: string, x: number, y: number, larg: number, tam: number, cor: string): number {
  let s = tam; for (; s > 50; s *= 0.95) { fonte(f, s, 750); if (f.g.measureText(t).width <= larg) break }
  f.g.fillStyle = cor; f.g.textAlign = 'left'; f.g.textBaseline = 'alphabetic'; f.g.fillText(t, x - s * 0.05, y + s * 0.74); return y + s * 0.74
}
function escrito(f: F, t: string, x: number, y: number, tam: number, cor: string, peso = 500, al: CanvasTextAlign = 'left') { fonte(f, tam, peso); f.g.fillStyle = cor; f.g.textAlign = al; f.g.textBaseline = 'alphabetic'; f.g.fillText(t, x, y) }
/** A foto cobre o quadro inteiro. O corte prefere o meio e um pouco para cima, onde ficam os rostos. */
function cobrir(f: F, im: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const { g } = f, k = Math.max(w / im.naturalWidth, h / im.naturalHeight), iw = w / k, ih = h / k
  g.drawImage(im, (im.naturalWidth - iw) / 2, (im.naturalHeight - ih) * 0.42, iw, ih, x, y, w, h)
}
function veu(f: F, y0: number, y1: number) { const r = f.g.createLinearGradient(0, y0, 0, y1); r.addColorStop(0, f.c.nada); r.addColorStop(1, f.c.veu); f.g.fillStyle = r; f.g.fillRect(-SANGRIA, y0, W + 2 * SANGRIA, y1 - y0) }
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const mes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'short', year: 'numeric' }).replace(' de ', ' ').replace('.', '')

/** Onde cada capítulo para na estrada que atravessa as duas páginas. Nenhum cai na dobra do meio. */
export function paradasNaEstrada(n: number): Ponto[] {
  return Array.from({ length: n }, (_, k) => { let x = W * 2 * (0.1 + (0.8 * (k + 0.5)) / n); if (Math.abs(x - W) < 90) x = W + (k + 0.5 < n / 2 ? -90 : 90); return [x, alturaDaEstrada(x)] })
}
const alturaDaEstrada = (x: number) => { const u = x / (W * 2); return H * (0.86 - 0.62 * u) + Math.sin(u * Math.PI * 3) * 46 }
function mapa(f: F, p: Extract<Pagina, { tipo: 'mapa' }>) {
  const { g, c } = f, dx = -p.lado * W
  noite(f, p.lado === 1)
  pista(f, Array.from({ length: 161 }, (_, k) => { const x = -40 + ((W * 2 + 80) * k) / 160; return [x + dx, alturaDaEstrada(x)] as Ponto }), 38)
  if (!p.lado) bloco(f, p.titulo, M, M, W - 2 * M, 92, 3, c.texto, 750, 1.04)
  paradasNaEstrada(p.paradas.length).forEach(([x0, y], k) => {
    const x = x0 + dx, q: Parada = p.paradas[k]; if (x < 0 || x > W) return
    bola(f, [x, y], c.acento, c.fundo, 25)
    const w = Math.min(230, (W * 2 * 0.8) / p.paradas.length - 16), fim = x + w > W - M * 0.5, x1 = Math.max(M * 0.5, fim ? W - M * 0.5 - w : x - 14)
    gigante(f, String(q.n), x1, y + 66, w, 116, c.texto); bloco(f, q.nome, x1, y + 170, w, 30, 2, c.suave, 600, 1.15)
  })
  g.setLineDash([])
}
function lista(f: F, p: Extract<Pagina, { tipo: 'lista' }>) {
  const { g, c } = f; encher(f, c.papel); bloco(f, p.titulo, M, M, W - 2 * M, 58, 2, c.tinta, 750)
  const y0 = M + 118, alt = Math.min(122, (H - y0 - M - 20) / p.itens.length), junto = alt < 84
  p.itens.forEach((x, k) => {
    const y = y0 + k * alt, tam = Math.min(33, alt * (junto ? 0.46 : 0.3)); g.fillStyle = c.fio; g.fillRect(M, y, W - 2 * M, 2)
    if (junto) { bloco(f, x.t, M, y + alt * 0.3, W - 2 * M - 210, tam, 1, c.tinta, 650); escrito(f, x.valor.slice(0, 18), W - M, y + alt * 0.3 + tam * 0.8, tam, doRes(c, x.res), 650, 'right') }
    else { bloco(f, x.t, M, y + alt * 0.2, W - 2 * M, tam, 1, c.tinta, 700); escrito(f, `${resultadoDe(x.res)}, ${x.valor}`, M, y + alt * 0.2 + tam * 1.95, tam * 0.76, doRes(c, x.res), 600) }
  })
}
function daMeta(f: F, p: Extract<Pagina, { tipo: 'meta' }>, fotos: Fotos) {
  const { g, c } = f, m = p.m, L = W - 2 * M, im = p.foto && fotos.get(p.foto.url), base = im ? 760 : 960
  encher(f, c.papel); escrito(f, quandoFoi(m), M, M + 22, 28, c.cinza)
  let y = M + 84
  if (m.numero) y = gigante(f, m.numero, M, y, L, 250, c.forte) + 58
  y = bloco(f, m.frase, M, y, L, m.numero ? 58 : 84, m.numero ? 3 : 4, c.tinta, 750, 1.08) + 26
  if (m.res !== 'cumprida') { fonte(f, 28, 650); escrito(f, resultadoDe(m.res), M, y + 24, 28, doRes(c, m.res), 650); y += 58 }
  const cabe = Math.max(1, Math.floor((base - 70 - y - (m.quem ? 76 : 0)) / 40))
  y = bloco(f, m.texto, M, y + 6, L, 28, cabe, c.cinza, 450, 1.42) + 22
  if (m.quem && y < base - 60) { escrito(f, 'Quem fez', M, y + 22, 22, c.cinza, 600); fonte(f, 27, 650); let t = quebrar(f, m.quem, L)[0]; if (t !== m.quem) t = `${t.replace(/,?\s*\S*$/, '')} e mais`; escrito(f, t, M, y + 58, 27, c.tinta, 650) }
  if (im) cobrir(f, im, M, base, W - M + SANGRIA, 330)
  else {
    const fim: Ponto = [W - M - 60, 1052], cor = doRes(c, m.res)
    pista(f, [[-SANGRIA, 1052], fim], 28, c.papel); bola(f, fim, cor, c.papel, 26)
    escrito(f, `Começou em ${mes(m.desde)}`, M, 988, 25, c.cinza); escrito(f, m.res === 'cumprida' ? 'Entregue' : `Meta: ${m.alvo.replace(/^meta /i, '')}`, W - M, 988, 25, cor, 700, 'right')
  }
}
function imagem(f: F, p: Extract<Pagina, { tipo: 'imagem' }>, fotos: Fotos) {
  const { g, c } = f, { par, so } = fotosDaPagina(p.m), a = par && fotos.get(par[0].url), d = par && fotos.get(par[1].url), s = SANGRIA
  if (par && a && d) {
    cobrir(f, a, -s, -s, W + 2 * s, H / 2 + s); cobrir(f, d, -s, H / 2, W + 2 * s, H / 2 + s); g.fillStyle = c.papel; g.fillRect(-s, H / 2 - 5, W + 2 * s, 10)
    veu(f, H * 0.24, H / 2 - 5); veu(f, H * 0.74, H + s)
    for (const [t, q, y] of [['Antes', par[0], H / 2 - 92], ['Depois', par[1], H - 108]] as const) { escrito(f, t, M, y, 58, c.texto, 750); escrito(f, dia(q.em), M, y + 42, 26, c.texto, 500) }
    return
  }
  const im = d ?? a ?? (so && fotos.get(so.url))
  if (im) return cobrir(f, im, -s, -s, W + 2 * s, H + 2 * s)
  // sem foto, a estrada do número conta a história
  noite(f); const v = p.m.v
  if (v && !v.obra) { bloco(f, `De ${mostrar(v, v.base)} para ${mostrar(v, v.hoje)}`, M, M, W - 2 * M, 92, 3, c.texto, 750, 1.04); estrada({ ...f, W, H, pe: true, m: M }, v, { x0: M + 16, x1: W - M - 130, y0: H * 0.42, y1: H * 0.8 }, PRONTA) }
  else { pista(f, curva([-s, H * 0.96], [W + s, H * 0.42], 60), 46); const q = mesAno(p.m.quando); bloco(f, q.charAt(0).toUpperCase() + q.slice(1), M, M, W - 2 * M, 104, 3, c.texto, 750, 1.04) }
}
function varias(f: F, p: Extract<Pagina, { tipo: 'fotos' }>, fotos: Fotos) {
  const l = p.fotos.flatMap((x) => { const im = fotos.get(x.url); return im ? [{ im, x }] : [] }), s = SANGRIA; encher(f, f.c.papel)
  if (!l.length) { noite(f); return }
  const h = (H + 2 * s - (l.length - 1) * 10) / l.length
  l.forEach(({ im, x }, k) => { const y = -s + k * (h + 10); cobrir(f, im, -s, y, W + 2 * s, h); veu(f, y + h * 0.68, y + h); escrito(f, dia(x.em), M, y + h - 48 - (k === l.length - 1 ? s : 0), 26, f.c.texto, 600) })
}
/** Desenha uma página. A origem é o canto do corte; a sangria fica para fora. */
export function desenharPagina(g: G, p: Pagina, n: number, c: CoresLivro, fotos: Fotos) {
  const f: F = { g, W, H, pe: true, c, m: M }, s = SANGRIA
  g.save(); g.beginPath(); g.rect(-s, -s, W + 2 * s, H + 2 * s); g.clip()
  if (p.tipo === 'capa') {
    noite(f); pista(f, daCapa(false), 56)
    let y = bloco(f, p.lugar, M, M, W - 2 * M, 42, 2, c.texto, 700, 1.15); y = bloco(f, p.periodo, M, y + 8, W - 2 * M, 34, 1, c.suave, 500) + 64
    y = gigante(f, String(p.n), M, y, W * 0.78, 420, c.texto) + 60; bloco(f, p.frase, M, y, W * 0.56, 82, 3, c.texto, 750, 1.04)
  } else if (p.tipo === 'contracapa') {
    noite(f, true); pista(f, daCapa(true), 56); bloco(f, `${p.lugar}, ${p.periodo}`, M, M, W - 2 * M, 34, 2, c.suave, 500, 1.2)
  } else if (p.tipo === 'rosto') {
    encher(f, c.papel); let y = bloco(f, p.titulo, M, H * 0.3, W - 2 * M, 108, 4, c.forte, 750, 1.02) + 40; y = bloco(f, p.lugar, M, y, W - 2 * M, 44, 2, c.tinta, 700, 1.15) + 8; bloco(f, p.periodo, M, y, W - 2 * M, 34, 1, c.cinza, 500)
    if (p.quem) escrito(f, p.quem, M, H - M, 28, c.cinza, 600)
  } else if (p.tipo === 'mapa') mapa(f, p)
  else if (p.tipo === 'palavra') {
    encher(f, c.papel); let y = bloco(f, 'Palavra de abertura', M, M, W - 2 * M, 58, 1, c.tinta, 750) + 46
    const ps = p.texto.split(/\n+/).map((t) => t.trim()).filter(Boolean), L = W - 2 * M; let tam = 31, ls: string[][] = []
    for (; tam > 15; tam *= 0.96) { fonte(f, tam, 450); ls = ps.map((t) => quebrar(f, t, L)); if (ls.reduce((q, l) => q + l.length * tam * 1.5 + tam * 0.7, 0) < H - y - M - 90) break }
    for (const l of ls) { for (const t of l) { escrito(f, t, M, y + tam, tam, c.tinta, 450); y += tam * 1.5 } y += tam * 0.7 }
    if (p.quem) escrito(f, p.quem, M, y + 40, 30, c.forte, 700)
  } else if (p.tipo === 'abre') {
    noite(f); pista(f, curva([-s - 20, H * 0.9], [W + s + 20, H * 0.5], 54), 46)
    const y = /^\d{4}$/.test(p.titulo) ? gigante(f, p.titulo, M, M + 20, W - 2 * M, 330, c.texto) + 70 : bloco(f, p.titulo, M, M, W - 2 * M, 128, 3, c.texto, 750, 1.02) + 40
    bloco(f, `${p.n} ${p.frase}`, M, y, W - 2 * M, 50, 2, c.suave, 650, 1.15)
  } else if (p.tipo === 'lista') lista(f, p)
  else if (p.tipo === 'imagem') imagem(f, p, fotos)
  else if (p.tipo === 'meta') daMeta(f, p, fotos)
  else if (p.tipo === 'fotos') varias(f, p, fotos)
  else if (p.tipo === 'fecho') { noite(f); pista(f, curva([-s - 20, H * 0.94], [W + s + 20, H * 0.4], 60), 50); bloco(f, p.texto, M, M, W - 2 * M, 104, 3, c.texto, 750, 1.04) }
  else if (p.tipo === 'credito') { encher(f, c.papel); let y = bloco(f, p.lugar, M, H * 0.68, W - 2 * M, 38, 2, c.tinta, 700, 1.15) + 6; y = bloco(f, p.periodo, M, y, W - 2 * M, 28, 1, c.cinza, 500) + 30; bloco(f, p.texto, M, y, W - 2 * M, 23, 4, c.cinza, 450, 1.45) }
  else encher(f, c.papel)
  if (n && ['lista', 'meta', 'palavra', 'credito'].includes(p.tipo)) escrito(f, String(n), n % 2 ? W - M : M, H - 40, 21, c.cinza, 500, n % 2 ? 'right' : 'left')
  g.restore()
}
/** Os endereços das fotos de uma página: abrem na hora de desenhar e saem da memória depois. */
export function fotosDe(p: Pagina): string[] {
  if (p.tipo === 'imagem') { const { par, so } = fotosDaPagina(p.m); return [...(par ?? []), ...(so ? [so] : [])].map((x) => x.url) }
  return p.tipo === 'fotos' ? p.fotos.map((x) => x.url) : p.tipo === 'meta' && p.foto ? [p.foto.url] : []
}
export async function abrirDa(p: Pagina, guardadas?: Fotos): Promise<Fotos> {
  const m: Fotos = new Map()
  await Promise.all(fotosDe(p).map(async (u) => { const im = guardadas?.get(u) ?? (await abrirFoto(u)); if (im) { m.set(u, im); guardadas?.set(u, im) } }))
  return m
}

/* ------------------------------------------------------------------ os arquivos */
const PT = 72 / 25.4
const emJpg = (tela: HTMLCanvasElement) => new Promise<Uint8Array>((ok, nao) => tela.toBlob((b) => (b ? void b.arrayBuffer().then((x) => ok(new Uint8Array(x))) : nao(new Error('sem imagem'))), 'image/jpeg', 0.9))
const parou = (s?: AbortSignal) => { if (s?.aborted) throw new DOMException('Parado', 'AbortError') }
export type Uso = 'ler' | 'miolo' | 'capa'
/**
 * Monta o PDF, uma página de cada vez para não encher a memória. `ler` = capa e páginas do tamanho do livro, com quem gerou nas bordas.
 * `miolo` e `capa` = os dois arquivos da gráfica: sangria, marcas de corte e as caixas de corte que o programa dela lê; quem gerou fica na
 * borda de papel que é cortada fora.
 */
export async function pdfDoLivro(uso: Uso, x: { capa: Pagina; contra: Pagina; dentro: Pagina[]; titulo: string; carimbo: string; c: CoresLivro }, anda: (f: number) => void, sinal?: AbortSignal): Promise<Blob> {
  const doc = await PDFDocument.create(), letra = await doc.embedFont(StandardFonts.Helvetica), tela = document.createElement('canvas'), g = tela.getContext('2d', { alpha: false })!
  doc.setTitle(x.titulo); doc.setCreator('Nosso Time'); doc.setProducer('Nosso Time'); doc.setAuthor(textoDoPdf(x.carimbo.replace(/^Gerado por /, '')))
  const { larg, alt, sangria, folga, dpi } = LIVRO, espinha = uso === 'capa' ? lombada(x.dentro.length) : 0, px = (uso === 'ler' ? 170 : dpi) / 25.4, z = (larg * px) / W, sg = uso === 'ler' ? 0 : sangria
  const folhas: { p: Pagina; n: number; em: number }[][] = uso === 'capa' ? [[{ p: x.contra, n: 0, em: 0 }, { p: x.capa, n: 0, em: larg + espinha }]] : [...(uso === 'ler' ? [[{ p: x.capa, n: 0, em: 0 }]] : []), ...x.dentro.map((p, k) => [{ p, n: k + 1, em: 0 }]), ...(uso === 'ler' ? [[{ p: x.contra, n: 0, em: 0 }]] : [])]
  const L = uso === 'capa' ? larg * 2 + espinha : larg
  tela.width = Math.round((L + 2 * sg) * px); tela.height = Math.round((alt + 2 * sg) * px)
  for (const [k, fl] of folhas.entries()) {
    parou(sinal); g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = x.c.fundo; g.fillRect(0, 0, tela.width, tela.height)
    for (const [i, q] of fl.entries()) {
      const fotos = await abrirDa(q.p); g.save()
      // na capa aberta, a sangria da frente não passa por cima da contracapa
      if (i) { g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath(); g.rect((q.em + sg) * px, 0, tela.width, tela.height); g.clip() }
      g.setTransform(z, 0, 0, z, (q.em + sg) * px, sg * px); desenharPagina(g, q.p, q.n, x.c, fotos); g.restore()
    }
    if (espinha) lombadaDoLivro(g, x, espinha, px, sg)
    const img = await doc.embedJpg(await emJpg(tela)), bo = uso === 'ler' ? 0 : folga, pag = doc.addPage([(L + 2 * bo) * PT, (alt + 2 * bo) * PT])
    pag.drawImage(img, { x: (bo - sg) * PT, y: (bo - sg) * PT, width: (L + 2 * sg) * PT, height: (alt + 2 * sg) * PT })
    if (bo) {
      pag.setTrimBox(bo * PT, bo * PT, L * PT, alt * PT); pag.setBleedBox((bo - sg) * PT, (bo - sg) * PT, (L + 2 * sg) * PT, (alt + 2 * sg) * PT)
      const risca = (x0: number, y0: number, x1: number, y1: number) => pag.drawLine({ start: { x: x0 * PT, y: y0 * PT }, end: { x: x1 * PT, y: y1 * PT }, thickness: 0.4, color: rgb(0, 0, 0) }), T = L + 2 * bo, A = alt + 2 * bo, dobra = espinha ? [bo + larg, bo + larg + espinha] : uso === 'capa' ? [bo + larg] : []
      for (const y of [bo, bo + alt]) { risca(bo - 10, y, bo - 5, y); risca(T - bo + 5, y, T - bo + 10, y) }
      for (const v of [bo, bo + L, ...dobra]) { risca(v, bo - 10, v, bo - 5); risca(v, A - bo + 5, v, A - bo + 10) }
    }
    carimbarBordas(pag, letra, x.carimbo, k + 1, folhas.length, uso === 'ler')
    anda((k + 1) / folhas.length); await new Promise((ok) => setTimeout(ok))
  }
  tela.width = tela.height = 1
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })
}
function lombadaDoLivro(g: G, x: { capa: Pagina; titulo: string; c: CoresLivro }, mm: number, px: number, sg: number) {
  const x0 = (sg + LIVRO.larg) * px, w = mm * px, h = (LIVRO.alt + 2 * sg) * px
  // a cor e a estrada da beirada da capa seguem pela lombada
  g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(g.canvas, Math.ceil(x0 + w) + 2, 0, 1, h, Math.floor(x0) - 1, 0, Math.ceil(w) + 3, h)
  if (mm < 5) return // lombada fina: a letra sairia torta no corte
  g.translate(x0 + w / 2, h / 2); g.rotate(Math.PI / 2); g.font = `700 ${w * 0.46}px ${x.c.fonte}`; g.letterSpacing = '0px'; g.fillStyle = x.c.texto; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(x.titulo, 0, 0, h * 0.8)
}
