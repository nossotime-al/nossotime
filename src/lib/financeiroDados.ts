/* Gravações do dinheiro do projeto (dono 28/12). As contas ficam em src/lib/financeiro.ts. */
import { push } from 'firebase/database'
import { avisarNoItem, noDe, registrar } from './dados'
import { emReais, financeiroDe, type Gasto } from './financeiro'
import { no } from './firebase'
import { responsaveisDe, type Item, type Membro } from './modelo'

/** O chefe escolhe, entre os responsáveis, quem lança os gastos. */
export async function escolherFinanceiro(item: Item, eu: Membro, id: string) {
  const nome = responsaveisDe(item)[id]
  if (nome === undefined) throw new Error('Quem lança os gastos precisa ser um dos responsáveis.')
  if (financeiroDe(item)?.id === id) return
  await registrar(item, eu, { tipo: 'comentario', texto: `Quem lança os gastos do projeto: ${nome}.` }, { 'plano/financeiro': { id, nome }, ...(item.responsaveis ? {} : { responsaveis: responsaveisDe(item) }) })
  if (id !== eu.id) avisarNoItem(item, id, item.titulo, `Você lança os gastos deste projeto. Escolha de ${eu.nome}. Abra o projeto e ponha cada gasto em Dinheiro do projeto.`)
}
export async function lancarGasto(item: Item, eu: Membro, g: { v: number; t: string; em: number }) {
  if (financeiroDe(item)?.id !== eu.id) throw new Error('Só o responsável financeiro lança os gastos deste projeto.')
  const t = g.t.trim().slice(0, 200)
  if (!(g.v > 0)) throw new Error('Escreva quanto custou.')
  if (t.length < 3) throw new Error('Escreva em que foi gasto.')
  const novo: Gasto = { v: g.v, t, em: g.em, posto_em: Date.now(), uid: eu.id, nome: eu.nome.slice(0, 120) }
  await registrar(item, eu, { tipo: 'comentario', texto: `Gasto lançado: ${emReais(g.v)}, ${t}.` }, { [`gastos/${push(no('x')).key!}`]: novo })
}
/** Lançou errado: sai da conta e fica anotado no histórico. */
export const tirarGasto = (item: Item, eu: Membro, g: Gasto & { id: string }) =>
  registrar(item, eu, { tipo: 'comentario', texto: `Gasto tirado da conta: ${emReais(g.v)}, ${g.t}.` }, { [`gastos/${g.id}/tirado`]: { em: Date.now(), uid: eu.id } })
