import { get, ref, set, type Database } from 'firebase/database'

/*
 * Senha de 6 dígitos (pedido 29/11, Modelo A, Caixinhas): pedida antes de apagar, suspender ou restaurar.
 * É diferente da senha de login. Uma por pessoa, valendo em todos os apps (Time ADM, Time Operação, Nosso Time).
 * Guardada só como hash (PBKDF2-SHA256 + sal) em pins/{uid}. Só a própria pessoa lê e grava (regra do banco).
 * A trava de tentativas fica em pins/{uid}/erros.
 *
 * Este arquivo é o mesmo nos 3 apps (src/pin.ts). Se mudar aqui, copiar para os outros.
 */
const ITER = 200_000
type Guardado = { hash: string; salt: string; iter: number; criado_em: number }
type Erros = { n: number; ate: number; ciclos: number }

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const deHex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16))

async function derivar(pin: string, salt: Uint8Array, iter: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: iter }, base, 256)
  return hex(new Uint8Array(bits))
}

export const formatoPin = (pin: string) => /^\d{6}$/.test(pin)

export async function temPin(db: Database, uid: string): Promise<boolean> {
  const s = await get(ref(db, `pins/${uid}/hash`)).catch(() => null)
  return Boolean(s?.exists())
}

/** Cria (ou troca) a senha de 6 dígitos da pessoa. */
export async function criarPin(db: Database, uid: string, pin: string) {
  if (!formatoPin(pin)) throw new Error('A senha tem que ter 6 números.')
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) throw new Error('Escolha uma senha menos óbvia (sem 111111 nem 123456).')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const g: Guardado = { hash: await derivar(pin, salt, ITER), salt: hex(salt), iter: ITER, criado_em: Date.now() }
  await set(ref(db, `pins/${uid}/hash`), g.hash)
  await set(ref(db, `pins/${uid}/salt`), g.salt)
  await set(ref(db, `pins/${uid}/iter`), g.iter)
  await set(ref(db, `pins/${uid}/criado_em`), g.criado_em)
  await set(ref(db, `pins/${uid}/erros`), null)
}

/** Confere a senha de 6 dígitos. Lança erro se não bater ou se estiver bloqueada (5 erros: 1 min, dobra até 30 min). */
export async function confirmarPin(db: Database, uid: string, pin: string) {
  const se = await get(ref(db, `pins/${uid}/erros`)).catch(() => null)
  const e: Erros = (se?.val() as Erros | null) ?? { n: 0, ate: 0, ciclos: 0 }
  const falta = e.ate - Date.now()
  if (falta > 0) throw new Error(`Muitas tentativas erradas. Tente de novo em ${Math.ceil(falta / 60000)} min.`)
  const s = await get(ref(db, `pins/${uid}`))
  if (!s.exists() || !s.val()?.hash) throw new Error('Crie sua senha de 6 dígitos antes (no topo da tela).')
  const v = s.val() as { hash: string; salt: string; iter: number }
  const h = await derivar(pin, deHex(v.salt), v.iter)
  if (h === v.hash) { if (e.n || e.ciclos) await set(ref(db, `pins/${uid}/erros`), null); return }
  const n = e.n + 1
  if (n >= 5) {
    const ciclos = e.ciclos + 1
    const min = Math.min(30, 2 ** (ciclos - 1))
    await set(ref(db, `pins/${uid}/erros`), { n: 0, ate: Date.now() + min * 60000, ciclos })
    throw new Error(`Senha errada 5 vezes. Bloqueado por ${min} min.`)
  }
  await set(ref(db, `pins/${uid}/erros`), { n, ate: 0, ciclos: e.ciclos })
  throw new Error(`Senha de 6 dígitos errada. Faltam ${5 - n} tentativas.`)
}
