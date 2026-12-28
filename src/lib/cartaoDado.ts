import { FONTE_DO_CARTAO as F, fundoDoCartao, marcaDoCartao, quebrar } from './cartaoAlerta'
import type { QuadroTimi } from './agente/dados'

/*
 * O cartão do dado público para compartilhar (dono 28/12 11h36: "tem que ir o cartãozinho e tá indo só o texto"). É o mesmo cartão da conversa com o
 * Timi, em imagem de 1080 de largura: o dado, a fonte e a última atualização inteiros, com a marca em cima. Trava: scripts/trava-celular-sem-dados.mjs.
 */
const L = 1080, M = 56, P = 52, W = L - 2 * M - 2 * P
const TINTA = '#050B1F', SUAVE = 'rgba(5,11,31,.72)', COR = { ruim: '#9B3A48', atencao: '#75602F', bom: '#1F7350', neutro: TINTA } as const
type Ctx = CanvasRenderingContext2D

/** Escreve o miolo do cartão (ou só mede) e devolve onde terminou. */
function miolo(c: Ctx, q: QuadroTimi, y: number, desenhar: boolean): number {
  const x = M + P
  const escreve = (texto: string, fonte: string, passo: number, cor: string, largura = W) => {
    c.font = `${fonte} ${F}`
    for (const l of quebrar(c, texto, largura, 99)) { if (desenhar) { c.fillStyle = cor; c.fillText(l, x, y) } y += passo }
  }
  if (q.grande) escreve(q.grande, '800 124px', 132, TINTA)
  escreve(q.titulo, '800 48px', 58, TINTA)
  if (q.apoio) { y += 6; escreve(q.apoio, '500 36px', 46, SUAVE) }
  y += 22
  for (const l of q.linhas ?? []) { // do histórico, a lista vazia volta sem o campo
    if (desenhar) { c.fillStyle = 'rgba(5,11,31,.16)'; c.fillRect(x, y, W, 2) }
    y += 26
    // o valor fica à direita; se ele for comprido, desce para a linha de baixo do nome
    c.font = `800 46px ${F}`
    const lv = c.measureText(l.valor).width, aoLado = lv <= W * 0.45, topo = y
    escreve(l.nome, '700 37px', 47, TINTA, aoLado ? W - lv - 32 : W)
    if (aoLado) {
      c.font = `800 46px ${F}`
      if (desenhar) { c.fillStyle = COR[l.tom] ?? TINTA; c.textAlign = 'right'; c.fillText(l.valor, x + W, topo - 5); c.textAlign = 'left' }
      y = Math.max(y, topo + 50)
    } else escreve(l.valor, '800 42px', 52, COR[l.tom] ?? TINTA)
    if (l.detalhe) escreve(l.detalhe, '400 32px', 42, SUAVE)
    y += 20
  }
  y += 14
  escreve(q.rodape, '500 29px', 40, SUAVE)
  return y
}

function montar(c: Ctx, q: QuadroTimi, altura: number, desenhar: boolean): number {
  const topo = M + 92
  c.textBaseline = 'top'
  const fim = miolo(c, q, topo + P, false) + P - 8
  if (desenhar) {
    fundoDoCartao(c, altura)
    marcaDoCartao(c, M, M)
    c.fillStyle = '#EAF0FB'; c.beginPath(); c.roundRect(M, topo, L - 2 * M, fim - topo, 48); c.fill()
    miolo(c, q, topo + P, true)
  }
  return fim + M
}

/** A resposta do Timi como imagem PNG. */
export async function cartaoDadoPng(q: QuadroTimi): Promise<Blob> {
  const tela = document.createElement('canvas'); tela.width = L; tela.height = 10
  const c = tela.getContext('2d'); if (!c) throw new Error('Este aparelho não conseguiu montar a imagem.')
  const altura = Math.ceil(montar(c, q, 0, false)); tela.height = altura
  montar(c, q, altura, true)
  return new Promise((ok, erro) => tela.toBlob((b) => (b ? ok(b) : erro(new Error('Não foi possível montar a imagem.'))), 'image/png'))
}

/** "dengue-28-12-2026.png": o nome diz o dado e a data da última atualização. */
export const nomeDoCartao = (q: QuadroTimi) => {
  const limpo = q.titulo.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50).replace(/-$/, '')
  const [, d] = /Última atualização: (\d{2}\/\d{2}\/\d{4})/.exec(q.rodape) ?? []
  return `${[limpo || 'dado', d?.replace(/\//g, '-')].filter(Boolean).join('-')}.png`
}
/** Resposta de dado público que veio só em texto: o cartão sai com a frase e a fonte. */
export const quadroDoTexto = (texto: string): QuadroTimi => {
  const k = texto.search(/Fontes?: /)
  return { titulo: (k > 0 ? texto.slice(0, k) : texto).trim(), linhas: [], rodape: k > 0 ? texto.slice(k).trim() : '' }
}
