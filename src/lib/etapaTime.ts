/*
 * Etapa com as tarefas de cada responsável (dono 27/12 13h18: "a etapa só avança quando todos concluir suas tarefas"; 17h07: modelo A,
 * uma estrada por pessoa). Vale para os projetos da Central. O cartão de itens/{id}/etapas é a ETAPA e cada linha dele é uma TAREFA, com
 * o dono em `de`. Assim a %, as provas e as fotos da conclusão da meta continuam saindo do mesmo lugar. Contas puras (sem firebase).
 *  - cartoes/{c}/fechada = { em, uid }: todos concluíram; trocar alguém depois não abre a etapa de novo;
 *  - cartoes/{c}/etapas/{e}/notas/{n}: o que a pessoa escreve e anexa, quantas vezes quiser, antes de concluir;
 *  - proxima: a etapa que vem, por sugestão (vale quando todos aprovam) ou definida em reunião (vale o que está na ata).
 */
import type { CartaoEtapas, Etapa, EtapaV } from './etapas'
import { responsaveisDe, type Item } from './modelo'

export type Origem = { jeito: 'sugestao' | 'reuniao'; em: number; reuniao?: string }
export type TarefaNova = { de: string; texto: string; ordem: number }
export type Proxima = {
  jeito: 'sugestao' | 'reuniao'; em: number; por: string; por_nome: string
  /** o que cada um disse que vai fazer */
  ideias?: Record<string, { texto: string; em: number }>
  titulo?: string; tarefas?: Record<string, TarefaNova>
  /** muda a cada texto novo; o aprovo guarda a versão que a pessoa leu */
  versao?: number
  aprovou?: Record<string, number>
  nao?: { uid: string; nome: string; motivo: string; em: number }
  reuniao?: string
}
export type Pessoinha = { id: string; nome: string }
export type Faixa = Pessoinha & { tarefas: EtapaV[]; feitas: number; tudo: boolean; /** ainda é responsável pelo projeto */ cuida: boolean }
export type EtapaT = { id: string; n: number; titulo: string; origem?: Origem; faixas: Faixa[]; tarefas: number; feitas: number; pronta: boolean }

export const MAX_TAREFAS = 6
export const EQUIPE = ''

/** Só o projeto da Central trabalha assim; o monitoramento de fora dela continua como estava. */
export const ehDoTime = (i: Pick<Item, 'plano' | 'formato'>) => Boolean(i.plano?.pid) && i.formato !== 'simples'
/** Quem tem tarefa em cada etapa: os responsáveis, nunca quem criou (dono 25/12). */
export const genteDo = (i: Pick<Item, 'responsaveis' | 'responsavel' | 'responsavel_nome' | 'criador'>): Pessoinha[] =>
  Object.entries(responsaveisDe(i)).filter(([id]) => id !== i.criador).map(([id, nome]) => ({ id, nome: nome || 'Responsável' }))

/** A etapa terminou? Todos os responsáveis têm tarefa e todas estão concluídas. Etapa antiga, sem dono nas tarefas, só pede tudo feito. */
export function etapaCompleta(c: Pick<CartaoEtapas, 'etapas'> | undefined, gente: Pessoinha[]): boolean {
  const ts = Object.values(c?.etapas ?? {}).filter(Boolean)
  if (!ts.length || ts.some((t) => !t.feito)) return false
  return !ts.some((t) => t.de) || gente.every((p) => ts.some((t) => t.de === p.id))
}
const porOrdem = (a: [string, { ordem: number }], b: [string, { ordem: number }]) => a[1].ordem - b[1].ordem || (a[0] < b[0] ? -1 : 1)

