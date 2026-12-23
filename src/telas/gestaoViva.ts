import { useEffect, useMemo, useState } from 'react'
import { fraseTopo, montarArvore, semObjetivo } from '../lib/arvore'
import { useItensFora } from '../lib/foraDoPlano'
import { decisoesDeHoje, indiceGestao, projetosDe } from '../lib/gestao'
import type { Item } from '../lib/modelo'
import { escutarPlanos, type Plano } from '../lib/plano'
import { useIndicadoresCentral } from './Central'
import { contaMeta, useMetas } from './Metas'

/** Os números da Central da gestão, com a mesma conta de src/telas/Gestao.tsx, para a Sala de Comando e os cartões do banco (sem o exemplo fictício: aqui só entra o que é real). */
export function useGestaoViva(topo: boolean, itens: Item[], area: string | null) {
  const [planos, setPlanos] = useState<Plano[] | null>(null)
  useEffect(() => escutarPlanos(setPlanos), [])
  const deFora = useItensFora(topo ? planos : null)
  const ind = useIndicadoresCentral(area), metas = useMetas()
  return useMemo(() => {
    // o que é monitorado e ainda não tem objetivo também conta, igual à Central (dono 23/12)
    const usados = deFora.length ? [...itens, ...deFora] : itens, soltos = planos ? semObjetivo(planos, usados) : null, todos = soltos ? [...(planos ?? []), soltos] : planos ?? []
    const projs = projetosDe(todos, usados)
    const resultados = (planos ?? []).filter((p) => p.estado === 'valendo').flatMap((p) => {
      const id = (p as Plano & { indicador?: string }).indicador, i = ind.find((x) => x.id === id), m = id ? metas?.[id] : undefined
      return i && m ? [contaMeta(m, i.atual, i.sentido).p] : []
    })
    const arvore = montarArvore(todos, projs)
    return { lendo: planos === null, projs, arvore, ind, metas, frase: fraseTopo(arvore, projs), indice: indiceGestao(projs, resultados), decisoes: decisoesDeHoje(projs) }
  }, [planos, itens, deFora, ind, metas])
}
