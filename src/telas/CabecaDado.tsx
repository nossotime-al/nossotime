import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

/**
 * Dono 22/12: todo dado público abre na tela toda, com um topo só (Voltar, nome, Análise do time, Sair).
 * O cartão aberto dentro da página (ex.: Transferências > Saúde) usa esse mesmo topo: troca o nome, o Voltar e a análise,
 * em vez de repetir outra faixa embaixo.
 */
export type ItemAberto = { nome: string; voltar: () => void }
export const CabecaCtx = createContext<{ lugar: HTMLElement | null; abrir: (i: ItemAberto | null) => void } | null>(null)

/** Põe a análise no topo da tela do dado. */
export function NoTopo({ children }: { children: ReactNode }) {
  const c = useContext(CabecaCtx)
  if (!c) return <>{children}</>
  return c.lugar ? createPortal(children, c.lugar) : null
}

/** Avisa o topo que um cartão está aberto: o nome muda e o Voltar fecha só o cartão. */
export function useItemNoTopo(nome: string, voltar: () => void) {
  const abrir = useContext(CabecaCtx)?.abrir
  const v = useRef(voltar)
  v.current = voltar
  useEffect(() => {
    abrir?.({ nome, voltar: () => v.current() })
    return () => abrir?.(null)
  }, [abrir, nome])
}
