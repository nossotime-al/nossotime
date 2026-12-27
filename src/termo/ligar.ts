import { useEffect, useState } from 'react'
import { signOut } from 'firebase/auth'
import { get, ref, serverTimestamp, set } from 'firebase/database'
import { auth, db } from '../lib/firebase'
import { emEspelho } from '../lib/espelho'
import { exigirAceite, instalarPermissoes, ligarRotaDoTermo } from './termo-app'

/** O termo no Nosso Time: aviso antes de cada permissão, o endereço #termo e o aceite depois do login. */
const banco = {
  ler: async (c: string) => (await get(ref(db, c))).val() as unknown,
  gravar: (c: string, d: Record<string, unknown>) => set(ref(db, c), { ...d, em: serverTimestamp() }),
}
const uid = () => auth.currentUser?.uid ?? null
export function ligarTermo() {
  instalarPermissoes({ app: 'nossotime', uid, espelho: emEspelho, gravar: banco.gravar })
  ligarRotaDoTermo('nossotime', uid, banco)
}
/** true quando a pessoa já aceitou a versão atual (ou não precisa: Entrar como). Enquanto false, o app não abre. */
export function useAceiteDoTermo(u?: string): boolean {
  const [ok, setOk] = useState<string | null>(null)
  useEffect(() => {
    if (!u) return
    let vivo = true
    void exigirAceite({ ...banco, app: 'nossotime', uid: u, espelho: emEspelho(), sair: () => { void signOut(auth) } }).then(() => { if (vivo) setOk(u) })
    return () => { vivo = false }
  }, [u])
  return Boolean(u) && ok === u
}
