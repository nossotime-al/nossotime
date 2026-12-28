/*
 * Concluir a meta e guardar a história da gestão (dono 27/12 13h: "Definir como uma meta vai ser concluída! E ter um histórico das metas").
 * Ele escolheu "O Nosso Time avisa e o chefe confirma": a meta bate o número, termina os projetos ou chega ao prazo, o chefe recebe o aviso,
 * confere e conclui com a senha. A conclusão é uma foto de como terminou (planos/{pid}/conclusao): número, texto, projetos e fotos escolhidas.
 * Assim o histórico não muda quando o projeto vai para o arquivo ou o dado público se atualiza. Contas puras, conferidas em scripts/travas.mjs.
 */
import type { LeituraMeta, MetaDoPlano, Numero } from './metaCentral'
import type { ProjetoG } from './gestao'
import type { Plano } from './plano'
import type { Analise } from './analiseMeta'

export type Resultado = 'cumprida' | 'parte' | 'nao'
export type Motivo = 'alcancou' | 'projetos' | 'prazo'
export type FotoMeta = { url: string; nome?: string; em: number; /** projeto de onde veio */ de?: string }
export type Conclusao = {
  res: Resultado; /** quando a meta terminou de verdade: é o que põe ela no ano */ quando: number
  em: number; por: string; quem: string; texto: string; desde: number; prazo: number; hoje: string; alvo: string
  numero?: { u: MetaDoPlano['u']; casas: number; base: number; meta: number; fim: number }
  /** o caminho do número, quando ele foi informado no meio */ pontos?: Record<string, { em: number; v: number }>
  antes?: FotoMeta; depois?: FotoMeta; fotos?: Record<string, FotoMeta>; docs?: number
  projetos?: Record<string, { t: string; quem?: string; feito: number }>
}
/** Fase que passou (dono 27/12 13h18: "se o índice melhorou, as etapas e histórico vira fase 2, e ali nasce de novo"): fica em planos/{pid}/fases/{n}. */
export type Fase = Conclusao & { n: number; /** a análise do time daquela fase */ analise?: Analise; apresentacao?: Plano['apresentacao'] }
export const fasesDe = (p: Pick<Plano, 'fases'>) => Object.values(p.fases ?? {}).filter(Boolean).sort((a, b) => a.n - b.n)
/** O que vale na fase nova: o mesmo número, partindo de onde a outra terminou. Projeto entregue fica na história; o aberto continua. */
export function novaFase(p: Plano, c: Conclusao, novo: { meta: number | null; prazo: number; m?: MetaDoPlano }, agora: number, fechados: string[]): Record<string, unknown> {
  const n = fasesDe(p).length + 1, base = c.numero?.fim, m = novo.m ?? p.meta, mud: Record<string, unknown> = { [`fases/f${n}`]: { ...c, n, ...(p.analise ? { analise: p.analise } : {}), ...(p.apresentacao ? { apresentacao: p.apresentacao } : {}) }, analise: null, apresentacao: null, prazo: novo.prazo, adiada: null, aviso_conclusao: null, em: agora }
  if (m && m.de !== 'obra' && base != null && novo.meta != null) mud.meta = { ...m, base, meta: novo.meta, sentido: novo.meta < base ? 'descer' : novo.meta > base ? 'subir' : m.sentido, desde: agora, atual: m.de === 'mao' ? base : undefined, leituras: undefined }
  for (const [g, pr] of Object.entries(p.programas ?? {})) for (const id of Object.keys(pr.itens ?? {})) if (fechados.includes(id)) mud[`programas/${g}/itens/${id}`] = null
  return mud
}
/** Sugestão para a fase nova: mais um passo do mesmo tamanho, ou a mesma meta se ela ainda não foi alcançada. */
export function metaSugerida(n: NonNullable<Conclusao['numero']>, alcancada: boolean): number {
  if (!alcancada) return n.meta
  const v = Number((n.fim + (n.fim - n.base) / 2).toFixed(n.casas)); return n.u === '%' ? Math.max(0, Math.min(100, v)) : Math.max(0, v)
}
export type Adiada = { em: number; motivo: Motivo }

