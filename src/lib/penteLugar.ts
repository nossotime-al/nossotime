import { useEffect, useRef, useState } from 'react'
import { rolagemDaTela, rolarTela } from './rolarTela'

/*
 * Pente-fino: 12 minutos para voltar ao mesmo ponto (dono 24/12, "12 minutos para tudo"). Mexendo, ele não fecha. Quem sai para
 * outra tela ou fica parado tem 12 minutos para voltar onde estava sem digitar a senha; depois disso ele fecha de verdade.
 * Tudo fica só na memória desta aba: recarregar a página, sair da conta ou passar do prazo apaga. Nada vai para o aparelho.
 * Trava em scripts/travas.mjs.
 */
export const PRAZO_PENTE = 12 * 60e3
/** Já passou do prazo desde a última vez que a pessoa mexeu? */
export const venceuPente = (ultimo: number, agora: number) => agora - ultimo >= PRAZO_PENTE

const lugar = new Map<string, unknown>()
let voltando = false
/** Ligado só enquanto a página remonta depois de uma volta dentro do prazo: trocar de seção continua começando do zero. */
export const marcarVolta = (v: boolean) => { voltando = v }
export const esquecerLugar = () => { lugar.clear(); voltando = false }
export const lembrado = <T,>(chave: string): T | undefined => (voltando ? (lugar.get(chave) as T | undefined) : undefined)
export const lembrar = (chave: string, v: unknown) => { lugar.set(chave, v) }

/** Igual ao useState, mas quem volta ao pente-fino dentro do prazo encontra o valor que deixou. */
export function useLugar<T>(chave: string, inicial: T | (() => T)) {
  const par = useState<T>(() => (voltando && lugar.has(chave) ? (lugar.get(chave) as T) : typeof inicial === 'function' ? (inicial as () => T)() : inicial))
  const ultimo = useRef(par[0]); ultimo.current = par[0]
  useEffect(() => () => { lugar.set(chave, ultimo.current) }, [chave])
  return par
}

/** Guarda até onde a página (e o caso aberto) estava rolada e devolve ao voltar. */
const ROLAM = ['.pf-tri-dossie', '.pf-lista']
export function useRolagem() {
  const [antes] = useState(() => lembrado<Record<string, number>>('rolagem'))
  useEffect(() => {
    const agora: Record<string, number> = { ...antes }
    lembrar('rolagem', agora)
    const rota = location.hash
    const f = (e: Event) => {
      if (location.hash !== rota) return // saindo: o app sobe a tela, e isso não é a pessoa rolando
      if (e.target === document || e.target === document.body) agora.pagina = rolagemDaTela()
      else for (const s of ROLAM) if ((e.target as Element).matches?.(s)) agora[s] = (e.target as Element).scrollTop
    }
    const t = antes ? setTimeout(() => {
      if (antes.pagina) rolarTela({ top: antes.pagina })
      for (const s of ROLAM) if (antes[s]) document.querySelector(s)?.scrollTo({ top: antes[s] })
    }, 80) : 0
    addEventListener('scroll', f, { capture: true, passive: true })
    return () => { clearTimeout(t); removeEventListener('scroll', f, { capture: true }) }
  }, [antes])
}
