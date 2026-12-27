/**
 * Proteção do site (o GitHub Pages não deixa mandar cabeçalhos de segurança, então vão como <meta> no index.html).
 * Política de conteúdo (CSP): o navegador só roda código deste site e dos serviços do Google/Firebase que o app usa;
 * script injetado de outro endereço é bloqueado. Fotos, vídeos e telas embutidas (https) continuam liberados.
 * Só entra na versão publicada (no "npm run dev" o Vite precisa de script embutido).
 */
import type { Plugin } from 'vite'

const CSP = [
  "default-src 'self'",
  "script-src 'self' https://8x8.vc https://*.firebaseio.com https://apis.google.com https://www.google.com https://www.gstatic.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "connect-src 'self' https: wss:",
  "frame-src 'self' https:",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ')

export function seguranca(): Plugin {
  return {
    name: 'seguranca',
    apply: 'build',
    transformIndexHtml: () => [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
      { tag: 'meta', attrs: { name: 'referrer', content: 'strict-origin-when-cross-origin' }, injectTo: 'head-prepend' },
    ],
  }
}