const DIA = 864e5
/**
 * Dono 28/12: "mesmo que ele chegue na meta alcançada no início ou na metade, a finalização daquela meta cabe ao chefe que criou".
 * Devolve quem finaliza; null = quem criou não é mais chefe daqui, e aí vale qualquer chefe da pasta. A mesma regra está em scripts/regras.mjs.
 */
export function quemFinaliza(p: Pick<Plano, 'por' | 'aprovado_por'>, membros: { id: string; nome: string; ativo?: boolean; tipo: string }[]): { id: string; nome: string } | null {
  const chefe = (id?: string) => membros.find((m) => m.id === id && m.ativo === true && ['secretario', 'prefeito', 'vice_prefeito'].includes(m.tipo))
  return chefe(p.por) ?? chefe(p.aprovado_por) ?? null
}
export const NOME_RES: Record<Resultado, string> = { cumprida: 'Cumprida', parte: 'Cumprida em parte', nao: 'Não cumprida' }

/* ------------------------------------------------------------------ quando perguntar ao chefe */
/** Por que esta meta já pode ser concluída. null = ainda está em andamento. */
export function motivoDeConcluir(m: Pick<LeituraMeta, 'alcancada' | 'prazo'>, status: string[], agora = Date.now()): Motivo | null {
  if (m.alcancada) return 'alcancou'
  if (status.length && status.every((s) => s === 'resolvido')) return 'projetos'
  return m.prazo < agora ? 'prazo' : null
}
/** "Ainda não, seguir medindo" cala o aviso por 30 dias, a não ser que o motivo mude. */
export const pedeConclusao = (motivo: Motivo | null, adiada?: Adiada, agora = Date.now()) => Boolean(motivo && !(adiada && adiada.motivo === motivo && agora - adiada.em < 30 * DIA))
export const fraseDoMotivo = (motivo: Motivo, nome: string) => (motivo === 'alcancou' ? `A meta “${nome}” foi alcançada.` : motivo === 'projetos' ? `Os projetos de “${nome}” terminaram.` : `O prazo de “${nome}” passou.`)
/** O que o Nosso Time sugere; quem decide é o chefe. */
export function resultadoSugerido(m: Pick<LeituraMeta, 'alcancada' | 'rumo' | 'de'>): Resultado {
  if (m.alcancada) return 'cumprida'
  return (m.rumo ?? 0) >= 50 ? 'parte' : 'nao'
}
/** Quando ela terminou: a última entrega dos projetos, o prazo que passou ou hoje. */
export function quandoTerminou(motivo: Motivo | null, prazo: number, entregas: number[], porProjetos: boolean, agora = Date.now()): number {
  if (entregas.length && (motivo === 'projetos' || (motivo === 'alcancou' && porProjetos))) return Math.min(agora, Math.max(...entregas))
  return motivo === 'prazo' ? Math.min(prazo, agora) : agora
}

/* ------------------------------------------------------------------ fotos separadas dos documentos */
const NOME_DE_DOC = /(^|[^a-z])(scan|digitaliza|doc|documento|oficio|memorando|nota|recibo|contrato|edital|planilha|portaria|certidao|ata|print|screenshot|captura)([^a-z]|$)/
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
/** Arquivo que não é imagem, ou imagem com nome de documento. */
export const nomeDeDocumento = (a: { nome?: string; tipo?: string }) => !(a.tipo ?? '').startsWith('image/') || NOME_DE_DOC.test(semAcento(a.nome ?? ''))
/** Papel fotografado ou digitalizado: quase tudo claro e sem cor. Recebe os pontos RGBA da imagem reduzida. */
export function pareceDocumento(px: ArrayLike<number>): boolean {
  let papel = 0, n = 0
  for (let i = 0; i + 3 < px.length; i += 4) { const a = Math.max(px[i], px[i + 1], px[i + 2]), b = Math.min(px[i], px[i + 1], px[i + 2]); n++; if (a > 168 && a - b < 30) papel++ }
  return n > 0 && papel / n > 0.62
}
/** Escolha de partida: a mais antiga, a mais nova e outras espalhadas no tempo e nos projetos. O chefe troca, tira e acrescenta. */
export function escolherFotos(l: FotoMeta[], max = 8): { antes?: FotoMeta; depois?: FotoMeta; fotos: FotoMeta[] } {
  const f = [...new Map(l.map((x) => [x.url, x])).values()].sort((a, b) => a.em - b.em)
  if (f.length <= max) return { ...(f.length > 1 ? { antes: f[0] } : {}), ...(f.length ? { depois: f[f.length - 1] } : {}), fotos: f }
  const fotos = Array.from({ length: max }, (_, k) => f[Math.round((k * (f.length - 1)) / (max - 1))])
  return { antes: f[0], depois: f[f.length - 1], fotos: [...new Map(fotos.map((x) => [x.url, x])).values()] }
}

