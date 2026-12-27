/* Quem está na sala agora, para a lista das salas e para quem ainda vai entrar. Cada aparelho grava a si mesmo e some sozinho ao sair ou cair. */
import { useEffect } from 'react'
import { onDisconnect, onValue, ref, remove, set } from 'firebase/database'
import { db, INST } from '../lib/firebase'

export function useEstouNaSala(dentro: boolean, org: string, id: string, eu: { id: string; nome: string }, de: string) {
  useEffect(() => {
    if (!dentro) return
    const meu = ref(db, `instituicoes/${INST}/orgaos/${org}/reunioes/${id}/na_sala/${eu.id}/${crypto.randomUUID().slice(0, 8)}`)
    const parar = onValue(ref(db, '.info/connected'), (s) => { if (s.val() === true) void onDisconnect(meu).remove().then(() => set(meu, { nome: eu.nome.slice(0, 80), de: de.slice(0, 80), em: Date.now() })).catch(() => undefined) })
    return () => { parar(); void onDisconnect(meu).cancel().catch(() => undefined); void remove(meu).catch(() => undefined) }
  }, [dentro, org, id, eu.id, eu.nome, de])
}
