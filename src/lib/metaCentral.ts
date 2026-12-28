/*
 * Central, meta primeiro (dono 23/12 21h57 a 22h30 e "Sim, pode construir" às 23h44). A meta nasce antes da gestão: de um dado
 * público, de um número do próprio aplicativo, escrita à mão ou de uma obra. Ela mora no objetivo (planos/{pid}/meta) e os
 * projetos vêm depois. Contas puras, conferidas pela trava em scripts/travas.mjs.
 * Quando a meta chega: com projetos, é quando o último deles termina no ritmo de hoje; sem projetos, é o ritmo do próprio número.
 */
import { DIA, fimPrevisto, type Estado, type ProjetoG } from './gestao'
import type { Plano } from './plano'
import { fechado, type Item } from './modelo'

export type OrigemMeta = 'publico' | 'app' | 'mao' | 'obra'
export type MetaDoPlano = {
  de: OrigemMeta; /** id do número (dado público ou do aplicativo) */ k?: string
  nome: string; u: '' | '%' | 'un' | 'R$'; casas: number; sentido: 'subir' | 'descer'
  base: number; meta: number; desde: number
  /** só na meta escrita à mão: o último valor que a pessoa informou */ atual?: number; atual_em?: number; atual_por?: string
  leituras?: Record<string, { v: number; em: number; por: string }>
  /** dono 28/12: quem os responsáveis escolheram para alimentar o índice que o Nosso Time não mede */ quem?: { id: string; nome: string; item: string }
  local?: string; dinheiro?: number
}
/** O mínimo de um número que muda sozinho (Indicador das Metas ou número do aplicativo). */
export type Numero = { id: string; nome: string; curto: string; grupo: string; fonte: string; u: '' | '%' | 'un' | 'R$'; casas: number; sentido: 'subir' | 'descer'; atual: number | null }
type MetaPublica = { meta: number; ate: number; base: number; desde: number }

const num = (casas: number, v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas })
export const mostrar = (m: { u: string; casas: number }, v: number) => `${m.u === 'R$' ? 'R$ ' : ''}${num(m.casas, v)}${m.u === '%' ? '%' : ''}`
const cem = (v: number) => Math.max(0, Math.min(1, v))

/* ------------------------------------------------------------------ números do próprio aplicativo que podem virar meta */
export function numerosDoApp(itens: Item[], agora = Date.now()): Numero[] {
  const cmd = itens.filter((i) => i.formato === 'simples' && i.tipo === 'comando'), abertos = cmd.filter((i) => !fechado(i))
  const feitos = cmd.filter((i) => i.status === 'resolvido' && (i.fechamento?.em ?? 0) > agora - 90 * DIA)
  const obras = itens.filter((i) => i.formato === 'obra' && !fechado(i)), projs = itens.filter((i) => i.formato !== 'simples' && !fechado(i))
  const n = (id: string, nome: string, curto: string, atual: number | null, sentido: 'subir' | 'descer', u: Numero['u'] = 'un'): Numero => ({ id, nome, curto, grupo: 'Do aplicativo', fonte: 'Nosso Time', u, casas: 0, sentido, atual })
  return [
    n('app_comandos_atrasados', 'Comandos atrasados', 'Comandos atrasados', abertos.filter((i) => i.prazo < agora).length, 'descer'),
    n('app_comandos_no_prazo', 'Comandos cumpridos no prazo, nos últimos 90 dias', 'Cumpridos no prazo', feitos.length ? Math.round((feitos.filter((i) => (i.fechamento?.em ?? 0) <= i.prazo).length / feitos.length) * 100) : null, 'subir', '%'),
    n('app_projetos_vencidos', 'Projetos com o prazo vencido', 'Projetos vencidos', projs.filter((i) => i.prazo < agora).length, 'descer'),
    n('app_obras_vencidas', 'Obras com o prazo vencido', 'Obras vencidas', obras.filter((i) => i.prazo < agora).length, 'descer'),
  ]
}