/* ------------------------------------------------------------------ a foto de como terminou */
export function numeroDaMeta(p: Plano, numeros: Numero[], publicas?: Record<string, { meta: number; base: number }> | null): Conclusao['numero'] {
  const m = p.meta, k = p.indicador ?? (m && m.de !== 'mao' && m.de !== 'obra' ? m.k : undefined), n = numeros.find((x) => x.id === k), pub = k ? publicas?.[k] : undefined
  if (m && m.de !== 'obra') { const fim = m.de === 'mao' ? m.atual ?? m.base : n?.atual; return fim == null ? undefined : { u: m.u, casas: m.casas, base: m.base, meta: m.meta, fim } }
  return n && pub && n.atual != null ? { u: n.u, casas: n.casas, base: pub.base, meta: pub.meta, fim: n.atual } : undefined
}
const diaMes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
/** O texto de partida, que o chefe revisa, muda ou apaga. */
export function textoSugerido(m: Pick<LeituraMeta, 'hoje' | 'alvo' | 'desde' | 'prazo'>, c: { quando: number; numero?: string; projetos: string[]; feitos: number; /** o prazo passou sem chegar */ faltou?: boolean }): string {
  const d = Math.round((m.prazo - c.quando) / DIA), folga = d > 0 ? `, ${d} ${d === 1 ? 'dia' : 'dias'} antes do prazo` : d < 0 ? `, ${-d} ${d === -1 ? 'dia' : 'dias'} depois do prazo` : ', no prazo'
  const n = c.projetos.length
  return [`Começou em ${diaMes(m.desde)}${c.numero ? ` com ${c.numero}` : ''} e ${c.faltou ? `chegou a ${m.hoje} no fim do prazo, em ${diaMes(c.quando)}` : `terminou em ${diaMes(c.quando)}${folga}`}.`, n ? (n === 1 ? `O projeto foi ${c.projetos[0]}.` : `${c.feitos} de ${n} projetos foram entregues.`) : ''].filter(Boolean).join(' ')
}
/** A meta dos Dados públicos que já foi concluída não volta para a lista enquanto não for refeita. */
export const jaConcluida = (planos: Pick<Plano, 'estado' | 'indicador' | 'conclusao'>[], k: string, metaEm: number) =>
  planos.some((p) => p.estado === 'concluida' && p.indicador === k && (p.conclusao?.em ?? 0) >= metaEm)

