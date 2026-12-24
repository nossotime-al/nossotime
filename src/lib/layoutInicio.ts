/*
 * Layout da página principal (dono 24/12: "vai ter vários layouts", para o app não ser enjoativo com uma cara só).
 * Estrada é o padrão; Cartões é o painel de antes, com tudo como estava. A escolha fica neste aparelho.
 */
import { useEffect, useState } from 'react'

export type LayoutInicio = 'estrada' | 'origem' | 'um' | 'cartoes'
export const LAYOUTS_INICIO: { id: LayoutInicio; nome: string; dica: string }[] = [
  { id: 'estrada', nome: 'Estrada', dica: 'O tempo vem na sua direção' },
  { id: 'origem', nome: 'Origem', dica: 'De onde vem cada atraso' },
  { id: 'um', nome: 'Um por vez', dica: 'Só o que decidir agora' },
  { id: 'cartoes', nome: 'Cartões', dica: 'O painel com todos os blocos' },
]
export const LAYOUT_PADRAO: LayoutInicio = 'estrada'
const CHAVE = 'nt-layout-inicio'

export function lerLayoutInicio(): LayoutInicio {
  try { const v = localStorage.getItem(CHAVE); return LAYOUTS_INICIO.some((l) => l.id === v) ? (v as LayoutInicio) : LAYOUT_PADRAO } catch { return LAYOUT_PADRAO }
}
export function escolherLayoutInicio(l: LayoutInicio) {
  try { localStorage.setItem(CHAVE, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE, { detail: l }))
}
export function useLayoutInicio(): LayoutInicio {
  const [l, setL] = useState(lerLayoutInicio)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutInicio>).detail); addEventListener(CHAVE, f); return () => removeEventListener(CHAVE, f) }, [])
  return l
}

/* Páginas 2 e 3: os blocos que a própria pessoa escolheu, na mesma pegada. Cartões também é o painel de antes. */
export type LayoutPaginas = 'palco' | 'mural' | 'indice' | 'cartoes'
export const LAYOUTS_PAGINAS: { id: LayoutPaginas; nome: string; dica: string }[] = [
  { id: 'palco', nome: 'Palco', dica: 'Um bloco no centro, os outros em volta' },
  { id: 'mural', nome: 'Mural', dica: 'Todos de uma vez, sem rolar' },
  { id: 'indice', nome: 'Índice', dica: 'Os nomes de um lado, o bloco grande do outro' },
  { id: 'cartoes', nome: 'Cartões', dica: 'As três colunas, para arrumar os blocos' },
]
export const LAYOUT_PAGINAS_PADRAO: LayoutPaginas = 'palco'
const CHAVE_PAGINAS = 'nt-layout-paginas'

export function lerLayoutPaginas(): LayoutPaginas {
  try { const v = localStorage.getItem(CHAVE_PAGINAS); return LAYOUTS_PAGINAS.some((l) => l.id === v) ? (v as LayoutPaginas) : LAYOUT_PAGINAS_PADRAO } catch { return LAYOUT_PAGINAS_PADRAO }
}
export function escolherLayoutPaginas(l: LayoutPaginas) {
  try { localStorage.setItem(CHAVE_PAGINAS, l) } catch { /* sem armazenamento: vale só nesta visita */ }
  dispatchEvent(new CustomEvent(CHAVE_PAGINAS, { detail: l }))
}
export function useLayoutPaginas(): LayoutPaginas {
  const [l, setL] = useState(lerLayoutPaginas)
  useEffect(() => { const f = (e: Event) => setL((e as CustomEvent<LayoutPaginas>).detail); addEventListener(CHAVE_PAGINAS, f); return () => removeEventListener(CHAVE_PAGINAS, f) }, [])
  return l
}
