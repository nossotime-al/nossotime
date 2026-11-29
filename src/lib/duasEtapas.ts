/*
 * Entrar em 2 etapas (pedido do dono, 29/11): depois da senha, um código de 6 números chega por SMS.
 * Usa o recurso nativo do Firebase (multifator por SMS). Cada pessoa liga em Configurações.
 * Tela do código: 3 modelos aprovados (A Cartão é o padrão), escolha guardada neste aparelho.
 */
import {
  EmailAuthProvider, getMultiFactorResolver, multiFactor, reauthenticateWithCredential, PhoneAuthProvider, PhoneMultiFactorGenerator, RecaptchaVerifier,
  type MultiFactorError, type MultiFactorResolver, type PhoneMultiFactorInfo, type User,
} from 'firebase/auth'
import { auth } from './firebase'

export type Modelo2E = 'A' | 'B' | 'C'
export const MODELOS_2E: { id: Modelo2E; nome: string; dica: string }[] = [
  { id: 'A', nome: 'Cartão', dica: 'cartão branco no centro' },
  { id: 'B', nome: 'Noite', dica: 'escuro, teclado grande' },
  { id: 'C', nome: 'Briefing', dica: 'passo a passo' },
]
const CHAVE = 'nt-modelo-2e'
export function lerModelo2E(): Modelo2E {
  try { const m = localStorage.getItem(CHAVE); if (m === 'A' || m === 'B' || m === 'C') return m } catch { /* */ }
  return 'A'
}
export function guardarModelo2E(m: Modelo2E) { try { localStorage.setItem(CHAVE, m) } catch { /* */ } }

let verif: RecaptchaVerifier | null = null
function robo() {
  if (verif) return verif
  let el = document.getElementById('robo-2e')
  if (!el) { el = document.createElement('div'); el.id = 'robo-2e'; document.body.appendChild(el) }
  verif = new RecaptchaVerifier(auth, el, { size: 'invisible' })
  return verif
}
function limparRobo() { try { verif?.clear() } catch { /* */ } verif = null; document.getElementById('robo-2e')?.remove() }

export const pedeSegundaEtapa = (e: unknown) => (e as { code?: string })?.code === 'auth/multi-factor-auth-required'
export const resolvedorDe = (e: unknown) => getMultiFactorResolver(auth, e as MultiFactorError)
export const celularDoLogin = (r: MultiFactorResolver) => (r.hints[0] as PhoneMultiFactorInfo | undefined)?.phoneNumber ?? 'seu celular'

/** Login: manda o SMS para o celular cadastrado. Devolve o id da verificação. */
export async function mandarCodigoLogin(r: MultiFactorResolver) {
  try { return await new PhoneAuthProvider(auth).verifyPhoneNumber({ multiFactorHint: r.hints[0], session: r.session }, robo()) } catch (e) { limparRobo(); throw e }
}
export async function confirmarLogin(r: MultiFactorResolver, vid: string, codigo: string) {
  await r.resolveSignIn(PhoneMultiFactorGenerator.assertion(PhoneAuthProvider.credential(vid, codigo)))
  limparRobo()
}

/* ---------------------------------------------------------------- ligar / desligar (Configurações) */
export const temDuasEtapas = (u: User | null) => Boolean(u && multiFactor(u).enrolledFactors.length)
export const celularCadastrado = (u: User | null) => (u ? (multiFactor(u).enrolledFactors[0] as PhoneMultiFactorInfo | undefined)?.phoneNumber ?? '' : '')
/** "82 99999-9999" vira "+5582999999999". */
export function normalizarCelular(t: string) {
  const d = t.replace(/\D/g, '')
  if (t.trim().startsWith('+')) return '+' + d
  return '+55' + d.replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, '')
}
/** Ligar/desligar exige login recente: confirma a senha atual antes (se a pessoa já tem 2 etapas, devolve o resolvedor do código). */
export async function confirmarSenhaAtual(u: User, senha: string): Promise<MultiFactorResolver | null> {
  if (!senha) throw new Error('Digite a sua senha.')
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? '', senha)); return null }
  catch (e) { if (pedeSegundaEtapa(e)) return resolvedorDe(e); throw e }
}
export async function mandarCodigoAtivar(u: User, celular: string) {
  const session = await multiFactor(u).getSession()
  try { return await new PhoneAuthProvider(auth).verifyPhoneNumber({ phoneNumber: normalizarCelular(celular), session }, robo()) } catch (e) { limparRobo(); throw e }
}
export async function confirmarAtivar(u: User, vid: string, codigo: string) {
  await multiFactor(u).enroll(PhoneMultiFactorGenerator.assertion(PhoneAuthProvider.credential(vid, codigo)), 'Celular')
  limparRobo()
}
export async function desligarDuasEtapas(u: User) {
  const f = multiFactor(u).enrolledFactors[0]
  if (f) await multiFactor(u).unenroll(f)
}
