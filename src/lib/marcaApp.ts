/*
 * Ícone do app com o brasão do cliente (Diretriz V15): depois do login, o ícone da tela inicial
 * e o nome curto passam a ser os da prefeitura/órgão. Antes do login fica a marca Nosso Time.
 * Funciona trocando o apple-touch-icon e o manifesto (gerado na hora) da página.
 */
let original: { manifest: string; apple: string } | null = null
let blobAtual = ''

function link(rel: string): HTMLLinkElement {
  let l = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`)
  if (!l) { l = document.createElement('link'); l.rel = rel; document.head.appendChild(l) }
  return l
}

export function aplicarMarcaDoCliente(logoUrl: string, nomeCurto: string, cor = '#103656') {
  const man = link('manifest'), apple = link('apple-touch-icon')
  if (!original) original = { manifest: man.href, apple: apple.href }
  if (!logoUrl) return voltarMarcaPadrao()
  const base = new URL('./', location.href).href
  const m = {
    name: nomeCurto, short_name: nomeCurto.slice(0, 30), lang: 'pt-BR', display: 'standalone',
    start_url: base, scope: base, background_color: '#ffffff', theme_color: cor,
    icons: [{ src: logoUrl, sizes: '512x512', type: 'image/png', purpose: 'any' }],
  }
  if (blobAtual) URL.revokeObjectURL(blobAtual)
  blobAtual = URL.createObjectURL(new Blob([JSON.stringify(m)], { type: 'application/manifest+json' }))
  man.href = blobAtual
  apple.href = logoUrl
  document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', nomeCurto.slice(0, 30))
}

export function voltarMarcaPadrao() {
  if (!original) return
  link('manifest').href = original.manifest
  link('apple-touch-icon').href = original.apple
}
