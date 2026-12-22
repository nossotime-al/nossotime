// Tira as fotos da Mesa (robô do GitHub): tela grande, tablet deitado e celular.
import { chromium } from 'playwright'
const b = await chromium.launch()
for (const [nome, w, h] of [['tela-grande', 1440, 900], ['monitor', 1920, 1080], ['tablet', 1180, 820], ['celular', 390, 844]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
  p.on('pageerror', (e) => console.log(nome, 'erro na página:', e.message))
  await p.goto('http://127.0.0.1:4173/')
  await p.waitForSelector('.pf-tri')
  await p.waitForTimeout(400)
  await p.screenshot({ path: `/tmp/fotos/${nome}.png` })
  if (w < 1100) { await p.click('.pf-tri-it:first-child'); await p.waitForTimeout(300); await p.screenshot({ path: `/tmp/fotos/${nome}-caso.png` }) }
  if (nome === 'tela-grande') {
    await p.click('.pf-gaveta-b[aria-label="Fechar o caso"]'); await p.waitForTimeout(200); await p.screenshot({ path: '/tmp/fotos/tela-grande-sem-caso.png' })
    await p.click('.pf-tri-n.grave'); await p.click('.pf-tri-it:nth-child(2)'); await p.click('.pf-tri-d summary'); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/fotos/tela-grande-graves.png' })
  }
  await p.close()
}
await b.close()
