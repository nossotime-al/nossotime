import { useEffect, useRef, useState } from 'react'

/*
 * Tela cheia em todas as telas (pedido do dono 08/12: "tudo fica em tela cheia").
 * Mesmo padrão do botão de Dados públicos: liga a tela cheia do navegador e a tela ocupa tudo
 * (some o menu e a barra de cima). Sai pelo mesmo botão, pela tecla Esc ou pelo próprio navegador.
 * No iPhone o navegador não tem tela cheia de verdade: a tela ocupa tudo do mesmo jeito.
 */
type DocW = Document & { webkitExitFullscreen?: () => void; webkitFullscreenElement?: Element }
type ElW = HTMLElement & { webkitRequestFullscreen?: () => void }

const emCheia = () => Boolean(document.fullscreenElement ?? (document as DocW).webkitFullscreenElement)

export function entrarCheia() {
  const el = document.documentElement as ElW
  try { void (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.())?.catch?.(() => undefined) } catch { /* navegador sem tela cheia */ }
}
export function sairCheia() {
  const doc = document as DocW
  if (!emCheia()) return
  try { void (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.())?.catch?.(() => undefined) } catch { /* */ }
}

/** Estado de tela cheia de uma tela: volta ao normal quando o navegador sai (Esc) ou a tela fecha. */
export function useTelaCheia(classeNoBody?: string) {
  const [cheia, setCheia] = useState(false)
  // só sai da tela cheia do navegador quem entrou nela (a análise aberta por cima de Dados públicos em tela cheia não tira a de baixo)
  const entrou = useRef(false)
  useEffect(() => {
    let estava = emCheia()
    const f = () => { const agora = emCheia(); if (estava && !agora) { entrou.current = false; setCheia(false) }; estava = agora }
    document.addEventListener('fullscreenchange', f)
    document.addEventListener('webkitfullscreenchange', f)
    return () => { document.removeEventListener('fullscreenchange', f); document.removeEventListener('webkitfullscreenchange', f) }
  }, [])
  useEffect(() => {
    if (!cheia) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !emCheia()) setCheia(false) }
    addEventListener('keydown', esc)
    if (classeNoBody) document.body.classList.add(classeNoBody)
    return () => { removeEventListener('keydown', esc); if (classeNoBody) document.body.classList.remove(classeNoBody) }
  }, [cheia, classeNoBody])
  const sair = () => { if (entrou.current) sairCheia(); entrou.current = false; setCheia(false) }
  // sair da tela cheia quando a tela some
  useEffect(() => () => { if (entrou.current) sairCheia() }, [])
  const alternar = () => { if (cheia) sair(); else { if (!emCheia()) { entrou.current = true; entrarCheia() } setCheia(true) } }
  return { cheia, alternar, sair }
}
