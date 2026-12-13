import { initializeApp } from 'firebase/app'
import { browserPopupRedirectResolver, browserSessionPersistence, connectAuthEmulator, getAuth, initializeAuth } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase, ref, type DatabaseReference } from 'firebase/database'
import { connectStorageEmulator, getStorage } from 'firebase/storage'
import cfg from '../firebase.config.json'
import { ABA_ESPELHO } from './espelhoAba'

/*
 * Firebase compartilhado com o Time em Campo (projeto timeoperacao-eb6d2).
 * O Nosso Time grava só dentro de instituicoes/{instituição}/orgaos/{órgão}/…
 * A configuração web é pública; quem protege os dados são as regras em firebase/.
 */
const { _leia: _, ...config } = cfg
export const app = initializeApp(config)
// Entrada do dono como outra pessoa (13/12): nessa aba o login fica só nela, sem mexer no login guardado no aparelho.
export const auth = ABA_ESPELHO ? initializeAuth(app, { persistence: browserSessionPersistence, popupRedirectResolver: browserPopupRedirectResolver }) : getAuth(app)
// Item 28: e-mails de recuperação e de verificação do Firebase saem em português.
auth.languageCode = 'pt-BR'
export const db = getDatabase(app)
export const storage = getStorage(app)

// Testes no computador: http://localhost:5173/?emu usa os emuladores locais do Firebase (nunca no site publicado).
if (['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).has('emu')) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectDatabaseEmulator(db, '127.0.0.1', 9000)
  connectStorageEmulator(storage, '127.0.0.1', 9199)
}

/** Dono de tudo (Manual v17.2). */
export const DONO = 'bene.jr84@gmail.com'
/*
 * Instituição (a logo é por prefeitura) e órgão em uso. Vêm do link (?inst=&org=), do último uso neste aparelho
 * ou do padrão (SEMED Maceió). Depois do login, o app confere em nossotime_orgaos/{uid} onde a pessoa é membro.
 */
const ID = /^[a-z0-9-]{2,60}$/
function orgaoInicial(): [string, string] {
  const q = new URLSearchParams(location.search)
  const [qi, qo] = [q.get('inst') ?? '', q.get('org') ?? '']
  if (ID.test(qi) && ID.test(qo)) { try { localStorage.setItem('nt_orgao', `${qi}/${qo}`) } catch { /* */ } return [qi, qo] }
  try { const [i, o] = (localStorage.getItem('nt_orgao') ?? '').split('/'); if (ID.test(i) && ID.test(o)) return [i, o] } catch { /* */ }
  return ['prefeitura-maceio', 'semed-maceio']
}
export let [INST, ORG] = orgaoInicial()
{ const v = lerVisitaInicial(); if (v && v.inst === INST) ORG = v.org }
function lerVisitaInicial() { try { const [inst, org, volta] = (sessionStorage.getItem('nt_visita') ?? '').split('/'); return ID.test(inst) && ID.test(org) && ID.test(volta) ? { inst, org } : null } catch { return null } }
export function usarOrgao(inst: string, org: string) {
  INST = inst; ORG = org
  try { localStorage.setItem('nt_orgao', `${inst}/${org}`); sessionStorage.removeItem('nt_visita') } catch { /* */ }
}
/*
 * B2-16 (dono, 06/12): Prefeito/Governador, Vice e o Gabinete deles entram numa secretaria e veem o painel e os
 * comandos dela como o Secretário vê. A visita vale só nesta aba (sessionStorage) e não muda o órgão salvo no aparelho.
 */
export function lerVisita(): { inst: string; org: string; volta: string } | null {
  try { const [inst, org, volta] = (sessionStorage.getItem('nt_visita') ?? '').split('/'); return ID.test(inst) && ID.test(org) && ID.test(volta) ? { inst, org, volta } : null } catch { return null }
}
export function entrarNaSecretaria(org: string) {
  const volta = lerVisita()?.volta ?? ORG
  try { sessionStorage.setItem('nt_visita', `${INST}/${org}/${volta}`) } catch { /* */ }
  ORG = org
}
export function sairDaVisita() {
  const v = lerVisita()
  if (v) usarOrgao(v.inst, v.volta)
}

export const caminho = (...p: (string | number)[]) => ['instituicoes', INST, 'orgaos', ORG, ...p].join('/')
export const no = (...p: (string | number)[]): DatabaseReference => ref(db, caminho(...p))
export const noInst = (...p: (string | number)[]): DatabaseReference => ref(db, ['instituicoes', INST, ...p].join('/'))

/** Tira campos undefined (o Realtime Database não aceita). */
export const limpo = <T,>(x: T): T => JSON.parse(JSON.stringify(x)) as T

export function traduzirErro(e: unknown): string {
  const c = (e as { code?: string })?.code ?? ''
  const m = (e as { message?: string })?.message ?? String(e)
  const mapa: Record<string, string> = {
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/wrong-password': 'E-mail ou senha incorretos.',
    'auth/user-not-found': 'E-mail ou senha incorretos.',
    'auth/invalid-email': 'E-mail inválido.',
    'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos e tente de novo.',
    'auth/invalid-verification-code': 'Código errado. Confira os 6 números e tente de novo.',
    'auth/code-expired': 'O código venceu. Toque em "Mandar de novo".',
    'auth/invalid-phone-number': 'Celular inválido. Escreva com DDD, ex.: 82 99999-9999.',
    'auth/requires-recent-login': 'Por segurança, saia e entre de novo antes de mudar as 2 etapas.',
    'auth/operation-not-allowed': 'As 2 etapas ainda estão sendo ligadas no sistema. Tente mais tarde.',
    'auth/email-already-in-use': 'Este e-mail já tem conta.',
    'auth/weak-password': 'Senha fraca: use 8 ou mais caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.',
    'auth/password-does-not-meet-requirements': 'A senha precisa ter 8 ou mais caracteres, com 1 letra maiúscula, 1 número e 1 caractere especial.',
    'auth/network-request-failed': 'Sem internet agora. Tente de novo.',
    PERMISSION_DENIED: 'Sem permissão para isso.',
    'permission-denied': 'Sem permissão para isso.',
    'storage/unauthorized': 'Sem permissão para enviar o arquivo.',
  }
  return mapa[c] ?? (/permission.denied/i.test(m) ? 'Sem permissão para isso.' : m)
}

/** Senha: 8+ caracteres, 1 maiúscula, 1 número e 1 caractere especial. */
export function problemaDaSenha(s: string): string {
  if (s.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.'
  if (!/[A-ZÀ-Ý]/.test(s)) return 'A senha precisa ter pelo menos 1 letra maiúscula.'
  if (!/\d/.test(s)) return 'A senha precisa ter pelo menos 1 número.'
  if (!/[^A-Za-zÀ-ÿ0-9]/.test(s)) return 'A senha precisa ter pelo menos 1 caractere especial (ex.: ! @ # $ %).'
  return ''
}

/** SHA-256 em hexadecimal (o link do convite leva o token; o banco guarda só o resumo). */
export async function resumo(t: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
