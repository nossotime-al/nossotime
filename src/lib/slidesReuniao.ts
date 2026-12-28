/*
 * Apresentação da reunião das metas (dono 27/12: "todo o andamento das tarefas e etapas já concluídas, o próximo passo e a pauta da atual;
 * o gestor também pode focar em um assunto específico"). Contas puras, sem banco e sem tela: o que entra em cada slide.
 */
import { lerDecisao, situacaoProjeto } from './arvore'
import { listaCartoes, pctCartao } from './etapas'
import type { ProjetoG } from './gestao'
import type { LeituraMeta } from './metaCentral'
import type { Item } from './modelo'
import { telasDe, type ApresReuniaoG, type TelaReuniao } from './apresReuniao'

export type LinhaPauta = { t: string; ponto?: string; quem?: string; /** o que trava, quando o assunto é um projeto */ causa?: string }
export type Parada = { t: string; e: 'pronta' | 'agora' | 'depois'; /** quando ficou pronta */ data?: string; falta?: string }
export type LinhaLista = { t: string; d: string; e: 'bom' | 'reg' | 'pes'; v?: string }
export type Slide =
  | { tipo: 'andamento'; k: string; titulo: string[]; sub: string; paradas: Parada[]; valor: string; quem: string; antes: number; depois: number; prontas: number }
  | { tipo: 'lista'; k: string; titulo: string; sub: string; linhas: LinhaLista[] }
  | { tipo: 'pauta'; k: string; titulo: string; sub: string; hora: string; dia: string; linhas: (LinhaPauta & { n: number })[] }
  /** dono 28/12: a tela escrita para esta reunião */ | { tipo: 'tela'; k: string; x: TelaReuniao }
  | { tipo: 'assunto'; k: string; n: number; de: number; linha: LinhaPauta }

export const MODELOS_REUNIAO = [{ id: 'caminho', nome: 'Caminho' }, { id: 'cartas', nome: 'Cartas' }, { id: 'letreiro', nome: 'Letreiro' }] as const
export type ModeloReuniao = (typeof MODELOS_REUNIAO)[number]['id']
/** Escolha do dono em 27/12: o Caminho já vem marcado. */
export const MODELO_PADRAO: ModeloReuniao = 'caminho'
export const ehModelo = (x?: string | null): x is ModeloReuniao => MODELOS_REUNIAO.some((m) => m.id === x)

const FUSO = 'America/Maceio'
export const diaMes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'long' })
const NUM = ['Nenhuma', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez']
const porPagina = <T,>(l: T[], n: number) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n))
const paginas = (i: number, n: number) => (n > 1 ? ` (${i + 1} de ${n})` : '')
/** Assunto preenchido: já diz o que precisa ser decidido. */
export const preenchido = (a: { ponto?: string }) => Boolean(a.ponto?.trim())

/** As paradas do projeto: as fases; quando a equipe não dividiu em fases, as próprias etapas. */
export function paradasDe(x: ProjetoG): { l: Parada[]; valor: string } {
  const cs = listaCartoes(x.i.etapas).filter((c) => c.etapas.length), valor = `${x.l.feito}%`
  const ultimo = (l: { feito?: { em: number } }[]) => { const t = Math.max(0, ...l.map((e) => e.feito?.em ?? 0)); return t ? diaMes(t) : undefined }
  const base: { t: string; pronta: boolean; data?: string; falta?: string; pct?: number }[] = cs.length > 1
    ? cs.map((c) => { const f = c.etapas.length - c.feitas; return { t: c.titulo, pronta: !f, data: f ? undefined : ultimo(c.etapas), falta: `${f === 1 ? 'Falta uma etapa' : `Faltam ${f} etapas`} de ${c.etapas.length}`, pct: pctCartao(c) } })
    : (cs[0]?.etapas ?? []).map((e) => ({ t: e.texto, pronta: Boolean(e.feito), data: ultimo([e]) }))
  const agora = base.findIndex((p) => !p.pronta)
  return { l: base.map((p, i) => ({ t: p.t, e: p.pronta ? 'pronta' : i === agora ? 'agora' : 'depois', data: p.data, falta: i === agora ? p.falta : undefined })), valor: agora >= 0 && base[agora].pct != null ? `${base[agora].pct}%` : valor }
}
function andamento(x: ProjetoG, m: LeituraMeta | undefined): Slide {
  const { l, valor } = paradasDe(x), prontas = l.filter((p) => p.e === 'pronta').length, agora = l.findIndex((p) => p.e === 'agora')
  const sub = m ? `${x.i.titulo}. ${m.titulo}: hoje ${m.hoje}, ${m.alvo}.` : x.i.titulo
  // cabem cinco paradas: as últimas prontas, a de agora e a próxima
  const c = agora < 0 ? l.length - 1 : agora, de = Math.max(0, c - 3), ate = Math.min(l.length, Math.max(c + 2, de + 5))
  // dividido em fases, fala em fases: "etapas" são as tarefas de dentro delas
  const fases = listaCartoes(x.i.etapas).filter((c) => c.etapas.length).length > 1, um = fases ? 'fase' : 'etapa'
  const p1 = !l.length ? ['A equipe ainda vai', 'montar as etapas.'] : agora < 0 ? ['Tudo pronto.', `${l.length === 1 ? `A ${um} foi entregue.` : `As ${l.length} ${um}s foram entregues.`}`]
    : [prontas ? `${NUM[prontas] ?? prontas} ${prontas === 1 ? `${um} pronta.` : `${um}s prontas.`}` : `A primeira ${um} está em curso.`, prontas === l.length - 1 ? `A última está em ${valor}.` : prontas ? `A de agora está em ${valor}.` : `Já está em ${valor}.`]
  // sem fases, a etapa ou está pronta ou não está: a % é do projeto todo
  if (l.length && agora >= 0 && !l[agora].falta) p1[1] = `O projeto está em ${valor}.`
  return { tipo: 'andamento', k: 'and-' + x.i.id, titulo: p1, sub, paradas: l.slice(de, ate), valor: l.length ? valor : '', quem: x.i.responsavel_nome ?? '', antes: de, depois: l.length - ate, prontas }
}

