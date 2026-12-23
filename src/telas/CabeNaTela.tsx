/*
 * Dono 23/12: apresentação responsiva à tela. Quem apresenta só passa os slides: nada rola para cima nem para baixo.
 * O conteúdo cresce ou diminui até caber (computador, projetor, TV, tablet, celular em pé ou deitado). Quando nem no menor
 * tamanho que ainda dá para ler ele cabe, quem chama divide o slide em mais de um (ver TelaApresentacao).
 */
import { useLayoutEffect, useRef, type ReactNode } from 'react'

/** Maior tamanho (entre min e max) em que o elemento cabe em W x H. `cabe` = false quando nem no mínimo coube. */
export function medirCabe(el: HTMLElement, W: number, H: number, min: number, max: number): { z: number; cabe: boolean } {
  const testa = (z: number) => { el.style.width = W / z + 'px'; return el.offsetHeight * z <= H && el.scrollWidth <= el.clientWidth + 1 }
  el.style.height = 'auto'
  if (testa(max)) return { z: max, cabe: true }
  if (!testa(min)) return { z: min, cabe: false }
  let a = min, b = max
  for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (testa(m)) a = m; else b = m }
  return { z: a, cabe: true }
}
/** Até quanto o conteúdo pode crescer: numa TV ou projetor grande o texto cresce junto com a tela. */
export const maximoDaTela = (W: number, H: number) => Math.max(1.15, Math.min(W / 1000, H / 560))

/** O quadro já no tamanho certo: ocupa a tela inteira, com a escala calculada. */
export const estiloCabe = (z: number): React.CSSProperties => ({ width: 100 / z + '%', height: 100 / z + '%', transform: `scale(${z})`, transformOrigin: '0 0' })

/** Um conteúdo só, sempre inteiro na tela. */
export function CabeNaTela({ children, className = '' }: { children: ReactNode; className?: string }) {
  const caixa = useRef<HTMLDivElement>(null), dentro = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const c = caixa.current, d = dentro.current
    if (!c || !d) return
    const ajusta = () => {
      const W = c.clientWidth, H = c.clientHeight
      if (!W || !H) return
      d.style.transform = 'none'
      const { z } = medirCabe(d, W, H, 0.3, maximoDaTela(W, H))
      d.style.width = W / z + 'px'
      d.style.transform = `translateY(${Math.max(0, (H - d.offsetHeight * z) / 2)}px) scale(${z})`
    }
    ajusta()
    const o = new ResizeObserver(ajusta); o.observe(c)
    void document.fonts?.ready.then(ajusta)
    return () => o.disconnect()
  })
  return <div ref={caixa} className={'cabe ' + className} style={{ position: 'relative', overflow: 'hidden', width: '100%', height: '100%' }}><div ref={dentro} style={{ transformOrigin: '0 0' }}>{children}</div></div>
}
