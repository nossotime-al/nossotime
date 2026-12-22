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
// dono 22/12: salvar para monitorar, caso certo ou errado, sem alerta e o que as marcas ensinaram (tela grande, 1440x900)
{
  const pagina = async (q, sel) => {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 })
    p.on('pageerror', (e) => console.log(q, 'erro na página:', e.message))
    await p.goto('http://127.0.0.1:4173/' + q); await p.waitForSelector(sel); await p.waitForTimeout(400)
    return p
  }
  let p = await pagina('?aba=salvos', '.pf-sv-it')
  await p.screenshot({ path: '/tmp/fotos/salvos.png' })
  await p.click('.pf-sv-it .pf-btn:text("Abrir")'); await p.waitForSelector('.pf-gaveta'); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/salvos-caso.png' }); await p.close()
  p = await pagina('?aba=salvos', '.pf-sv-it'); await p.setViewportSize({ width: 390, height: 844 }); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/salvos-celular.png' }); await p.close()
  p = await pagina('?aba=absurdos', '.pf-cc-grade')
  await p.click('.pf-cc-ver'); await p.waitForSelector('.pf-marca'); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/gaveta-botoes.png' })
  await p.click('.pf-salvar'); await p.click('.pf-marca-b.errado'); await p.waitForTimeout(400)
  await p.screenshot({ path: '/tmp/fotos/gaveta-botoes-salvo.png' }); await p.close()
  p = await pagina('', '.pf-tri')
  await p.locator('.pf-gaveta .pf-marca').scrollIntoViewIfNeeded(); await p.waitForTimeout(200)
  await p.screenshot({ path: '/tmp/fotos/gaveta-botoes-mesa.png' })
  await p.click('.pf-tri-sem'); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/sem-alerta.png' })
  await p.click('.pf-sem-it'); await p.waitForSelector('.pf-gaveta'); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/sem-alerta-caso.png' }); await p.close()
  p = await pagina('?aba=fontes', '.pf-ens')
  await p.locator('.pf-ens').scrollIntoViewIfNeeded(); await p.waitForTimeout(200)
  await p.locator('.pf-ens').screenshot({ path: '/tmp/fotos/marcas.png' }); await p.close()
  p = await pagina('?aba=curva', '.pf-cc-grade')
  await p.screenshot({ path: '/tmp/fotos/curva-fim-de-ano.png' })
  await p.click('.pf-cc-ver'); await p.waitForSelector('.pf-gaveta'); await p.waitForTimeout(300)
  await p.screenshot({ path: '/tmp/fotos/curva-fim-de-ano-caso.png' }); await p.close()
}
await b.close()
