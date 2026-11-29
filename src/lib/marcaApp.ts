/*
 * Marca do contratante (Diretriz V15 + pedido do dono em 29/11):
 * - o app instalado se chama "Nosso Time Maceió", "Nosso Time Alagoas", "Nosso Time São Miguel"...
 * - depois do login, o ícone do app vira o brasão da prefeitura (se houver).
 * Troca o manifesto (gerado na hora) e o apple-touch-icon da página.
 */
let original: { manifest: string; apple: string } | null = null
let blobAtual = ''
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

export function aplicarMarcaDoCliente(marca: string, produto: string, logoUrl = '', cor = '#103656') {
  if (!marca) return
  try { localStorage.setItem(CHAVE, marca) } catch { /* sem armazenamento */ }
  const man = link('manifest'), apple = link('apple-touch-icon')
  if (!original) original = { manifest: man.href, apple: apple.href }
  const nome = `Nosso Time ${marca}`
  const abs = (p: string) => new URL(p, location.href).href
  const base = abs('./')
  const comLogo = /^https?:/.test(logoUrl)
  const m = {
    name: produto ? `${nome} · ${produto}` : nome, short_name: nome, lang: 'pt-BR', display: 'standalone',
    start_url: base, scope: base, background_color: '#ffffff', theme_color: cor,
    icons: comLogo
      ? [{ src: logoUrl, sizes: '512x512', type: 'image/png', purpose: 'any' }]
      : [
        { src: abs('icones/icone-192.png'), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: abs('icones/icone-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: abs('icones/icone-maskable-512.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
  }
  // No iPhone o manifesto precisa ser um arquivo de verdade (sem ele a Apple não libera os alertas do app instalado).
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
  if (!ios) {
  if (blobAtual) URL.revokeObjectURL(blobAtual)
  blobAtual = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' }))
  man.href = blobAtual
  }
  apple.href = comLogo ? logoUrl : original.apple
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nome)
}

export function voltarMarcaPadrao() {
  if (!original) return
  link('manifest').href = original.manifest
  link('apple-touch-icon').href = original.apple
}
