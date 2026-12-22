/*
 * Central da gestão, desenho "Sala de Situação" (pacotão item 9; dono 22/12 escolheu "esse", em Cockpit, Aurora e Marca).
 * Contas puras (conferidas pela trava em scripts/travas.mjs) da Situação e das abas Plano, Dinheiro, Riscos, Território
 * e Relatórios. Nada de função repetida (regra do dono): os projetos são os Monitoramentos do Plano da gestão
 * (src/lib/plano.ts), o dado público é o mesmo das Metas e do "Colocar na central", as reuniões são as do app.
 * O que é novo aqui: o índice da gestão, as decisões do dia, o risco de cada projeto, a linha de base e as ligações de cada
 * projeto com a lei do orçamento, o convênio e a promessa da gestão.
 */
import { lerProjeto, type Leitura, type Plano } from './plano'
import type { Item } from './modelo'

export const DIA = 864e5
export type Estado = 'bom' | 'reg' | 'pes'

/** Ligações de um projeto (guardadas em itens/{id}/plano). Cada uma é sugerida pelo Nosso Time e confirmada pelo chefe. */
export type LigacaoLei = { acao: string; programa?: string; orgao?: string; previsto?: number; confirmado_por?: string; em?: number }
export type LigacaoConvenio = { numero: string; objeto?: string; valor?: number; liberado?: number; fim?: string; confirmado_por?: string; em?: number }
export type Promessa = { id: string; texto: string; fonte: string; itens?: Record<string, true>; por?: string; em: number; tirada_em?: number }
export type RespostaRisco = { resposta: string; responsavel?: string; ate?: number; por: string; em: number }

export type ProjetoG = {
  i: Item; plano: Plano; programa: string; l: Leitura
  ini: number
  /** prazo da linha de base (o primeiro prazo aprovado): a barra clara do Gantt */
  base: number
  orc?: number
  lei?: LigacaoLei; conv?: LigacaoConvenio
}

/** Prazo da linha de base: o guardado na aprovação; para projetos antigos, o primeiro "de" de um prazo mudado; senão o prazo de hoje. */
export function linhaDeBase(i: Item): number {
  if (i.plano?.fim_base) return i.plano.fim_base
  const mudancas = Object.values(i.registros ?? {}).filter((r) => (r.tipo === 'prazo_aprovado' || r.tipo === 'comentario') && typeof r.de === 'number').sort((a, b) => a.em - b.em)
  return mudancas[0]?.de ?? i.prazo
}

/** Projetos de todos os objetivos valendo, com a leitura de ritmo (a mesma da Central e do Plano). */
export function projetosDe(planos: Plano[], itens: Item[], agora = Date.now()): ProjetoG[] {
  const porId = new Map(itens.map((i) => [i.id, i]))
  const out: ProjetoG[] = []
  for (const p of planos) {
    if (p.estado !== 'valendo') continue
    for (const pr of Object.values(p.programas ?? {})) for (const id of Object.keys(pr.itens ?? {})) {
      const i = porId.get(id)
      if (!i || i.status === 'cancelado' || i.status === 'rejeitado') continue
      const np = i.plano
      out.push({ i, plano: p, programa: pr.nome, l: lerProjeto(i, agora), ini: np?.inicio ?? i.criado_em, base: linhaDeBase(i), orc: np?.orcamento, lei: np?.lei, conv: np?.convenio })
    }
  }
  return out
}

/** Situação de um objetivo: média do feito, do previsto e o estado (o pior que puxa). */
export function lerObjetivo(ps: ProjetoG[]) {
  if (!ps.length) return { feito: 0, previsto: 0, e: 'reg' as Estado, atrasados: 0 }
  const feito = Math.round(ps.reduce((s, x) => s + x.l.feito, 0) / ps.length)
  const previsto = Math.round(ps.reduce((s, x) => s + x.l.previsto, 0) / ps.length)
  const pes = ps.filter((x) => x.l.e === 'pes').length, reg = ps.filter((x) => x.l.e === 'reg').length
  const e: Estado = pes * 3 >= ps.length || previsto - feito > 15 ? 'pes' : pes || reg || previsto - feito > 5 ? 'reg' : 'bom'
  return { feito, previsto, e, atrasados: pes + reg }
}