export function etapasDoTime(i: Pick<Item, 'etapas' | 'responsaveis' | 'responsavel' | 'responsavel_nome' | 'criador'>): EtapaT[] {
  const gente = genteDo(i)
  return Object.entries(i.etapas?.cartoes ?? {}).filter(([, c]) => c && typeof c.titulo === 'string').sort(porOrdem).map(([id, c], k) => {
    const ts: EtapaV[] = (Object.entries(c.etapas ?? {}) as [string, Etapa][]).filter(([, t]) => t && typeof t.texto === 'string').sort(porOrdem).map(([tid, t], j) => ({ ...t, id: tid, cartao: id, n: j + 1 }))
    const pronta = Boolean(c.fechada) || etapaCompleta(c, gente), donos = new Map<string, string>()
    // na etapa que já passou aparece quem trabalhou nela; na de agora, todos os responsáveis, mesmo sem tarefa ainda
    if (!pronta && !(ts.length && ts.every((t) => !t.de))) for (const p of gente) donos.set(p.id, p.nome)
    for (const t of ts) { const d = t.de ?? EQUIPE; if (!donos.has(d)) donos.set(d, d === EQUIPE ? 'Equipe' : gente.find((p) => p.id === d)?.nome ?? t.feito?.nome ?? 'Quem saiu') }
    const faixas = [...donos].map(([uid, nome]): Faixa => {
      const l = ts.filter((t) => (t.de ?? EQUIPE) === uid), feitas = l.filter((t) => t.feito).length
      return { id: uid, nome, tarefas: l, feitas, tudo: l.length > 0 && feitas === l.length, cuida: uid === EQUIPE || gente.some((p) => p.id === uid) }
    })
    return { id, n: k + 1, titulo: c.titulo, origem: c.origem, faixas, tarefas: ts.length, feitas: ts.filter((t) => t.feito).length, pronta }
  })
}
/** A etapa de agora: a primeira que ainda não terminou. Sem nenhuma, falta definir a próxima. */
export const etapaDeAgora = (l: EtapaT[]) => l.find((e) => !e.pronta)

