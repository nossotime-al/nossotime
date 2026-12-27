/*
 * Reunião em data diferente da marcada (dono 27/12): "a data é dia 3 de março e inicio hoje, sem problema nenhum. Tem que ter a observação
 * de que a data está sendo alterada, e as pessoas que foram comunicadas têm que estar cientes."
 * Aqui só as contas, sem banco: quem grava e avisa é remarcarReuniao e iniciarReuniao, em dados.ts.
 */
import type { Reuniao } from './modelo'

const FUSO = 'America/Maceio'
const diaDe = (n: number) => new Date(n).toLocaleDateString('en-CA', { timeZone: FUSO })
/** "3 de março de 2027, 15:00". O ano só aparece quando não é o de agora. */
export const dataPorExtenso = (n: number, agora = Date.now()) => {
  const ano = diaDe(n).slice(0, 4) !== diaDe(agora).slice(0, 4)
  return `${new Date(n).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long', ...(ano ? { year: 'numeric' } : {}) })}, ${new Date(n).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })}`
}
/** Iniciar agora muda o dia da reunião? Até 2 horas de diferença não conta: a das 23h50 que começa depois da meia-noite é a mesma. */
export const emOutroDia = (r: Pick<Reuniao, 'quando'>, agora: number) => diaDe(r.quando) !== diaDe(agora) && Math.abs(r.quando - agora) > 2 * 3600e3
/** O campo de data não tem segundos: salvar sem mexer na data não é mudar a data. */
export const mudouData = (de: number, para: number) => Math.floor(de / 6e4) !== Math.floor(para / 6e4)

/** O que a mudança grava: a data nova, a observação da antiga e cada convidado esperando resposta de novo, também quem tinha recusado o outro dia.
 *  Fica como está quem só pediu para participar e quem está mudando a data. */
export function camposDaMudanca(r: Pick<Reuniao, 'quando' | 'participantes' | 'ata_de'>, eu: { id: string; nome: string }, quando: number, agora: number) {
  const refazem = Object.entries(r.participantes ?? {}).filter(([id, p]) => id !== eu.id && id !== r.ata_de?.id && p.status !== 'pedido') // quem faz a ata não precisa aceitar: só fica avisado
  return {
    quando, data_mudou: { de: r.quando, por: eu.nome, em: agora },
    ...Object.fromEntries(refazem.map(([id, p]) => [`participantes/${id}`, { nome: p.nome, status: 'convidado' as const }])),
  }
}
/** Quem precisa ficar sabendo: os convidados, quem faz a ata e quem chamou, menos quem está mudando. */
export const quemAvisar = (r: Pick<Reuniao, 'criador' | 'participantes' | 'ata_de'>, eu: string) =>
  [...new Set([r.criador, ...(r.ata_de ? [r.ata_de.id] : []), ...Object.entries(r.participantes ?? {}).filter(([, p]) => p.status !== 'pedido').map(([id]) => id)])].filter((id) => id !== eu)