/**
 * Índice da gestão (0 a 100): junta o que existe de prazo, entrega, gasto e resultado.
 *  - entrega: feito / previsto de cada projeto (até 100);
 *  - prazo: % dos projetos sem atraso previsto;
 *  - gasto: quando há lei ligada com valor previsto e gasto lido, quão perto o gasto está do físico (gastar sem entregar pesa);
 *  - resultado: o caminho das metas dos dados públicos ligados aos objetivos (0 a 1, de Metas).
 * Só entram as partes que têm dado; sem nenhuma, volta null.
 */
export function indiceGestao(ps: ProjetoG[], resultados: number[] = [], gasto?: { pct_gasto: number; pct_fisico: number }) {
  const partes: { k: 'entrega' | 'prazo' | 'gasto' | 'resultado'; v: number }[] = []
  const comPrev = ps.filter((x) => x.l.previsto > 0)
  if (comPrev.length) partes.push({ k: 'entrega', v: comPrev.reduce((s, x) => s + Math.min(1, x.l.feito / x.l.previsto), 0) / comPrev.length })
  if (ps.length) partes.push({ k: 'prazo', v: ps.filter((x) => x.l.e === 'bom').length / ps.length })
  if (gasto && gasto.pct_gasto > 0) partes.push({ k: 'gasto', v: Math.max(0, 1 - Math.max(0, gasto.pct_gasto - gasto.pct_fisico) / 100) })
  const rs = resultados.filter((v) => Number.isFinite(v))
  if (rs.length) partes.push({ k: 'resultado', v: rs.reduce((s, v) => s + Math.max(0, Math.min(1, v)), 0) / rs.length })
  if (!partes.length) return null
  return { valor: Math.round((partes.reduce((s, p) => s + p.v, 0) / partes.length) * 100), partes: partes.map((p) => p.k) }
}

/** Fim no ritmo de hoje (o mesmo do simular do Plano). */
export function fimPrevisto(x: Pick<ProjetoG, 'ini' | 'l'> & { i: Pick<Item, 'prazo'> }, agora = Date.now()): number | null {
  if (x.l.feito >= 100) return agora
  const passou = agora - x.ini
  if (passou < 3 * DIA || x.l.feito <= 0) return null
  return x.ini + passou * (100 / x.l.feito)
}

/** % dos projetos que terminam até o prazo do objetivo no ritmo de hoje (os cedo demais para dizer não contam). */
export function chanceDoPrazo(ps: ProjetoG[], agora = Date.now()): number | null {
  const lidos = ps.map((x) => ({ x, f: fimPrevisto(x, agora) })).filter((y) => y.f != null)
  if (!lidos.length) return null
  return Math.round((lidos.filter((y) => y.f! <= y.x.plano.prazo).length / lidos.length) * 100)
}

/**
 * Risco de cada projeto fora do ritmo, numa matriz 5x5: chance (do atraso previsto, em relação ao prazo) e impacto (no
 * objetivo: se passa do prazo dele, quanto do orçamento do objetivo o projeto leva e quantos outros dependem do mesmo programa).
 */
export type Risco = { x: ProjetoG; chance: number; impacto: number; nota: number; motivo: string }
export function riscosDe(ps: ProjetoG[], agora = Date.now()): Risco[] {
  const orcObj = new Map<string, number>()
  for (const x of ps) orcObj.set(x.plano.id, (orcObj.get(x.plano.id) ?? 0) + (x.orc ?? 0))
  return ps.filter((x) => x.l.e !== 'bom' && x.i.status !== 'resolvido').map((x) => {
    const dur = Math.max(DIA, x.i.prazo - x.ini)
    const atraso = x.i.prazo < agora ? Math.ceil((agora - x.i.prazo) / DIA) : x.l.atraso ?? 0
    const rel = (atraso * DIA) / dur
    const chance = x.i.prazo < agora ? 5 : rel > 0.5 ? 5 : rel > 0.25 ? 4 : rel > 0.1 ? 3 : rel > 0.03 ? 2 : 1
    const fim = fimPrevisto(x, agora)
    const passaObjetivo = (fim ?? x.i.prazo) > x.plano.prazo
    const peso = orcObj.get(x.plano.id) ? (x.orc ?? 0) / orcObj.get(x.plano.id)! : 0
    const irmaos = ps.filter((y) => y.plano.id === x.plano.id && y.programa === x.programa).length
    const impacto = Math.min(5, 1 + (passaObjetivo ? 2 : 0) + (peso > 0.3 ? 2 : peso > 0.1 ? 1 : 0) + (irmaos > 2 ? 1 : 0))
    const motivo = x.i.prazo < agora ? `passou do prazo há ${atraso} ${atraso === 1 ? 'dia' : 'dias'}`
      : atraso ? `no ritmo de hoje atrasa ${atraso} ${atraso === 1 ? 'dia' : 'dias'}` : 'fora do ritmo'
    return { x, chance, impacto, nota: chance * impacto, motivo: motivo + (passaObjetivo ? ` e passa do prazo do objetivo "${x.plano.objetivo}"` : '') }
  }).sort((a, b) => b.nota - a.nota || (b.x.l.atraso ?? 0) - (a.x.l.atraso ?? 0))
}
export const corDaNota = (n: number): Estado => (n >= 15 ? 'pes' : n >= 8 ? 'reg' : 'bom')

