import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import { ref, remove, set } from 'firebase/database'
import { app, db } from './firebase'
import { emEspelho } from './espelho'

/*
 * Alerta com a tela bloqueada: registra este aparelho no Firebase Cloud Messaging.
 * A chave abaixo é a pública (VAPID) do projeto; não é segredo.
 */
const VAPID = 'BMVOJ71UF4MKVSXNLFNEP2zhpwkDQhua594hsZZVzrS1mDV-zg97ET74M-Pcn4IcyzkxHbL-URbu-Phu_fFLByk'

/*
 * Dono 27/12 (avisos repetidos): quando este aparelho recebe os alertas pelo servidor, o app aberto não mostra o
 * mesmo alerta por conta própria. Vale para iPhone, Android, iPad e computador.
 */
const CHAVE_PUSH = 'nt-push-aparelho'
export const pushNesteAparelho = (uid: string) => {
  try { return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem(CHAVE_PUSH) === uid } catch { return false }
}

export async function registrarPush(uid: string) {
  if (emEspelho()) return // entrada do dono como outra pessoa: os avisos dela não vêm para o aparelho do dono
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !(await isSupported())) return
    const reg = await navigator.serviceWorker.ready
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
    if (!token) return
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    const id = [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('')
    await set(ref(db, `push_tokens/${uid}/${id}`), { token, em: Date.now(), app: 'nossotime' })
    try { localStorage.setItem(CHAVE_PUSH, uid) } catch { /* sem armazenamento */ }
  } catch { /* sem push neste aparelho: os alertas com o app aberto continuam */ }
}

/** Ao sair: tira este aparelho da conta, para ele não receber as notificações dela depois (correção 08/12). */
export async function esquecerPush(uid: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !(await isSupported())) return
    const reg = await navigator.serviceWorker.ready
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
    if (!token) return
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    const id = [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('')
    await remove(ref(db, `push_tokens/${uid}/${id}`))
    try { localStorage.removeItem(CHAVE_PUSH) } catch { /* sem armazenamento */ }
  } catch { /* sem push neste aparelho */ }
}
