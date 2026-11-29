/*
 * Comando aberto (pedido do dono, 29/11): um lembrete de trabalho do Núcleo, sem responsável e sem ninguém marcado.
 * Fica só nas Demandas de quem criou (nunca no painel) e só essa pessoa fecha como resolvido.
 * Caminho: instituicoes/{inst}/orgaos/{org}/abertos/{uid}/{id}
 */
import { onValue, push, remove, set, update, type Unsubscribe } from 'firebase/database'
import { limpo, no } from './firebase'
import { enviarVarios } from './dados'
import type { Anexo } from './modelo'

export type Prioridade = 'baixa' | 'normal' | 'alta' | 'urgente'
export const PRIORIDADES: { p: Prioridade; nome: string }[] = [
  { p: 'baixa', nome: 'Baixa' }, { p: 'normal', nome: 'Normal' }, { p: 'alta', nome: 'Alta' }, { p: 'urgente', nome: 'Urgente' },
]
export const pesoPrioridade = (p: Prioridade) => ({ urgente: 0, alta: 1, normal: 2, baixa: 3 })[p] ?? 2
export const nomePrioridade = (p: Prioridade) => PRIORIDADES.find((x) => x.p === p)?.nome ?? 'Normal'

export type Aberto = {
  id: string; titulo: string; descricao?: string; prioridade: Prioridade; data: number
  anexos?: Anexo[]; criado_em: number; resolvido_em?: number
}

export function escutarAbertos(uid: string, f: (l: Aberto[]) => void): Unsubscribe {
  return onValue(no('abertos', uid), (s) => f(Object.entries((s.val() ?? {}) as Record<string, Omit<Aberto, 'id'>>).map(([id, a]) => ({ ...a, id }))), () => f([]))
}

export async function criarAberto(uid: string, d: { titulo: string; descricao?: string; prioridade: Prioridade; data: number }, arquivos: File[]) {
  const id = push(no('abertos', uid)).key!
  const anexos = arquivos.length ? await enviarVarios(`abertos/${uid}/${id}`, arquivos) : undefined
  await set(no('abertos', uid, id), limpo({ ...d, anexos, criado_em: Date.now() }))
  return id
}

export const resolverAberto = (uid: string, id: string) => update(no('abertos', uid, id), { resolvido_em: Date.now() })
export const reabrirAberto = (uid: string, id: string) => remove(no('abertos', uid, id, 'resolvido_em'))
export const apagarAberto = (uid: string, id: string) => remove(no('abertos', uid, id))