/**
 * Decisões de hoje: os projetos que mais recuperam prazo se alguém agir agora, ordenados pelo efeito.
 * O efeito é o atraso previsto (dias) pesado pelo impacto; a ação é a que o app já tem (cobrar no cartão, simular no Plano).
 */
export type Decisao = { x: ProjetoG; titulo: string; porque: string; recupera: number; acao: 'cobrar' | 'simular' | 'abrir' }
export function decisoesDeHoje(ps: ProjetoG[], agora = Date.now()): Decisao[] {
  return riscosDe(ps, agora).slice(0, 3).map((r) => {
    const x = r.x
    const parado = (agora - Math.max(x.ini, ...Object.values(x.i.registros ?? {}).map((g) => g.em))) / DIA
    const recupera = Math.max(1, x.l.atraso ?? Math.ceil((agora - x.i.prazo) / DIA))
    const acao: Decisao['acao'] = parado > 7 ? 'cobrar' : r.impacto >= 3 ? 'simular' : 'abrir'
    const titulo = acao === 'cobrar' ? `Cobrar ${x.i.titulo}` : acao === 'simular' ? `Rever o prazo de ${x.i.titulo}` : `Olhar ${x.i.titulo}`
    const porque = `${x.plano.objetivo} · ${parado > 7 ? `sem novidade há ${Math.floor(parado)} dias` : r.motivo}`
    return { x, titulo, porque, recupera, acao }
  })
}

/** Próximos 30 dias: prazos dos projetos por dia (entregas previstas) e, entre eles, os que vão atrasar (risco). */
export function proximos30(ps: ProjetoG[], agora = Date.now()) {
  const dia0 = new Date(agora); dia0.setHours(0, 0, 0, 0)
  const dias = Array.from({ length: 31 }, (_, k) => ({ em: dia0.getTime() + k * DIA, entregas: 0, risco: 0 }))
  const marcos: { em: number; titulo: string; e: Estado; id: string }[] = []
  for (const x of ps) {
    if (x.i.status === 'resolvido') continue
    const k = Math.floor((x.i.prazo - dia0.getTime()) / DIA)
    if (k < 0 || k > 30) continue
    dias[k].entregas++
    if (x.l.e !== 'bom') dias[k].risco++
    marcos.push({ em: x.i.prazo, titulo: x.i.titulo, e: x.l.e, id: x.i.id })
  }
  return { dias, marcos: marcos.sort((a, b) => a.em - b.em) }
}

/** Frase da situação de hoje (texto do Nosso Time, sem cargo fixo). */
export function fraseSituacao(ps: ProjetoG[], decisoes: Decisao[]): string {
  if (!ps.length) return 'Ainda não há objetivos valendo no Plano. Crie o primeiro na aba Plano e o Nosso Time monta os projetos.'
  const feito = Math.round(ps.reduce((s, x) => s + x.l.feito, 0) / ps.length), prev = Math.round(ps.reduce((s, x) => s + x.l.previsto, 0) / ps.length)
  const dif = prev - feito
  const objs = [...new Set(ps.filter((x) => x.l.e === 'pes').map((x) => x.plano.objetivo))].slice(0, 2)
  const f1 = dif > 0 ? `A gestão está ${dif} ${dif === 1 ? 'ponto' : 'pontos'} atrás do previsto.` : dif < 0 ? `A gestão está ${-dif} ${dif === -1 ? 'ponto' : 'pontos'} à frente do previsto.` : 'A gestão está no previsto.'
  const f2 = objs.length ? ` ${objs.join(' e ')} ${objs.length === 1 ? 'puxa' : 'puxam'} o atraso.` : ''
  const rec = decisoes.reduce((s, d) => s + d.recupera, 0)
  const f3 = decisoes.length ? ` ${decisoes.length === 1 ? 'Uma decisão' : `${decisoes.length === 2 ? 'Duas' : 'Três'} decisões`} de hoje ${decisoes.length === 1 ? 'recupera' : 'recuperam'} ${rec} ${rec === 1 ? 'dia' : 'dias'}.` : ''
  return f1 + f2 + f3
}

