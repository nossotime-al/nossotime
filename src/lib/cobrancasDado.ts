/*
 * "A cobrança deu resultado?" (dono 23/12, modelos A + C). Aqui só se guarda a cobrança feita a partir de um número e se lê o
 * resultado. Quem mede é o servidor, no fim da coleta (functions/porque.js): a tela nunca diz sozinha que melhorou.
 */
import { useEffect, useState } from 'react'
import { onValue, ref, set, update } from 'firebase/database'
import { auth, db, INST, ORG } from './firebase'
import { hojeAqui, type NumeroLido } from './leituraDado'

export type CobrancaDado = { quadro: string; numero: string; nome: string; nome_quadro?: string; v0: number; mostra0?: string; dia: string; em: number; prazo?: number; quem?: string; org?: string; encerrada_em?: number }
export type EstadoCobranca = 'melhorou' | 'igual' | 'mudou' | 'piorou' | 'esperando'
export type ResultadoCobranca = { estado: EstadoCobranca; frase: string; de?: string; para?: string; per?: string; meta?: string; ritmo?: string; em: number }
export type MinhaCobranca = CobrancaDado & { item: string; r: ResultadoCobranca }
/** O que a cobrança leva do número; serve também para o formulário completo ("Mudar"). */
export type DadoCobrado = Pick<CobrancaDado, 'quadro' | 'numero' | 'nome' | 'nome_quadro' | 'v0' | 'mostra0'>

const base = (no: string, ...p: string[]) => ref(db, ['instituicoes_extensoes', INST, no, ...p].join('/'))
const ESPERA: ResultadoCobranca = { estado: 'esperando', frase: 'O resultado aparece quando chegar dado de depois da cobrança.', em: 0 }

/** Na página da Saúde o número vem de um cartão ("pni__penta"): guarda o quadro e o número de verdade. */
export function dadoCobrado(quadro: string, nomeQuadro: string, n: NumeroLido): DadoCobrado {
  const [k, ...resto] = n.abre ? n.id.split('__') : []
  return { quadro: resto.length ? `datasus_${k}` : quadro, numero: resto.length ? resto.join('__') : n.id, nome: n.nome.slice(0, 160), nome_quadro: nomeQuadro.slice(0, 160), v0: n.valor, mostra0: n.mostra.slice(0, 40) }
}
/** Falhar aqui não desfaz a cobrança: ela já foi enviada, só não entra no placar. */
export async function registrarCobranca(item: string, d: DadoCobrado, x: { quem: string; prazo: number; org?: string }) {
  const uid = auth.currentUser?.uid
  if (!uid) return
  const org = x.org && x.org !== ORG ? x.org : ORG
  await set(base('cobrancas_dados', uid, item), { ...d, quem: x.quem.slice(0, 120), prazo: x.prazo, org, dia: hojeAqui(), em: Date.now() })
}
export const encerrarCobranca = (item: string) => update(base('cobrancas_dados', auth.currentUser?.uid ?? '-', item), { encerrada_em: Date.now() })

/** As cobranças da pessoa, da mais nova para a mais antiga. undefined = lendo. */
export function useMinhasCobrancas(): MinhaCobranca[] | undefined {
  const uid = auth.currentUser?.uid
  const [c, setC] = useState<Record<string, CobrancaDado> | null | undefined>(undefined)
  const [r, setR] = useState<Record<string, ResultadoCobranca> | null | undefined>(undefined)
  useEffect(() => (uid ? onValue(base('cobrancas_dados', uid), (s) => setC(s.val() as Record<string, CobrancaDado> | null), () => setC(null)) : undefined), [uid])
  useEffect(() => (uid ? onValue(base('cobrancas_resultado', uid), (s) => setR(s.val() as Record<string, ResultadoCobranca> | null), () => setR(null)) : undefined), [uid])
  if (c === undefined || r === undefined) return undefined
  return Object.entries(c ?? {}).map(([item, x]) => ({ ...x, item, r: r?.[item] ?? ESPERA })).sort((a, b) => b.em - a.em)
}
export const linkDaCobranca = (c: MinhaCobranca) => (c.org && c.org !== ORG ? `#fora/${c.org}/${c.item}` : `#item/${c.item}`)