/* ------------------------------------------------------------------ os anos e o ciclo de cada chefe */
/** Quem chefiou a pasta e de quando a quando. O Time ADM grava em orgaos/{org}/ciclos. */
export type Ciclo = { id: string; uid?: string; nome: string; tipo?: string; inicio: number; fim?: number }
export type Periodo = { k: string; nome: string; ini: number; fim: number; ano: boolean }
const comecoDoAno = (a: number) => new Date(a, 0, 1).getTime()
export function doAno(a: number): Periodo { return { k: String(a), nome: String(a), ini: comecoDoAno(a), fim: comecoDoAno(a + 1) - 1, ano: true } }
/** O ciclo que abre primeiro: o de quem está olhando; senão, o de quem está no cargo; senão, o último. */
export function cicloDeQuem(l: Ciclo[], uid: string, agora = Date.now()): Ciclo | undefined {
  const o = [...l].sort((a, b) => b.inicio - a.inicio)
  return o.find((c) => c.uid === uid) ?? o.find((c) => c.inicio <= agora && (c.fim ?? Infinity) >= agora) ?? o[0]
}
/** Os anos que aparecem para escolher: os do ciclo ou, sem ciclo, os que têm história, sempre com o de hoje. */
export function anosDe(quandos: number[], ciclo?: Ciclo, agora = Date.now()): number[] {
  const hoje = new Date(agora).getFullYear(), l = quandos.map((t) => new Date(t).getFullYear())
  const a = ciclo ? new Date(ciclo.inicio).getFullYear() : Math.min(hoje, ...l), b = ciclo ? Math.max(a, new Date(ciclo.fim ?? agora).getFullYear()) : Math.max(hoje, ...l)
  return Array.from({ length: Math.min(12, b - a + 1) }, (_, k) => b - Math.min(12, b - a + 1) + 1 + k)
}
export function periodoInteiro(quandos: number[], ciclo?: Ciclo, agora = Date.now()): Periodo {
  const an = anosDe(quandos, ciclo, agora), ini = ciclo?.inicio ?? comecoDoAno(an[0]), fim = ciclo?.fim ?? comecoDoAno(an[an.length - 1] + 1) - 1
  return { k: 'tudo', nome: 'Tudo', ini, fim: Math.max(fim, ini + DIA), ano: false }
}
/** O ano dentro do ciclo: quem entrou em agosto só responde de agosto em diante. */
export const recortar = (p: Periodo, c?: Ciclo): Periodo => (c ? { ...p, ini: Math.max(p.ini, c.inicio), fim: Math.min(p.fim, c.fim ?? Infinity) } : p)

