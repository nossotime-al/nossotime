/*
 * Modelos de Comando (sugestão 4, 14/12; desenho A escolhido pelo dono): o comando que a pessoa manda sempre
 * fica guardado e vira um novo com um toque. Guarda o que se repete (título, descrição, urgência, tipo, pessoas,
 * prazo em dias e a hora, repetição, local da obra); nunca anexos.
 * Cada pessoa tem os seus, em modelos_comando/{uid}/{inst}/{org} (só ela lê e grava; o dono para suporte).
 */
import { useEffect, useState } from 'react'
import { increment, onValue, ref, set, update } from 'firebase/database'
import { db, INST, ORG, limpo } from './firebase'
import type { Formato, Nivel } from './modelo'
import type { Freq } from './repeticao'
import { ordenar } from './modelosConta'
export { modeloDe, prazoDoModelo } from './modelosConta'

export type ModeloComando = {
  id: string
  nome: string
  titulo: string
  descricao?: string
  nivel: Nivel
  formato: Formato
  destinos: string[]
  /** prazo: quantos dias depois do dia em que é usado, e a hora (HH:MM, horário de Brasília) */
  dias: number
  hora: string
  repetir?: Freq
  local?: string
  criado_em: number
  usado_em?: number
  usos?: number
  /** apagado pela pessoa: some da faixa, mas fica guardado */
  arquivado_em?: number
}

const raiz = (uid: string) => `modelos_comando/${uid}/${INST}/${ORG}`

export function useModelos(uid: string): ModeloComando[] {
  const [l, setL] = useState<ModeloComando[]>([])
  useEffect(() => onValue(ref(db, raiz(uid)), (s) => {
    const v = (s.val() ?? {}) as Record<string, Omit<ModeloComando, 'id'>>
    setL(ordenar(Object.entries(v).filter(([, m]) => !m.arquivado_em).map(([id, m]) => ({ ...m, destinos: m.destinos ?? [], id }))))
  }, () => setL([])), [uid])
  return l
}

export const novoIdModelo = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const guardarModelo = (uid: string, m: Omit<ModeloComando, 'id'>) => set(ref(db, `${raiz(uid)}/${novoIdModelo()}`), limpo(m))
/** "Apagar" só tira da faixa: o modelo fica guardado com a data, como o Arquivo de Telas (nada some de vez). */
export const apagarModelo = (uid: string, id: string) => update(ref(db, `${raiz(uid)}/${id}`), { arquivado_em: Date.now() })
export const usouModelo = (uid: string, id: string) => update(ref(db, `${raiz(uid)}/${id}`), { usos: increment(1), usado_em: Date.now() })
