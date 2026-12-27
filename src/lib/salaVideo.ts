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
/*
 * Dono 27/12 ("Tá muito grande esse link"): o link que se manda é o curto, só o site e a reunião, sem o cliente nem a secretaria.
 * Quem abre entra com o login de sempre; o app acha sozinho em qual secretaria da pessoa a reunião está (orgaoDaReuniao em lib/acesso.ts),
 * e quem não pode entrar continua vendo o motivo. Link de fora (Meet, Zoom) vai como está. Trava: scripts/travas.mjs.
 */
export const linkCurto = (id: string) => `${SITE}#video/${encodeURIComponent(id)}`
export const linkParaMandar = (r: Pick<Reuniao, 'id' | 'link'>) => (ehLinkDaSala(r.link) ? linkCurto(r.id) : r.link)
/** A reunião que um link curto pede (#video/{id}, sem ?inst=&org=). */
export const reuniaoDoLinkCurto = (busca: string, hash: string) => {
  const q = new URLSearchParams(busca), m = /^#video\/([^/]{1,80})$/.exec(hash)
  return q.has('inst') || q.has('org') || !m ? '' : decodeURIComponent(m[1])
}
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

/** Uma sala acontecendo, com a secretaria dela (o topo vê as de todas; dono 27/12 9h44). */
export type SalaAoVivo = { r: Reuniao; org: string; org_nome: string }
const MIN = 6e4
/** Reunião esquecida aberta não fica "acontecendo" para sempre: a mesma régua da Sala de Comando. */
export const SALA_VALE = 12 * 60 * MIN
/** A sala abre 10 minutos antes da hora; sem ninguém iniciar a reunião, sai da lista 90 minutos depois. */
export const salaAberta = (r: Pick<Reuniao, 'link' | 'modo' | 'local' | 'status' | 'quando'>, agora: number) => ehLinkDaSala(r.link) && temSala(modoDe(r)) && r.status !== 'encerrada'
  && r.quando > agora - SALA_VALE && (r.status === 'ativa' || (r.quando <= agora + 10 * MIN && r.quando >= agora - 90 * MIN))
/** As salas que esta pessoa pode ver agora: a que ela participa primeiro, depois a mais recente. */
export const salasQueVejo = (l: SalaAoVivo[], eu: Parameters<typeof podeEntrarNaSala>[1], agora: number) => l.filter((s) => salaAberta(s.r, agora) && podeEntrarNaSala(s.r, eu))
  .sort((a, b) => Number(ehMinhaSala(b.r, eu.id)) - Number(ehMinhaSala(a.r, eu.id)) || b.r.quando - a.r.quando || a.r.id.localeCompare(b.r.id))
/** A pessoa é desta reunião (chamou, faz a ata ou foi convidada e não recusou), e não só pode ver. */
export const ehMinhaSala = (r: Pick<Reuniao, 'criador' | 'participantes' | 'ata_de'>, uid: string) => r.criador === uid || r.ata_de?.id === uid || !['pedido', 'recusado', undefined].includes(r.participantes?.[uid]?.status)
/** Quem está na sala de vídeo agora, uma vez cada pessoa. */
export const naSalaAgora = (r: Pick<Reuniao, 'na_sala'>, agora: number) => Object.entries(r.na_sala ?? {}).flatMap(([id, a]) => { const x = Object.values(a ?? {}).find((v) => v.em > agora - SALA_VALE); return x ? [{ id, nome: x.nome, de: x.de }] : [] })
export const tempoDaSala = (quando: number, agora: number) => {
  const m = Math.round((agora - quando) / MIN), h = Math.floor(m / 60)
  return m < 0 ? `em ${-m} min` : m < 60 ? `${Math.max(1, m)} min` : m % 60 ? `${h} h ${m % 60} min` : `${h} h`
}
/** O endereço da porta. Sala de outra secretaria leva a secretaria junto. */
export const portaDaSala = (s: Pick<SalaAoVivo, 'org'> & { r: Pick<Reuniao, 'id'> }, orgDaqui: string) => '#video/' + s.r.id + (s.org === orgDaqui ? '' : '/' + s.org)
