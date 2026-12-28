// Dono 28/12 14h38 (foto de Demandas: a barra de baixo e o Timi no meio da tela) e 14h41 ("Não do iPhone, corrija geral! Com trava").
// Abre o app pronto (dist) no motor do Safari e no do Chrome, em celulares pequenos e grandes, em pé e deitados, põe uma tela
// comprida com o topo, o conteúdo, a barra e o Timi, rola até o fim e mede. Reprova se a página rolar por trás da barra, se a barra
// ou o Timi saírem do lugar, ou se o fim do conteúdo ficar escondido. Só lê; não entra em conta nenhuma.
// Uso: BARRA_URL="<endereço do app>" node robo/barra-no-lugar.mjs
import { chromium, webkit } from 'playwright'

const url = process.env.BARRA_URL || 'http://localhost:4173/'
const motores = (process.env.BARRA_MOTORES || 'webkit chromium').split(/\s+/)
const TELAS = [[320, 568], [340, 740], [393, 852], [430, 932], [800, 1180], [852, 393]]
const falhas = []
for (const nome of motores) {
  const navegador = await { chromium, webkit }[nome].launch()
  for (const [width, height] of TELAS) for (const fone of [true, false]) {
    if (!fone && width > height) continue // deitado só existe com o desenho do celular; sem ele é a tela larga, com a barra do lado
    const ctx = await navegador.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, serviceWorkers: 'block' })
    const p = await ctx.newPage(), onde = `${nome} ${width}×${height}${fone ? '' : ' sem o desenho do celular'}`
    await p.goto(url, { waitUntil: 'load' })
    await p.waitForFunction(() => document.getElementById('root')?.childElementCount)
    const m = await p.evaluate(async (fone) => {
      const raiz = document.documentElement
      if (fone) raiz.dataset.fone = 'orbita'; else delete raiz.dataset.fone
      const casa = document.createElement('div'); casa.id = 'root'
      casa.innerHTML = '<div class="app"><header class="topo">Topo</header><main class="conteudo">' + '<p style="height:90px;margin:0 0 10px">Cartão</p>'.repeat(30) + '<button id="ultimo" style="display:block;height:40px">Gerar relatório</button></main><nav class="dock"><a href="#painel">Painel</a><a href="#novo" class="central com-timi"><i></i><span>Timi</span></a><a href="#chat">Chat</a></nav></div>'
      document.getElementById('root').replaceWith(casa)
      const um = () => new Promise((ok) => setTimeout(ok, 60)), de = (s) => document.querySelector(s).getBoundingClientRect()
      const medir = () => ({ janela: scrollY, barra: Math.round(innerHeight - de('.dock').bottom), timi: Math.round(innerHeight - de('.dock .central').bottom) })
      await um(); const antes = medir()
      const lugares = []
      for (const parte of [0.3, 0.7, 1]) { scrollTo(0, 99999); document.body.scrollTop = document.body.scrollHeight * parte; await um(); lugares.push(medir()) }
      return { antes, lugares, rolou: document.body.scrollTop, fim: Math.round(de('.dock').top - de('#ultimo').bottom), larga: raiz.scrollWidth - innerWidth }
    }, fone)
    if (m.antes.barra < 0 || m.antes.barra > 40) falhas.push(`${onde}: a barra não está no pé da tela (${m.antes.barra})`)
    if (m.rolou < 500) falhas.push(`${onde}: o conteúdo não rola (${m.rolou})`)
    for (const l of m.lugares) {
      if (l.janela) falhas.push(`${onde}: a página inteira rolou ${l.janela} por trás da barra`)
      if (l.barra !== m.antes.barra) falhas.push(`${onde}: a barra de baixo saiu ${l.barra - m.antes.barra} pontos do lugar`)
      if (l.timi !== m.antes.timi) falhas.push(`${onde}: o Timi saiu ${l.timi - m.antes.timi} pontos do lugar`)
    }
    if (m.fim < 0) falhas.push(`${onde}: o fim do conteúdo fica ${-m.fim} pontos escondido atrás da barra`)
    if (m.larga > 0) falhas.push(`${onde}: a tela ficou ${m.larga} pontos mais larga que o aparelho`)
    await ctx.close()
  }
  await navegador.close()
}
if (falhas.length) { console.error('Trava da barra e do Timi no lugar:\n - ' + [...new Set(falhas)].join('\n - ')); process.exit(1) }
console.log(`Barra de baixo e Timi parados no lugar com a tela rolada: ${motores.join(' e ')}, ${TELAS.length} tamanhos.`)
