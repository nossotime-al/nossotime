/*
 * O que o Histórico da Central lê do banco (dono 27/12): as metas de cada secretaria (só para o topo) e o período de cada chefe.
 * As contas ficam em src/lib/conclusao.ts. Só leitura: quem grava o período é o Time ADM.
 */
import { useEffect, useMemo, useState } from 'react'
import { get, onValue, ref, set } from 'firebase/database'
import { db, INST, limpo, ORG } from './firebase'
import { escutarSecretarias } from './dados'
import { faixaDaMeta, type Ciclo, type Conclusao, type MetaNoMapa } from './conclusao'
import type { FilmeGuardado } from './filmeDoAno'
import type { LivroGuardado } from './livroDaGestao'
import type { Plano } from './plano'

export type MetaGuardada = { org: string; p: Plano }

export function useCiclos(): Ciclo[] {
  const [l, setL] = useState<Ciclo[]>([])
  useEffect(() => onValue(ref(db, `instituicoes/${INST}/orgaos/${ORG}/ciclos`), (s) => setL(Object.entries((s.val() ?? {}) as Record<string, Omit<Ciclo, 'id'>>)
    .filter(([, c]) => c && typeof c.inicio === 'number').map(([id, c]) => ({ ...c, id })).sort((a, b) => a.inicio - b.inicio)), () => setL([])), [])
  return l
}
/** Metas em andamento e concluídas de todas as pastas que a pessoa pode ver. null = ainda lendo as outras secretarias. */
export function useMetasDaGestao(planos: Plano[], topo: boolean, nomeOrg: string): { metas: MetaGuardada[]; mapa: MetaNoMapa[]; lendo: boolean } {
  const [secs, setSecs] = useState<{ org: string; nome: string }[] | null>(null), [fora, setFora] = useState<MetaGuardada[] | null>(null), [vez, setVez] = useState(0)
  useEffect(() => (topo ? escutarSecretarias(setSecs) : undefined), [topo])
  useEffect(() => {
    if (!topo || !secs) return
    let vivo = true
    void Promise.all(secs.filter((s) => s.org !== ORG).map(async (s) => {
      try { return Object.entries(((await get(ref(db, `instituicoes/${INST}/orgaos/${s.org}/planos`))).val() ?? {}) as Record<string, Omit<Plano, 'id'>>).map(([id, p]) => ({ org: s.org, p: { ...p, id } })) } catch { return [] }
    })).then((r) => { if (vivo) setFora(r.flat()) })
    return () => { vivo = false }
  }, [topo, secs, vez])
  // concluir, mudar ou reabrir a meta de outra secretaria lê de novo
  useEffect(() => { const f = () => setVez((n) => n + 1); addEventListener('nt-historico', f); return () => removeEventListener('nt-historico', f) }, [])
  return useMemo(() => {
    const metas = [...planos.map((p) => ({ org: ORG, p })), ...(fora ?? [])].filter(({ p }) => p && (p.estado === 'valendo' || (p.estado === 'concluida' && p.conclusao)))
    const nomes = Object.fromEntries((secs ?? []).map((s) => [s.org, s.nome]))
    const mapa = metas.flatMap(({ org, p }): MetaNoMapa[] => { const m: MetaNoMapa = { id: p.id, org, titulo: p.objetivo, faixa: topo && org !== ORG ? nomes[org] ?? 'Outra secretaria' : faixaDaMeta(p, topo, nomes, nomes[ORG] ?? (nomeOrg || 'Gabinete')),
      ...(p.conclusao && p.estado === 'concluida' ? { quando: p.conclusao.quando, res: p.conclusao.res, valor: p.conclusao.hoje } : { quando: p.prazo, res: 'aberta' as const, valor: p.prazo < Date.now() ? 'o prazo passou' : 'em andamento' }) }
      // cada fase que passou é uma parada na estrada
      return [...Object.entries(p.fases ?? {}).map(([f, c]: [string, Conclusao & { n: number }]) => ({ ...m, id: `${p.id}~${f}`, titulo: `Fase ${c.n}: ${p.objetivo}`, quando: c.quando, res: c.res, valor: c.hoje })), m] })
    return { metas, mapa, lendo: topo && !fora }
  }, [planos, fora, secs, topo, nomeOrg])
}
/** O que o chefe guardou do livro deste período. undefined = ainda lendo. */
export const useLivro = (k: string) => useGuardado<LivroGuardado>('livros', k)
/** O mesmo para o filme: as metas, as fotos e os textos que o chefe mudou. */
export const useFilme = (k: string) => useGuardado<FilmeGuardado>('filmes', k)
function useGuardado<T>(no: 'livros' | 'filmes', k: string): T | null | undefined {
  const [l, setL] = useState<{ k: string; v: T | null }>()
  useEffect(() => onValue(ref(db, `instituicoes/${INST}/orgaos/${ORG}/${no}/${k}`), (s) => setL({ k, v: s.val() }), () => setL({ k, v: null })), [no, k])
  return l?.k === k ? l.v : undefined
}
export const guardarLivro = (k: string, l: LivroGuardado, uid: string) => set(ref(db, `instituicoes/${INST}/orgaos/${ORG}/livros/${k}`), limpo({ ...l, em: Date.now(), por: uid }))
export const guardarFilme = (k: string, l: FilmeGuardado, uid: string) => set(ref(db, `instituicoes/${INST}/orgaos/${ORG}/filmes/${k}`), limpo({ ...l, em: Date.now(), por: uid }))
export const relerHistorico = () => dispatchEvent(new Event('nt-historico'))
