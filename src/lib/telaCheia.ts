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

/*
 * Dono 22/12: "quando você mudar de página, não tem que sair a tela cheia... só vai sair a tela cheia quando você clicar
 * em sair da tela cheia. Você pode mexer em qualquer botão, a tela vai continuar cheia."
 * O modo tela cheia é um só no app todo e sobrevive à troca de página (as páginas do painel nascem de novo a cada troca).
 * Só sai pelo botão "Sair da tela cheia", pela tecla Esc ou pelo próprio navegador.
 */
let modoCheio = false
export const emModoCheio = () => modoCheio
export const marcarModoCheio = (v: boolean) => { modoCheio = v }
if (typeof document !== 'undefined') {
  const saiu = () => { if (!emCheia()) modoCheio = false }
  document.addEventListener('fullscreenchange', saiu)
  document.addEventListener('webkitfullscreenchange', saiu)
}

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
  const [cheia, setCheia] = useState(() => modoCheio)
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
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !emCheia()) { modoCheio = false; setCheia(false) } }
    addEventListener('keydown', esc)
    if (classeNoBody) document.body.classList.add(classeNoBody)
    return () => { removeEventListener('keydown', esc); if (classeNoBody) document.body.classList.remove(classeNoBody) }
  }, [cheia, classeNoBody])
  const sair = () => { modoCheio = false; if (entrou.current || emCheia()) sairCheia(); entrou.current = false; setCheia(false) }
  // sair da tela cheia quando a tela some (a não ser que o modo tela cheia continue noutra tela)
  useEffect(() => () => { if (entrou.current && !modoCheio) sairCheia() }, [])
  const alternar = () => { if (cheia) sair(); else { modoCheio = true; if (!emCheia()) { entrou.current = true; entrarCheia() } setCheia(true) } }
  /** a tela com tela cheia própria assume (o modo continua ligado, o navegador continua em tela cheia) */
  const soltar = () => setCheia(false)
  /** voltou para uma tela sem tela cheia própria com o modo ligado: continua em tela cheia */
  const pegar = () => { entrou.current = true; if (!emCheia()) entrarCheia(); setCheia(true) }
  return { cheia, alternar, sair, soltar, pegar }
}
