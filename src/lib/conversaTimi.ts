/*
 * A conversa com o Timi é uma só (dono 27/12, 1h06): "não quero a opção de nova conversa, é uma conversa só, pra se ver o histórico...
 * você não pode perder ela, e pode responder quando puder". Cada fala fica guardada na conta da pessoa e só ela lê (regra timi_conversa/{uid}).
 * O aviso que o Timi contou entra com o id do próprio aviso: em dois aparelhos, é o mesmo registro e não repete.
 */
import { get, limitToLast, orderByChild, query, update } from 'firebase/database'
import { emEspelho } from './espelho'
import { limpo, no } from './firebase'
import type { Fala } from './timi'

export const POR_VEZ = 80
type Guardavel = Fala & { id: string; em: number }
const vale = (f: Fala): f is Guardavel => Boolean(f.id && f.em && !f.montou && !f.treino)
const cabe = (f: Guardavel) => { const { id: _id, montou: _m, ...x } = f; return limpo({ ...x, texto: x.texto.slice(0, 4000) }) }
/** Junta o que está na tela com o que veio do banco, sem repetir, na ordem em que aconteceu. */
export const juntarFalas = (antigas: Fala[], daTela: Fala[]): Fala[] => { const v = new Map(antigas.map((f) => [f.id, f])); for (const f of daTela) v.set(f.id, f); return [...v.values()].sort((a, b) => (a.em ?? 0) - (b.em ?? 0)) }

/** As últimas falas. O dono olhando como outra pessoa não vê a conversa dela. */
export async function buscarFalas(uid: string, quantas: number): Promise<Fala[]> {
  if (emEspelho()) return []
  const s = await get(query(no('timi_conversa', uid), orderByChild('em'), limitToLast(quantas)))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Guardavel, 'id'>>).map(([id, f]) => ({ ...f, id })).sort((a, b) => a.em - b.em)
}
/** Grava só o que mudou desde a última vez: fala nova, texto da voz que chegou, ou fala que não foi (saiu da tela por erro). */
export type Gravadas = { ja: Map<string, string>; /** escritas agora, nesta tela: só estas podem sair do banco; o histórico nunca */ minhas: Set<string> }
export async function gravarFalas(uid: string, { ja, minhas }: Gravadas, falas: Fala[]) {
  if (emEspelho()) return
  const m: Record<string, unknown> = {}, agora = falas.filter(vale), ids = new Set(falas.map((f) => f.id))
  for (const f of agora) { const t = JSON.stringify(cabe(f)); if (ja.get(f.id) !== t) { ja.set(f.id, t); minhas.add(f.id); m[f.id] = JSON.parse(t) } }
  for (const id of minhas) if (!ids.has(id)) { ja.delete(id); minhas.delete(id); m[id] = null }
  if (Object.keys(m).length) await update(no('timi_conversa', uid), m).catch(() => { for (const id of Object.keys(m)) ja.delete(id) })
}
export const lembrarGravadas = ({ ja }: Gravadas, falas: Fala[]) => { for (const f of falas) if (vale(f)) ja.set(f.id, JSON.stringify(cabe(f))) }
