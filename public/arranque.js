// Dono 27/12: "Quando a gente clica no aplicativo baixado, ele fica assim branco, ele não entra. Corrija... e trave".
// Roda antes do app. Se o app não abrir (internet fraca na hora de baixar a versão nova, arquivo que não chegou),
// a tela nunca fica branca parada: aparece o aviso com "Tentar de novo", que limpa a cópia guardada e abre de novo.
// Vale para iPhone, Android e computador. Trava: robo/abrir-instalado.mjs e trava-instalar.mjs.
(function () {
  var mostrou = false
  function abriu() { var r = document.getElementById('root'); return Boolean(r && r.children.length > 0) }
  function recomecar() {
    var p = []
    try { if ('caches' in window) p.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k) })) })) } catch (e) { /* segue */ }
    try { if (navigator.serviceWorker) p.push(navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister() })) })) } catch (e) { /* segue */ }
    Promise.all(p).catch(function () { /* segue */ }).then(function () {
      var u = new URL(location.href); u.searchParams.set('v', Date.now().toString(36)); location.replace(u.toString())
    })
  }
  function aviso() {
    if (mostrou || abriu() || !document.body) return
    mostrou = true
    var d = document.createElement('div')
    d.id = 'app-arranque'
    d.setAttribute('role', 'alert')
    d.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:#F3F6FB;color:#0A2540;font:16px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center'
    d.innerHTML = '<b style="font-size:19px">O app não abriu</b><span style="max-width:300px;color:#5B6B82">Confira a internet e toque em Tentar de novo.</span>'
      + '<button type="button" style="margin-top:6px;padding:14px 28px;border:0;border-radius:14px;background:#1F4FD1;color:#fff;font:600 16px system-ui,-apple-system,sans-serif">Tentar de novo</button>'
    d.querySelector('button').addEventListener('click', recomecar)
    document.body.appendChild(d)
  }
  // arquivo do app que não chegou: avisa logo
  addEventListener('error', function (e) { var t = e.target; if (t && (t.tagName === 'SCRIPT' || t.tagName === 'LINK')) setTimeout(aviso, 2500) }, true)
  setTimeout(aviso, 15000)
  // abriu depois do aviso (internet voltou): o aviso sai sozinho
  var vigia = setInterval(function () {
    if (!abriu()) return
    var d = document.getElementById('app-arranque'); if (d) d.remove()
    clearInterval(vigia)
  }, 800)
})()
