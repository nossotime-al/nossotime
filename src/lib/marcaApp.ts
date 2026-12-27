/*
 * Marca do contratante (Diretriz V15 + pedido do dono em 29/11):
 * - o app instalado se chama "Nosso Time Maceió", "Nosso Time Alagoas", "Nosso Time São Miguel"...
 * - depois do login, o ícone do app vira o brasão da prefeitura (se houver).
 * Troca o apple-touch-icon e o nome da Tela de Início do iPhone.
 * O manifesto fica sempre o arquivo de verdade (public/manifest.webmanifest), em todo aparelho:
 * 27/12 (dono: "Instalar app no Android não está funcionando"): o manifesto feito na memória (blob:) era recusado
 * pela proteção do site e pelo Android, e o app deixava de instalar. Trava: scripts/trava-instalar.mjs.
 */
let original: { apple: string } | null = null
const CHAVE = 'marca_nome'

function link(rel: string): HTMLLinkElement {
  let l = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l) }
  return l
}

/** "SEMED Maceió" → "Maceió"; "Prefeitura de São Miguel" → "São Miguel"; "Governo de Alagoas" → "Alagoas". */
export function nomeDaMarca(nome = ''): string {
  const t = nome.trim()
  const de = t.match(/\b(?:de|do|da|dos|das)\s+(.+)$/i)
  if (de) return de[1].trim()
  const p = t.split(/\s+/)
  return p.length > 1 && p[0] === p[0].toUpperCase() ? p.slice(1).join(' ') : t
}

/** Último nome de contratante visto neste aparelho (para a tela de entrada). */
export const marcaGuardada = () => { try { return localStorage.getItem(CHAVE) || '' } catch { return '' } }

export function aplicarMarcaDoCliente(marca: string, _produto: string, logoUrl = '', _cor = '#103656') {
  if (!marca) return
  try { localStorage.setItem(CHAVE, marca) } catch { /* sem armazenamento */ }
  const apple = link('apple-touch-icon')
  if (!original) original = { apple: apple.href }
  const nome = `Nosso Time ${marca}`
  const comLogo = /^https?:/.test(logoUrl)
  apple.href = comLogo ? logoUrl : original.apple
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nome)
}

export function voltarMarcaPadrao() {
  if (!original) return
  link('apple-touch-icon').href = original.apple
}
