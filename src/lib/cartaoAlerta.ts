/*
 * Cartão do alerta para compartilhar com o time (dono 16/12: "um cartãozinho bonitinho pra gente compartilhar com o time").
 * Imagem PNG (1080 de largura, cabe certinho no WhatsApp) no padrão visual do app: fundo azul-marinho da marca,
 * "nossotime." no topo, faixa colorida do tipo do alerta, título, número, fonte e data. Sem nada de análise.
 * Alerta de dinheiro: mostra o total e TODAS as linhas de onde veio, quem recebeu, para quê e o que é o valor
 * (regra do dono 15/12, transparencia-recursos). Trava: scripts/travas.mjs.
 */
export type CartaoAlerta = {
  /** faixa de cima, ex.: "ALERTA DE SAÚDE", "EMENDA PAGA" */
  rotulo: string
  titulo: string
  /** número grande (valor do aviso em reais no alerta de dinheiro); vazio no alerta só de frase */
  valor?: string
  /** frase do alerta (saúde) */
  frase?: string
  /** linhas de dinheiro: "De onde veio: ...", "Quem recebeu: ..." */
  linhas?: string[]
  fonte: string
  data: string
  /** nome de quem compartilha (órgão/cliente), no rodapé */
  orgao?: string
  /** ruim (vermelho), bom (verde) ou dinheiro (verde) */
  tom: 'ruim' | 'bom' | 'neutro'
}

const L = 1080, M = 84
export const FONTE_DO_CARTAO = 'Inter, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
const FONTE = FONTE_DO_CARTAO
const TOM = { ruim: '#FF6B6B', bom: '#4FE3A1', neutro: '#5BB8F5' } as const

type Ctx = CanvasRenderingContext2D
export function quebrar(c: Ctx, texto: string, largura: number, max: number): string[] {
  const out: string[] = []
  let linha = ''
  for (const p of texto.split(/\s+/).filter(Boolean)) {
    const t = linha ? `${linha} ${p}` : p
    if (c.measureText(t).width <= largura || !linha) linha = t
    else { out.push(linha); linha = p }
  }
  if (linha) out.push(linha)
  if (out.length > max) {
    const cortadas = out.slice(0, max)
    let u = cortadas[max - 1]
    while (u && c.measureText(u + '…').width > largura) u = u.slice(0, -1)
    cortadas[max - 1] = u.trimEnd() + '…'
    return cortadas
  }
  return out
}

/** O fundo azul-marinho da marca e o "nossotime." dos cartões que se compartilham. */
export function fundoDoCartao(c: Ctx, altura: number) {
  const g = c.createLinearGradient(0, 0, L, altura)
  g.addColorStop(0, '#0B2A55'); g.addColorStop(1, '#061630')
  c.fillStyle = g; c.fillRect(0, 0, L, altura)
  c.strokeStyle = 'rgba(91,184,245,.06)'; c.lineWidth = 1
  for (let x = 0; x <= L; x += 36) { c.beginPath(); c.moveTo(x + .5, 0); c.lineTo(x + .5, altura); c.stroke() }
  for (let y = 0; y <= altura; y += 36) { c.beginPath(); c.moveTo(0, y + .5); c.lineTo(L, y + .5); c.stroke() }
}
export function marcaDoCartao(c: Ctx, x: number, y: number) {
  c.font = `800 44px ${FONTE}`
  c.fillStyle = '#FFFFFF'; c.fillText('nossotime', x, y)
  c.fillStyle = '#5BB8F5'; c.fillText('.', x + c.measureText('nossotime').width, y)
}

