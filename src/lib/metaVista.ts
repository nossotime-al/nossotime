/*
 * Metas no Acompanho (dono 24/12 10h30: "as metas entram sozinhas e o que eu vigio fica embaixo"). Aqui fica o que a pessoa viu por último
 * de cada meta, para dizer o que melhorou, o que piorou e o que vai atrasar desde então. A foto fica na conta dela e só muda no Ciente.
 */
import type { Estado } from './central'
import type { LeituraMeta } from './metaCentral'
import { mudarPainel } from './meuPainel'

export type MetaVista = { hoje: string; e: Estado; rumo: number | null; em: number }
export type VistasMetas = Record<string, MetaVista>
const PESO: Record<Estado, number> = { pes: 0, reg: 1, bom: 2 }
const semDado = (m: LeituraMeta) => m.hoje === 'sem dado'

/** Só conta mudança do número ou da situação: a data prevista anda um pouco todo dia e não é novidade. */
export const mudouMeta = (m: LeituraMeta, v?: MetaVista) => Boolean(v && !semDado(m) && (v.hoje !== m.hoje || v.e !== m.e))
/** 1 melhorou, -1 piorou, 0 só mudou. Vale o caminho até a meta: baixar a fila é melhorar. */
export function sentidoMeta(m: LeituraMeta, v: MetaVista): 1 | 0 | -1 {
  const d = v.hoje !== m.hoje && m.rumo != null && v.rumo != null ? m.rumo - v.rumo : PESO[m.e] - PESO[v.e]
  return d > 0 ? 1 : d < 0 ? -1 : 0
}
const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
export function fraseMudou(m: LeituraMeta, v: MetaVista): string {
  const s = sentidoMeta(m, v)
  if (v.hoje !== m.hoje) return `${s > 0 ? 'Melhorou' : s < 0 ? 'Piorou' : 'Mudou'}. Era ${v.hoje} em ${dia(v.em)}`
  return s > 0 ? `O ritmo melhorou desde ${dia(v.em)}` : `O ritmo piorou desde ${dia(v.em)}`
}
export function situacaoMeta(m: LeituraMeta): string {
  if (m.alcancada) return m.de === 'obra' ? 'Pronta' : 'Alcançada'
  if (m.chega == null || !/depois$/.test(m.quando)) return m.quando.charAt(0).toUpperCase() + m.quando.slice(1)
  return `Vai atrasar: chega ${m.quando}`
}
/** O que mudou primeiro, com o que piorou à frente; depois, da pior para a melhor. */
export function ordenarNoAcompanho<T extends { m: LeituraMeta }>(l: T[], vistas: VistasMetas = {}): T[] {
  const p = ({ m }: T) => { const v = vistas[m.id]; return mudouMeta(m, v) ? sentidoMeta(m, v!) - 10 : PESO[m.e] }
  return [...l].sort((a, b) => p(a) - p(b))
}
const foto = (m: LeituraMeta): MetaVista => ({ hoje: m.hoje, e: m.e, rumo: m.rumo, em: Date.now() })
/** Ciente: a foto passa a ser a de agora. */
export const cienteDaMeta = (m: LeituraMeta) => mudarPainel((c) => ({ ...c, metasVistas: { ...c.metasVistas, [m.id]: foto(m) } }))
/** Meta que a pessoa nunca viu aqui: guarda a primeira foto, sem avisar mudança. */
export function guardarPrimeiraFoto(l: LeituraMeta[], vistas: VistasMetas | undefined) {
  const novas = l.filter((m) => !vistas?.[m.id] && !semDado(m))
  if (novas.length) mudarPainel((c) => ({ ...c, metasVistas: { ...Object.fromEntries(novas.map((m) => [m.id, foto(m)])), ...c.metasVistas } }))
}