/* ------------------------------------------------------------------ o mapa: cada área é uma estrada e cada meta é uma parada */
export type MetaNoMapa = { id: string; org?: string; titulo: string; faixa: string; quando: number; res: Resultado | 'aberta'; valor: string }
export const noPeriodo = (l: MetaNoMapa[], p: Periodo) => l.filter((m) => m.quando >= p.ini && m.quando <= p.fim).sort((a, b) => a.quando - b.quando)
export const contarRes = (l: MetaNoMapa[]) => ({ cumprida: l.filter((m) => m.res === 'cumprida').length, parte: l.filter((m) => m.res === 'parte').length, nao: l.filter((m) => m.res === 'nao').length, aberta: l.filter((m) => m.res === 'aberta').length })
/** Faixas em ordem de quem mais concluiu; dentro delas, as metas no tempo. */
export function faixasDe(l: MetaNoMapa[]): { nome: string; metas: MetaNoMapa[] }[] {
  const g = new Map<string, MetaNoMapa[]>()
  for (const m of l) g.set(m.faixa, [...(g.get(m.faixa) ?? []), m])
  const peso = (x: MetaNoMapa[]) => x.filter((m) => m.res !== 'aberta').length
  return [...g].map(([nome, metas]) => ({ nome, metas })).sort((a, b) => peso(b.metas) - peso(a.metas) || a.nome.localeCompare(b.nome, 'pt-BR'))
}
export type Parada = { x: number; /** onde vai o nome; null = não coube, aparece ao tocar */ lado: 'cima' | 'baixo' | null; ini: number; larg: number; alinha: 'left' | 'center' | 'right' }
/** Onde cada nome cabe sem passar por cima de outro: em cima, embaixo ou, se não couber, só a parada. x e W em pontos da tela. */
export function arrumarFaixa(l: { x: number; texto: string }[], W: number, letra = 7.6, max = 210): Parada[] {
  const cheio: Record<'cima' | 'baixo', [number, number][]> = { cima: [], baixo: [] }
  return l.map(({ x, texto }) => {
    const larg = Math.min(max, W, Math.ceil(texto.length * letra) + 12)
    for (const lado of ['cima', 'baixo'] as const) for (const alinha of ['center', 'right', 'left'] as const) {
      const ini = alinha === 'center' ? x - larg / 2 : alinha === 'right' ? Math.min(x - larg + 16, W - larg) : Math.max(x - 16, 0)
      if (ini < 0 || ini + larg > W || cheio[lado].some(([a, b]) => ini < b + 10 && ini + larg > a - 10)) continue
      cheio[lado].push([ini, ini + larg]); return { x, lado, ini, larg, alinha }
    }
    return { x, lado: null, ini: x, larg: 0, alinha: 'center' as const }
  })
}
const POR_EXTENSO = ['nenhuma', 'uma', 'duas', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze']
const ext = (n: number) => POR_EXTENSO[n] ?? String(n)
export function fraseDoAno(l: MetaNoMapa[], quando: string): string {
  const c = contarRes(l), fim = c.cumprida + c.parte + c.nao
  if (!fim) return `${quando}, nenhuma meta foi concluída ainda.`
  if (c.cumprida === fim) return `${quando}, ${fim === 1 ? 'a meta concluída foi cumprida' : `as ${ext(fim)} metas concluídas foram cumpridas`}.`
  return `${quando}, ${ext(c.cumprida)} de ${ext(fim)} metas ${c.cumprida === 1 ? 'foi cumprida' : 'foram cumpridas'}.`
}
/** Área da meta: para o topo, a secretaria que cuida; para o Secretário, o tipo dela. */
export function faixaDaMeta(p: Plano, topo: boolean, nomes: Record<string, string>, daqui: string): string {
  if (!topo) return p.meta?.de === 'obra' ? 'Obras' : p.meta || p.indicador ? 'Números' : 'Projetos'
  const fora = [...new Set(Object.values(p.fora ?? {}))]
  return (fora.length === 1 && nomes[fora[0]]) || daqui
}
/** O traçado da meta, do começo ao fim, em pontos de 0 a 100 (y cresce para baixo). */
export function tracado(c: Pick<Conclusao, 'desde' | 'quando' | 'numero' | 'pontos'>): { x: number; y: number; em: number; v?: number }[] {
  const n = c.numero, dur = Math.max(1, c.quando - c.desde)
  if (!n) return [{ x: 0, y: 82, em: c.desde }, { x: 100, y: 22, em: c.quando }]
  const meio = Object.values(c.pontos ?? {}).filter((p) => p.em > c.desde + dur * 0.08 && p.em < c.quando - dur * 0.08).sort((a, b) => a.em - b.em).slice(-6)
  const vs = [n.base, n.fim, n.meta, ...meio.map((p) => p.v)], lo = Math.min(...vs), hi = Math.max(...vs), y = (v: number) => (hi === lo ? 50 : 82 - ((v - lo) / (hi - lo)) * 60)
  return [{ x: 0, y: y(n.base), em: c.desde, v: n.base }, ...meio.map((p) => ({ x: ((p.em - c.desde) / dur) * 100, y: y(p.v), em: p.em, v: p.v })), { x: 100, y: y(n.fim), em: c.quando, v: n.fim }]
}
/** Fotos dos projetos da meta com a hora de cada uma. */
export function anexosDaMeta(ps: ProjetoG[]): { fotos: FotoMeta[]; docs: number } {
  const l = ps.flatMap((x) => {
    const r = [...Object.values(x.i.registros ?? {}).map((g) => ({ em: g.em, a: g.anexos })), ...(x.i.fechamento ? [{ em: x.i.fechamento.em, a: x.i.fechamento.anexos }] : []),
      ...Object.values(x.i.etapas?.cartoes ?? {}).flatMap((c) => Object.values(c.etapas ?? {}).flatMap((e) => [{ em: e.feito?.em ?? 0, a: e.feito?.prova?.anexos }, ...Object.values(e.notas ?? {}).map((n) => ({ em: n.em, a: n.anexos }))]))]
    return r.flatMap(({ em, a }) => Object.values(a ?? {}).filter((y) => y?.url).map((y) => ({ ...y, em, de: x.i.titulo })))
  })
  const un = [...new Map(l.map((a) => [a.url, a])).values()], fotos = un.filter((a) => !nomeDeDocumento(a))
  return { fotos: fotos.map(({ url, nome, em, de }) => ({ url, nome, em, de })), docs: un.length - fotos.length }
}
