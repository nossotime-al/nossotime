/*
 * Login único entre Nosso Time e Time em Campo: ao tocar em "⇄ Ir para…", este app pede um passe
 * de 1 uso (vale 2 minutos) e abre o outro app com ele depois do #. O outro app troca o passe por uma
 * entrada e apaga o # do endereço. Sem passe (ou se algo falhar), o outro app abre normal, pedindo a senha.
 */
import { signInWithCustomToken } from 'firebase/auth'
import { auth } from './firebase'
import { emEspelho } from './espelho'

const URL_PASSE = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/passeUnico'

async function pedir(corpo: object, idToken?: string) {
  const r = await fetch(URL_PASSE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(idToken ? { Authorization: 'Bearer ' + idToken } : {}) },
    body: JSON.stringify(corpo),
  })
  if (!r.ok) throw new Error('passe ' + r.status)
  return r.json() as Promise<{ codigo?: string; token?: string }>
}

/** Abre o outro app já entrando com a mesma pessoa. */
export async function abrirComPasse(destino: string) {
  const janela = window.open('', '_blank')
  let alvo = destino
  try {
    const id = await auth.currentUser?.getIdToken()
    if (id) {
      const { codigo } = await pedir({}, id)
      // dentro da entrada do dono como outra pessoa, o outro app também abre nesse modo (faixa e login só da aba)
      if (codigo) alvo = destino.split('#')[0] + '#passe=' + codigo + (emEspelho() ? '&espelho=1' : '')
    }
  } catch { /* sem passe: o outro app pede a senha */ }
  if (janela) { janela.opener = null; janela.location.href = alvo } else location.href = alvo
}

/** Chamado ao abrir o app: se chegou com passe, entra com ele. */
export async function entrarComPasse() {
  const m = location.hash.match(/passe=([a-f0-9]+)/)
  if (!m) return
  history.replaceState(null, '', location.pathname + location.search)
  try {
    const { token } = await pedir({ codigo: m[1] })
    if (token) await signInWithCustomToken(auth, token)
  } catch { /* passe vencido: segue para a tela de entrada */ }
}