/** Desenha (ou só mede, com desenhar=false) o cartão e devolve a altura usada. */
function montar(c: Ctx, d: CartaoAlerta, desenhar: boolean, altura: number): number {
  const cor = TOM[d.tom]
  const w = L - 2 * M
  if (desenhar) {
    fundoDoCartao(c, altura)
    c.fillStyle = cor; c.fillRect(0, 0, 14, altura)
  }
  let y = M
  // marca e data
  c.textBaseline = 'top'
  c.font = `800 44px ${FONTE}`
  if (desenhar) {
    marcaDoCartao(c, M, y)
    c.font = `500 28px ${FONTE}`; c.fillStyle = 'rgba(232,238,248,.7)'; c.textAlign = 'right'
    c.fillText(d.data, L - M, y + 10); c.textAlign = 'left'
  }
  y += 44 + 56
  // faixa do tipo
  c.font = `800 26px ${FONTE}`
  const rot = d.rotulo.toUpperCase()
  const lr = c.measureText(rot).width + 44
  if (desenhar) {
    c.fillStyle = cor + '2E'; c.beginPath(); c.roundRect(M, y, lr, 50, 25); c.fill()
    c.fillStyle = cor; c.fillText(rot, M + 22, y + 12)
  }
  y += 50 + 36
  // título
  c.font = `800 62px ${FONTE}`
  for (const l of quebrar(c, d.titulo, w, 3)) { if (desenhar) { c.fillStyle = '#FFFFFF'; c.fillText(l, M, y) } y += 74 }
  y += 14
  if (d.valor) {
    c.font = `600 26px ${FONTE}`
    if (desenhar) { c.fillStyle = 'rgba(232,238,248,.65)'; c.fillText('VALOR', M, y) }
    y += 40
    c.font = `800 88px ${FONTE}`
    if (desenhar) { c.fillStyle = cor; c.fillText(d.valor, M, y) }
    y += 104
  }
  if (d.frase) {
    c.font = `500 38px ${FONTE}`
    for (const l of quebrar(c, d.frase, w, 6)) { if (desenhar) { c.fillStyle = 'rgba(232,238,248,.92)'; c.fillText(l, M, y) } y += 52 }
    y += 10
  }
  if (d.linhas?.length) {
    y += 10
    const fim = montarLinhas(c, d, cor, w, y + 30, false) + 12
    if (desenhar) {
      c.fillStyle = 'rgba(255,255,255,.05)'; c.strokeStyle = 'rgba(160,190,255,.18)'; c.lineWidth = 2
      c.beginPath(); c.roundRect(M, y, w, fim - y, 24); c.fill(); c.stroke()
      montarLinhas(c, d, cor, w, y + 30, true)
    }
    y = fim + 10
  }
  // rodapé
  y += 30
  if (desenhar) { c.fillStyle = 'rgba(160,190,255,.22)'; c.fillRect(M, y, w, 2) }
  y += 30
  c.font = `600 28px ${FONTE}`
  for (const l of quebrar(c, `Fonte: ${d.fonte}`, w, 2)) { if (desenhar) { c.fillStyle = 'rgba(232,238,248,.8)'; c.fillText(l, M, y) } y += 38 }
  c.font = `500 26px ${FONTE}`
  const pe = [`Aviso de ${d.data}`, d.orgao].filter(Boolean).join(' · ')
  for (const l of quebrar(c, pe, w, 2)) { if (desenhar) { c.fillStyle = 'rgba(232,238,248,.6)'; c.fillText(l, M, y) } y += 36 }
  return y + M - 20
}

/** Linhas de dinheiro (de onde veio, quem recebeu...) dentro do quadro; devolve onde terminou. */
function montarLinhas(c: Ctx, d: CartaoAlerta, cor: string, w: number, y: number, desenhar: boolean): number {
  for (const t of d.linhas ?? []) {
    const k = t.indexOf(': ')
    const chave = k > 0 && k < 24 ? t.slice(0, k + 1) : ''
    const resto = chave ? t.slice(k + 2) : t
    if (chave) {
      c.font = `700 25px ${FONTE}`
      if (desenhar) { c.fillStyle = cor; c.fillText(chave.toUpperCase(), M + 32, y) }
      y += 34
    }
    c.font = `500 32px ${FONTE}`
    for (const l of quebrar(c, resto, w - 64, 4)) { if (desenhar) { c.fillStyle = '#E8EEF8'; c.fillText(l, M + 32, y) } y += 42 }
    y += 18
  }
  return y
}

/** Monta o cartão do alerta como imagem PNG. */
export async function cartaoAlertaPng(d: CartaoAlerta): Promise<Blob> {
  const tela = document.createElement('canvas')
  tela.width = L; tela.height = 10
  const c = tela.getContext('2d')
  if (!c) throw new Error('Este aparelho não conseguiu montar a imagem.')
  const altura = Math.ceil(montar(c, d, false, 0))
  tela.height = altura
  montar(c, d, true, altura)
  return new Promise((ok, erro) => tela.toBlob((b) => b ? ok(b) : erro(new Error('Não foi possível montar a imagem.')), 'image/png'))
}
