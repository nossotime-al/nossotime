/*
 * Entrar em 2 etapas: depois da senha, um código de 6 números.
 * Dono 13/12: "Mude as segundas etapas por sms e coloque todas por WhatsApp nos 3" e "Coloque por código autenticador tbm".
 * O SMS saiu. Duas formas, que a pessoa liga em Ajustes (uma ou as duas):
 *  - WhatsApp: o servidor (functions/codigoWhats.js) confere a senha, manda o código pelo WhatsApp e devolve a entrada.
 *    O número fica guardado como fator "celular" do Firebase, o que faz a senha sozinha não entrar.
 *  - App autenticador (Google Authenticator, Microsoft Authenticator e outros): nativo do Firebase, sem servidor.
 * As mesmas contas valem no Nosso Time, no Time ADM e no Time em Campo (mesmo Firebase).
 * Tela do código: 3 modelos aprovados (A Cartão é o padrão), escolha guardada neste aparelho.
 */
import {
  EmailAuthProvider, getMultiFactorResolver, multiFactor, PhoneMultiFactorGenerator, reauthenticateWithCredential, signInWithCustomToken,
  TotpMultiFactorGenerator, type MultiFactorError, type MultiFactorInfo, type MultiFactorResolver, type PhoneMultiFactorInfo, type TotpSecret, type User,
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

/* ---------------------------------------------------------------- as duas formas */
export type Via = 'whats' | 'app'
const ehWhats = (f: MultiFactorInfo) => f.factorId === PhoneMultiFactorGenerator.FACTOR_ID
const ehApp = (f: MultiFactorInfo) => f.factorId === TotpMultiFactorGenerator.FACTOR_ID
/** Na tela do código, o app vem primeiro (não depende de sinal nem de mensagem); o WhatsApp fica a um toque. */
export const viasDe = (fatores: readonly MultiFactorInfo[]): Via[] => [...(fatores.some(ehApp) ? ['app' as const] : []), ...(fatores.some(ehWhats) ? ['whats' as const] : [])]
/** O que a tela do código sabe fazer: mandar pelo WhatsApp e conferir, e/ou conferir o número do app. */
export type Metodos = {
  whats?: { enviar: () => Promise<string>; confirmar: (desafio: string, codigo: string) => Promise<void> }
  app?: { confirmar: (codigo: string) => Promise<void> }
}

export const pedeSegundaEtapa = (e: unknown) => (e as { code?: string })?.code === 'auth/multi-factor-auth-required'
export const resolvedorDe = (e: unknown) => getMultiFactorResolver(auth, e as MultiFactorError)
/** Número do WhatsApp que o Firebase mostra (com parte escondida), para "mandamos para ...". */
export const whatsDoLogin = (r: MultiFactorResolver) => (r.hints.find(ehWhats) as PhoneMultiFactorInfo | undefined)?.phoneNumber ?? 'seu WhatsApp'

/* ---------------------------------------------------------------- servidor do WhatsApp */
const URL_CODIGO = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/codigoWhats'
const ERROS: Record<string, string> = {
  senha: 'Volte e digite a senha de novo.',
  'sem-whats': 'Esta conta não tem WhatsApp nas 2 etapas. Use o app autenticador.',
  limite: 'Muitos pedidos de código. Espere uma hora.', muitas: 'Muitas tentativas. Espere alguns minutos.',
  whatsapp: 'O WhatsApp não aceitou o envio agora. Tente de novo em alguns minutos.',
  vencido: 'O código venceu. Toque em "Mandar de novo".', codigo: 'Código errado. Confira os 6 números do WhatsApp.',
  entrada: 'Saia, entre de novo e tente outra vez.', recente: 'Por segurança, confirme a sua senha de novo.',
  'tem-app': 'Com o app autenticador ligado, o WhatsApp não muda. Desligue o app, ligue o WhatsApp e depois ligue o app de novo.',
  numero: 'Número inválido. Escreva com DDD, ex.: 82 99999-9999.',
}
async function servidor(corpo: object, token?: string) {
  const r = await fetch(URL_CODIGO, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(corpo),
  }).catch(() => { throw new Error('Sem internet agora. Tente de novo.') })
  const j = await r.json().catch(() => ({})) as { erro?: string; segundos?: number; desafio?: string; token?: string; destino?: string }
  if (!r.ok) throw new Error(j.erro === 'espere' ? `Espere ${j.segundos ?? 60} segundos para pedir outro código.` : ERROS[j.erro ?? ''] ?? 'Não deu para falar com o servidor agora. Tente de novo.')
  return j
}

