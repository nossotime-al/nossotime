/*
 * "Salvar PDF" de verdade (dono 14/12: "quando clico em salvar, não gera o PDF pra salvar, tá indo pro WhatsApp escrito").
 * Antes o botão chamava a impressão do aparelho (print). No iPhone, com o app na tela inicial, isso não gera arquivo:
 * abre a folha do sistema e a pessoa acabava mandando o texto pelo WhatsApp.
 * Agora a própria folha do relatório vira um arquivo PDF (A4, páginas cortadas entre linhas) e é entregue por
 * src/lib/entregarArquivo.ts: no celular abre o Compartilhar com o PDF (Salvar em Arquivos, WhatsApp como arquivo),
 * no computador baixa. Trava: scripts/travas.mjs.
 */
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { carimboDeQuem } from './quemGerou'

const A4 = { w: 595.28, h: 841.89 }
const MARGEM = 28 // pontos (~10 mm)
const LARGURA_CSS = 794 // largura da folha ao fotografar (A4 a 96 dpi)

/** Pontos (em px CSS, a partir do topo da folha) onde dá para cortar a página sem partir uma linha ao meio (nem deixar um título sozinho no fim). */
function cortesPossiveis(folha: HTMLElement): number[] {
  const topo = folha.getBoundingClientRect().top
  const pts = new Set<number>()
  folha.querySelectorAll('tr, section, article, figure, header, footer, p, li, .rel-numeros > div, .rel-tela > *, .rel-capa, .rel-resumo').forEach((e) => {
    const r = (e as HTMLElement).getBoundingClientRect()
    if (r.height > 0) pts.add(Math.round(r.bottom - topo))
  })
  return [...pts].sort((a, b) => a - b)
}

async function svgParaPng(i: HTMLImageElement): Promise<string> {
  try {
    const w = Math.max(1, i.width || i.naturalWidth), h = Math.max(1, i.height || i.naturalHeight)
    const c = document.createElement('canvas'); c.width = w * 3; c.height = h * 3
    const ctx = c.getContext('2d')!
    const img = new Image(); img.src = i.currentSrc || i.src
    await img.decode()
    ctx.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/png')
  } catch { return '' }
}

/** Só o que a fonte padrão do PDF escreve (acentos do português passam; emoji e símbolos raros saem). */
export const textoDoPdf = (t: string) => t.replace(/[^\x20-\x7E\xA0-\xFF]/g, '').replace(/\s+/g, ' ').trim()

/**
 * Dono 15/12: identificação de quem gerou gravada nas 4 bordas de TODAS as páginas (em cima, embaixo e nas duas laterais).
 * Trava: scripts/travas.mjs.
 */
export function carimbarBordas(pag: PDFPage, fonte: PDFFont, carimbo: string, n: number, total: number, marca = true) {
  const { width: w, height: h } = pag.getSize()
  const cor = rgb(0.36, 0.42, 0.52), t = 6.5
  const linha = textoDoPdf(carimbo)
  const caber = (s: string, max: number) => { let x = s; while (x.length > 8 && fonte.widthOfTextAtSize(x, t) > max) x = x.slice(0, -2); return x === s ? s : x.trimEnd() + '...' }
  const cima = caber(linha, w - 40)
  pag.drawText(cima, { x: (w - fonte.widthOfTextAtSize(cima, t)) / 2, y: h - 16, size: t, font: fonte, color: cor })
  const baixo = caber(`${linha} · Página ${n} de ${total}`, w - 40)
  pag.drawText(baixo, { x: (w - fonte.widthOfTextAtSize(baixo, t)) / 2, y: 10, size: t, font: fonte, color: cor })
  const lado = caber(linha, h - 60)
  const l = fonte.widthOfTextAtSize(lado, t)
  pag.drawText(lado, { x: 14, y: (h - l) / 2, size: t, font: fonte, color: cor, rotate: degrees(90) })
  pag.drawText(lado, { x: w - 14, y: (h + l) / 2, size: t, font: fonte, color: cor, rotate: degrees(-90) })
  if (!marca) return
  // marca d'água: quem gerou em diagonal, repetido por cima de toda a página (dono 15/12: qualquer print do PDF identifica)
  const m = caber(linha.replace(/^Gerado por /, ''), 330), tm = 10
  for (let yy = -60; yy < h + 60; yy += 120) for (let xx = -40 + ((yy / 120) % 2 ? 110 : 0); xx < w; xx += 260) {
    pag.drawText(m, { x: xx, y: yy, size: tm, font: fonte, color: rgb(0.5, 0.5, 0.5), opacity: 0.13, rotate: degrees(24) })
  }
}

