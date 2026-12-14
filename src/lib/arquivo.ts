/*
 * Sugestão 10 (14/12): cartões fechados há mais de 90 dias ficam leves.
 * O robô diário (functions/arquivo.js, na rotina do Google Cloud) guarda à parte o histórico pesado do cartão
 * (registros e cobranças) em orgaos/{org}/arquivo/{id} e marca item.arquivado. O cartão continua na lista, na busca,
 * nas contas do painel e no relatório; só o histórico é buscado quando alguém abre o cartão ou gera um relatório.
 * Nada é apagado: o robô copia, confere a cópia e só então tira do cartão as chaves que copiou.
 * Este arquivo só tem contas puras (a trava importa ele sozinho); a busca no banco está em usarArquivo.ts.
 */
import type { Item } from './modelo'

/** Mesmo número do robô (functions/arquivo.js; a trava confere os dois). */
export const ARQUIVO_DIAS = 90
/** O que vai para o arquivo. O resto do cartão (título, situação, pessoas, fechamento, etapas, assuntos) fica. */
export const CAMPOS_ARQUIVO = ['registros', 'cobrancas'] as const
export type Guardado = Pick<Item, 'registros' | 'cobrancas'>

const fechadoSt = (s: string) => s === 'resolvido' || s === 'rejeitado' || s === 'cancelado'

/** Quando o cartão foi fechado (resolvido, rejeitado ou cancelado). */
export const fechadoEm = (i: Pick<Item, 'fechamento' | 'cancelamento' | 'rejeicao' | 'atualizado_em' | 'criado_em'>) =>
  i.fechamento?.em ?? i.cancelamento?.em ?? i.rejeicao?.em ?? i.atualizado_em ?? i.criado_em ?? 0

/** Pode ir para o arquivo: fechado há mais de 90 dias, ainda não guardado e com histórico para guardar. */
export function podeGuardar(i: Item, agora = Date.now()) {
  if (!fechadoSt(i.status) || i.arquivado) return false
  if (fechadoEm(i) > agora - ARQUIVO_DIAS * 864e5) return false
  return CAMPOS_ARQUIVO.some((c) => Object.keys(i[c] ?? {}).length > 0)
}

/** Cartão com o histórico guardado de volta. União: o que está no cartão ganha (é o mais novo). */
export function juntar(i: Item, g: Guardado | null | undefined): Item {
  if (!g) return i
  const r: Item = { ...i }
  for (const c of CAMPOS_ARQUIVO) {
    const de = g[c] as Record<string, unknown> | undefined
    if (de && Object.keys(de).length) (r as Record<string, unknown>)[c] = { ...de, ...((i[c] as Record<string, unknown> | undefined) ?? {}) }
  }
  return r
}

/** Gravação que devolve o histórico ao cartão (registrar num cartão guardado). Só põe o que falta; tira a marca. */
export function devolver(i: Item, g: Guardado | null | undefined): Record<string, unknown> {
  const mud: Record<string, unknown> = { arquivado: null }
  for (const c of CAMPOS_ARQUIVO) {
    const ja = (i[c] ?? {}) as Record<string, unknown>
    for (const [k, v] of Object.entries((g?.[c] ?? {}) as Record<string, unknown>)) if (!(k in ja)) mud[`${c}/${k}`] = v
  }
  return mud
}

/** Itens com o histórico que já foi buscado. */
export const comGuardado = (itens: Item[], g: ReadonlyMap<string, Guardado | null>) =>
  g.size ? itens.map((i) => (i.arquivado && g.has(i.id) ? juntar(i, g.get(i.id)) : i)) : itens
