/*
 * Sugestão 10 (14/12): o histórico guardado dos cartões fechados há mais de 90 dias é buscado só quando precisa
 * (abrir o cartão, gerar relatório). Fica na memória enquanto o app estiver aberto; o App junta nos itens.
 */
import { useSyncExternalStore } from 'react'
import type { Item } from './modelo'
import { lerArquivo } from './dados'
import type { Guardado } from './arquivo'

let guardado: ReadonlyMap<string, Guardado | null> = new Map()
let pedidos: string[] = []
let avisos: (() => void)[] = []
const avisar = () => avisos.forEach((f) => f())

function assinar(f: () => void) {
  avisos = [...avisos, f]
  return () => { avisos = avisos.filter((x) => x !== f) }
}

/** Pede o histórico guardado dos cartões (só os marcados que ainda não vieram). Pode ser chamado em qualquer hora. */
export function pedirGuardado(itens: Pick<Item, 'id' | 'arquivado'>[]) {
  for (const i of itens) {
    if (!i.arquivado || guardado.has(i.id) || pedidos.includes(i.id)) continue
    pedidos = [...pedidos, i.id]
    void lerArquivo(i.id).then((g) => g, () => null).then((g) => {
      pedidos = pedidos.filter((x) => x !== i.id)
      guardado = new Map(guardado).set(i.id, g)
      avisar()
    })
  }
}
/** Quantos ainda estão sendo buscados (o relatório avisa enquanto houver). */
export const buscandoGuardado = (itens: Pick<Item, 'id' | 'arquivado'>[]) => itens.filter((i) => i.arquivado && !guardado.has(i.id)).length

export const useGuardado = () => useSyncExternalStore(assinar, () => guardado)
