import { rolarTelaMais } from './rolarTela'

/* Durante um arraste, encostar o ponteiro perto do topo ou do fim da tela
   rola a página sozinha, para levar o bloco para cima ou para baixo
   mesmo quando o destino está fora da tela. Devolve a função de parar. */
export function rolarNoArraste(): { mexeu: (y: number) => void; parar: () => void } {
  let y = -1, raf = 0
  const BORDA = 90
  const passo = () => {
    const h = window.innerHeight
    let v = 0
    if (y >= 0 && y < BORDA) v = -Math.ceil(((BORDA - y) / BORDA) * 22)
    else if (y > h - BORDA) v = Math.ceil(((y - (h - BORDA)) / BORDA) * 22)
    if (v) {
      rolarTelaMais({ top: v })
      // a página inteira pode não rolar (ex.: conteúdo dentro de uma caixa com rolagem)
      const el = document.elementFromPoint(window.innerWidth / 2, Math.min(Math.max(y, 1), h - 1)) as HTMLElement | null
      let p = el?.parentElement
      while (p && p !== document.body) {
        const st = getComputedStyle(p)
        if (/(auto|scroll)/.test(st.overflowY) && p.scrollHeight > p.clientHeight) { p.scrollTop += v; break }
        p = p.parentElement
      }
    }
    raf = requestAnimationFrame(passo)
  }
  raf = requestAnimationFrame(passo)
  return { mexeu: (n) => { y = n }, parar: () => cancelAnimationFrame(raf) }
}
