// Nosso Time: funciona como aplicativo instalado e mostra alertas.
// Sempre busca a versão nova; o que ficou guardado só é usado sem internet.
const CACHE = 'nossotime-v6'
const ESPERA_PAGINA = 6000
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return
  const pedido = req.mode === 'navigate' ? new Request(req, { cache: 'no-cache' }) : req
  const rede = fetch(pedido)
    .then((r) => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(req, c)) } return r })
  const guardado = () => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match(req, { ignoreSearch: true }).then((x) => x || caches.match('./')) : undefined))
  // 27/12 (iPhone preso no nome nossotime.): internet parada não dá erro, só não responde. Ao abrir o app, espera
  // ESPERA_PAGINA e usa a página guardada; sem página guardada, continua esperando a internet.
  const vencida = req.mode === 'navigate' && new Promise((ok) => setTimeout(() => guardado().then((r) => ok(r || rede), () => ok(rede)), ESPERA_PAGINA))
  const daRede = rede.catch((erro) => guardado().then((r) => { if (r) return r; throw erro }))
  e.respondWith(vencida ? Promise.race([daRede, vencida]) : daRede)
})
// alerta com a tela bloqueada (Firebase Cloud Messaging, mensagem só de dados)
self.addEventListener('push', (e) => {
  let d = {}
  try { const j = e.data ? e.data.json() : {}; d = j.data || j } catch { /* sem dados */ }
  if (!d.titulo) return
  const urg = d.urgente === '1'
  e.waitUntil(self.registration.showNotification(d.titulo, {
    body: d.texto || '', icon: './icones/icone-192.png', badge: './icones/icone-192.png', tag: d.tag || d.titulo,
    data: { url: d.url || './' }, requireInteraction: urg, renotify: true, vibrate: urg ? [500, 150, 500, 150, 700] : [180],
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const alvo = new URL(e.notification.data?.url || './', self.registration.scope).href
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ws) => {
    for (const w of ws) { if ('focus' in w) { w.navigate(alvo); return w.focus() } }
    return self.clients.openWindow(alvo)
  }))
})
