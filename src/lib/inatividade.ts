/**
 * Saída automática por inatividade (segurança em computador compartilhado, como os da prefeitura).
 * No computador (navegador comum, mouse), sem mexer no app por HORAS horas, a conta sai sozinha.
 * No celular e no app instalado não sai: quem está em campo não perde o login.
 */
import { signOut, type Auth } from 'firebase/auth'

const CHAVE = 'ultima_atividade'

export function sairPorInatividade(auth: Auth, horas: number, sempre = false, ocupado: () => boolean = () => false) {
  const instalado = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  const computador = matchMedia('(pointer: fine)').matches && !matchMedia('(pointer: coarse)').matches
  if (!sempre && (instalado || !computador)) return
  const limite = horas * 3600e3
  const marcar = () => { try { localStorage.setItem(CHAVE, String(Date.now())) } catch { /* sem armazenamento */ } }
  const ultima = () => { try { return Number(localStorage.getItem(CHAVE)) || Date.now() } catch { return Date.now() } }
  const conferir = () => {
    if (auth.currentUser && Date.now() - ultima() > limite && !ocupado()) { marcar(); void signOut(auth) }
  }
  // espera o login ser lido antes de comparar (computador ligado de novo depois do fim de semana sai na hora)
  void auth.authStateReady().then(() => { conferir(); marcar() })
  let ultimaMarca = 0
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'touchstart']) {
    addEventListener(ev, () => { if (Date.now() - ultimaMarca > 30e3) { ultimaMarca = Date.now(); marcar() } }, { passive: true, capture: true })
  }
  setInterval(conferir, 60e3)
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') conferir() })
}
