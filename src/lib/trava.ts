/**
 * Trava de login (segurança): depois de 5 senhas erradas seguidas no mesmo e-mail, este aparelho espera
 * 1 minuto antes de tentar de novo; cada nova série de erros dobra a espera (até 30 minutos).
 * Acertar a senha zera a contagem. O Firebase também bloqueia sozinho quem insiste demais (auth/too-many-requests).
 */
const CHAVE = 'trava_login'
const MAX_ERROS = 5
type Estado = Record<string, { erros: number; ate: number; rodada: number }>

function ler(): Estado {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '{}') as Estado } catch { return {} }
}
function salvar(e: Estado) {
  try { localStorage.setItem(CHAVE, JSON.stringify(e)) } catch { /* modo anônimo: segue sem trava local */ }
}
const chaveDe = (email: string) => email.trim().toLowerCase()

const errou = (e: unknown) => /invalid-credential|wrong-password|user-not-found|invalid-login/.test(String((e as { code?: string })?.code ?? ''))

/** Entra com a trava: recusa enquanto o e-mail estiver em espera e conta os erros de senha. */
export async function comTrava<T>(email: string, entrar: () => Promise<T>): Promise<T> {
  const k = chaveDe(email)
  const est = ler()
  const s = est[k]
  if (s && s.ate > Date.now()) {
    const min = Math.max(1, Math.ceil((s.ate - Date.now()) / 60e3))
    throw new Error(`Muitas senhas erradas. Espere ${min} minuto${min > 1 ? 's' : ''} e tente de novo, ou use "Esqueci a senha".`)
  }
  try {
    const r = await entrar()
    delete est[k]; salvar(est)
    return r
  } catch (e) {
    if (errou(e)) {
      const atual = est[k] ?? { erros: 0, ate: 0, rodada: 0 }
      atual.erros++
      if (atual.erros >= MAX_ERROS) {
        atual.rodada++
        atual.ate = Date.now() + Math.min(30, 2 ** (atual.rodada - 1)) * 60e3
        atual.erros = 0
      }
      est[k] = atual; salvar(est)
    }
    throw e
  }
}
