/**
 * Cores legíveis (dono 13/12): quando a pessoa escolhe uma cor do app, o texto em cima de cada cor
 * tem que continuar fácil de ler. Aqui só se calcula cor; nada de layout nem de função.
 */
type RGB = [number, number, number]

function rgb(cor: string): RGB | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(cor.trim())
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1]
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB
  }
  const r = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(cor.trim())
  return r ? [Number(r[1]), Number(r[2]), Number(r[3])] : null
}
const hex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
function luz(c: RGB): number {
  const [r, g, b] = c.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/** Contraste entre duas cores (1 a 21). 4,5 é o mínimo para texto comum. */
export function contraste(a: string, b: string): number {
  const x = rgb(a), y = rgb(b)
  if (!x || !y) return 21
  const [l1, l2] = [luz(x), luz(y)].sort((p, q) => q - p)
  return (l1 + 0.05) / (l2 + 0.05)
}
const mistura = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t) as RGB

/** A própria cor, puxada aos poucos para o texto do tema até ficar legível em cima do fundo. */
export function legivel(cor: string, fundo: string, texto: string, minimo = 4.5): string {
  const c = rgb(cor), t = rgb(texto)
  if (!c || !t) return cor
  for (let k = 0; k <= 20; k++) {
    const m = hex(mistura(c, t, k / 20))
    if (contraste(m, fundo) >= minimo) return m
  }
  return texto
}
/** Texto que se lê em cima de uma cor cheia (botão, faixa) ou de um degradê (todas as cores dele): escuro ou claro, o que tiver mais contraste. */
export function textoSobre(cor: string | string[], escuro: string, claro = '#ffffff'): string {
  const cores = Array.isArray(cor) ? cor : [cor]
  const pior = (t: string) => Math.min(...cores.map((c) => contraste(t, c)))
  return pior(claro) >= pior(escuro) ? claro : escuro
}
/** A cor misturada com preto (0 a 1), como o color-mix do degradê dos botões. */
export function escurecer(cor: string, t: number): string {
  const c = rgb(cor)
  return c ? hex(mistura(c, [0, 0, 0], t)) : cor
}
/** Vermelho, amarelo e verde das fitas e dos números grandes: a cor viva do fundo claro ou do escuro, ajustada só até dar para ler. */
export function coresVivas(claro: boolean | undefined, fundo: string, texto: string): Record<string, string> {
  const [ruim, atencao, bom] = claro ? ['#d3122a', '#9a5b00', '#007a45'] : ['#ff4d57', '#ffb21a', '#1fdc8a']
  return { '--tb-ruim': legivel(ruim, fundo, texto), '--tb-atencao': legivel(atencao, fundo, texto), '--tb-bom': legivel(bom, fundo, texto) }
}
