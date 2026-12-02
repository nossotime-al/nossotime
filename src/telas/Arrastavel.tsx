import { rolarNoArraste } from '../lib/rolarArraste'
import { useTravado } from '../lib/bloqueio'
import { useLayoutEffect, useRef, useState } from 'react'
import { mudarPainel, useMeuPainel } from '../lib/meuPainel'

/*
 * Segurar e arrastar em qualquer tela (pedido do dono, 01/12): segura ~0,4 s num bloco e puxa para outro lugar.
 * Funciona com os filhos diretos do conteúdo da tela, sem mexer em cada tela: a ordem vira `order` no CSS
 * e fica guardada no painel da pessoa (paineis/{uid}.ordens[chave]).
 */
const CAMPOS = 'input,select,textarea,[contenteditable=true]'

function caixaDe(raiz: HTMLElement | null): HTMLElement | null {
  let c = raiz
  for (let i = 0; i < 4 && c && c.children.length === 1; i++) c = c.children[0] as HTMLElement
  return c
}
function chaveDe(el: HTMLElement, i: number): string {
  const h = el.querySelector('h1,h2,h3')?.textContent?.trim().slice(0, 40)
  return el.dataset.id || el.dataset.peca || (h ? 'h:' + h : `${el.tagName}.${el.classList[0] ?? ''}:${i}`)
}
function filhoDireto(caixa: HTMLElement, alvo: Element | null): HTMLElement | null {
  let el = alvo as HTMLElement | null
  while (el && el.parentElement !== caixa) el = el.parentElement
  return el
}

