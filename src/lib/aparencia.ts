/*
 * Aparências do Nosso Time (lote 1 aprovado pelo dono em 13/12/2026, mesmo modelo do Time ADM):
 * 1 Aurora, 2 Cockpit e 3 Marca. Cockpit é a padrão (dono 21/12, pacotão item 12); quem já escolheu continua com a sua. Só muda o layout e o visual: nenhuma função,
 * regra, dado ou configuração muda. A escolha fica neste aparelho.
 * A chave antiga 'nt-modelo' fica guardada como estava (não é apagada); as telas que ainda não
 * ganharam o desenho novo usam o estilo antigo mais próximo de cada aparência.
 */
import { useEffect, useState } from 'react'
import { carregarFontes } from './visual'

export type Aparencia = 'aurora' | 'cockpit' | 'marca'

export const APARENCIAS: { id: Aparencia; numero: number; nome: string; dica: string; cores: string[] }[] = [
  { id: 'aurora', numero: 1, nome: 'Aurora', dica: 'clara, com vidro e muito ar', cores: ['#F4F7FC', '#2563EB', '#0B1F3F'] },
  { id: 'cockpit', numero: 2, nome: 'Cockpit', dica: 'escura, números em primeiro plano', cores: ['#061630', '#5BB8F5', '#4fe3a1'] },
  { id: 'marca', numero: 3, nome: 'Marca', dica: 'azul-marinho e dourado do Nosso Time', cores: ['#0A2540', '#D9A637', '#F6F3EC'] },
]
export const PADRAO: Aparencia = 'cockpit'
const CHAVE = 'nt-aparencia'
const EVENTO = 'nt-aparencia'

/** Estilo antigo usado pelas telas que ainda não foram redesenhadas (painel do computador, salas etc.). */
export const MODELO_DA_APARENCIA: Record<Aparencia, string> = { aurora: '5', cockpit: '4', marca: '6' }
const COR_BARRA: Record<Aparencia, string> = { aurora: '#F4F7FC', cockpit: '#061630', marca: '#0A2540' }

export function lerAparencia(): Aparencia {
  try {
    const v = localStorage.getItem(CHAVE)
    return v === 'aurora' || v === 'cockpit' || v === 'marca' ? v : PADRAO
  } catch { return PADRAO }
}

export function aplicarAparencia(ap: Aparencia = lerAparencia()) {
  if (typeof document === 'undefined') return
  const raiz = document.documentElement
  raiz.dataset.ap = ap
  raiz.dataset.modelo = MODELO_DA_APARENCIA[ap]
  carregarFontes()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_BARRA[ap])
}

export function escolherAparencia(ap: Aparencia) {
  try { localStorage.setItem(CHAVE, ap) } catch { /* sem armazenamento: vale só nesta visita */ }
  aplicarAparencia(ap)
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: ap }))
}

/** Aparência atual, atualizada quando a pessoa troca em Configurações ou em outra aba. */
export function useAparencia(): Aparencia {
  const [ap, setAp] = useState<Aparencia>(lerAparencia)
  useEffect(() => {
    const at = () => setAp(lerAparencia())
    const outra = (e: StorageEvent) => { if (e.key === CHAVE) { aplicarAparencia(); at() } }
    window.addEventListener(EVENTO, at)
    window.addEventListener('storage', outra)
    return () => { window.removeEventListener(EVENTO, at); window.removeEventListener('storage', outra) }
  }, [])
  return ap
}
