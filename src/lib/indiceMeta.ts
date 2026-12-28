/*
 * O índice da meta dentro de cada projeto (dono 28/12): a linha do tempo do número até o chefe concluir a meta. Quem grava é o servidor
 * (functions/indice-meta.js), em itens/{id}/indice; aqui ficam só as contas da tela. Sem firebase.
 */
import type { MetaDoPlano } from './metaCentral'
import { responsaveisDe, type Item } from './modelo'

export type PontoIndice = { v: number; em: number; nome?: string; por?: string; /** a etapa em que a equipe estava */ etapa?: string; etapa_nome?: string }
export type IndiceDoProjeto = {
  pid: string; org: string; de: 'publico' | 'app' | 'mao'; nome: string; u: MetaDoPlano['u']; casas: number; sentido: 'subir' | 'descer'
  base: number; meta: number; desde: number; atual: number; atual_em?: number
  /** só na meta que o Nosso Time não mede: quem os responsáveis escolheram para alimentar, e em qual projeto */ quem?: { id: string; nome: string; item: string }
  pontos?: Record<string, PontoIndice>
}
/** O que a linha do tempo desenha; serve para o projeto e para a meta na Central. */
export type Serie = Pick<IndiceDoProjeto, 'nome' | 'u' | 'casas' | 'sentido' | 'base' | 'meta' | 'desde'> & { atual: number; pontos: PontoIndice[] }

const emOrdem = <T extends { em: number }>(l: T[]) => [...l].sort((a, b) => a.em - b.em)
export const serieDoProjeto = (x: IndiceDoProjeto): Serie => ({ ...x, pontos: emOrdem(Object.values(x.pontos ?? {}).filter(Boolean)) })
/** Na Central: `hoje` é o número lido agora; entra na ponta se ainda não foi anotado. */
export function serieDaMeta(m: MetaDoPlano, hoje?: number | null, agora = Date.now()): Serie {
  const pontos = emOrdem(Object.values(m.leituras ?? {}).filter(Boolean).map((l): PontoIndice => ({ v: l.v, em: l.em, nome: l.por }))), ult = pontos[pontos.length - 1]?.v ?? m.base, atual = m.de === 'mao' ? m.atual ?? ult : hoje ?? m.atual ?? ult
  return { nome: m.nome, u: m.u, casas: m.casas, sentido: m.sentido, base: m.base, meta: m.meta, desde: m.desde, atual, pontos: atual !== ult ? [...pontos, { v: atual, em: agora }] : pontos }
}
export const chegouNaMeta = (s: Pick<Serie, 'base' | 'meta' | 'sentido'>, v: number) => (s.meta < s.base || (s.meta === s.base && s.sentido === 'descer') ? v <= s.meta : v >= s.meta)

/** Quem alimenta ainda vale? Quando a pessoa deixa o projeto onde foi escolhida, a equipe escolhe de novo. */
export const quemAlimenta = (i: Pick<Item, 'id' | 'indice' | 'responsaveis' | 'responsavel' | 'responsavel_nome'>) => {
  const q = i.indice?.quem
  return q && (q.item !== i.id || responsaveisDe(i)[q.id] !== undefined) ? q : null
}
/** Dono 28/12: sem essa pessoa, a primeira etapa não começa. */
export const faltaQuemAlimenta = (i: Pick<Item, 'id' | 'plano' | 'indice' | 'responsaveis' | 'responsavel' | 'responsavel_nome'>) => i.indice?.de === 'mao' && i.indice.pid === i.plano?.pid && !quemAlimenta(i)

/** Pontos do desenho, de 0 a 100 nos dois lados (y cresce para baixo). A linha começa no valor da criação e vai até hoje. */
export function desenhoDaLinha(s: Serie, agora = Date.now()) {
  const l: PontoIndice[] = [{ v: s.base, em: s.desde }, ...s.pontos.filter((p) => p.em >= s.desde)], vs = [...l.map((p) => p.v), s.meta], a = Math.min(...vs), b = Math.max(...vs), folga = (b - a || Math.abs(b) || 1) * 0.12, fim = Math.max(agora, l[l.length - 1].em), y = (v: number) => 100 - ((v - a + folga) / (b - a + 2 * folga)) * 100, x = (t: number) => ((t - s.desde) / Math.max(1, fim - s.desde)) * 100
  return { l: l.map((p) => ({ ...p, x: x(p.em), y: y(p.v) })), meta: y(s.meta) }
}
/** "3.900" ou "13,5" → número; vazio ou texto → null. */
export function lerValor(t: string): number | null {
  const s = t.trim().replace(/\s|R\$|%/g, '')
  if (!/^-?\d[\d.,]*$/.test(s)) return null
  const v = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : /^-?\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s)
  return Number.isFinite(v) ? v : null
}
