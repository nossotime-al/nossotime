/*
 * Entrada do dono como outra pessoa (pedido do dono, 13/12): esta aba foi aberta pelo Time ADM com
 * "#passe=…&espelho=1". Este arquivo roda ANTES de todos os outros (primeiro import do main.tsx) e:
 *  1) marca a aba (sessionStorage), para a marca valer também depois de recarregar a página;
 *  2) faz o login desta aba ficar só nela (ver firebase.ts: initializeAuth com sessão da aba), sem tocar no
 *     login do dono guardado neste aparelho nem nas outras abas;
 *  3) troca o localStorage desta aba por uma camada que lê o que já existe no aparelho e grava só nesta aba,
 *     para as escolhas feitas como a outra pessoa (aparência, secretaria, telas) não mudarem o aparelho do dono.
 * Fora dessa aba, nada muda.
 */
const MARCA = 'espelho_aba'
const CAMADA = 'espelho_ls:'
const APAGADO = '\u0000apagado'

function detectar(): boolean {
  try {
    if (/[#&]passe=[a-f0-9]+/.test(location.hash) && /[#&]espelho=1(?:&|$)/.test(location.hash)) { sessionStorage.setItem(MARCA, '1'); return true }
    return sessionStorage.getItem(MARCA) === '1'
  } catch { return false }
}

export const ABA_ESPELHO = detectar()

/** Tira a marca desta aba (fim da entrada). */
export function esquecerAbaEspelho() {
  try {
    sessionStorage.removeItem(MARCA)
    for (let i = sessionStorage.length - 1; i >= 0; i--) { const k = sessionStorage.key(i); if (k?.startsWith(CAMADA)) sessionStorage.removeItem(k) }
  } catch { /* */ }
}

function camadaSobre(real: Storage): Storage {
  const chaves = () => {
    const s = new Set<string>()
    for (let i = 0; i < real.length; i++) { const k = real.key(i); if (k != null) s.add(k) }
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i)
      if (!k?.startsWith(CAMADA)) continue
      const nome = k.slice(CAMADA.length)
      if (sessionStorage.getItem(k) === APAGADO) s.delete(nome); else s.add(nome)
    }
    return [...s]
  }
  const api = {
    getItem(k: string) { const v = sessionStorage.getItem(CAMADA + k); return v === APAGADO ? null : v ?? real.getItem(k) },
    setItem(k: string, v: string) { sessionStorage.setItem(CAMADA + k, String(v)) },
    removeItem(k: string) { sessionStorage.setItem(CAMADA + k, APAGADO) },
    clear() { for (const k of chaves()) sessionStorage.setItem(CAMADA + k, APAGADO) },
    key(i: number) { return chaves()[i] ?? null },
    get length() { return chaves().length },
  }
  return api as Storage
}

if (ABA_ESPELHO) {
  try { Object.defineProperty(window, 'localStorage', { value: camadaSobre(window.localStorage), configurable: true }) } catch { /* navegador antigo: segue sem a camada */ }
}
