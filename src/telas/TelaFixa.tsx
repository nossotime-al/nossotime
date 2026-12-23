/*
 * Central inteira na tela (dono 23/12 15h02): "eu não tenho que estar subindo ou descendo nada. Se o gestor quiser ter essa tela
 * no telão dele exposto, ele tem que ter isso fixo". Em tela grande (computador, TV, projetor) a Central ocupa exatamente a
 * janela: a letra cresce com o tamanho da tela e nada rola. O que não couber primeiro fica mais enxuto e, se ainda for muito
 * (dezenas de projetos), vira páginas: "1 de 3", com setas, e troca sozinho quando ninguém está mexendo.
 * No celular e no tablet em pé continua a tela comprida de sempre.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'

/** Tela em que a Central fica fixa. */
export const TELA_GRANDE = '(min-width: 1000px) and (min-height: 520px)'
/** Tamanho da letra pela janela: 1 no notebook, maior no monitor e no telão. */
export const escalaDaTela = (W: number, H: number) => Math.round(Math.max(0.88, Math.min(4, W / 1330, H / 680)) * 100) / 100

const zoomDoSite = () => parseFloat(getComputedStyle(document.documentElement).zoom) || 1
/** Quanto a letra cresceu no total: as janelas usam para não passar da altura da tela. */
const total = (z: number) => z * zoomDoSite()

const Escala = createContext(0) // 0 = tela comprida (celular)
export const useTelaFixa = () => useContext(Escala) > 0

/** Moldura da Central: mede o lugar que sobra na janela e fixa a altura. */
export function TelaFixa({ className, children, ...resto }: { className: string; children: ReactNode; 'data-tela'?: string }) {
  const fora = useRef<HTMLDivElement>(null)
  const [m, setM] = useState({ z: 0, h: 0 })
  useLayoutEffect(() => {
    const mq = matchMedia(TELA_GRANDE)
    const medir = () => {
      const el = fora.current
      if (!el) return
      if (!mq.matches) { setM((a) => (a.z ? { z: 0, h: 0 } : a)); return }
      // em tela muito larga o site inteiro já vem aumentado (html { zoom } em estilo.css): a altura da janela é dividida por ele
      const r = zoomDoSite(), c = el.getBoundingClientRect(), k = el.clientWidth ? c.width / el.clientWidth : 1
      const H = Math.floor(innerHeight / r - (c.top + scrollY + (el.closest('.conteudo')?.scrollTop ?? 0)) / k - 14), z = escalaDaTela(el.clientWidth, H)
      setM((a) => (a.z === z && a.h === H ? a : { z, h: H }))
    }
    medir()
    const o = new ResizeObserver(medir); o.observe(document.documentElement); if (fora.current) o.observe(fora.current)
    addEventListener('resize', medir); mq.addEventListener('change', medir)
    return () => { o.disconnect(); removeEventListener('resize', medir); mq.removeEventListener('change', medir) }
  }, [])
  const st = m.z ? { zoom: m.z, height: m.h / m.z, '--z': total(m.z) } as CSSProperties : undefined
  return <div ref={fora} className={m.z ? 'ca-fora' : undefined}><div className={className + (m.z ? ' ca-fixa' : '')} style={st} {...resto}><Escala.Provider value={m.z}>{children}</Escala.Provider></div></div>
}

/** Janela por cima de tudo: sai de dentro das páginas (que cortam o que passa) e fica no mesmo tamanho de letra. */
export function PorCima({ children }: { children: ReactNode }) {
  const z = useContext(Escala)
  return z ? createPortal(<div className="ca ca-por-cima" style={{ zoom: z, '--z': total(z) } as CSSProperties}>{children}</div>, document.body) : <>{children}</>
}

/* quem está mexendo na Central: enquanto mexe, as páginas não trocam sozinhas */
let ultimoToque = 0
const PARADO = 40_000, TROCA = 15_000
if (typeof window !== 'undefined') for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) addEventListener(e, () => { ultimoToque = Date.now() }, { passive: true, capture: true })
const ocupado = () => document.hidden || Date.now() - ultimoToque < PARADO || Boolean(document.querySelector('[aria-modal="true"]')) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '')