export function Arrastavel({ chave, children, className }: { chave: string; children: React.ReactNode; className?: string }) {
  const raiz = useRef<HTMLDivElement>(null)
  const cfg = useMeuPainel()
  const { travado, disp } = useTravado()
  // no celular, sempre a ordem normal
  const ordem = disp === 'celular' ? undefined : cfg.ordens?.[chave]
  const [pega, setPega] = useState<HTMLElement | null>(null)
  const press = useRef<{ t: number; x: number; y: number; el: HTMLElement } | null>(null)
  const arrastou = useRef(false)
  const ultimo = useRef({ x: 0, y: 0, solto: true })
  const acompanhar = (x0: number, y0: number, el: HTMLElement) => {
    ultimo.current = { x: x0, y: y0, solto: false }
    const m = (e: PointerEvent) => { ultimo.current.x = e.clientX; ultimo.current.y = e.clientY; const p = press.current; if (p && p.el === el && e.pointerType === 'mouse' && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) { soltarPress(); arrastou.current = true; setPega(el) } }
    const f = (e: PointerEvent) => { ultimo.current = { x: e.clientX, y: e.clientY, solto: true }; removeEventListener('pointermove', m, true); removeEventListener('pointerup', f, true); removeEventListener('pointercancel', f, true) }
    addEventListener('pointermove', m, true); addEventListener('pointerup', f, true); addEventListener('pointercancel', f, true)
  }

  // aplica a ordem guardada (e de novo quando o conteúdo muda)
  useLayoutEffect(() => {
    const aplicar = () => {
      const c = caixaDe(raiz.current); if (!c) return
      const d = getComputedStyle(c).display
      if (d === 'block') { c.style.display = 'flex'; c.style.flexDirection = 'column' }
      Array.from(c.children).forEach((k, i) => {
        const el = k as HTMLElement; const ch = chaveDe(el, i); el.dataset.arr = ch
        const p = ordem?.indexOf(ch) ?? -1
        el.style.order = String(p < 0 ? 1000 + i : p)
      })
    }
    aplicar()
    const c = caixaDe(raiz.current); if (!c) return
    const mo = new MutationObserver(aplicar); mo.observe(c, { childList: true })
    return () => mo.disconnect()
  }, [ordem])

  const soltarPress = () => { if (press.current) clearTimeout(press.current.t); press.current = null }

  const baixar = (e: React.PointerEvent) => {
    if (travado || e.button > 0 || (e.target as Element).closest(CAMPOS)) return
    const c = caixaDe(raiz.current); if (!c) return
    const el = filhoDireto(c, e.target as Element); if (!el || c.children.length < 2) return
    e.stopPropagation() // o bloco de fora (painel) não começa a arrastar junto
    soltarPress()
    const t = window.setTimeout(() => {
      press.current = null; arrastou.current = true; setPega(el)
      try { navigator.vibrate?.(30) } catch { /* sem vibração */ }
    }, 400)
    press.current = { t, x: e.clientX, y: e.clientY, el }
    acompanhar(e.clientX, e.clientY, el)
  }
  // mouse: clicar e puxar já arrasta (sem esperar); dedo: segura ~0,4 s (puxar antes é rolar a tela)
  const mover = (e: React.PointerEvent) => {
    const p = press.current; if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) <= 8) return
    soltarPress()
    if (e.pointerType === 'mouse') { arrastou.current = true; setPega(p.el) }
  }

  useLayoutEffect(() => {
    if (!pega) return
    const c = caixaDe(raiz.current); if (!c) return
    pega.classList.add('arr-pega')
    let alvo: HTMLElement | null = null
    const rola = rolarNoArraste()
    // no dedo: enquanto arrasta, o navegador não pode rolar a página por conta própria (senão cancela o arraste)
    const travaToque = (e: TouchEvent) => e.preventDefault()
    addEventListener('touchmove', travaToque, { passive: false })
    const mexe = (e: PointerEvent) => {
      e.preventDefault()
      rola.mexeu(e.clientY)
      const a = filhoDireto(c, document.elementFromPoint(e.clientX, e.clientY))
      if (alvo && alvo !== a) alvo.classList.remove('arr-alvo')
      alvo = a && a !== pega ? a : null
      alvo?.classList.add('arr-alvo')
    }
    const solta = (e?: PointerEvent) => {
      const u = ultimo.current
      const fim = filhoDireto(c, document.elementFromPoint(e?.clientX ?? u.x, e?.clientY ?? u.y))
      if (fim && fim !== pega) { alvo?.classList.remove('arr-alvo'); alvo = fim }
      pega.classList.remove('arr-pega'); alvo?.classList.remove('arr-alvo')
      if (alvo) {
        const atual = Array.from(c.children).map((k) => k as HTMLElement).sort((a, b) => Number(a.style.order) - Number(b.style.order)).map((k) => k.dataset.arr ?? '')
        const de = pega.dataset.arr ?? '', para = alvo.dataset.arr ?? ''
        const sem = atual.filter((x) => x !== de)
        const ia = atual.indexOf(de), ib = atual.indexOf(para)
        sem.splice(sem.indexOf(para) + (ia < ib ? 1 : 0), 0, de)
        mudarPainel((x) => ({ ...x, ordens: { ...(x.ordens ?? {}), [chave]: sem } }))
      }
      setPega(null)
    }
    addEventListener('pointermove', mexe, { passive: false }); addEventListener('pointerup', solta); addEventListener('pointercancel', solta)
    if (ultimo.current.solto) solta()
    return () => { rola.parar(); removeEventListener('touchmove', travaToque); removeEventListener('pointermove', mexe); removeEventListener('pointerup', solta); removeEventListener('pointercancel', solta) }
  }, [pega, chave])

  return (
    <div ref={raiz} className={'arr' + (pega ? ' arr-on' : '') + (className ? ' ' + className : '')}
      onPointerDown={baixar} onPointerMove={mover} onPointerUp={soltarPress} onPointerCancel={soltarPress}
      onClickCapture={(e) => { if (arrastou.current) { arrastou.current = false; e.preventDefault(); e.stopPropagation() } }}
      onContextMenu={(e) => { if (press.current || pega) e.preventDefault() }}
      onDragStart={(e) => e.preventDefault()}>
      {children}
    </div>
  )
}
