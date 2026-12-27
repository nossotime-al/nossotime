/* As salas de vídeo acontecendo, ao vivo. O App escuta uma vez só; os botões e a tela das salas leem daqui. */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import { endAt, onValue, orderByChild, query, ref, startAt } from 'firebase/database'
import { db, INST, ORG } from './firebase'
import type { Membro, Reuniao } from './modelo'
import { ehMinhaSala, portaDaSala, SALA_VALE, salasQueVejo, type SalaAoVivo } from './salaVideo'

type Estado = { salas: SalaAoVivo[]; /** a sala em que a pessoa é esperada agora */ minha?: SalaAoVivo; porta: string }
let atual: Estado = { salas: [], porta: '' }
const ouvintes = new Set<() => void>()
export const useSalas = () => useSyncExternalStore((f) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }, () => atual)

export const SEM_SECS: { org: string; nome: string }[] = []
/** outras: as secretarias que esta pessoa também vê (Prefeito, Governador, vices e gabinetes deles). */
export function useOuvirSalas(eu: Membro, reunioes: Reuniao[], nomeOrg: string, outras: { org: string; nome: string }[]) {
  const [deFora, setDeFora] = useState<Record<string, SalaAoVivo[]>>({}), [agora, setAgora] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 3e4); return () => clearInterval(t) }, [])
  const fora = outras.filter((s) => s.org !== ORG), quais = fora.map((s) => s.org + '|' + s.nome).join('\n'), hora = Math.floor(agora / 36e5)
  useEffect(() => {
    setDeFora((v) => Object.fromEntries(Object.entries(v).filter(([o]) => fora.some((s) => s.org === o))))
    // só a janela de agora, pelo índice "quando": não baixa as reuniões antigas de cada secretaria
    const fins = fora.map((s) => onValue(query(ref(db, `instituicoes/${INST}/orgaos/${s.org}/reunioes`), orderByChild('quando'), startAt(hora * 36e5 - SALA_VALE), endAt((hora + 2) * 36e5)), (v) => {
      const l = Object.entries((v.val() ?? {}) as Record<string, Reuniao>).map(([id, r]) => ({ r: { ...r, id }, org: s.org, org_nome: s.nome }))
      setDeFora((a) => ({ ...a, [s.org]: l }))
    }, () => setDeFora((a) => ({ ...a, [s.org]: [] }))))
    return () => fins.forEach((f) => f())
  }, [quais, hora]) // eslint-disable-line react-hooks/exhaustive-deps
  const salas = useMemo(() => salasQueVejo([...reunioes.map((r) => ({ r, org: ORG, org_nome: nomeOrg })), ...Object.values(deFora).flat()], eu, agora), [reunioes, deFora, eu, agora, nomeOrg])
  useEffect(() => {
    const minha = salas.find((s) => ehMinhaSala(s.r, eu.id))
    atual = { salas, minha, porta: minha ? portaDaSala(minha, ORG) : '#video' }; ouvintes.forEach((f) => f())
  }, [salas, eu.id])
  return { salas, /** todas as secretarias já responderam */ chegou: fora.every((s) => s.org in deFora) }
}

const PEDIDO = 'nt-nova-sala'
/** "Nova sala": abre a reunião nova já em Online. */
export const pedirNovaSala = () => { try { sessionStorage.setItem(PEDIDO, '1') } catch { /* abre Reuniões do mesmo jeito */ } }
export const veioDeNovaSala = () => { try { const s = sessionStorage.getItem(PEDIDO) === '1'; sessionStorage.removeItem(PEDIDO); return s } catch { return false } }
