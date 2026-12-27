/*
 * Pauta da reunião da meta (dono 23/12 21h57 e 23h44). Dono 27/12: as reuniões ficam numa página só, a de Reuniões (modelo Palco);
 * a aba Reunião da Central saiu. Aqui fica só a pauta pronta, que a página da reunião e a Palco usam: do mais grave ao menos,
 * e quem chamou muda, tira, põe e reordena. A decisão vira comando pela ata (src/telas/Ata.tsx).
 */
import type { AssuntoPauta, Reuniao } from '../lib/modelo'
import { riscosDe, type ProjetoG } from '../lib/gestao'
import { montarPauta } from '../lib/arvore'

/** Um assunto da pauta: um projeto da Central ou uma frase escrita por quem chamou a reunião. */
export type Assunto = { x?: ProjetoG; t: string; a: AssuntoPauta }
const doProjeto = (x: ProjetoG): Assunto => ({ x, t: x.i.titulo, a: { item: x.i.id, t: x.i.titulo.slice(0, 200) } })
/** A pauta que o chefe arrumou; enquanto ele não mexe, a que o Nosso Time monta, do mais grave ao menos, só com os projetos da meta. */
export function pautaDe(r: Reuniao | undefined, projs: ProjetoG[], desde: number): Assunto[] {
  if (r?.assuntos) return Object.values(r.assuntos).flatMap((a): Assunto[] => { const x = a.item ? projs.find((y) => y.i.id === a.item) : undefined; return x ? [{ x, t: a.t || x.i.titulo, a }] : a.t ? [{ t: a.t, a }] : [] })
  const ps = r?.meta ? projs.filter((x) => x.plano.id === r.meta) : projs
  return montarPauta(ps, riscosDe(ps), desde).map(doProjeto)
}
