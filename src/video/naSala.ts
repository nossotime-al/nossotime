/* Quem está na sala agora, para a lista das salas e para quem ainda vai entrar. Cada aparelho grava a si mesmo e deixa de contar sozinho ao sair ou cair. */
import { useEffect } from 'react'
import { onDisconnect, onValue, ref, set } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { aparelho } from './aparelho'

export function useEstouNaSala(dentro: boolean, org: string, id: string, eu: { id: string; nome: string }, de: string) {
  useEffect(() => {
    if (!dentro) return
    const meu = ref(db, `instituicoes/${INST}/orgaos/${org}/reunioes/${id}/na_sala/${eu.id}/${aparelho()}`)
    // sair não apaga nada: a hora vira zero, e quem lê só conta quem tem hora de agora
    const estou = (em: number) => ({ nome: eu.nome.slice(0, 80), de: de.slice(0, 80), em })
    const parar = onValue(ref(db, '.info/connected'), (s) => { if (s.val() === true) void onDisconnect(meu).set(estou(0)).then(() => set(meu, estou(Date.now()))).catch(() => undefined) })
    return () => { parar(); void onDisconnect(meu).cancel().catch(() => undefined); void set(meu, estou(0)).catch(() => undefined) }
  }, [dentro, org, id, eu.id, eu.nome, de])
}