/* ------------------------------------------------------------------ escrever a meta */
/** "Baixar 13%" ou "chegar a 13": devolve o valor final. */
export const alvoDe = (hoje: number, jeito: 'chegar' | 'baixar' | 'subir', v: number, casas = 1) => (jeito === 'chegar' ? v : Number((hoje * (1 + (jeito === 'subir' ? v : -v) / 100)).toFixed(casas)))
const mesAno = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
const mesCurto = (t: number) => { const d = new Date(t); return `${d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')} ${d.getFullYear()}` }
export const noMes = mesCurto
/** O nome que a meta recebe quando a pessoa não escreve outro. */
export function fraseDaMeta(m: Pick<MetaDoPlano, 'de' | 'nome' | 'u' | 'casas' | 'base' | 'meta'>): string {
  if (m.de === 'obra') return m.nome
  const n = /^[A-ZÀ-Ý]{2}/.test(m.nome) ? m.nome : m.nome.charAt(0).toLowerCase() + m.nome.slice(1)
  return `${m.meta < m.base ? 'Baixar' : 'Subir'} ${n} de ${mostrar(m, m.base)} para ${mostrar(m, m.meta)}`.slice(0, 200)
}

/* ------------------------------------------------------------------ quando chega */
/** Fim de cada projeto: no ritmo de hoje, ou no combinado para os que a pessoa pôs na simulação (só o que falta, no passo previsto). */
function fimDe(x: ProjetoG, noRitmo: boolean, agora: number): number {
  if (x.l.feito >= 100) return agora
  if (noRitmo) return x.i.prazo > agora ? x.i.prazo : agora + ((100 - x.l.feito) / 100) * Math.max(DIA, x.base - x.ini)
  // ainda sem avanço: o melhor que dá para dizer é o que falta no passo previsto, a partir de hoje
  return fimPrevisto(x, agora) ?? Math.max(x.i.prazo, agora + ((100 - x.l.feito) / 100) * Math.max(DIA, x.i.prazo - x.ini))
}
export function chegadaDosProjetos(ps: ProjetoG[], noRitmo: Set<string> = new Set(), agora = Date.now()): number | null {
  const l = ps.filter((x) => x.i.status !== 'resolvido')
  return ps.length ? (l.length ? Math.max(...l.map((x) => fimDe(x, noRitmo.has(x.i.id), agora))) : agora) : null
}
/** Diferença até o prazo, em palavras: "5 meses depois", "no prazo". */
export function distancia(chega: number, prazo: number): string {
  const d = Math.round((chega - prazo) / DIA)
  if (d <= 0) return 'no prazo'
  if (d < 45) return `${d} ${d === 1 ? 'dia' : 'dias'} depois`
  const m = Math.round(d / 30.4)
  if (m < 24) return `${m} meses depois`
  return m > 60 ? 'mais de 5 anos depois' : `${Math.floor(m / 12)} anos depois`
}

