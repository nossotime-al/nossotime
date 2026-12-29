/* Uma das animações novas do Atualizar (src/lib/cenasAtualizar.ts). A tela só segue o tempo; quem manda nas fases é o Atualizar. */
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { pintor, type Cena } from '../lib/cenasAtualizar'

export function CenaAtualizar({ cena, fase }: { cena: Cena; fase: string }) {
  const tela = useRef<HTMLCanvasElement>(null)
  useEffect(() => { document.body.dataset.atu = fase }, [fase])
  useEffect(() => () => { delete document.body.dataset.atu }, [])
  useEffect(() => {
    if (!tela.current) return
    const pinta = pintor(tela.current, cena), t0 = performance.now(); let raf = 0
    const passo = (agora: number) => { const t = Math.max(0, agora - t0) / 1000; pinta(t); if (t < 4.6) raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo); return () => cancelAnimationFrame(raf)
  }, [cena])
  return createPortal(
    <div className={'aa aa-ck aa-cena' + (fase === 'saindo' ? ' aa-saindo' : '')} data-cena={cena} role="status" aria-live="polite" aria-label={fase === 'lendo' ? 'Atualizando' : 'Tudo em dia'}><canvas ref={tela} /></div>,
    document.body,
  )
}
