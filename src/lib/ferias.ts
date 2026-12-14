/**
 * Sugestão 7 (dono, 14/12): substituto nas férias. Quem vai sair marca os dias e escolhe quem fica no seu lugar;
 * enquanto durar, todo comando ou tarefa que chegar para a pessoa chega também ao substituto (o servidor faz isso,
 * functions/ferias.js). Contas puras (sem firebase), no fuso de Maceió.
 */
export type Ferias = { de: number; ate: number; substituto: string; substituto_nome: string; por: string; em: number }

export const MAX_DIAS_FERIAS = 90
const DIA = 864e5
/** Maceió não tem horário de verão: UTC−3 o ano todo. */
const FUSO_MS = -3 * 3600e3
const diaLocal = (t: number) => Math.floor((t + FUSO_MS) / DIA)

/** 'AAAA-MM-DD' do dia em Maceió. */
export function isoDia(t: number) {
  const d = new Date(t + FUSO_MS)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}
/** Começo do dia (00:00 em Maceió). */
export function inicioDia(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - FUSO_MS : NaN
}
/** Fim do dia (23:59:59 em Maceió): as férias valem o último dia inteiro. */
export const fimDia = (iso: string) => inicioDia(iso) + DIA - 1000
/** Anda n dias de calendário. */
export const somarDias = (iso: string, n: number) => isoDia(inicioDia(iso) + n * DIA + 12 * 3600e3)
/** Quantos dias de férias, contando o primeiro e o último. */
export const diasFerias = (de: number, ate: number) => diaLocal(ate) - diaLocal(de) + 1
export const rotuloDias = (n: number) => `${n} ${Math.abs(n) === 1 ? 'dia' : 'dias'}`
export const ATALHOS = [{ n: 7, rot: '1 semana' }, { n: 15, rot: '15 dias' }, { n: 30, rot: '30 dias' }] as const

/** sem: nada marcado; marcada: ainda vai começar; agora: está de férias; acabou: já voltou. */
export function situacao(f: Ferias | null | undefined, agora = Date.now()): 'sem' | 'marcada' | 'agora' | 'acabou' {
  if (!f || !Number.isFinite(f.de) || !Number.isFinite(f.ate)) return 'sem'
  if (agora > f.ate) return 'acabou'
  return agora >= f.de ? 'agora' : 'marcada'
}
/** Está de férias agora (é isso que o servidor confere antes de mandar o comando ao substituto). */
export const deFerias = (f: Ferias | null | undefined, agora = Date.now()) => situacao(f, agora) === 'agora'

/** '' quando dá para salvar; senão, a frase que explica o que falta. */
export function erroFerias(p: { de: number; ate: number; substituto: string }, eu: string, agora = Date.now()): string {
  if (!Number.isFinite(p.de)) return 'Escolha o primeiro dia.'
  if (!Number.isFinite(p.ate)) return 'Escolha o último dia.'
  if (p.ate <= p.de) return 'O último dia tem que ser depois do primeiro.'
  if (p.ate < agora) return 'Essas datas já passaram.'
  if (diasFerias(p.de, p.ate) > MAX_DIAS_FERIAS) return `No máximo ${MAX_DIAS_FERIAS} dias.`
  if (!p.substituto) return 'Escolha quem fica no seu lugar.'
  if (p.substituto === eu) return 'Escolha outra pessoa para ficar no seu lugar.'
  return ''
}

/** Uma linha para mostrar ao lado do nome: "de férias até 20/01 · Maria recebe junto". */
export function seloFerias(f: Ferias | null | undefined, agora = Date.now()) {
  const s = situacao(f, agora)
  if (!f || (s !== 'agora' && s !== 'marcada')) return ''
  const d = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })
  const quem = f.substituto_nome.trim().split(/\s+/)[0] || f.substituto_nome
  return s === 'agora' ? `de férias até ${d(f.ate)} · ${quem} recebe junto` : `férias de ${d(f.de)} a ${d(f.ate)} · ${quem} vai receber junto`
}
