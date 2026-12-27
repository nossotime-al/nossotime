/*
 * Projeto do Plano que mora na secretaria de quem cuida (dono 23/12). Quando o topo (Governador, Prefeito e o gabinete deles)
 * escolhe um secretário como responsável, o projeto nasce como comando na pasta dele, igual a todo comando direto, para ele
 * marcar as etapas. O plano guarda onde está em planos/{pid}/fora/{item} = secretaria; aqui a Central do topo lê de volta.
 */
import { useEffect, useMemo, useState } from 'react'
import { casas } from './casas'
import { escutarItemFora } from './dados'
import type { Item } from './modelo'
import type { Plano } from './plano'

/** Cada projeto de outra secretaria nos planos valendo: [item, secretaria]. */
export const paresFora = (planos: Plano[]) => planos.filter((p) => p.estado === 'valendo').flatMap((p) => Object.entries(p.fora ?? {}).filter(([id]) => Object.values(p.programas ?? {}).some((g) => g.itens?.[id])))
export function useItensFora(planos: Plano[] | null): Item[] {
  const chave = paresFora(planos ?? []).map(([id, org]) => `${org}/${id}`).sort().join(',')
  const [l, setL] = useState<Record<string, Item>>({})
  useEffect(() => {
    setL({})
    if (!chave) return
    const fins = chave.split(',').map((c) => { const [org, id] = c.split('/'); return escutarItemFora(org, id, (i) => setL((v) => { const n = { ...v }; if (i) n[id] = { ...i, org }; else delete n[id]; return n })) })
    return () => fins.forEach((f) => f())
  }, [chave])
  return useMemo(() => Object.values(l), [l])
}
/** Endereço do projeto no app: o da pasta em uso ou o de outra secretaria. */
export const rotaItem = (i: Pick<Item, 'id' | 'org'>) => (i.org && !casas.has(i.id) ? `#fora/${i.org}/${i.id}` : `#item/${i.id}`)
