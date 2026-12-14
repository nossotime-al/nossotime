/* Contas dos Modelos de Comando (sugestão 4, 14/12), sem banco: o prazo do modelo vira data e o preenchido vira modelo. */
import type { ModeloComando } from './modelosComando'
import type { Formato, Nivel } from './modelo'
import type { Freq } from './repeticao'

const DIA = 864e5
const H3 = 3 * 3600e3
/** dia (00:00 de Brasília, em ms UTC) de um instante */
const diaDe = (t: number) => Math.floor((t - H3) / DIA) * DIA + H3
const dois = (n: number) => String(n).padStart(2, '0')

/** Prazo para o campo datetime-local (horário de Brasília) quando o modelo é usado em `agora`. */
export function prazoDoModelo(m: Pick<ModeloComando, 'dias' | 'hora'>, agora: number): string {
  const d = new Date(diaDe(agora) - H3 + Math.max(0, m.dias) * DIA)
  const hora = /^\d\d:\d\d$/.test(m.hora) ? m.hora : '17:00'
  return `${d.getUTCFullYear()}-${dois(d.getUTCMonth() + 1)}-${dois(d.getUTCDate())}T${hora}`
}

export type Preenchido = { titulo: string; descricao: string; nivel: Nivel; formato: Formato; destinos: string[]; prazo: string; repetir?: Freq; local?: string }
/** O que está preenchido no Novo Comando vira modelo: o prazo vira "daqui a N dias, às HH:MM". */
export function modeloDe(f: Preenchido, nome: string, agora: number): Omit<ModeloComando, 'id'> {
  const alvo = Date.parse(f.prazo.slice(0, 10) + 'T00:00:00-03:00')
  const dias = Number.isFinite(alvo) ? Math.max(0, Math.round((alvo - diaDe(agora)) / DIA)) : 2
  return JSON.parse(JSON.stringify({
    nome: nome.trim().slice(0, 40), titulo: f.titulo.trim().slice(0, 140), descricao: f.descricao.trim() || undefined,
    nivel: f.nivel, formato: f.formato, destinos: [...new Set(f.destinos)], dias: Math.min(dias, 365), hora: f.prazo.slice(11, 16) || '17:00',
    repetir: f.repetir, local: f.local?.trim() || undefined, criado_em: agora,
  })) as Omit<ModeloComando, 'id'>
}

/** Os mais usados por último primeiro; os nunca usados pela data em que foram guardados. */
export const ordenar = (l: ModeloComando[]) => [...l].sort((a, b) => (b.usado_em ?? b.criado_em) - (a.usado_em ?? a.criado_em))

