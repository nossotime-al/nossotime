/*
 * Videoconferência no Nosso Time (dono 27/12 9h48): toda reunião é presencial, online ou os dois. Online e os dois criam o link da sala
 * sozinhos. O link só abre o Nosso Time: sem entrar com o login não há sala, e quem não pode entrar vê o motivo.
 * Quem entra (dono 27/12 9h44): chefes e gabinetes em qualquer sala que eles veem; Servidor só na reunião para a qual foi convidado, sem
 * poder pedir para entrar. Aqui é a tela; quem garante é o servidor, que confere o mesmo antes de dar o passe da sala.
 */
import type { Membro, ModoReuniao, Reuniao } from './modelo'

export const MODOS: { id: ModoReuniao; nome: string; icone: string }[] = [
  { id: 'presencial', nome: 'Presencial', icone: 'equipe' },
  { id: 'online', nome: 'Online', icone: 'video' },
  { id: 'dois', nome: 'Os dois', icone: 'tv' },
]
const SITE = 'https://nossotime.site/'
export const temSala = (m?: ModoReuniao) => m === 'online' || m === 'dois'
/** Reunião de antes desta escolha: o modo sai do que ela tem. */
export const modoDe = (r: Pick<Reuniao, 'modo' | 'link' | 'local'>): ModoReuniao => r.modo ?? (r.link ? (r.local ? 'dois' : 'online') : 'presencial')
export const linkDaSala = (inst: string, org: string, id: string) => `${SITE}?inst=${encodeURIComponent(inst)}&org=${encodeURIComponent(org)}#video/${encodeURIComponent(id)}`
export const ehLinkDaSala = (l?: string) => Boolean(l?.startsWith(SITE) && l.includes('#video/'))
/** O link que a reunião guarda: o da sala, se for online; o de fora que já existia continua; presencial não tem link. */
export const linkDaReuniao = (modo: ModoReuniao | undefined, link: string | undefined, sala: string) => (temSala(modo) ? link?.trim() || sala : modo ? undefined : link?.trim() || undefined)
/** Dentro do app o link da sala abre aqui mesmo; link de fora abre em outra aba. */
export const abreLink = (l: string) => (ehLinkDaSala(l) ? { href: l.slice(l.indexOf('#')) } : { href: l, target: '_blank', rel: 'noopener noreferrer' })

export const chefeOuGabinete = (eu: Pick<Membro, 'tipo' | 'dono'> & { prefeito?: boolean }) => Boolean(eu.dono) || Boolean(eu.prefeito) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu.tipo)
export function podeEntrarNaSala(r: Pick<Reuniao, 'criador' | 'participantes' | 'ata_de'>, eu: Pick<Membro, 'id' | 'tipo' | 'dono'> & { prefeito?: boolean }): boolean {
  if (chefeOuGabinete(eu) || r.criador === eu.id || r.ata_de?.id === eu.id) return true
  const p = r.participantes?.[eu.id]
  return Boolean(p) && p!.status !== 'pedido' // pediu para participar e ninguém aprovou: ainda não é convidado
}
