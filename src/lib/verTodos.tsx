import { useState, type ReactNode } from 'react'
import { numBR } from './numero'

/**
 * Dono 22/12: "se o número tem 61 cidades, ao clicar tem que aparecer os nomes das cidades, a gente precisa saber os dados sem exceção".
 * Nenhuma lista dos dados públicos fica cortada: quando mostra só as primeiras, o botão abre todas no mesmo lugar (sem janela por cima).
 * art 'a' para "todas as cidades", 'o' para "todos os convênios".
 */
export function VerTodos<T>({ lista, primeiros, nome, art = 'o', children }: { lista: readonly T[] | null | undefined; primeiros: number; nome: string; art?: 'a' | 'o'; children: (vis: readonly T[]) => ReactNode }) {
  const [todos, setTodos] = useState(false)
  const l = lista ?? []
  return <>
    {children(todos ? l : l.slice(0, primeiros))}
    {l.length > primeiros && <button type="button" className="dp-mais" aria-expanded={todos} onClick={() => setTodos(!todos)}>
      {todos ? `Mostrar só ${art}s ${primeiros} primeir${art}s` : `Ver tod${art}s ${art}s ${numBR(l.length)} ${nome}`}
    </button>}
  </>
}
