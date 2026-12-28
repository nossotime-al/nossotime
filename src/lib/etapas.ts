/*
 * Etapas do monitoramento (sugestão 5, ajustada pelo dono em 14/12):
 *  - Vale para Monitoramento e Monitoramento de Obras, de qualquer assunto.
 *  - Ao criar, a IA do sistema (Gemini, com o limite de gasto do cliente) lê o assunto e monta os cartões e as etapas.
 *  - Uma etapa só se conclui com prova: um texto ou uma foto. Sem prova, não marca (no app e nas regras do banco).
 *  - A prova fica à vista na própria etapa, com quem concluiu e quando.
 * Guardado em itens/{id}/etapas = { cartoes: { {cid}: { titulo, ordem, etapas: { {eid}: Etapa } } }, ia: { estado, em, modelo } }.
 */
import type { Anexo } from './modelo'

export type Prova = { texto?: string; anexos?: Anexo[] }
export type Feito = { uid: string; nome: string; em: number; prova: Prova }
/** O que a pessoa escreve e anexa na tarefa antes de concluir (dono 27/12: "pode alimentar quantas vezes quiser"). */
export type Nota = { uid: string; nome: string; em: number; texto?: string; anexos?: Anexo[] }
/** `de` = de quem é a tarefa, nos projetos da Central (src/lib/etapaTime.ts). */
export type Etapa = { texto: string; ordem: number; feito?: Feito; criado_por?: string; /** comando em etapas (dono 27/12): dia combinado, opcional */ prazo?: number; de?: string; notas?: Record<string, Nota> }
export type CartaoEtapas = { titulo: string; ordem: number; etapas?: Record<string, Etapa>; /** todos concluíram as suas tarefas */ fechada?: { em: number; uid: string }; origem?: { jeito: 'sugestao' | 'reuniao'; em: number; reuniao?: string } }
/** pedida = o app pediu ao criar; gerando = o servidor está com a IA; pronto; erro. */
export type EstadoIA = { estado: 'pedida' | 'gerando' | 'pronto' | 'erro'; em: number; modelo?: string; erro?: string; por?: string }
export type Etapas = { cartoes?: Record<string, CartaoEtapas>; ia?: EstadoIA; /** projeto da Central: a equipe disse que não há mais etapas */ fim?: { em: number; uid: string; nome: string } }
/** Projeto que ainda terá outras etapas não chega a 100% só porque a de agora terminou. */
export const TETO_ABERTO = 95

export type EtapaV = Etapa & { id: string; cartao: string; n: number }
export type CartaoV = { id: string; titulo: string; ordem: number; etapas: EtapaV[]; feitas: number }

/** O mínimo de texto para valer como prova (uma palavra solta não conta). */
export const MIN_PROVA = 8
/** Prova vale com um texto de pelo menos MIN_PROVA letras ou pelo menos um anexo. */
export const provaValida = (p?: Prova | null): boolean =>
  Boolean(p && ((typeof p.texto === 'string' && p.texto.trim().length >= MIN_PROVA) || (Array.isArray(p.anexos) && p.anexos.length > 0)))

const porOrdem = <T extends { ordem: number; id: string }>(a: T, b: T) => a.ordem - b.ordem || (a.id < b.id ? -1 : 1)

/** Cartões na ordem, cada um com as etapas na ordem e numeradas de 1 em diante no monitoramento inteiro. */
export function listaCartoes(e?: Etapas | null): CartaoV[] {
  let n = 0
  return Object.entries(e?.cartoes ?? {})
    .filter(([, c]) => c && typeof c.titulo === 'string')
    .map(([id, c]) => ({ id, titulo: c.titulo, ordem: c.ordem, etapasRaw: c.etapas }))
    .sort(porOrdem)
    .map(({ id, titulo, ordem, etapasRaw }) => {
      const etapas = Object.entries(etapasRaw ?? {})
        .filter(([, x]) => x && typeof x.texto === 'string')
        .map(([eid, x]) => ({ ...x, id: eid, cartao: id, n: 0 }))
        .sort(porOrdem)
        .map((x) => ({ ...x, n: ++n }))
      return { id, titulo, ordem, etapas, feitas: etapas.filter((x) => x.feito).length }
    })
}

/** Quantas feitas, de quantas, a % (100 só com todas) e a próxima etapa a fazer. */
export function contaEtapas(e?: Etapas | null) {
  const todas = listaCartoes(e).flatMap((c) => c.etapas)
  const feitas = todas.filter((x) => x.feito).length, total = todas.length
  const teto = !e?.fim && todas.some((x) => x.de) ? TETO_ABERTO : 100
  const pct = total ? (feitas === total ? teto : Math.min(teto === 100 ? 99 : teto, Math.round((feitas / total) * 100))) : 0
  return { feitas, total, pct, proxima: todas.find((x) => !x.feito) }
}

/** % de um cartão só. */
export const pctCartao = (c: CartaoV) => (c.etapas.length ? (c.feitas === c.etapas.length ? 100 : Math.min(99, Math.round((c.feitas / c.etapas.length) * 100))) : 0)

/** Pedida ou gerando há mais de 2 minutos: a IA não respondeu (a tela oferece tentar de novo em vez de ficar carregando). */
export const IA_PARADA = 120e3
export function situacaoIA(e: Etapas | null | undefined, agora = Date.now()): '' | 'montando' | 'pronto' | 'erro' {
  const ia = e?.ia
  if (!ia) return ''
  if (ia.estado === 'pedida' || ia.estado === 'gerando') return agora - (ia.em || 0) > IA_PARADA ? 'erro' : 'montando'
  return ia.estado
}
