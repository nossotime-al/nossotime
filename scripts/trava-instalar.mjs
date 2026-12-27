// Dono 27/12: "Instalar app no Android não está funcionando... Corrija e trave tbm".
// Causa: depois do login o app trocava o manifesto por um arquivo feito na memória (blob:). A proteção do site (manifest-src 'self')
// e o Android (Chrome, Samsung, Edge) recusam esse manifesto, e o app deixava de ser instalável. No iPhone já ficava o arquivo de verdade.
// Esta conferência barra a publicação se qualquer requisito de instalação quebrar, em qualquer aparelho.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const tamanhoPng = (arq) => {
  const b = readFileSync(arq)
  if (b.length < 24 || b.toString('latin1', 1, 4) !== 'PNG') return null
  return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`
}
const fontesDe = (raiz, pasta) => {
  const lista = []
  const anda = (d) => { for (const n of readdirSync(join(raiz, d), { withFileTypes: true })) { const p = `${d}/${n.name}`; if (n.isDirectory()) anda(p); else if (/\.(tsx?|jsx?|mjs|html)$/.test(n.name)) lista.push(p) } }
  if (existsSync(join(raiz, pasta)) && statSync(join(raiz, pasta)).isDirectory()) anda(pasta)
  return lista
}

/** Devolve a lista de problemas (vazia = instala no Android, no iPhone e no computador). */
export function conferirInstalacao(raiz, { publico = 'public', html = 'index.html' } = {}) {
  const p = []
  const ler = (f) => (existsSync(join(raiz, f)) ? readFileSync(join(raiz, f), 'utf8') : '')
  const idx = ler(html)
  const link = idx.match(/<link\s+rel="manifest"\s+href="([^"]+)"/)
  if (!link) { p.push('a página não aponta para o manifesto (<link rel="manifest">)'); return p }
  if (/^(blob|data):/i.test(link[1]) || /^https?:/i.test(link[1])) p.push('o manifesto da página tem de ser um arquivo do próprio site')
  const arqMan = join(publico, link[1].replace(/^\.?\//, ''))
  let m = null
  try { m = JSON.parse(ler(arqMan)) } catch { p.push(`o manifesto ${arqMan} sumiu ou está com erro`) }
  if (m) {
    if (!String(m.name || '').trim() || !String(m.short_name || '').trim()) p.push('o manifesto está sem nome do app')
    if (!m.start_url || !m.scope) p.push('o manifesto está sem endereço de início ou escopo')
    else {
      const base = 'https://exemplo.local/'
      const ini = new URL(m.start_url, base + link[1].replace(/^\.?\//, '')).href, esc = new URL(m.scope, base + link[1].replace(/^\.?\//, '')).href
      if (!ini.startsWith(esc)) p.push('o endereço de início do manifesto ficou fora do escopo')
    }
    if (!['standalone', 'fullscreen', 'minimal-ui'].includes(m.display)) p.push('o manifesto não abre como aplicativo (display)')
    const icones = Array.isArray(m.icons) ? m.icons : []
    const conf = (tam, prop) => icones.some((i) => i.type === 'image/png' && String(i.sizes).split(/\s+/).includes(tam) && String(i.purpose || 'any').split(/\s+/).includes(prop))
    if (!conf('192x192', 'any')) p.push('falta o ícone 192x192 no manifesto')
    if (!conf('512x512', 'any')) p.push('falta o ícone 512x512 no manifesto')
    if (!icones.some((i) => String(i.purpose || '').split(/\s+/).includes('maskable'))) p.push('falta o ícone redondo do Android (maskable)')
    for (const i of icones) {
      const f = join(raiz, publico, String(i.src).replace(/^\.?\//, ''))
      if (/^(blob|data|https?):/.test(i.src) || !existsSync(f)) { p.push(`ícone do manifesto não está no site: ${i.src}`); continue }
      const t = tamanhoPng(f)
      if (!t || !String(i.sizes).split(/\s+/).includes(t)) p.push(`ícone ${i.src} não é PNG do tamanho que o manifesto diz (${i.sizes}, é ${t || 'outro formato'})`)
    }
  }
  const sw = ler(join(publico, 'sw.js'))
  if (!sw) p.push('o service worker (sw.js) sumiu')
  else if (!/addEventListener\(\s*['"]fetch['"]/.test(sw)) p.push('o service worker não responde aos pedidos (fetch): o Samsung e o Chrome antigo não instalam')
  const fontes = fontesDe(raiz, 'src').map((f) => [f, ler(f)])
  if (!fontes.some(([, t]) => /serviceWorker\.register\(\s*['"]\.\/sw\.js['"]/.test(t))) p.push('o app não registra o service worker ./sw.js')
  for (const [f, t] of [...fontes, [html, idx]]) {
    if (/manifest\+json/.test(t) || /data:application\/manifest/.test(t)) p.push(`${f} cria um manifesto na memória (o Android não instala)`)
    if (/link\(\s*['"]manifest['"]\s*\)\.(?:href\s*=|setAttribute)/.test(t) || /\[rel=["']?manifest["']?\]['"`]\)\??\.(?:href\s*=|setAttribute\(\s*['"]href)/.test(t)) p.push(`${f} troca o endereço do manifesto (o Android não instala)`)
  }
  const csp = ler('seguranca.vite.ts')
  if (csp && !/"manifest-src 'self'"/.test(csp)) p.push("a proteção do site deixou de permitir o manifesto do próprio site (manifest-src 'self')")
  if (csp && !/"worker-src 'self'/.test(csp)) p.push("a proteção do site deixou de permitir o service worker do próprio site (worker-src 'self')")
  return p
}
