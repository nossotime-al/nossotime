/**
 * Sugestão 9 (14/12): a lista de assuntos da secretaria, lida uma vez só para o app inteiro (os cartões das Demandas,
 * o novo comando e o cartão aberto usam a mesma escuta; ela para quando ninguém mais está olhando).
 */
import { useSyncExternalStore } from 'react'
import { escutarAssuntos } from './dados'
import type { Assunto } from './assuntos'

let atual: Assunto[] = []
let parar: (() => void) | null = null
let quem: (() => void)[] = []

function assinar(avisar: () => void) {
  quem = [...quem, avisar]
  if (!parar) parar = escutarAssuntos((l) => { atual = l; quem.forEach((f) => f()) })
  return () => {
    quem = quem.filter((f) => f !== avisar)
    if (!quem.length && parar) { parar(); parar = null }
  }
}

export function useAssuntos(): Assunto[] {
  return useSyncExternalStore(assinar, () => atual, () => atual)
}

/** A lista como está agora, para quem não é tela (o relatório). Vazia se nenhuma tela está escutando. */
export const assuntosAgora = () => atual
