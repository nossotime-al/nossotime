import { useSyncExternalStore } from 'react'
import type { Membro } from './modelo'

/*
 * Quem está logado e a equipe do órgão, para telas que ficam longe do App (ex.: o briefing da apresentação, dentro da
 * janela da análise), sem passar por várias camadas de props. O App atualiza a cada mudança.
 */
type Equipe = { eu: Membro | null; membros: Membro[] }
let atual: Equipe = { eu: null, membros: [] }
const ouvintes = new Set<() => void>()
export function definirEquipe(eu: Membro | null, membros: Membro[]) {
  if (atual.eu === eu && atual.membros === membros) return
  atual = { eu, membros }
  ouvintes.forEach((f) => f())
}
export const useEquipe = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => atual)
