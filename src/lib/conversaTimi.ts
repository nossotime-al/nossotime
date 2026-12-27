/*
 * A conversa com o Timi é uma só (dono 27/12, 1h06): "não quero a opção de nova conversa, é uma conversa só, pra se ver o histórico...
 * você não pode perder ela, e pode responder quando puder". Cada fala fica guardada na conta da pessoa e só ela lê (regra timi_conversa/{uid}).
 * O aviso que o Timi contou entra com o id do próprio aviso: em dois aparelhos, é o mesmo registro e não repete.
 */
import { get, limitToLast, orderByChild, query, update } from 'firebase/database'
import { emEspelho } from './espelho'
import { limpo, no } from './firebase'
import { falaInteira, type Fala } from './timi'

export const POR_VEZ = 80
type Guardavel = Fala & { id: string; em: number }
const vale = (f: Fala): f is Guardavel => Boolean(f.id && f.em && !f.montou && !f.treino && !f.reservado)
const cabe = (f: Guardavel) => { const { id: _id, montou: _m, ...x } = f; return limpo({ ...x, texto: x.texto.slice(0, 4000) }) }
/** Junta o que está na tela com o que veio do banco, sem repetir, na ordem em que aconteceu. */
export const juntarFalas = (antigas: Fala[], daTela: Fala[]): Fala[] => { const v = new Map(antigas.map((f) => [f.id, f])); for (const f of daTela) v.set(f.id, f); return [...v.values()].sort((a, b) => (a.em ?? 0) - (b.em ?? 0)) }

/** As últimas falas. O dono olhando como outra pessoa não vê a conversa dela. */
export async function buscarFalas(uid: string, quantas: number): Promise<Fala[]> {
  if (emEspelho()) return []
  const s = await get(query(no('timi_conversa', uid), orderByChild('em'), limitToLast(quantas)))
  return Object.entries((s.val() ?? {}) as Record<string, Omit<Guardavel, 'id'>>).sort(([, a], [, b]) => a.em - b.em).map(([id, f]) => falaInteira({ ...f, id }))
}
/** O que já está no banco, por id. */
export type Gravadas = Map<string, string>
/** Grava só o que mudou desde a última vez. Aqui nada se apaga (apagar é só pelo botão, em apagarFalas): a tela chama quando o pedido terminou, e a fala que deu erro nem chega a ser gravada. */
export async function gravarFalas(uid: string, ja: Gravadas, falas: Fala[]) {
  if (emEspelho()) return
  const m: Record<string, unknown> = {}
  for (const f of falas.filter(vale)) { const t = JSON.stringify(cabe(f)); if (ja.get(f.id) !== t) { ja.set(f.id, t); m[f.id] = JSON.parse(t) } }
  // sem internet ou sem permissão: fica marcada para tentar de novo na próxima fala
  if (Object.keys(m).length) await update(no('timi_conversa', uid), m).catch(() => { for (const id of Object.keys(m)) ja.set(id, '') })
}
/** A pessoa apaga o que escreveu (dono 27/12 12h02): sai a fala dela e a resposta que veio logo depois. O que já foi enviado ("feito") e os avisos continuam. */
export function falasDaPergunta(falas: Fala[], id: string): string[] {
  const k = falas.findIndex((f) => f.id === id && f.de === 'eu'); if (k < 0) return []
  const l = [id]; for (const f of falas.slice(k + 1)) { if (f.de === 'eu' || f.aviso) break; if (f.id && !f.feito) l.push(f.id) }
  return l
}
/** Só pelo botão Apagar, e só estas. Se o banco recusar, a tela não tira nada. */
export async function apagarFalas(uid: string, ja: Gravadas, ids: string[]) {
  if (emEspelho()) throw new Error('Nesta entrada só dá para ver.')
  const m: Record<string, null> = {}; for (const id of ids) m[id] = null
  await update(no('timi_conversa', uid), m); for (const id of ids) ja.delete(id)
}
export const lembrarGravadas = (ja: Gravadas, falas: Fala[]) => { for (const f of falas) if (vale(f)) ja.set(f.id, JSON.stringify(cabe(f))) }
