/*
 * Contas da Sala de Comando (dono 23/12: "colocar na sala de comando tudo que se tem hoje com as novas configurações").
 * A Sala não inventa número: o índice e os objetivos são os da Central, o que a pessoa acompanha é o da aba Acompanho, os
 * dados são os de "Precisa de você hoje" e as cobranças são as de Minhas cobranças. Contas puras; travas em scripts/travas.mjs.
 */
import type { Reuniao } from './modelo'

export type EstadoSala = 'pes' | 'reg' | 'bom'
const HORA = 3600e3

/** Reunião aberta há mais de 12 horas não está "acontecendo agora": alguém esqueceu de encerrar. */
export const ESQUECIDA_MS = 12 * HORA
export function separarReunioes<R extends Pick<Reuniao, 'status' | 'quando'>>(rs: R[], agora: number): { agora: R[]; esquecidas: R[] } {
  const ativas = rs.filter((r) => r.status === 'ativa').sort((a, b) => a.quando - b.quando)
  return { agora: ativas.filter((r) => agora - r.quando <= ESQUECIDA_MS), esquecidas: ativas.filter((r) => agora - r.quando > ESQUECIDA_MS) }
}

/**
 * "Precisa de você": junta as filas (projetos, comandos, dados, cobranças...) numa lista só, uma de cada vez, para um assunto
 * com muita coisa não esconder os outros. Dentro de cada volta, o que está pior vem primeiro.
 */
const PESO: Record<EstadoSala, number> = { pes: 0, reg: 1, bom: 2 }
export function intercalar<T extends { e: EstadoSala }>(filas: T[][], max = 12): T[] {
  const out: T[] = []
  for (let k = 0; out.length < max && filas.some((f) => f.length > k); k++) {
    out.push(...filas.map((f) => f[k]).filter((x): x is T => Boolean(x)).sort((a, b) => PESO[a.e] - PESO[b.e]))
  }
  return out.slice(0, max)
}
