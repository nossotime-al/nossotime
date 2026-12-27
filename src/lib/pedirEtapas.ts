/**
 * Dono 27/12: "No comando, quem recebe o comando pode pedir pra fazer em etapas também, o chefe aprova ou não."
 * Quem recebeu escreve as etapas (com dia, se quiser) e envia; quem mandou (ou o chefe / ADM) aprova ou nega. Aprovadas, viram as
 * etapas do comando, concluídas com prova como no monitoramento. O prazo do comando não muda. Contas puras (sem firebase).
 */
import type { CartaoEtapas, Etapa } from './etapas'
import { diasEntre } from './maisPrazo'

export type EtapaPedida = { texto: string; prazo?: number }
/** Guardado em itens/{id}/pedido_etapas enquanto espera a resposta. Só um por vez. */
export type PedidoEtapas = { uid: string; nome: string; em: number; etapas: Record<string, EtapaPedida & { ordem: number }> }

export const MIN_ETAPAS = 2
export const MAX_ETAPAS = 12
/** Tira as linhas vazias e os espaços. */
export const limparPedidas = (l: EtapaPedida[]): EtapaPedida[] =>
  l.map((e) => ({ texto: e.texto.trim().slice(0, 200), ...(e.prazo ? { prazo: e.prazo } : {}) })).filter((e) => e.texto)

/** '' quando o pedido pode ir; senão, a frase que explica o que falta. */
export function erroEtapas(l: EtapaPedida[], prazo: number, agora = Date.now()): string {
  if (l.some((e) => !e.texto.trim() && e.prazo)) return 'Escreva o que será feito na etapa que tem data.'
  const v = limparPedidas(l)
  if (v.length < MIN_ETAPAS) return `Escreva pelo menos ${MIN_ETAPAS} etapas.`
  if (v.length > MAX_ETAPAS) return `No máximo ${MAX_ETAPAS} etapas.`
  if (v.some((e) => e.prazo && diasEntre(agora, e.prazo) < 0)) return 'Uma etapa está com data que já passou.'
  if (v.some((e) => e.prazo && e.prazo > prazo)) return 'Uma etapa passa do prazo do comando. Para ir além, peça mais prazo.'
  return ''
}
/** No Timi as etapas vêm num texto só: uma por linha, ou separadas por ponto e vírgula. O número da frente sai. */
export const etapasDoTexto = (t: string): EtapaPedida[] => t.split(/\n|;/).map((l) => ({ texto: l.replace(/^\s*(?:\d{1,2}\s*[.)ºª-]|[-•*])\s*/, '').trim() })).filter((e) => e.texto)
/** A lista vira o que se guarda: e1, e2… na ordem em que foi escrita. */
export const guardarPedidas = (l: EtapaPedida[]): PedidoEtapas['etapas'] =>
  Object.fromEntries(limparPedidas(l).map((e, k) => ['e' + (k + 1), { ...e, ordem: k + 1 }]))
export const lerPedidas = (p?: Pick<PedidoEtapas, 'etapas'> | null) =>
  Object.entries(p?.etapas ?? {}).filter(([, e]) => e && typeof e.texto === 'string').map(([id, e]) => ({ ...e, id })).sort((a, b) => a.ordem - b.ordem)

/** O pedido aprovado vira um cartão de etapas, no mesmo formato do monitoramento. */
export const cartaoAprovado = (p: PedidoEtapas, ordem = 1): CartaoEtapas & { etapas: Record<string, Etapa> } => ({
  titulo: 'Etapas', ordem,
  etapas: Object.fromEntries(lerPedidas(p).map((e, k) => ['e' + (k + 1), { texto: e.texto, ordem: k + 1, criado_por: p.uid, ...(e.prazo ? { prazo: e.prazo } : {}) }])),
})
/** A resposta "não" mais recente, para quem pediu ver o motivo: some quando há outro pedido ou uma aprovação depois. */
export function ultimaNegada<T extends { tipo: string; em: number; texto?: string; nome: string }>(regs: T[]): T | undefined {
  const u = regs.filter((r) => r.tipo === 'etapas_pedidas' || r.tipo === 'etapas_aprovadas' || r.tipo === 'etapas_negadas').sort((a, b) => b.em - a.em)[0]
  return u?.tipo === 'etapas_negadas' ? u : undefined
}
