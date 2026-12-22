// Tira as fotos do pente-fino (robô do GitHub): a Mesa em tela grande, tablet deitado e celular; as abas novas também.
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
// abas novas: Fora da curva, Gastos absurdos e Outras fontes (tela grande, com o caso aberto; tablet e celular também)
for (const [aba, sel, abrir] of [['curva', '.pf-cc-grade', '.pf-cc-ver'], ['absurdos', '.pf-cc-grade', '.pf-cc-ver'], ['outras', '.pf-of', '.pf-of-it']]) {
  for (const [tam, w, h] of [['', 1440, 900], ['-tablet', 1180, 820], ['-celular', 390, 844]]) {
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 2 })
    p.on('pageerror', (e) => console.log(aba + tam, 'erro na página:', e.message))
    await p.goto(`http://127.0.0.1:4173/?aba=${aba}`)
    await p.waitForSelector(sel)
    await p.waitForTimeout(400)
    await p.screenshot({ path: `/tmp/fotos/${aba}${tam}.png` })
    await p.click(abrir); await p.waitForSelector('.pf-gaveta'); await p.waitForTimeout(300)
    await p.screenshot({ path: `/tmp/fotos/${aba}${tam}-caso.png` })
    if (aba === 'outras' && !tam) { await p.click('.pf-gaveta-b[aria-label="Fechar o caso"]'); await p.click('.pf-of-f.tesouro'); await p.waitForTimeout(300); await p.screenshot({ path: '/tmp/fotos/outras-tesouro.png' }) }
    await p.close()
  }
}
await b.close()
