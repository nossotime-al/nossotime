// Dono 27/12: "Quando a gente clica no aplicativo baixado, ele fica assim branco, ele não entra. Corrija... e trave".
// Abre o app como o app INSTALADO abre (tela cheia, pelo endereço de início do manifesto, com o service worker ligado):
// no iPhone (motor do Safari) e no Android (Chrome), primeira vez, de novo (com o service worker já no controle) e depois
// de fechar e abrir, sem internet e com o arquivo do app sem chegar. Falha se a tela ficar em branco ou der erro na tela. Só lê; não entra em conta nenhuma.
// Uso: INSTALADO_URLS="<endereço do app>" node robo/abrir-instalado.mjs
import { chromium, webkit, devices } from 'playwright'

const urls = (process.env.INSTALADO_URLS || '').split(/\s+/).filter(Boolean)
const fotos = process.env.INSTALADO_FOTOS || ''
const semInternet = process.env.INSTALADO_SEM_INTERNET !== '0' // o app guarda cópia e abre sem internet (Time ADM não guarda: 0)
const comoInstalado = () => {
  // o app aberto pelo ícone: tela cheia (display-mode standalone) e, no iPhone, navigator.standalone
  try { Object.defineProperty(navigator, 'standalone', { get: () => true, configurable: true }) } catch { /* */ }
  const orig = window.matchMedia.bind(window)
  window.matchMedia = (q) => {
    if (/display-mode:\s*standalone/.test(q)) return { matches: true, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return false } }
    return orig(q)
  }
}
const aparelhos = [
  ['iPhone', webkit, devices['iPhone 13']],
  ['Android', chromium, devices['Pixel 7']],
  ['computador', chromium, { viewport: { width: 1366, height: 820 } }],
]
const falhas = []
async function abriu(page) {
  return page.waitForFunction(() => {
    const root = document.getElementById('root')
    const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.opacity !== '0' }
    const campo = [...document.querySelectorAll('input, button')].some(vis)
    return Boolean(root && root.innerText.trim().length > 20 && campo)
  }, null, { timeout: 30000 }).then(() => true).catch(() => false)
}
for (const url of urls) {
  const man = await fetch(new URL('manifest.webmanifest', url)).then((r) => r.json()).catch(() => null)
  const inicio = new URL(man?.start_url || './', new URL('manifest.webmanifest', url)).href
  for (const [nome, motor, disp] of aparelhos) {
    const browser = await motor.launch()
    const ctx = await browser.newContext({ ...disp, locale: 'pt-BR', serviceWorkers: 'allow' })
    await ctx.addInitScript(comoInstalado)
    const erros = []
    const vez = async (page, rotulo) => {
      page.on('pageerror', (e) => erros.push(`${rotulo}: erro na tela: ${e.message}`))
      try {
        const r = await page.goto(inicio, { waitUntil: 'load', timeout: 45000 })
        if (!r || r.status() >= 400) { erros.push(`${rotulo}: site respondeu ${r?.status() ?? 'nada'}`); return }
        if (!(await abriu(page))) {
          const txt = await page.evaluate(() => ({ raiz: document.getElementById('root')?.innerHTML.length ?? -1, classes: document.documentElement.className, corpo: document.body.innerText.slice(0, 120) }))
          erros.push(`${rotulo}: a tela ficou em branco (${JSON.stringify(txt)})`)
          if (fotos) await page.screenshot({ path: `${fotos}/${new URL(url).host}-${nome}-${rotulo.replace(/\W+/g, '-')}.png` }).catch(() => {})
        }
      } catch (e) { erros.push(`${rotulo}: ${String(e.message).split('\n')[0]}`) }
    }
    const p1 = await ctx.newPage()
    await vez(p1, 'primeira vez')
    await p1.waitForTimeout(3000)
    await vez(p1, 'de novo, com o service worker')
    await p1.close()
    const p2 = await ctx.newPage()
    await vez(p2, 'fechou e abriu')
    await p2.close()
    // sem internet: o motor do Safari do robô não deixa o service worker responder sem rede (limite do robô, não do iPhone);
    // essa conferência roda no Android e no computador, com o mesmo service worker
    if (semInternet && motor !== webkit) {
      await ctx.setOffline(true)
      const p3 = await ctx.newPage()
      await vez(p3, 'sem internet')
      await p3.close()
      await ctx.setOffline(false)
    }
    // o arquivo do app não chega (internet fraca, versão trocada no meio): nunca tela branca parada, aparece "Tentar de novo"
    const ctx2 = await browser.newContext({ ...disp, locale: 'pt-BR', serviceWorkers: 'block' })
    await ctx2.addInitScript(comoInstalado)
    await ctx2.route(/\/assets\/.+\.js(\?|$)/, (r) => r.abort())
    const p4 = await ctx2.newPage()
    try {
      await p4.goto(inicio, { waitUntil: 'domcontentloaded', timeout: 45000 })
      const avisou = await p4.waitForSelector('#app-arranque button', { timeout: 25000 }).then(() => true).catch(() => false)
      if (!avisou) erros.push('arquivo do app sem chegar: a tela ficou branca, sem o "Tentar de novo"')
    } catch (e) { erros.push(`arquivo sem chegar: ${String(e.message).split('\n')[0]}`) }
    await browser.close()
    if (erros.length) { falhas.push(`${new URL(url).host} no ${nome}: ${erros.join(' · ')}`); console.log(`❌ ${url} instalado no ${nome}\n   ${erros.join('\n   ')}`) }
    else console.log(`✅ ${url} instalado no ${nome}: abriu nas três vezes`)
  }
}
if (falhas.length) { console.log(`::error::App instalado ficou branco: ${falhas.join(' | ')}`); process.exit(1) }
