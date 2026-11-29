import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import { ref, set } from 'firebase/database'
import { app, db } from './firebase'

/*
 * Alerta com a tela bloqueada: registra este aparelho no Firebase Cloud Messaging.
 * A chave abaixo é a pública (VAPID) do projeto; não é segredo.
 */
const VAPID = 'BMVOJ71UF4MKVSXNLFNEP2zhpwkDQhua594hsZZVzrS1mDV-zg97ET74M-Pcn4IcyzkxHbL-URbu-Phu_fFLByk'

export async function registrarPush(uid: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted' || !(await isSupported())) return
    const reg = await navigator.serviceWorker.ready
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
    if (!token) return
    const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
    const id = [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, '0')).join('')
    await set(ref(db, `push_tokens/${uid}/${id}`), { token, em: Date.now(), app: 'nossotime' })
  } catch { /* sem push neste aparelho: os alertas com o app aberto continuam */ }
}
