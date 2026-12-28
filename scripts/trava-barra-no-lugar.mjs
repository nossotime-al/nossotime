/*
 * Trava da barra de baixo e do topo no lugar (dono 28/12 14h38, foto de Demandas no iPhone: "Tela tá assim, corrija e trave").
 * As travas de antes só liam quais botões a barra tem. Esta roda o código do app num celular de mentira, com as medidas da foto
 * (tela de 852, deslocada 244), e mede onde a barra e o topo param. A outra metade, robo/barra-no-lugar.mjs, abre o app pronto
 * nos navegadores e mede a barra e o Timi com a tela rolada.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const ler = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const falhas = [], exige = (ok, texto) => { if (!ok) falhas.push(texto) }
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const codigo = stripTypeScriptTypes(ler('src/lib/telaNoLugar.ts')).replace(/^import .*$/gm, '').replace(/^export /gm, '')
const ALTURA = 852, SOBRA = 244

/** parada: no celular só o conteúdo rola; obedece: o aparelho aceita a rolagem e junta a tela; senão fica preso e a barra tem de descer sozinha */
function celular(obedece, parada) {
  const janela = new EventTarget(), doc = new EventTarget(), v = new EventTarget(), vars = {}
  let rolagem = 0
  Object.assign(v, { offsetTop: 0, height: ALTURA, scale: 1 })
  Object.defineProperty(v, 'pageTop', { get: () => rolagem + v.offsetTop })
  const raiz = { clientHeight: ALTURA, dataset: {}, style: { setProperty: (k, x) => { vars[k] = x }, removeProperty: (k) => { delete vars[k] } } }
  Object.assign(doc, { documentElement: raiz, activeElement: null })
  Object.defineProperty(janela, 'scrollY', { get: () => rolagem })
  Object.assign(janela, { visualViewport: v, scrollX: 0, setTimeout, scrollTo: (_x, y) => { if (obedece) { v.offsetTop = parada ? 0 : v.offsetTop + rolagem - y; rolagem = y } } })
  const lib = new Function('window', 'document', 'requestAnimationFrame', 'telaParada', codigo + '\nreturn { ligarTelaNoLugar }')(janela, doc, (f) => setTimeout(f, 0), () => parada)
  const desligar = lib.ligarTelaNoLugar()
  const campo = { matches: () => true }
  return {
    v, desligar, avisa: (onde, nome, extra) => ({ janela, doc, v })[onde].dispatchEvent(Object.assign(new Event(nome), extra)),
    abrirTeclado: () => { doc.activeElement = campo; v.height = ALTURA - 336; v.offsetTop = SOBRA; v.dispatchEvent(new Event('resize')) },
    fecharPreso: () => { doc.activeElement = null; v.height = ALTURA },
    /** quanto a barra e o topo estão fora do lugar na tela que a pessoa vê */
    fora: () => ('solta' in raiz.dataset ? parseFloat(vars['--solta']) : 0) - v.offsetTop,
    mexeu: () => 'solta' in raiz.dataset || rolagem !== 0,
    empurrar: (n) => { rolagem = n },
    vista: () => rolagem + v.offsetTop,
  }
}

const VOLTAS = [['v', 'resize', 'o teclado fechou'], ['doc', 'focusout', 'a pessoa saiu do campo'], ['janela', 'hashchange', 'trocou de tela com o teclado aberto'], ['doc', 'visibilitychange', 'foi a outro aplicativo e voltou']]
for (const parada of [true, false]) for (const obedece of [true, false]) for (const [onde, nome, quando] of VOLTAS) {
  const f = celular(obedece, parada)
  f.abrirTeclado(); await espera(200)
  exige(!f.mexeu(), 'mexe na tela com o teclado aberto, e o campo de escrever pularia')
  f.fecharPreso(); f.avisa(onde, nome); await espera(230)
  exige(f.fora() === 0, `${quando}: a barra e o topo ficaram ${Math.abs(f.fora())} pontos fora do lugar`)
  exige(f.vista() === (parada && obedece ? 0 : SOBRA), `${quando}: a página pulou para outro ponto`)
  f.v.offsetTop = 0; f.v.dispatchEvent(new Event('scroll')); await espera(230)
  exige(f.fora() === 0, 'o aparelho voltou ao normal e a barra ficou deslocada para baixo')
  f.desligar()
}
{ // o teclado empurrou a própria página, que no celular não rola: volta ao começo
  const f = celular(true, true); f.empurrar(SOBRA); f.avisa('doc', 'focusout'); await espera(230)
  exige(f.vista() === 0, 'a página ficou empurrada depois do teclado, com um vazio embaixo'); f.desligar()
}
{ // zoom de dedo e dedo na tela: não mexe
  const z = celular(false, true)
  z.v.scale = 1.6; z.v.offsetTop = 100; z.avisa('v', 'scroll'); await espera(230)
  exige(!z.mexeu(), 'mexe na tela durante o zoom de dedo'); z.desligar()
  const d = celular(false, true)
  d.avisa('janela', 'touchstart'); d.v.offsetTop = 60; d.avisa('v', 'scroll'); await espera(230)
  exige(!d.mexeu(), 'mexe na tela com o dedo rolando')
  d.avisa('janela', 'touchend', { touches: [] }); await espera(230)
  exige(d.fora() === 0, 'soltou o dedo e a barra não voltou'); d.desligar()
}

const main = ler('src/main.tsx'), css = ler('src/estilo.css').replace(/\/\*[\s\S]*?\*\//g, '')
exige(/^ligarTelaNoLugar\(\)$/m.test(main), 'o app não liga mais a correção (main.tsx)')
exige(/^html\[data-solta\] :is\(\.dock, \.topo\) \{ translate:0 var\(--solta\) \}$/m.test(css), 'a barra e o topo não descem mais a sobra (estilo.css)')

for (const [onde, regra] of [['no celular em pé', /@media screen and \(max-width:899px\) \{ html, body \{ height:100vh; height:100dvh \} html \{ overflow:hidden \} body \{ overflow:hidden auto;/], ['no celular deitado', /@media screen \{ html\[data-fone\], html\[data-fone\] body \{ height:100vh; height:100dvh \} html\[data-fone\] \{ overflow:hidden \} html\[data-fone\] body \{ overflow:hidden auto;/]])
  exige(regra.test(css), `a página voltou a rolar inteira ${onde}, e a barra pode subir junto (estilo.css)`)
// rolar a janela não mexe em nada no celular: todo o app usa src/lib/rolarTela.ts
const pastas = (d) => readdirSync(new URL('../' + d, import.meta.url), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? pastas(d + '/' + x.name) : /\.tsx?$/.test(x.name) ? [d + '/' + x.name] : []))
for (const a of pastas('src')) if (a !== 'src/lib/telaNoLugar.ts' && /(window\.|(?<![.\w]))scroll(To|By)\(/.test(ler(a))) falhas.push(`${a} rola a janela direto; use rolarTela (src/lib/rolarTela.ts)`)

if (falhas.length) { console.error('Trava da barra no lugar:\n - ' + [...new Set(falhas)].join('\n - ')); process.exit(1) }
console.log('Barra de baixo e topo: no lugar depois do teclado, da troca de tela e da volta ao aplicativo.')
