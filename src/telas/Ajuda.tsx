import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AJUDA } from '../lib/ajuda'
import { perguntarAoTimi } from '../lib/timi'
import { useOrbita } from './fone/Orbita'
import { TimiVivo, type Gesto } from './fone/TimiVivo'
import './ajuda.css'

/** "?" com balão ao lado (Modelo A, dono 07/12). Toque abre; toque fora, Esc ou o X fecha.
 *  Dono 27/12: "quem vai explicar é o bonequinho do time" — o Timi aparece de corpo inteiro ao lado do texto e fala a explicação. */
export function Ajuda({ chave, texto, className = '' }: { chave?: string; texto?: string; className?: string }) {
  const t = texto ?? (chave ? AJUDA[chave] : '')
  const orbita = useOrbita()
  const [aberto, setAberto] = useState(false)
  const [gesto, setGesto] = useState<Gesto>('fala')
  const btn = useRef<HTMLSpanElement>(null)
  const bal = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number; seta: number; baixo: boolean; esq?: boolean } | null>(null)
  useLayoutEffect(() => {
    if (!aberto || !btn.current || !bal.current) return
    const r = btn.current.getBoundingClientRect(), b = bal.current.getBoundingClientRect()
    // o balão fica fora do botão inteiro onde o "?" mora (dono 27/12: o Timi explica sem tampar o botão); a seta continua apontando o "?"
    const h = (btn.current.parentElement?.closest('button, a, [role=button], .menu-item') ?? btn.current).getBoundingClientRect()
    const W = innerWidth, H = innerHeight, m = 10
    // ao lado (direita), senão à esquerda; no celular embaixo do botão
    let left: number, top: number, baixo = false, esq = false
    if (W >= 700 && h.right + 12 + b.width <= W - m) { left = h.right + 12; top = r.top + r.height / 2 - 28 }
    else if (W >= 700 && h.left - 12 - b.width >= m) { esq = true; left = h.left - 12 - b.width; top = r.top + r.height / 2 - 28 }
    else { baixo = true; left = Math.min(Math.max(m, r.left + r.width / 2 - b.width / 2), W - b.width - m); top = h.bottom + 10; if (top + b.height > H - m) top = Math.max(m, h.top - 10 - b.height) }
    top = Math.min(Math.max(m, top), H - b.height - m)
    setPos({ left, top, baixo, esq, seta: baixo ? r.left + r.width / 2 - left : r.top + r.height / 2 - top })
  }, [aberto])
  useEffect(() => { if (!aberto) return; setGesto('fala'); const t = setTimeout(() => setGesto('parado'), 2600); return () => clearTimeout(t) }, [aberto])
  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent) => { const el = e.target as Node; if (!bal.current?.contains(el) && !btn.current?.contains(el)) setAberto(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    const sai = (e?: Event) => { if (e && bal.current?.contains(e.target as Node)) return; setAberto(false) } // rolar a lista de dentro do balão não fecha
    addEventListener('pointerdown', fora, true); addEventListener('keydown', esc); addEventListener('scroll', sai, true); addEventListener('resize', sai)
    return () => { removeEventListener('pointerdown', fora, true); removeEventListener('keydown', esc); removeEventListener('scroll', sai, true); removeEventListener('resize', sai) }
  }, [aberto])
  if (!t) return null
  return <>
    {/* span com papel de botão: pode ficar dentro de botões e links sem quebrar o clique deles */}
    <span ref={btn} data-texto={t} role="button" tabIndex={0} className={'aj-b ' + className + (aberto ? ' on' : '')} aria-label="O que é isto?" aria-expanded={aberto}
      onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); e.preventDefault(); setPos(null); setAberto(!aberto) }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setPos(null); setAberto(!aberto) } }}>?</span>
    {aberto && createPortal(
      <div ref={bal} className={'aj-balao aj-com-timi' + (pos?.baixo ? ' baixo' : pos?.esq ? ' esq' : '')} role="tooltip" style={pos ? { left: pos.left, top: pos.top, ['--seta' as string]: pos.seta + 'px' } : { visibility: 'hidden', left: 0, top: 0 }}
        onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <TimiVivo gesto={gesto} className="aj-ator" />
        <div className="aj-fala">
          <b className="aj-quem">Timi</b>
          {/* texto com várias linhas ("Botão: o que faz") vira lista: um "?" só explica a fileira inteira, sem poluir a tela */}
          {t.includes('\n') ? <ul className="aj-lista">{t.split('\n').filter(Boolean).map((l, k) => { const d = l.indexOf(': '); return <li key={k}>{d > 0 ? <><b>{l.slice(0, d)}</b> {l.slice(d + 2)}</> : l}</li> })}</ul> : <p>{t}</p>}
          {orbita && <button type="button" className="aj-timi" onClick={() => { setAberto(false); perguntarAoTimi(`Me explique melhor: ${t}`) }}>Perguntar ao Timi</button>}<button type="button" className="aj-ok" onClick={() => setAberto(false)}>Entendi</button>
        </div>
      </div>, document.body)}
  </>
}
