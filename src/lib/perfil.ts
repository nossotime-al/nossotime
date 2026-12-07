import { get, ref, set, update } from 'firebase/database'
import { caminho, db, INST } from './firebase'
import type { Membro, Tipo } from './modelo'

/*
 * B2-20 (dono, 06/12): cadastro com @usuário e WhatsApp.
 * - @usuário: único na instituição (instituicoes/{inst}/usuarios/{chave} = uid), só letras, números, ponto e _.
 *   O banco não aceita ponto no nome da chave: "ana.lima" vira a chave "ana,lima" (chaveUsuario).
 * - Prefeito/Governador, Vices e Secretário não têm @ (item 10: ninguém marca nem manda nada para eles pelo @).
 * - WhatsApp fica em contatos/{uid}/whatsapp, junto do e-mail: só a pessoa e o ADM leem (LGPD).
 */
export const semArroba = (t?: Tipo) => t === 'prefeito' || t === 'vice_prefeito' || t === 'secretario'
const sem = (t: string) => t.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
export const limparUsuario = (t: string) => sem(t.replace(/^@+/, '')).replace(/\s+/g, '.').replace(/[^a-z0-9._]/g, '').slice(0, 30)
export function sugerirUsuario(nome: string, sobrenome: string) {
  const a = limparUsuario(nome.trim().split(/\s+/)[0] ?? ''), b = limparUsuario(sobrenome.trim().split(/\s+/).pop() ?? '')
  return [a, b].filter(Boolean).join('.')
}
export const chaveUsuario = (u: string) => u.replace(/\./g, ',')
export const usuarioValido = (u: string) => /^[a-z0-9._]{3,30}$/.test(u) && !/^[._]|[._]$/.test(u)
/** Livre se ninguém usa, ou se é da própria pessoa. */
export async function usuarioLivre(u: string, uid?: string) {
  if (!usuarioValido(u)) return false
  const s = await get(ref(db, `instituicoes/${INST}/usuarios/${chaveUsuario(u)}`)).catch(() => null)
  return !s?.exists() || (uid != null && s.val() === uid)
}
/** "(82) 99999-1234" enquanto digita. */
export function mascaraWhats(t: string) {
  const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '').slice(0, 11)
  if (d.length <= 2) return d ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}
/** "+5582999991234" para guardar; vazio se o número não tem DDD + 8 ou 9 dígitos. */
export function normalizarWhats(t: string) {
  const d = t.replace(/\D/g, '').replace(/^55(?=\d{10,11}$)/, '')
  return /^\d{10,11}$/.test(d) ? '+55' + d : ''
}
export async function lerMeuWhats(uid: string) {
  const s = await get(ref(db, caminho('contatos', uid, 'whatsapp'))).catch(() => null)
  return (s?.val() as string) || ''
}
/** Meu perfil (Configurações): nome, @usuário e WhatsApp numa gravação só. */
export async function salvarPerfil(eu: Membro, p: { nome: string; usuario: string; whatsapp: string }) {
  const m: Record<string, unknown> = { [caminho('membros', eu.id, 'nome')]: p.nome.trim(), [caminho('contatos', eu.id, 'whatsapp')]: p.whatsapp || null }
  if (!semArroba(eu.tipo) && p.usuario !== (eu.usuario ?? '')) {
    if (p.usuario && !(await usuarioLivre(p.usuario, eu.id))) throw new Error(`O @${p.usuario} já é de outra pessoa. Escolha outro.`)
    if (eu.usuario) m[`instituicoes/${INST}/usuarios/${chaveUsuario(eu.usuario)}`] = null
    if (p.usuario) m[`instituicoes/${INST}/usuarios/${chaveUsuario(p.usuario)}`] = eu.id
    m[caminho('membros', eu.id, 'usuario')] = p.usuario || null
  }
  await update(ref(db), m)
}

/* Dono 07/12: escolher pessoa também pelo e-mail, sem mostrar e-mails de ninguém.
   Cada pessoa grava instituicoes/{inst}/emails/{sha256 do e-mail} = uid; quem busca calcula o mesmo código e lê só essa chave. */
export async function codigoEmail(email: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
export async function registrarMeuEmail(uid: string, email?: string | null) {
  if (!email) return
  const r = ref(db, `instituicoes/${INST}/emails/${await codigoEmail(email)}`)
  const s = await get(r).catch(() => null)
  if (s && s.val() === uid) return
  if (!s?.exists()) await set(r, uid).catch(() => undefined)
}
export async function quemTemEmail(email: string): Promise<string | null> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return null
  const s = await get(ref(db, `instituicoes/${INST}/emails/${await codigoEmail(email)}`)).catch(() => null)
  return (s?.val() as string) ?? null
}