/** Fotografa a folha do relatório e monta um PDF A4 com ela; nas bordas de cada página vai quem gerou. */
export async function pdfDaFolha(folha: HTMLElement, titulo: string, carimbo = carimboDeQuem()): Promise<Blob> {
  const { default: html2canvas } = await import('html2canvas-pro')
  // fotografa com a largura de uma folha A4, sem cantos arredondados
  const antes = folha.getAttribute('style') ?? ''
  folha.setAttribute('style', `${antes};width:${LARGURA_CSS}px;max-width:none;border-radius:0;margin:0`)
  folha.classList.add('rel-gerando-pdf')
  try {
    await Promise.all([...folha.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((ok) => { i.onload = i.onerror = ok; setTimeout(ok, 6000) }))))
    const cortes = cortesPossiveis(folha)
    // logos em SVG saíam em branco na foto da folha: viram PNG antes
    const imgs = [...folha.querySelectorAll('img')]
    const trocas = await Promise.all(imgs.map((i) => (/\.svg(\?|$)|^data:image\/svg/.test(i.currentSrc || i.src) ? svgParaPng(i) : Promise.resolve(''))))
    const escala = Math.min(2, Math.max(1.5, window.devicePixelRatio || 1))
    const tela = await html2canvas(folha, { scale: escala, useCORS: true, backgroundColor: '#ffffff', logging: false, windowWidth: LARGURA_CSS + 40,
      onclone: (_d, copia) => { copia.querySelectorAll('img').forEach((i, k) => { if (trocas[k]) i.src = trocas[k] }) } })
    const doc = await PDFDocument.create()
    doc.setTitle(titulo); doc.setCreator('Nosso Time'); doc.setProducer('Nosso Time')
    const largPt = A4.w - 2 * MARGEM, altPt = A4.h - 2 * MARGEM
    const pxPorPt = tela.width / largPt // px do canvas por ponto do PDF
    const altPaginaCss = (altPt * pxPorPt) / escala
    // termina no fim do conteúdo (sem página quase vazia por causa da margem de baixo)
    const alturaCss = Math.min(tela.height / escala, (cortes[cortes.length - 1] ?? tela.height / escala) + 28)
    let y = 0
    while (y < alturaCss - 1) {
      let fim = Math.min(alturaCss, y + altPaginaCss)
      if (fim < alturaCss) { const bom = cortes.filter((c) => c > y + altPaginaCss * 0.5 && c <= fim).pop(); if (bom) fim = bom }
      const pedaco = document.createElement('canvas')
      pedaco.width = tela.width; pedaco.height = Math.max(1, Math.round((fim - y) * escala))
      const ctx = pedaco.getContext('2d')!
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, pedaco.width, pedaco.height)
      ctx.drawImage(tela, 0, Math.round(y * escala), tela.width, pedaco.height, 0, 0, tela.width, pedaco.height)
      const jpg = await new Promise<Blob>((ok, erro) => pedaco.toBlob((b) => (b ? ok(b) : erro(new Error('sem imagem'))), 'image/jpeg', 0.82))
      const img = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()))
      const pag = doc.addPage([A4.w, A4.h])
      const h = pedaco.height / pxPorPt
      pag.drawImage(img, { x: MARGEM, y: A4.h - MARGEM - h, width: largPt, height: h })
      y = fim
    }
    const fonte = await doc.embedFont(StandardFonts.Helvetica)
    const pags = doc.getPages()
    pags.forEach((pg, i) => carimbarBordas(pg, fonte, carimbo, i + 1, pags.length))
    doc.setAuthor(textoDoPdf(carimbo.replace(/^Gerado por /, '')))
    return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })
  } finally {
    folha.setAttribute('style', antes)
    if (!antes) folha.removeAttribute('style')
    folha.classList.remove('rel-gerando-pdf')
  }
}

/** PDF deitado, uma imagem por página, do tamanho da tela (apresentação da meta, dono 27/12). Leva quem gerou nas bordas, como todo PDF. */
export async function pdfDeTelas(telas: Blob[], titulo: string, carimbo = carimboDeQuem()): Promise<Blob> {
  const doc = await PDFDocument.create(), fonte = await doc.embedFont(StandardFonts.Helvetica), W = 960, H = 540
  doc.setTitle(titulo); doc.setCreator('Nosso Time'); doc.setProducer('Nosso Time'); doc.setAuthor(textoDoPdf(carimbo.replace(/^Gerado por /, '')))
  for (const [k, b] of telas.entries()) { const img = await doc.embedJpg(new Uint8Array(await b.arrayBuffer())), pag = doc.addPage([W, H]); pag.drawImage(img, { x: 0, y: 0, width: W, height: H }); carimbarBordas(pag, fonte, carimbo, k + 1, telas.length) }
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })
}

/** Nome do arquivo: título e data, sem acento nem símbolo. */
export function nomeDoPdf(titulo: string): string {
  const base = titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, ' ').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'relatorio'
  return `${base}-${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.pdf`
}