export type DadosSlides = { /** a apresentação própria desta reunião */ apres?: ApresReuniaoG; /** já aconteceu: fica só o que foi mostrado nela */ encerrada?: boolean; quando: number; assunto: string; pauta: LinhaPauta[]; /** quem preenche a pauta */ preenche?: string; /** vazio para quem não vê as metas */ projs?: ProjetoG[]; meta?: LeituraMeta; /** decisões das reuniões passadas */ antes?: Item[]; ultima?: number }

export function slidesDaPauta(d: DadosSlides, agora = Date.now()): Slide[] {
  const hoje = diaMes(d.quando) === diaMes(agora) && Math.abs(d.quando - agora) < 864e5, dt = new Date(d.quando)
  const cab = { titulo: hoje ? 'Pauta de hoje' : 'Pauta', sub: d.assunto.replace(/^Reunião de monitoramento: /, ''), hora: dt.toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }), dia: dt.toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'long', day: 'numeric', month: 'long' }) }
  const l = d.pauta.map((p, i) => ({ ...p, n: i + 1 })), pg = porPagina(l, 4)
  return [...pg.map((x, i): Slide => ({ tipo: 'pauta', k: 'pauta-' + i, ...cab, titulo: cab.titulo + paginas(i, pg.length), linhas: x })),
    ...l.map((x): Slide => ({ tipo: 'assunto', k: 'as-' + x.n, n: x.n, de: l.length, linha: x }))]
}
export function slidesDaReuniao(d: DadosSlides, agora = Date.now()): Slide[] {
  const escritas = telasDe(d.apres).map((x, i): Slide => ({ tipo: 'tela', k: 'tela-' + i, x }))
  // a primeira reunião fala do objetivo; a que já aconteceu fica como foi. Nas outras entra também o andamento de hoje, ao vivo
  if (escritas.length && (d.apres!.primeira || d.encerrada)) return [...escritas, ...slidesDaPauta(d, agora)]
  const ps = d.projs ?? [], s: Slide[] = [...escritas]
  const graves = [...ps].sort((a, b) => 'pes reg bom'.indexOf(situacaoProjeto(a, agora).e) - 'pes reg bom'.indexOf(situacaoProjeto(b, agora).e) || a.l.feito - b.l.feito)
  if (ps.length > 1) {
    const pg = porPagina(graves, 5)
    pg.forEach((x, i) => s.push({ tipo: 'lista', k: 'projs-' + i, titulo: (d.meta?.titulo ?? 'Como estão os projetos') + paginas(i, pg.length), sub: d.meta ? `Hoje ${d.meta.hoje}, ${d.meta.alvo}. São ${ps.length} projetos.` : `São ${ps.length} projetos, do que mais precisa de atenção ao que vai bem.`, linhas: x.map((y) => { const z = situacaoProjeto(y, agora); return { t: y.i.titulo, d: z.t, e: z.e, v: y.l.feito + '%' } }) }))
  }
  // cada projeto com o seu caminho; com muitos, os seis que mais precisam (todos já estão na lista acima)
  graves.slice(0, 6).forEach((x) => s.push(andamento(x, ps.length === 1 ? d.meta : undefined)))
  const feitas = ps.flatMap((x) => listaCartoes(x.i.etapas).flatMap((c) => c.etapas).filter((e) => e.feito).map((e) => ({ t: e.texto, em: e.feito!.em, por: e.feito!.nome }))).sort((a, b) => b.em - a.em)
  if (feitas.length && !escritas.length) {
    const novas = d.ultima ? feitas.filter((e) => e.em > d.ultima!).length : 0, pg = porPagina(feitas.slice(0, 15), 5)
    pg.forEach((x, i) => s.push({ tipo: 'lista', k: 'feitas-' + i, titulo: (feitas.length === 1 ? 'Uma etapa concluída' : `${feitas.length} etapas concluídas`) + paginas(i, pg.length), sub: novas ? `${novas === 1 ? 'Uma delas' : `${novas} delas`} desde a última reunião.` : feitas.length > 15 ? 'As 15 mais novas.' : 'Da mais nova para a mais antiga.', linhas: x.map((e) => ({ t: e.t, d: `Pronta em ${diaMes(e.em)}${e.por ? `, por ${e.por}` : ''}`, e: 'bom' })) }))
  }
  const antes = d.antes ?? []
  if (antes.length) {
    const ok = antes.filter((i) => lerDecisao(i, agora).k === 'cumprida').length, pg = porPagina(antes.slice(0, 10), 5)
    pg.forEach((x, i) => s.push({ tipo: 'lista', k: 'antes-' + i, titulo: 'O que foi combinado antes' + paginas(i, pg.length), sub: `${ok} de ${antes.length} ${ok === 1 ? 'cumprida' : 'cumpridas'}.`, linhas: x.map((y) => { const z = lerDecisao(y, agora); return { t: y.titulo, d: [y.responsavel_nome, z.t].filter(Boolean).join('. '), e: z.e } }) }))
  }
  return [...s, ...slidesDaPauta(d, agora)]
}