const o1 = (n: string) => n.trim().split(/\s+/)[0]
const juntar = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} e ${l[l.length - 1]}`)
export const nomesCurtos = (l: Pessoinha[]) => juntar(l.map((p) => o1(p.nome)))
/** Quem falta para a etapa passar: sem tarefa ainda, ou com tarefa aberta. */
export function quemFalta(e: EtapaT) {
  const abertos = e.pronta ? [] : e.faixas.filter((f) => !f.tudo)
  return { criar: abertos.filter((f) => !f.tarefas.length), concluir: abertos.filter((f) => f.tarefas.length > 0) }
}
export function fraseDaEtapa(e: EtapaT, eu: string): string {
  if (e.pronta) return e.faixas.length > 1 ? 'Todos concluíram as suas tarefas.' : 'As tarefas foram concluídas.'
  const { criar, concluir } = quemFalta(e), minha = e.faixas.find((f) => f.id === eu)
  if (minha && !minha.tarefas.length) return 'Ponha as suas tarefas nesta etapa.'
  if (criar.length) return `${nomesCurtos(criar)} ainda ${criar.length === 1 ? 'vai pôr as tarefas' : 'vão pôr as tarefas'}.`
  if (concluir.length === 1 && concluir[0].id === eu) return e.faixas.length > 1 ? 'Só falta você para a etapa avançar.' : 'Conclua as tarefas para a etapa avançar.'
  return concluir.length === 1 ? `Falta ${o1(concluir[0].nome)} para a etapa avançar.` : `Faltam ${nomesCurtos(concluir)} para a etapa avançar.`
}

/* ------------------------------------------------------------------ a próxima etapa */
/** "Publicar o calendário; avisar as unidades" vira uma tarefa por linha ou por ponto e vírgula. O número da frente sai. */
export const tarefasDoTexto = (t: string) => t.split(/\n|;/).map((l) => l.replace(/^\s*(?:\d{1,2}\s*[.)ºª-]|[-•*])\s*/, '').trim().replace(/\.$/, '')).filter((l) => l.length >= 3).slice(0, MAX_TAREFAS).map((l) => l.charAt(0).toUpperCase() + l.slice(1, 200))
/** Montagem simples, com as palavras de cada um, quando o Nosso Time não consegue escrever na hora. */
export function montarSozinho(gente: Pessoinha[], ideias: Proxima['ideias']): { titulo: string; tarefas: Omit<TarefaNova, 'ordem'>[] } {
  const tarefas = gente.flatMap((p) => tarefasDoTexto(ideias?.[p.id]?.texto ?? '').map((texto) => ({ de: p.id, texto })))
  return { titulo: (tarefas[0]?.texto ?? 'Próxima etapa').slice(0, 60), tarefas }
}
export const lerTarefas = (p?: Pick<Proxima, 'tarefas'> | null) => Object.entries(p?.tarefas ?? {}).filter(([, t]) => t && typeof t.texto === 'string').sort(porOrdem).map(([id, t]) => ({ ...t, id }))
export const guardarTarefas = (l: Omit<TarefaNova, 'ordem'>[]): Record<string, TarefaNova> => Object.fromEntries(l.filter((t) => t.texto.trim()).map((t, k) => ['t' + (k + 1), { de: t.de, texto: t.texto.trim().slice(0, 200), ordem: k + 1 }]))
/** '' quando a etapa pode ser proposta; senão, o que falta. */
export function erroDaProposta(titulo: string, tarefas: Omit<TarefaNova, 'ordem'>[], gente: Pessoinha[]): string {
  if (titulo.trim().length < 3) return 'Dê um nome para a etapa.'
  const sem = gente.filter((p) => !tarefas.some((t) => t.de === p.id && t.texto.trim()))
  return sem.length ? `Falta pôr tarefa para ${nomesCurtos(sem)}.` : ''
}
/** Vale quando todos os responsáveis aprovaram. */
export const faltaAprovar = (p: Pick<Proxima, 'aprovou' | 'versao'>, gente: Pessoinha[]) => gente.filter((g) => !p.versao || p.aprovou?.[g.id] !== p.versao)
export const passouATodos = (p: Pick<Proxima, 'aprovou' | 'versao'>, gente: Pessoinha[]) => gente.length > 0 && !faltaAprovar(p, gente).length
/** A proposta vira a etapa, com a tarefa de cada um. */
export function virarEtapa(p: Proxima, ordem: number, agora = Date.now()): CartaoEtapas {
  return {
    titulo: (p.titulo ?? 'Próxima etapa').trim().slice(0, 80), ordem, origem: { jeito: p.jeito, em: agora, ...(p.reuniao ? { reuniao: p.reuniao } : {}) },
    etapas: Object.fromEntries(lerTarefas(p).map((t, k) => ['t' + (k + 1), { texto: t.texto, ordem: k + 1, de: t.de, criado_por: p.por }])),
  }
}

/* ------------------------------------------------------------------ trocar integrante */
/** O que muda no projeto quando `sai` dá lugar a `entra`: herda as tarefas abertas; o que já foi concluído continua no nome de quem fez. */
export function mudancasDaTroca(i: Pick<Item, 'etapas' | 'proxima'>, sai: string, entra?: string): Record<string, unknown> {
  const mud: Record<string, unknown> = {}
  for (const [c, card] of Object.entries(i.etapas?.cartoes ?? {})) for (const [t, x] of Object.entries(card?.etapas ?? {})) if (x?.de === sai && !x.feito) mud[`etapas/cartoes/${c}/etapas/${t}/de`] = entra ?? null
  const p = i.proxima
  if (!p) return mud
  if (p.ideias?.[sai]) mud[`proxima/ideias/${sai}`] = null
  if (p.aprovou) mud['proxima/aprovou'] = null
  if (p.versao) mud['proxima/versao'] = Math.max(Date.now(), p.versao + 1) // texto novo, todos aprovam de novo
  for (const [k, t] of Object.entries(p.tarefas ?? {})) if (t.de === sai) { if (entra) mud[`proxima/tarefas/${k}/de`] = entra; else mud[`proxima/tarefas/${k}`] = null }
  return mud
}
