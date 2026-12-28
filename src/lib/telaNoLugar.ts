/*
 * A tela volta para o lugar (dono 28/12 14h38, foto de Demandas no iPhone: a barra de baixo no meio da tela e o topo sumido).
 * Com o teclado do celular aberto, a parte que se vê corre dentro da página. Às vezes o teclado fecha (ou a pessoa troca de
 * aplicativo e volta) e o aparelho não desfaz essa corrida: tudo que é preso na tela fica deslocado para cima.
 * No celular a página já não rola (src/lib/rolarTela.ts); isto cuida do que o teclado do aparelho deixa para trás.
 * Aqui, sem teclado e sem zoom de dedo, a sobra é desfeita: primeiro voltando a página ao lugar; se o aparelho não obedecer, a barra e o topo descem a mesma medida (--solta, em estilo.css). Trava: scripts/trava-barra-no-lugar.mjs
 */
import { telaParada } from './rolarTela'

const TECLADO = 120, ESPERA = 180

const escreve = (e: Element | null) => !!e?.matches('textarea, select, [contenteditable=""], [contenteditable=true], input:not([type=button], [type=submit], [type=checkbox], [type=radio], [type=range], [type=file])')

export function ligarTelaNoLugar() {
  const v = window.visualViewport, raiz = document.documentElement
  if (!v) return () => {}
  let relogio = 0, dedo = false
  // com o teclado aberto, escrevendo ou com zoom de dedo, a tela corre de propósito: não mexe
  const livre = () => !escreve(document.activeElement) && raiz.clientHeight - v.height <= TECLADO && Math.abs(v.scale - 1) <= 0.01
  /** quanto a tela ficou deslocada, em pontos */
  const sobra = () => (livre() && v.offsetTop >= 1 ? Math.round(v.offsetTop) : 0)
  const descer = (n: number) => {
    if (n) { raiz.style.setProperty('--solta', n + 'px'); raiz.dataset.solta = '' }
    else if ('solta' in raiz.dataset) { raiz.style.removeProperty('--solta'); delete raiz.dataset.solta }
  }
  const conferir = () => {
    if (dedo) return
    const parada = telaParada()
    // página parada: o lugar certo é sempre o começo; onde a janela rola, é o ponto que a pessoa já está vendo
    if (!sobra() && !(parada && livre() && window.scrollY > 0)) return descer(0)
    window.scrollTo(window.scrollX, parada ? 0 : v.pageTop)
    requestAnimationFrame(() => descer(sobra()))
  }
  const marcar = () => { clearTimeout(relogio); relogio = window.setTimeout(conferir, ESPERA) }
  const toca = () => { dedo = true }
  const solta = (e: Event) => { dedo = (e as TouchEvent).touches.length > 0; marcar() }
  const ligacoes: [EventTarget, string, (e: Event) => void][] = [
    [v, 'resize', marcar], [v, 'scroll', marcar],
    // focusout não chega quando o campo some da tela com o teclado aberto: por isso também a troca de tela e a volta ao aplicativo
    [document, 'focusout', marcar], [document, 'visibilitychange', marcar],
    [window, 'hashchange', marcar], [window, 'pageshow', marcar], [window, 'orientationchange', marcar], [window, 'scroll', marcar],
    [window, 'touchstart', toca], [window, 'touchend', solta], [window, 'touchcancel', solta],
  ]
  for (const [alvo, nome, f] of ligacoes) alvo.addEventListener(nome, f, { passive: true })
  return () => { clearTimeout(relogio); descer(0); for (const [alvo, nome, f] of ligacoes) alvo.removeEventListener(nome, f) }
}
