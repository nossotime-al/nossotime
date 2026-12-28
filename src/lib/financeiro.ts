/*
 * O dinheiro de cada projeto da Central (dono 28/12: "quem vai alimentar o gasto do projeto é os responsáveis; obrigatoriamente terá entre
 * os responsáveis uma pessoa que vai alimentar quanto se custa cada meta"). Quem cria a meta escolhe essa pessoa junto com os responsáveis.
 * Contas puras, sem banco e sem tela. Quem grava é src/lib/financeiroDados.ts; as regras do banco conferem de novo (scripts/regras.mjs).
 * Guardado em itens/{id}/plano/financeiro = { id, nome } e itens/{id}/gastos/{g}.
 */
import { responsaveisDe, type Item } from './modelo'

export type Financeiro = { id: string; nome: string }
export type Gasto = { /** reais */ v: number; t: string; /** o dia do gasto */ em: number; posto_em?: number; uid: string; nome: string; /** saiu da conta, mas fica anotado */ tirado?: { em: number; uid: string } }
type Pessoa = { id: string; nome: string }

/** Quem lança o gasto do projeto. Só vale enquanto é um dos responsáveis. */
export function financeiroDe(i: Pick<Item, 'plano' | 'responsavel' | 'responsavel_nome' | 'responsaveis'>): Financeiro | null {
  const f = i.plano?.financeiro
  return f && responsaveisDe(i)[f.id] !== undefined ? f : null
}
/** Um responsável só: é ele. Com mais de um, só quem foi escolhido (null = falta escolher). */
export const financeiroEntre = <T extends Pessoa>(ms: T[], escolhido?: string): T | null => ms.find((m) => m.id === escolhido) ?? (ms.length === 1 ? ms[0] : null)

export const gastosDe = (i: Pick<Item, 'gastos'>): (Gasto & { id: string })[] => Object.entries(i.gastos ?? {}).filter(([, g]) => g && g.v > 0 && !g.tirado).map(([id, g]) => ({ ...g, id })).sort((a, b) => b.em - a.em || (b.posto_em ?? 0) - (a.posto_em ?? 0))
export const gastoTotal = (i: Pick<Item, 'gastos'>) => Math.round(gastosDe(i).reduce((s, g) => s + g.v, 0) * 100) / 100

/** Gasto e previsto de um conjunto de projetos (a meta). */
export function custoDe(ps: { i: Pick<Item, 'gastos'>; orc?: number }[]) {
  const gasto = ps.reduce((s, x) => s + gastoTotal(x.i), 0), previsto = ps.reduce((s, x) => s + (x.orc ?? 0), 0)
  return { gasto, previsto, pct: previsto ? Math.round((gasto / previsto) * 100) : null, passou: previsto > 0 && gasto > previsto }
}
/** "12.500,50", "R$ 12.500", "1500.75" → número; vazio ou texto que não é valor → null. */
export function lerReais(t: string): number | null {
  const s = t.trim().replace(/\s|R\$/gi, '')
  if (!/^\d[\d.,]*$/.test(s)) return null
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s)
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null
}
/** O valor inteiro, como na nota: "R$ 12.500,50" ou "R$ 12.500". */
export const emReais = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', Number.isInteger(v) ? undefined : { minimumFractionDigits: 2, maximumFractionDigits: 2 })