/** Conteúdo que nunca rola: cabe inteiro, ou aperta até `niveis` vezes, ou vira páginas. `ver` = quando muda, mostra a página do escolhido (.on). */
export function Paginas({ children, className = '', niveis = 2, ver, nome = 'Páginas' }: { children: ReactNode; className?: string; niveis?: number; ver?: string; nome?: string }) {
  const fixa = useTelaFixa()
  const raiz = useRef<HTMLDivElement>(null), cols = useRef<HTMLDivElement>(null)
  const [n, setN] = useState(1)
  const [p, setP] = useState(0)
  const [parar, setParar] = useState(false)
  const medir = useCallback(() => {
    const r = raiz.current, c = cols.current
    if (!r || !c || !c.clientHeight) return
    const quantas = () => Math.max(1, Math.round(c.scrollWidth / c.clientWidth))
    r.dataset.varias = 'nao'
    let q = 1
    for (let k = 0; k <= niveis; k++) { r.dataset.nivel = String(k); q = quantas(); if (q === 1) break }
    if (q > 1) { r.dataset.varias = 'sim'; q = Math.max(2, quantas()) }
    setN(q); setP((a) => Math.min(a, q - 1))
  }, [niveis])
  useLayoutEffect(() => { if (fixa) medir() })
  useEffect(() => {
    const r = raiz.current
    if (!fixa || !r) return
    const o = new ResizeObserver(medir); o.observe(r)
    r.addEventListener('load', medir, true)
    const inicio = () => setP(0) // quem troca o conteúdo por outro passo (ex.: responsáveis do plano) volta para a primeira página
    r.addEventListener('pg-inicio', inicio)
    void document.fonts?.ready.then(medir)
    // o que muda dentro sem passar por aqui (abrir um objetivo, abrir um formulário) também mede de novo
    const mo = new MutationObserver(medir); if (cols.current) mo.observe(cols.current, { childList: true, subtree: true, characterData: true })
    return () => { o.disconnect(); mo.disconnect(); r.removeEventListener('load', medir, true); r.removeEventListener('pg-inicio', inicio) }
  }, [fixa, medir])
  const paginaDe = (el: Element) => { const c = cols.current; if (!c) return 0; const a = c.getBoundingClientRect(); return a.width ? Math.max(0, Math.floor((el.getBoundingClientRect().left - a.left + 2) / a.width)) : 0 }
  const mostrar = (el: Element | null | undefined) => { if (el) { const q = paginaDe(el); setP(q) } }
  useEffect(() => { if (fixa && ver) mostrar(cols.current?.querySelector('.on')) }, [fixa, ver]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!fixa || n < 2 || parar) return
    const t = setInterval(() => { if (!ocupado()) setP((a) => (a + 1) % n) }, TROCA)
    return () => clearInterval(t)
  }, [fixa, n, parar])
  const roda = useRef(0)
  if (!fixa) return className ? <div className={className}>{children}</div> : <>{children}</>
  return (
    <div className="pg" ref={raiz} onFocusCapture={(e) => { if (n > 1 && cols.current?.contains(e.target)) mostrar(e.target) }}
      onWheel={(e) => { if (n < 2 || Math.abs(e.deltaY) < 8 || Date.now() - roda.current < 450) return; roda.current = Date.now(); setP((a) => Math.max(0, Math.min(n - 1, a + (e.deltaY > 0 ? 1 : -1)))) }}>
      <div className="pg-janela"><div className={'pg-cols ' + className} ref={cols} style={{ transform: p ? `translateX(${-100 * p}%)` : undefined }}>{children}</div></div>
      <div className="pg-nav" role="group" aria-label={nome}>
        <button type="button" aria-label="Página anterior" onClick={() => setP((p + n - 1) % n)}><Icone n="voltar" t={16} /></button>
        <span aria-live="off">{p + 1} de {n}</span>
        <button type="button" aria-label="Próxima página" onClick={() => setP((p + 1) % n)}><Icone n="seta" t={16} /></button>
        <button type="button" aria-pressed={parar} title={parar ? 'Voltar a trocar sozinho' : 'Parar de trocar sozinho'} aria-label={parar ? 'Voltar a trocar sozinho' : 'Parar de trocar sozinho'} onClick={() => setParar(!parar)}><Icone n={parar ? 'play' : 'pausa'} t={15} /></button>
      </div>
    </div>
  )
}