/** Kanban do Plano: as colunas são as fases do projeto pela leitura do ritmo (nada de arrastar à mão: anda sozinho). */
export const COLUNAS_QUADRO = [
  { k: 'naofez', nome: 'Não começou' }, { k: 'pes', nome: 'Péssimo' }, { k: 'reg', nome: 'Regular' }, { k: 'bom', nome: 'No ritmo' }, { k: 'pronto', nome: 'Entregue' },
] as const
export function colunaDoQuadro(x: ProjetoG): (typeof COLUNAS_QUADRO)[number]['k'] {
  if (x.i.status === 'resolvido' || x.l.feito >= 100) return 'pronto'
  if (x.l.feito <= 0 && x.ini > Date.now() - 3 * DIA) return 'naofez'
  return x.l.e
}

/** Lei x gasto de um conjunto de projetos: previsto da lei ligada e o gasto lido do portal pela mesma ação. */
export function leiGasto(ps: ProjetoG[], gastoPorAcao: Record<string, { empenhado: number; pago: number }>) {
  let previsto = 0, empenhado = 0, pago = 0, ligados = 0
  for (const x of ps) {
    if (!x.lei) continue
    ligados++
    previsto += x.lei.previsto ?? x.orc ?? 0
    const g = gastoPorAcao[chaveAcao(x.lei.acao)]
    if (g) { empenhado += g.empenhado; pago += g.pago }
  }
  return { previsto, empenhado, pago, ligados }
}
/** Chave para casar o nome da ação da lei com o do portal (sem código, acento e caixa). */
export const chaveAcao = (t: string) => String(t ?? '').replace(/^[\d.]+\s*[-–]\s*/, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim()

/**
 * Sugestão de ligação (o chefe confirma): a ação do orçamento com mais palavras em comum com o projeto e o objetivo.
 * Só sugere com pelo menos 2 palavras de 4 letras ou mais em comum; nunca liga sozinho.
 */
export function sugerirAcao(titulo: string, objetivo: string, acoes: { nome: string }[]): { nome: string; comum: number } | null {
  const pal = (t: string) => new Set(chaveAcao(t).split(' ').filter((w) => w.length >= 4))
  const alvo = pal(titulo + ' ' + objetivo)
  let melhor: { nome: string; comum: number } | null = null
  for (const a of acoes) {
    const c = [...pal(a.nome)].filter((w) => alvo.has(w)).length
    if (c >= 2 && (!melhor || c > melhor.comum)) melhor = { nome: a.nome, comum: c }
  }
  return melhor
}

/** Convênio que casa com o projeto pelo objeto (mesma regra: 2 palavras ou mais em comum; o chefe confirma). */
export function sugerirConvenio<T extends { numero: string; objeto: string }>(titulo: string, lista: T[]): T | null {
  const pal = (t: string) => new Set(chaveAcao(t).split(' ').filter((w) => w.length >= 4))
  const alvo = pal(titulo)
  let melhor: { c: T; n: number } | null = null
  for (const c of lista) { const n = [...pal(c.objeto)].filter((w) => alvo.has(w)).length; if (n >= 2 && (!melhor || n > melhor.n)) melhor = { c, n } }
  return melhor?.c ?? null
}

/** Verba de fora parada: convênio com dinheiro aprovado e quase nada liberado, perto do fim. */
export function verbaParada(c: { valor: number; liberado: number; dias?: number }) {
  const falta = c.valor - c.liberado
  return falta > 0 && c.liberado / Math.max(1, c.valor) < 0.3 && (c.dias == null || c.dias <= 180)
}

/** Promessas: % entregue = média do feito dos projetos ligados. */
export function lerPromessa(p: Promessa, ps: ProjetoG[]) {
  const l = ps.filter((x) => p.itens?.[x.i.id])
  if (!l.length) return { pct: null as number | null, n: 0 }
  return { pct: Math.round(l.reduce((s, x) => s + x.l.feito, 0) / l.length), n: l.length }
}

/** CSV simples (separador ";" para o Excel em português abrir certo). */
export function csv(linhas: (string | number | null | undefined)[][]): string {
  const c = (v: unknown) => { const t = v == null ? '' : String(v); return /[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t }
  return '\ufeff' + linhas.map((l) => l.map(c).join(';')).join('\n')
}
