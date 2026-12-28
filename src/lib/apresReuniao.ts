/*
 * A apresentação de cada reunião da meta (dono 28/12): a primeira fala do objetivo; as outras, do que já se fez. O Nosso Time escreve
 * (functions/apres-reuniao.js) e a pessoa muda, tira, acrescenta e troca a ordem do que quiser. Guardada em reunioes/{id}/apresentacao.
 * Contas puras, sem banco e sem tela.
 */
import { dataLonga } from './dataLonga'
import type { ProjetoG } from './gestao'
import type { LeituraMeta } from './metaCentral'
import { ehChefe, type Membro, type Reuniao } from './modelo'

export type TelaReuniao = { tipo: 'capa' | 'numero' | 'lista' | 'texto'; t: string; b?: string; v?: string; l?: string[] }
export type ApresReuniaoG = { em: number; /** a pessoa mudou à mão */ mudou?: number; por: string; nome: string; primeira?: boolean; telas: Record<string, TelaReuniao> }
export const NOME_TELA: Record<TelaReuniao['tipo'], string> = { capa: 'Abertura', numero: 'Número', lista: 'Lista', texto: 'Texto' }

export const telasDe = (a?: ApresReuniaoG | null): TelaReuniao[] => Object.entries(a?.telas ?? {}).filter(([, t]) => t && typeof t.t === 'string').sort((a, b) => Number(a[0]) - Number(b[0])).map(([, t]) => ({ ...t, l: t.l ? Object.values(t.l).filter(Boolean) : undefined }))
/** Só o que o banco aceita: sem tela vazia, sem linha vazia, no tamanho que cabe. */
export function guardarTelas(l: TelaReuniao[]): Record<string, TelaReuniao> {
  const ok = l.flatMap((x): TelaReuniao[] => {
    const t = x.t.trim().slice(0, 140), b = x.b?.trim().slice(0, 500), v = x.v?.trim().slice(0, 24), itens = (x.l ?? []).map((y) => y.trim().slice(0, 200)).filter(Boolean).slice(0, 12)
    return t ? [{ tipo: x.tipo, t, ...(b ? { b } : {}), ...(x.tipo === 'numero' && v ? { v } : {}), ...(x.tipo === 'lista' && itens.length ? { l: itens } : {}) }] : []
  })
  return Object.fromEntries(ok.slice(0, 30).map((x, k) => [k, x]))
}
/** As reuniões da mesma meta que vieram antes desta. */
export const primeiraDaMeta = (r: Pick<Reuniao, 'id' | 'meta' | 'quando'>, todas: Reuniao[], agora = Date.now()) => !todas.some((x) => x.id !== r.id && x.meta === r.meta && x.quando < r.quando && x.quando <= agora)
export const daMeta = (todas: Reuniao[], pid?: string) => (pid ? todas.filter((r) => r.meta === pid).sort((a, b) => b.quando - a.quando) : [])
/** Quem chamou, quem faz a ata, o chefe e o ADM montam e mudam. Depois de encerrada, quem faz a ata não mexe mais. */
export const mexeNaApres = (r: Pick<Reuniao, 'criador' | 'ata_de' | 'status'>, eu: Pick<Membro, 'id' | 'tipo' | 'adm'>) => r.criador === eu.id || ehChefe(eu.tipo) || Boolean(eu.adm) || (r.ata_de?.id === eu.id && r.status !== 'encerrada')

/** Quando o Nosso Time não consegue escrever na hora: a reunião nunca fica sem apresentação. */
export function telasSozinho(d: { assunto: string; quando: number; primeira: boolean; meta?: Pick<LeituraMeta, 'titulo' | 'curto' | 'hoje' | 'alvo' | 'prazo' | 'de'>; projs?: ProjetoG[] }): TelaReuniao[] {
  const m = d.meta, ps = (d.projs ?? []).slice(0, 6), l: TelaReuniao[] = [{ tipo: 'capa', t: m?.titulo ?? d.assunto, b: m ? `Até ${dataLonga(m.prazo)}.` : dataLonga(d.quando) }]
  if (m && m.de !== 'obra' && m.de !== 'projetos') l.push({ tipo: 'numero', t: m.curto, v: m.hoje, b: `${m.alvo.replace(/^meta/, 'A meta é')} até ${dataLonga(m.prazo)}.` })
  if (ps.length) l.push(d.primeira ? { tipo: 'lista', t: 'O que vamos fazer', l: ps.map((x) => x.i.titulo) } : { tipo: 'lista', t: 'Como está cada projeto', l: ps.map((x) => `${x.i.titulo}: ${x.l.feito}% feito`) })
  if (ps.length && d.primeira) l.push({ tipo: 'lista', t: 'Quem cuida de cada projeto', l: ps.map((x) => `${x.i.titulo}: ${Object.values(x.i.responsaveis ?? {}).join(', ') || x.i.responsavel_nome || 'falta escolher'}`) })
  return l
}
/** Já aconteceu coisa nova depois que ela foi escrita? Quem mudou à mão decide se quer escrever de novo. */
export function ficouVelha(a: ApresReuniaoG, projs: ProjetoG[] = []) {
  return projs.some((x) => Object.values(x.i.registros ?? {}).some((r) => r.em > a.em && ['etapa', 'etapa_nova', 'indice', 'fechamento', 'entrega'].includes(r.tipo)))
}