/* ------------------------------------------------------------------ a leitura de uma meta, igual em toda a Central */
export type LeituraMeta = {
  id: string; titulo: string; curto: string; prazo: number; desde: number
  /** o número grande e a meta, já escritos */ hoje: string; alvo: string
  e: Estado; chega: number | null; quando: string; alcancada: boolean
  /** de onde vem o número */ de: OrigemMeta | 'projetos'; fonte: string
  /** a conta da chegada saiu dos projetos ou do próprio número */ pelo: 'projetos' | 'numero' | null
  parou?: boolean; projetos: number
  /** quanto do caminho até a meta já andou, em %; abaixo de zero, voltou para trás */ rumo: number | null
}
export function lerMeta(p: Plano, ps: ProjetoG[], numeros: Numero[], publicas: Record<string, MetaPublica> | null | undefined, agora = Date.now()): LeituraMeta {
  const m = p.meta, kPub = p.indicador ?? (m?.de === 'publico' ? m.k : undefined), n = numeros.find((x) => x.id === (kPub ?? (m?.de === 'app' ? m.k : undefined)))
  const pub = kPub ? publicas?.[kPub] : undefined
  const feito = ps.length ? Math.round(ps.reduce((s, x) => s + x.l.feito, 0) / ps.length) : 0
  const pelosProjetos = chegadaDosProjetos(ps, undefined, agora)
  const base = { id: p.id, titulo: p.objetivo, curto: m?.nome ?? n?.curto ?? p.objetivo, prazo: p.prazo, projetos: ps.length }
  const temNumero = m && m.de !== 'obra' ? { base: m.base, meta: m.meta, desde: m.desde, sentido: m.sentido, u: m.u, casas: m.casas, atual: m.de === 'mao' ? m.atual ?? m.base : n?.atual ?? null }
    : n && pub ? { base: pub.base, meta: pub.meta, desde: pub.desde, sentido: n.sentido, u: n.u, casas: n.casas, atual: n.atual } : null
  if (!temNumero) {
    // obra, ou objetivo antigo sem número: o que anda é o trabalho dos projetos
    const chega = pelosProjetos, pronta = ps.length > 0 && feito >= 100, ini = ps.length ? Math.min(...ps.map((x) => x.ini)) : p.em
    return { ...base, desde: ini, hoje: `${feito}%`, alvo: `pronto até ${mesCurto(p.prazo)}`, de: m?.de ?? 'projetos', fonte: 'Etapas dos projetos', pelo: ps.length ? 'projetos' : null, alcancada: pronta, rumo: ps.length ? feito : null,
      chega: pronta ? agora : chega, quando: pronta ? 'pronta' : chega == null ? 'ainda sem projetos' : distancia(chega, p.prazo), e: pronta ? 'bom' : chega == null ? 'reg' : estadoDe(chega, p.prazo) }
  }
  const t = temNumero, atual = t.atual, desce = t.meta < t.base || (t.meta === t.base && t.sentido === 'descer')
  const alcancada = atual != null && (desce ? atual <= t.meta : atual >= t.meta)
  const andou = atual == null || t.meta === t.base ? 0 : cem((atual - t.base) / (t.meta - t.base)), passou = agora - t.desde
  const peloNumero = andou > 0 && passou > 30 * DIA ? t.desde + passou / andou : null
  const chega = alcancada ? agora : pelosProjetos ?? peloNumero
  const vencida = !alcancada && p.prazo < agora
  return { ...base, desde: t.desde, hoje: atual == null ? 'sem dado' : mostrar(t, atual), alvo: `meta ${mostrar(t, t.meta)}`, de: m?.de ?? 'publico', fonte: m?.de === 'mao' ? 'Informado por você' : n?.fonte ?? 'Dado público', pelo: pelosProjetos != null ? 'projetos' : peloNumero != null ? 'numero' : null,
    rumo: atual == null || t.meta === t.base ? null : ((atual - t.base) / (t.meta - t.base)) * 100,
    alcancada, chega, quando: alcancada ? 'alcançada' : vencida ? 'o prazo passou' : chega == null ? (passou > 30 * DIA ? 'ainda não andou' : 'começou agora') : distancia(chega, p.prazo), parou: !alcancada && andou <= 0 && passou > 30 * DIA,
    e: alcancada ? 'bom' : vencida ? 'pes' : chega == null ? 'reg' : estadoDe(chega, p.prazo) }
}
const estadoDe = (chega: number, prazo: number): Estado => { const d = (chega - prazo) / DIA; return d <= 0 ? 'bom' : d <= 30 ? 'reg' : 'pes' }

