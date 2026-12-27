/*
 * Trava da tela branca "Tela protegida" (dono 27/12, Android: "toda vez que clico nele aquela tela branca volta").
 * Roda a proteção de verdade (src/lib/protecaoTela.ts) num aparelho de mentira e repete abrir, sair, trocar de app e voltar,
 * inclusive no caso do Android que volta sem devolver o foco à página. Celular e tablet: nunca branca, nem por um instante.
 * Computador: continua branca ao sair e ao apertar Print. Uso: node scripts/trava-tela-branca.mjs [outro-arquivo.ts]
 */
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
const arq = process.argv[2] ?? new URL('../src/lib/protecaoTela.ts', import.meta.url)
const codigo = stripTypeScriptTypes(readFileSync(arq, 'utf8')).replace(/^export /gm, '')
const falhas = []
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

const APARELHOS = [
  { nome: 'Android Chrome', toque: true, ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36', pontos: 5, grosso: true },
  { nome: 'Samsung Internet', toque: true, ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36', pontos: 5, grosso: true },
  { nome: 'Tablet Android', toque: true, ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', pontos: 10, grosso: true },
  { nome: 'Android com "site para computador"', toque: true, ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', pontos: 5, grosso: true },
  { nome: 'iPhone', toque: true, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1', pontos: 5, grosso: true },
  { nome: 'iPad', toque: true, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15', pontos: 5, grosso: true },
  { nome: 'Windows', toque: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', pontos: 0, grosso: false },
  { nome: 'Windows com tela de toque', toque: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', pontos: 10, grosso: false },
  { nome: 'Mac', toque: false, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36', pontos: 0, grosso: false },
]

function ligar(ap) {
  const janela = new EventTarget(), doc = new EventTarget()
  let foco = true
  Object.assign(doc, { visibilityState: 'visible', hasFocus: () => foco, activeElement: null, fullscreenElement: null, documentElement: { classList: { add() {}, remove() {} } } })
  janela.matchMedia = (q) => ({ matches: /coarse/.test(q) && ap.grosso })
  class Elemento {}
  const navegador = { userAgent: ap.ua, platform: /Mac/.test(ap.ua) ? 'MacIntel' : 'Linux', maxTouchPoints: ap.pontos }
  const mundo = { window: janela, document: doc, navigator: navegador, location: { hash: '' }, HTMLElement: Elemento, Element: Elemento, HTMLInputElement: class extends Elemento { click() {} }, HTMLImageElement: class {}, HTMLAnchorElement: class {}, globalThis: {}, addEventListener: janela.addEventListener.bind(janela), removeEventListener: janela.removeEventListener.bind(janela) }
  const lib = new Function(...Object.keys(mundo), codigo + '\nreturn { ligarProtecao, telaBranca, ouvirTelaBranca }')(...Object.values(mundo))
  let vezes = 0
  lib.ouvirTelaBranca((b) => { if (b) vezes++ })
  const desligar = lib.ligarProtecao(() => {})
  const ev = (alvo, nome, extra) => alvo.dispatchEvent(Object.assign(new Event(nome, { cancelable: true }), extra))
  return {
    branca: lib.telaBranca, vezes: () => vezes, desligar,
    sair: async () => { foco = false; ev(janela, 'blur'); await espera(5); doc.visibilityState = 'hidden'; ev(doc, 'visibilitychange'); ev(janela, 'pagehide') },
    voltar: async (comFoco) => { doc.visibilityState = 'visible'; ev(doc, 'visibilitychange'); ev(janela, 'pageshow'); foco = comFoco; if (comFoco) ev(janela, 'focus'); await espera(160) },
    perderFoco: async () => { foco = false; ev(janela, 'blur'); await espera(5) },
    tecla: (key) => ev(janela, 'keydown', { key, ctrlKey: false, metaKey: key === 'Meta', shiftKey: false }),
    tocar: () => ev(janela, 'pointerdown'),
  }
}

for (const ap of APARELHOS) {
  const a = ligar(ap)
  if (ap.toque) {
    for (const comFoco of [true, false, false, true]) { await a.sair(); await a.voltar(comFoco); if (a.branca()) falhas.push(`${ap.nome}: a tela ficou branca parada ao voltar ao app${comFoco ? '' : ' (sem o foco de volta)'}`) }
    await a.perderFoco(); a.tecla('Meta')
    if (a.vezes()) falhas.push(`${ap.nome}: a tela branca apareceu ${a.vezes()} vez(es) ao abrir, sair e voltar`)
  } else {
    await a.sair(); if (!a.branca()) falhas.push(`${ap.nome}: a proteção do computador sumiu (não fica branca ao sair)`)
    await a.voltar(true); if (a.branca()) falhas.push(`${ap.nome}: não voltou ao normal ao abrir de novo`)
    await a.sair(); await a.voltar(false); a.tocar(); if (a.branca()) falhas.push(`${ap.nome}: tocar na tela não tira o branco`)
  }
  a.tecla('PrintScreen'); if (!a.branca()) falhas.push(`${ap.nome}: a tecla Print deixou de proteger a tela`)
  a.desligar()
}

if (falhas.length) { console.error('Trava da tela branca:\n - ' + [...new Set(falhas)].join('\n - ')); process.exit(1) }
console.log(`Tela branca: ${APARELHOS.length} aparelhos conferidos; celular e tablet nunca ficam brancos ao abrir e fechar.`)