/* ---------------------------------------------------------------- entrar (e confirmar que é você) */
/** Monta as formas da tela do código a partir do pedido do Firebase. Serve para entrar e para confirmar antes de mudar algo. */
export function metodosDe(r: MultiFactorResolver, email: string, senha: string): Metodos {
  const vias = viasDe(r.hints)
  const app = r.hints.find(ehApp)
  return {
    app: vias.includes('app') && app ? { confirmar: async (c) => { await r.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(app.uid, c)) } } : undefined,
    whats: vias.includes('whats') ? {
      enviar: async () => (await servidor({ acao: 'pedir', email: email.trim(), senha })).desafio ?? '',
      confirmar: async (desafio, codigo) => {
        const { token } = await servidor({ acao: 'conferir', email: email.trim(), desafio, codigo })
        if (!token) throw new Error('Não deu para entrar agora. Tente de novo.')
        await signInWithCustomToken(auth, token)
      },
    } : undefined,
  }
}

/* ---------------------------------------------------------------- ligar / desligar (Configurações) */
const fatores = (u: User | null) => (u ? multiFactor(u).enrolledFactors : [])
export const temDuasEtapas = (u: User | null) => fatores(u).length > 0
export const temWhats = (u: User | null) => fatores(u).some(ehWhats)
export const temApp = (u: User | null) => fatores(u).some(ehApp)
export const whatsCadastrado = (u: User | null) => (fatores(u).find(ehWhats) as PhoneMultiFactorInfo | undefined)?.phoneNumber ?? ''
/** "82 99999-9999" vira "+5582999999999". */
export function normalizarCelular(t: string) {
  const d = t.replace(/\D/g, '')
  if (t.trim().startsWith('+')) return '+' + d
  return '+55' + d.replace(/^0+/, '').replace(/^55(?=\d{10,11}$)/, '')
}
/** Ligar/desligar exige login recente: confirma a senha atual antes (se a pessoa já tem 2 etapas, devolve o pedido do código). */
export async function confirmarSenhaAtual(u: User, senha: string): Promise<MultiFactorResolver | null> {
  if (!senha) throw new Error('Digite a sua senha.')
  try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email ?? '', senha)); return null }
  catch (e) { if (pedeSegundaEtapa(e)) return resolvedorDe(e); throw e }
}
const contaAtual = () => { const u = auth.currentUser; if (!u) throw new Error('Entre de novo.'); return u }
/** WhatsApp: o servidor manda o código para o número digitado; com o código certo, o número vira a segunda etapa. */
export function metodosLigarWhats(numero: string): Metodos {
  return {
    whats: {
      enviar: async () => (await servidor({ acao: 'ativar-pedir', numero }, await contaAtual().getIdToken(true))).desafio ?? '',
      confirmar: async (desafio, codigo) => {
        const u = contaAtual()
        await servidor({ acao: 'ativar-conferir', desafio, codigo }, await u.getIdToken(true))
        await u.reload()
      },
    },
  }
}
/** App autenticador: segredo novo (vale alguns minutos), mostrado em QR e em letras para a pessoa pôr no app. */
export async function segredoDoApp(u: User) { return TotpMultiFactorGenerator.generateSecret(await multiFactor(u).getSession()) }
export const linkDoApp = (s: TotpSecret, conta: string) => s.generateQrCodeUrl(conta, 'Nosso Time')
export async function ligarApp(u: User, s: TotpSecret, codigo: string) {
  await multiFactor(u).enroll(TotpMultiFactorGenerator.assertionForEnrollment(s, codigo), 'App autenticador')
}
/** Desliga uma forma (ou todas). Com as duas desligadas, a entrada volta a ser só a senha. */
export async function desligar(u: User, via: Via | 'tudo') {
  for (const f of fatores(u).filter((x) => via === 'tudo' || (via === 'app' ? ehApp(x) : ehWhats(x)))) await multiFactor(u).unenroll(f)
}