/* ------------------------------------------------------------------ frases do alto */
const POR_EXTENSO = ['Nenhuma', 'Uma', 'Duas', 'Três', 'Quatro', 'Cinco', 'Seis', 'Sete', 'Oito', 'Nove', 'Dez']
const ext = (n: number) => POR_EXTENSO[n] ?? String(n)
export function fraseMetas(l: (Pick<LeituraMeta, 'e' | 'chega' | 'alcancada'> & { de?: LeituraMeta['de'] })[]): string {
  if (!l.length) return 'Qual é a primeira meta?'
  // só obras: a frase fala de obra (dono 24/12 9h55)
  if (l.every((x) => x.de === 'obra')) return fraseMetas(l.map((x) => ({ ...x, de: undefined }))).replace(/metas/g, 'obras').replace(/meta/g, 'obra').replace(/chegam no prazo/g, 'ficam prontas no prazo').replace(/chega no prazo/g, 'fica pronta no prazo')
  const nao = l.filter((x) => x.e !== 'bom' && x.chega != null).length, sem = l.filter((x) => x.chega == null).length, sim = l.length - nao - sem
  if (sem === l.length) return `${ext(sem)} ${sem === 1 ? 'meta começa' : 'metas começam'} agora.`
  if (!nao) return sim === 1 && !sem ? 'A meta chega no prazo.' : `${ext(sim)} ${sim === 1 ? 'meta chega' : 'metas chegam'} no prazo.`
  if (!sim) return nao === 1 ? 'Uma meta não chega no prazo.' : `${ext(nao)} metas não chegam no prazo.`
  return `${ext(sim)} ${sim === 1 ? 'meta chega' : 'metas chegam'} no prazo. ${ext(nao)} não.`
}
export function fraseChegada(m: LeituraMeta): string {
  if (m.alcancada) return m.de === 'obra' || m.de === 'projetos' ? 'Está pronta.' : 'A meta foi alcançada.'
  if (m.chega == null) return m.projetos ? 'Ainda é cedo para dizer quando chega.' : 'Esta meta ainda não tem quem cuide dela.'
  if (m.chega - m.prazo > 5 * 365 * DIA) return 'No ritmo de hoje, a meta não chega.'
  if (m.de === 'obra') return m.e === 'bom' ? `A obra fica pronta em ${mesAno(m.chega)}.` : `A obra só fica pronta em ${mesAno(m.chega)}.`
  return m.e === 'bom' ? `A meta chega em ${mesAno(m.chega)}.` : `A meta só chega em ${mesAno(m.chega)}.`
}
/** A simulação: os projetos escolhidos voltam ao ritmo combinado e a data da meta se refaz. */
export function simularMeta(ps: ProjetoG[], prazo: number, ids: string[], agora = Date.now()) {
  const antes = chegadaDosProjetos(ps, undefined, agora) ?? agora, chega = chegadaDosProjetos(ps, new Set(ids), agora) ?? agora
  const folga = Math.round((prazo - chega) / DIA)
  return { antes, chega, ganho: Math.max(0, Math.round((antes - chega) / DIA)), folga, titulo: `Assim, a meta chega em ${mesAno(chega)}.`,
    diz: folga >= 0 ? `Dentro do prazo${folga > 0 ? `, com ${folga > 60 ? `${Math.round(folga / 30.4)} meses` : `${folga} ${folga === 1 ? 'dia' : 'dias'}`} de folga` : ''}.` : `Melhora, mas ainda chega ${distancia(chega, prazo)}.` }
}

/* ------------------------------------------------------------------ reuniões até o prazo, nos dias que o chefe escolher */
/** Datas de `primeira` em diante, a cada `cada` dias, até o prazo. É só rascunho: a pessoa muda, tira e acrescenta. */
export function datasAte(primeira: number, cada: number, prazo: number, max = 24): number[] {
  if (!(primeira > 0)) return []
  const l = [primeira]
  while (cada > 0 && l.length < max) { const d = new Date(l[l.length - 1]); d.setDate(d.getDate() + cada); if (d.getTime() > prazo) break; l.push(d.getTime()) }
  return l
}
