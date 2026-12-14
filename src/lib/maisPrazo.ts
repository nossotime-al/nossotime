/**
 * Sugestão 6 (dono, 14/12): pedir mais prazo. Quem está no comando pede uma nova data com justificativa; quem mandou
 * (ou o chefe / ADM) aprova ou nega, e tudo fica no histórico. Contas puras (sem firebase), no fuso de Maceió.
 */
export type PedidoPrazo = { uid: string; nome: string; em: number; de: number; para: number; motivo: string }
export type PassoPrazo = { tipo: 'pedido' | 'aprovado' | 'negado' | 'retirado'; nome: string; em: number; de?: number; para?: number; texto?: string }

export const MIN_MOTIVO = 10
export const MAX_DIAS = 180
const DIA = 864e5
/** Maceió não tem horário de verão: UTC−3 o ano todo. */
const FUSO_MS = -3 * 3600e3
const diaLocal = (t: number) => Math.floor((t + FUSO_MS) / DIA)

/** Dias de calendário (em Maceió) entre o prazo atual e o novo. */
export const diasEntre = (de: number, para: number) => diaLocal(para) - diaLocal(de)
export const rotuloDias = (n: number) => `${n} ${Math.abs(n) === 1 ? 'dia' : 'dias'}`
/** Anda n dias mantendo o mesmo horário do prazo. */
export const moverDias = (prazo: number, n: number) => prazo + n * DIA
/** 'AAAA-MM-DD' do prazo em Maceió (para o campo de data). */
export function isoDoPrazo(t: number) {
  const d = new Date(t + FUSO_MS)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}
/** Dia escolhido no calendário vira prazo, no mesmo horário do prazo atual. */
export function prazoDoDia(iso: string, prazoAtual: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return NaN
  const hora = (((prazoAtual + FUSO_MS) % DIA) + DIA) % DIA
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) - FUSO_MS + hora
}
export const SUGESTOES = [{ n: 1, rot: '+1 dia' }, { n: 3, rot: '+3 dias' }, { n: 7, rot: '+1 semana' }, { n: 15, rot: '+15 dias' }] as const

/** '' quando o pedido pode ir; senão, a frase que explica o que falta. */
export function erroPedido(p: { de: number; para: number; motivo: string }, agora = Date.now()): string {
  if (!Number.isFinite(p.para)) return 'Escolha a nova data.'
  if (diasEntre(p.de, p.para) < 1) return 'A nova data tem que ser depois do prazo atual.'
  if (p.para <= agora) return 'A nova data já passou.'
  if (diasEntre(p.de, p.para) > MAX_DIAS) return `No máximo ${MAX_DIAS} dias a mais.`
  if (p.motivo.trim().length < MIN_MOTIVO) return 'Escreva a justificativa.'
  return ''
}

/** Os pedidos e respostas de prazo, do mais antigo ao mais novo, a partir do histórico do comando. */
export function historicoPrazo(regs: { tipo: string; nome: string; em: number; texto?: string; de?: number; para?: number }[]): PassoPrazo[] {
  const T: Record<string, PassoPrazo['tipo']> = { prazo_pedido: 'pedido', prazo_aprovado: 'aprovado', prazo_negado: 'negado', prazo_retirado: 'retirado' }
  return regs.filter((r) => T[r.tipo]).sort((a, b) => a.em - b.em).map((r) => ({ tipo: T[r.tipo], nome: r.nome, em: r.em, de: r.de, para: r.para, texto: r.texto }))
}
/** Quantas vezes o prazo foi esticado e qual era o primeiro. */
export function resumoPrazo(h: PassoPrazo[], prazo: number) {
  const ok = h.filter((x) => x.tipo === 'aprovado')
  return { vezes: ok.length, original: ok.length ? (ok[0].de ?? prazo) : prazo, dias: ok.reduce((s, x) => s + (x.de && x.para ? diasEntre(x.de, x.para) : 0), 0) }
}
