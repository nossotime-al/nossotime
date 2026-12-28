/*
 * Minhas anotações (dono 27/12 22h20): o que a pessoa pede para o Timi guardar ("anota que..."), separado dos lembretes.
 * Lembrete tem dia para lembrar; anotação é só para guardar e ler de volta ("quais minhas últimas anotações?").
 * Só a própria pessoa lê e grava, também no banco: nem o dono nem o Entrar como abrem (scripts/regras.mjs, nó anotacoes).
 * Dono 27/12 22h51: na tela grande (computador e tablet) abre com a senha, para guardar a privacidade, e bloqueia de novo
 * depois de 2 minutos sem uso, como o Banco e o painel. No celular abre direto: "o celular tem que ser pra isso mesmo, coisas rápidas e úteis".
 * Caminho: instituicoes/{inst}/orgaos/{org}/anotacoes/{uid}/{id}. A senha da tela grande fica em ./anotacoesSenha.ts.
 */
import { onValue, push, remove, set, update, type Unsubscribe } from 'firebase/database'
import { limpo, no } from './firebase'

export type Anotacao = { id: string; texto: string; em: number; /** como chegou: ditada ao Timi ou escrita na tela */ origem: 'timi' | 'escrita'; fixada?: boolean; editada_em?: number }
/** O banco recusa acima disso (scripts/regras.mjs). */
export const MAX_ANOTACAO = 2000

export function escutarAnotacoes(uid: string, f: (l: Anotacao[]) => void): Unsubscribe {
  return onValue(no('anotacoes', uid), (s) => f(Object.entries((s.val() ?? {}) as Record<string, Omit<Anotacao, 'id'>>).map(([id, a]) => ({ ...a, id }))), () => f([]))
}
const limpar = (t: string) => t.replace(/\s+\n/g, '\n').trim().slice(0, MAX_ANOTACAO)
export async function criarAnotacao(uid: string, texto: string, origem: Anotacao['origem']) {
  const t = limpar(texto)
  if (!t) throw new Error('Escreva o que guardar.')
  const id = push(no('anotacoes', uid)).key!
  await set(no('anotacoes', uid, id), limpo({ texto: t, em: Date.now(), origem }))
  return id
}
export const mudarAnotacao = (uid: string, id: string, texto: string) => { const t = limpar(texto); if (!t) throw new Error('A anotação ficou vazia.'); return update(no('anotacoes', uid, id), { texto: t, editada_em: Date.now() }) }
/** Fixar ou tirar do topo: um campo só, sem apagar nada da anotação. */
export const fixarAnotacao = (uid: string, id: string, fixada: boolean) => update(no('anotacoes', uid, id), { fixada: fixada || null })
export const apagarAnotacao = (uid: string, id: string) => remove(no('anotacoes', uid, id))

/** A mais nova primeiro. */
export const maisNovas = (l: Anotacao[]) => [...l].sort((a, b) => b.em - a.em)

const FUSO = 'America/Maceio'
const diaDe = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: FUSO })
export const horaDe = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
/** "Hoje", "Ontem", "Segunda, 23/12" ou "23/12/2025" (outro ano): o rótulo do dia na linha do tempo. */
export function nomeDoDia(t: number, agora = Date.now()) {
  const d = diaDe(t)
  if (d === diaDe(agora)) return 'Hoje'
  if (d === diaDe(agora - 864e5)) return 'Ontem'
  const ano = d.slice(0, 4) !== diaDe(agora).slice(0, 4)
  if (ano) return new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', year: 'numeric' })
  const s = new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: '2-digit', month: '2-digit' }).replace('-feira', '')
  return s.charAt(0).toUpperCase() + s.slice(1)
}
/** A linha do tempo: um grupo por dia, a mais nova em cima. */
export function porDia(l: Anotacao[], agora = Date.now()): { dia: string; lista: Anotacao[] }[] {
  const g: { dia: string; lista: Anotacao[] }[] = []
  for (const a of maisNovas(l)) { const d = nomeDoDia(a.em, agora); const u = g[g.length - 1]; if (u && u.dia === d) u.lista.push(a); else g.push({ dia: d, lista: [a] }) }
  return g
}
