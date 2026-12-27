/* Ata feita por quem o chefe escolher (dono 25/12). Contas puras, sem banco: servem ao cartão da página principal e à tela da reunião. */
import type { Reuniao } from './modelo'

const DIA = 864e5
/** Reunião da Central: a que é de uma meta ou a de monitoramento dos projetos. */
/** Reunião da meta: a que tem a meta gravada. Dono 27/12: a palavra "monitoramento" no título não basta (uma "Monitoramento da merenda"
 *  caía na Central); só valem, das antigas, as que o próprio Nosso Time nomeou "Reunião de monitoramento". */
export const daCentral = (r: Pick<Reuniao, 'meta' | 'assunto'>) => Boolean(r.meta) || /^Reunião de monitoramento\b/.test(r.assunto ?? '')
/** O nome que aparece: as antigas "Reunião de monitoramento: X" se mostram como "Reunião da meta: X". */
export const nomeDaReuniao = (a: string) => (a ?? '').replace(/^Reunião de monitoramento: /, 'Reunião da meta: ').replace(/^Reunião de monitoramento dos projetos$/, 'Reunião das metas')
export type SituacaoAta = { t: string; e: 'bom' | 'reg' | 'pes' | '' }
/** Decisões que quem chamou a reunião ainda não mandou nem descartou. */
export const decisoesEsperando = (r: Pick<Reuniao, 'ata'>) => Object.values(r.ata?.decisoes ?? {}).filter((d) => d && !d.item && !d.fora)
export function situacaoAta(r: Reuniao, agora = Date.now()): SituacaoAta {
  if (r.ata?.texto) { const n = decisoesEsperando(r).length; return n ? { t: n === 1 ? 'Uma decisão espera você' : `${n} decisões esperam você`, e: 'reg' } : { t: 'Ata pronta', e: 'bom' } }
  if (r.status === 'ativa') return { t: 'Acontecendo agora', e: '' }
  if (r.quando > agora) return { t: 'Falta acontecer', e: '' }
  return agora - r.quando < DIA ? { t: 'Esperando a ata', e: 'reg' } : { t: 'Ata não chegou', e: 'pes' }
}
/** As próximas primeiro; depois as que passaram, da mais nova para a mais antiga. */
export function ordemDasReunioes(l: Reuniao[], agora = Date.now()): Reuniao[] {
  const vem = l.filter((r) => r.status !== 'encerrada' && (r.status === 'ativa' || r.quando > agora)).sort((a, b) => a.quando - b.quando)
  return [...vem, ...l.filter((r) => !vem.includes(r)).sort((a, b) => b.quando - a.quando)]
}
/** Dono 27/12: "automaticamente você já entra na reunião, não precisa aceitar". Vale também para as marcadas antes desta regra. */
export function quemFazAtaJaEsta(r: Reuniao): Reuniao {
  const id = r.ata_de?.id, p = id ? r.participantes?.[id] : undefined
  return id && p?.status === 'convidado' ? { ...r, participantes: { ...r.participantes, [id]: { ...p, status: 'participando' } } } : r
}
/** As atas que esta pessoa ficou de fazer, da mais antiga para a mais nova. */
export const atasParaFazer = (uid: string, l: Reuniao[]) => l.filter((r) => r.ata_de?.id === uid && r.status !== 'encerrada').sort((a, b) => a.quando - b.quando)
