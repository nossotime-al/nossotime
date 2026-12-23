import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST, ORG } from '../../lib/firebase'
import { escutarItensDe, escutarPessoasDe, escutarSecretarias } from '../../lib/dados'
import { lerMesAtras, ouvirPeriodo } from '../../lib/banco'
import type { Item, Membro, Reuniao } from '../../lib/modelo'

/*
 * B3-10: dados que os cartões do banco usam. Regra dos 4 chefes (dono 05/12 e 07/12):
 *  - Prefeito/Governador, Vices e o Gabinete deles: o município (ou o estado) e TODAS as secretarias juntas;
 *  - Secretário(a) e o Gabinete dele: só a secretaria e a área dela.
 */
export type Base = {
  eu: Membro; itens: Item[]; /** todos, com projetos e obras: só para os cartões da Central */ itensCentral: Item[]; membros: Membro[]; reunioes: Reuniao[]; online: Set<string>
  ir: (h: string) => void; todas: boolean; area: string | null; nomeOrg: string
}
export type ItemOrg = Item & { org: string; org_nome: string }
export type Ctx = Base & { orgs: { org: string; nome: string }[]; todosItens: ItemOrg[]; todosMembros: (Membro & { org?: string; org_nome?: string })[] }
const Contexto = createContext<Ctx | null>(null)
export const useBanco = () => useContext(Contexto) as Ctx

export function BancoDados({ base, children }: { base: Base; children: ReactNode }) {
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [deFora, setDeFora] = useState<Record<string, Item[]>>({})
  const [pessoas, setPessoas] = useState<(Membro & { org?: string; org_nome?: string })[]>([])
  useEffect(() => (base.todas ? escutarSecretarias(setSecs) : undefined), [base.todas])
  const chave = secs.map((s) => s.org).join(',')
  useEffect(() => {
    if (!base.todas || !secs.length) return
    const fins = secs.filter((s) => s.org !== ORG).map((s) => escutarItensDe(s.org, (l) => setDeFora((x) => ({ ...x, [s.org]: l ?? [] }))))
    const fim = escutarPessoasDe(secs, (l) => setPessoas(l))
    return () => { fins.forEach((f) => f()); fim() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base.todas, chave])
  const nomeDe = (o: string) => secs.find((s) => s.org === o)?.nome ?? o
  const todosItens: ItemOrg[] = [
    ...base.itens.map((i) => ({ ...i, org: ORG, org_nome: base.nomeOrg })),
    ...(base.todas ? Object.entries(deFora).flatMap(([o, l]) => l.map((i) => ({ ...i, org: o, org_nome: nomeDe(o) }))) : []),
  ]
  const todosMembros = base.todas && pessoas.length ? [...base.membros.filter((m) => m.ativo), ...pessoas] : base.membros.filter((m) => m.ativo)
  const orgs = base.todas ? [{ org: ORG, nome: base.nomeOrg }, ...secs.filter((s) => s.org !== ORG)] : [{ org: ORG, nome: base.nomeOrg }]
  return <Contexto.Provider value={{ ...base, orgs, todosItens, todosMembros }}>{children}</Contexto.Provider>
}

/** Lê o mesmo caminho em cada órgão visível (orgaos/{org}/...): o Secretário só o dele, o topo de todos. */
export function useDosOrgaos<T>(sub: string): (T & { org: string; org_nome: string; _id: string })[] | null {
  const { orgs } = useBanco()
  const [v, setV] = useState<Record<string, Record<string, T>>>({})
  const [pronto, setPronto] = useState(false)
  const chave = orgs.map((o) => o.org).join(',')
  useEffect(() => {
    setPronto(false)
    const fins = orgs.map((o) => onValue(ref(db, `orgaos/${o.org}/${sub}`), (s) => { setV((x) => ({ ...x, [o.org]: (s.val() ?? {}) as Record<string, T> })); setPronto(true) }, () => setPronto(true)))
    return () => fins.forEach((f) => f())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, sub])
  if (!pronto) return null
  return Object.entries(v).flatMap(([org, l]) => Object.entries(l ?? {}).filter(([, x]) => x && typeof x === 'object').map(([k, x]) => ({ ...x, org, org_nome: orgs.find((o) => o.org === org)?.nome ?? org, _id: k })))
}

/** Um indicador coletado (instituicoes_extensoes/{inst}/indicadores/{fonte}). */
export function useIndicador<T>(fonte: string): T | null | undefined {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, `instituicoes_extensoes/${INST}/indicadores/${fonte}`), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [fonte])
  return v
}

/** Relógio que anda (contagens regressivas). */
export function useAgora(ms = 1000) {
  const [t, setT] = useState(Date.now())
  useEffect(() => { const i = setInterval(() => setT(Date.now()), ms); return () => clearInterval(i) }, [ms])
  return t
}
/** "Comparar períodos": 0 = este mês, 1 = mês anterior. */
export const useMesAtras = () => useSyncExternalStore(ouvirPeriodo, lerMesAtras)
