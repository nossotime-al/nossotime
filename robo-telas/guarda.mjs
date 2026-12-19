// Guarda da publicação (11/12): logo depois de cada publicação, abre o site no tamanho de celular, sem entrar em conta
// nenhuma, e confere se a tela abriu sem erro. Se a versão nova quebrou, sai com código 1 e o workflow
// publica sozinho a versão anterior (volta atrás). Só lê; não clica em nada.
import { chromium } from 'playwright'

const url = process.env.GUARDA_URL
const erros = []
const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true, locale: 'pt-BR', serviceWorkers: 'block' })
const page = await ctx.newPage()
page.on('pageerror', (e) => erros.push(`erro na tela: ${e.message}`))
let ok = false
for (let tentativa = 1; tentativa <= 3 && !ok; tentativa++) {
  erros.length = 0
  try {
    const r = await page.goto(`${url}?guarda=${Date.now()}`, { waitUntil: 'load', timeout: 45000 })
    if (!r || r.status() >= 400) { erros.push(`site respondeu ${r?.status() ?? 'nada'}`) }
    else {
      // abriu = a tela de entrada (campo de e-mail) ou algum conteúdo dentro do app
      const abriu = await page.waitForFunction(() => {
        const root = document.getElementById('root')
        return !!document.querySelector('input[type="email"]') || (root && root.innerText.trim().length > 20)
      }, null, { timeout: 30000 }).then(() => true).catch(() => false)
      if (!abriu) erros.push('a tela ficou em branco')
      const quebrou = await page.locator('text=A tela não abriu direito').count()
      if (quebrou) erros.push('apareceu o aviso "A tela não abriu direito"')
    }
    ok = erros.length === 0
  } catch (e) { erros.push(String(e.message).split('\n')[0]) }
  if (!ok && tentativa < 3) await page.waitForTimeout(20000)
}
await browser.close()
if (ok) { console.log(`✅ ${url} abriu certo depois da publicação`); process.exit(0) }
console.log(`::error::❌ ${url} quebrou depois da publicação: ${erros.join(' · ')}`)
process.exit(1)
