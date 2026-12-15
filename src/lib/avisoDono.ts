/**
 * Avisos dos robôs (dono 15/12): o celular que recebe no WhatsApp os avisos dos robôs (coleta, vigias, publicação).
 * Fica em dono_avisos/whatsapp. Só o dono (e-mail confirmado) lê e grava; o banco não deixa apagar nem pôr número inválido.
 * Os robôs gravam dono_avisos/ultimo pelo servidor. Separado da entrada em 2 etapas: trocar aqui não muda como ele entra.
 */
import { onValue, ref, set } from 'firebase/database'
import { auth, db } from './firebase'
import type { UltimoAviso } from '../telas/AvisoDono'

export type AvisosDono = { fone: string; ultimo: UltimoAviso | null }
const URL_TESTE = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/avisoTesteDono'

/** Escuta o celular e o último aviso. Devolve a função de parar. */
export function escutarAvisosDono(cb: (a: AvisosDono) => void) {
  return onValue(ref(db, 'dono_avisos'), (s) => {
    const v = (s.val() || {}) as { whatsapp?: unknown; ultimo?: { em?: unknown; titulo?: unknown; ok?: unknown } }
    const u = v.ultimo
    cb({
      fone: typeof v.whatsapp === 'string' ? v.whatsapp : '',
      ultimo: u && typeof u.em === 'number' && typeof u.titulo === 'string' ? { em: u.em, titulo: u.titulo, ok: u.ok === true } : null,
    })
  }, () => cb({ fone: '', ultimo: null }))
}

export const salvarCelularDono = (fone: string) => set(ref(db, 'dono_avisos/whatsapp'), fone)

/** Pede ao servidor um aviso de teste no WhatsApp do dono. true = a Meta aceitou. */
export async function testarAvisoDono() {
  const u = auth.currentUser
  if (!u) return false
  const token = await u.getIdToken()
  const r = await fetch(URL_TESTE, { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => null)
  if (!r || !r.ok) return false
  const j = await r.json().catch(() => ({})) as { ok?: boolean }
  return j.ok === true
}
