/*
 * Central, Modelo A "Árvore da gestão" (dono 23/12 escolheu entre três: "Abre com objetivos, programas e projetos de um lado
 * e tudo do projeto tocado do outro"). Contas puras, conferidas pela trava em scripts/travas.mjs.
 * Tudo sai do que já existe: o projeto é o Monitoramento do Plano (src/lib/gestao.ts) e a decisão da reunião é um comando.
 */
import { DIA, fimPrevisto, lerObjetivo, type Estado, type ProjetoG } from './gestao'
import { listaCartoes } from './etapas'
import type { Plano } from './plano'
import { fechado, monitorado, type Item, type Reuniao } from './modelo'

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`

/* ------------------------------------------------------------------ situação em palavras simples */
export function situacaoProjeto(x: ProjetoG, agora = Date.now()): { t: string; e: Estado } {
  if (x.i.status === 'resolvido' || x.l.feito >= 100) return { t: 'Entregue', e: 'bom' }
  if (x.i.prazo < agora) return { t: `Venceu há ${dias(Math.max(1, Math.floor((agora - x.i.prazo) / DIA)))}`, e: 'pes' }
  if (x.l.feito <= 0) return x.l.e === 'bom' ? { t: 'Começando', e: 'bom' } : { t: 'Não começou', e: x.l.e }
  if (x.l.atraso) return { t: `Atrasa ${dias(x.l.atraso)}`, e: x.l.e }
  return { t: x.l.feito - x.l.previsto >= 5 ? 'Adiantado' : 'No ritmo', e: 'bom' }
}
/** Objetivo ou programa: a distância até onde devia estar hoje; no ritmo na média, mas com projeto atrasando, avisa quantos. */
export function situacaoGrupo(ps: ProjetoG[]): { t: string; e: Estado } {
  if (!ps.length) return { t: 'Sem projetos', e: 'reg' }
  const o = lerObjetivo(ps), dif = o.previsto - o.feito
  if (dif >= 2) return { t: `${dif} pontos atrás`, e: dif > 10 || o.e === 'pes' ? 'pes' : 'reg' }
  if (o.atrasados) return { t: `${o.atrasados} ${o.atrasados === 1 ? 'projeto atrasando' : 'projetos atrasando'}`, e: 'reg' }
  return { t: dif <= -5 ? 'Adiantado' : 'No ritmo', e: 'bom' }
}

/* ------------------------------------------------------------------ a árvore */
export type Programa = { nome: string; ps: ProjetoG[] }
export type Objetivo = { p: Plano; ps: ProjetoG[]; programas: Programa[] }
/** Dono 23/12 16h49: tudo que é monitorado vai sozinho para a Central. O que ainda não tem objetivo fica neste grupo (só na tela, nunca gravado). */
export const SEM_OBJETIVO = '_sem_objetivo'
const PESO: Record<Estado, number> = { pes: 0, reg: 1, bom: 2 }
const falta = (ps: ProjetoG[]) => { const o = lerObjetivo(ps); return o.previsto - o.feito }
/** Objetivos valendo, com programas e projetos; o que mais precisa de atenção vem primeiro. */
export function montarArvore(planos: Plano[], projs: ProjetoG[]): Objetivo[] {
  return planos.filter((p) => p.estado === 'valendo').map((p) => {
    const ps = projs.filter((x) => x.plano.id === p.id)
    const programas = Object.values(p.programas ?? {}).sort((a, b) => a.ordem - b.ordem).map((pr) => ({ nome: pr.nome, ps: ps.filter((x) => pr.itens?.[x.i.id]) })).filter((g) => g.ps.length)
    return { p, ps, programas }
  }).sort((a, b) => Number(a.p.id === SEM_OBJETIVO) - Number(b.p.id === SEM_OBJETIVO) || PESO[situacaoGrupo(a.ps).e] - PESO[situacaoGrupo(b.ps).e] || falta(b.ps) - falta(a.ps) || a.p.prazo - b.p.prazo)
}
/** Monitoramentos e obras fora de qualquer objetivo valendo, num grupo à parte. Os encerrados há mais de 60 dias saem. null = não há nenhum. */
export function semObjetivo(planos: Plano[], itens: Item[], agora = Date.now()): Plano | null {
  const daMeta = (e: Plano['estado']) => new Set(planos.filter((p) => p.estado === e).flatMap((p) => Object.values(p.programas ?? {}).flatMap((g) => Object.keys(g.itens ?? {}))))
  // projeto entregue de uma meta concluída já está no histórico dela; o que ficou aberto continua aqui (dono 27/12)
  const dentro = daMeta('valendo'), doHistorico = new Set([...daMeta('concluida'), ...planos.flatMap((p) => Object.values(p.fases ?? {}).flatMap((f) => Object.keys(f.projetos ?? {})))])
  const l = itens.filter((i) => monitorado(i) && !dentro.has(i.id) && !(doHistorico.has(i.id) && fechado(i)) && (!fechado(i) || (i.status === 'resolvido' && (i.fechamento?.em ?? 0) > agora - 60 * DIA)))
  if (!l.length) return null
  const programas: NonNullable<Plano['programas']> = {}
  const por = (k: string, nome: string, ordem: number, ls: Item[]) => { if (ls.length) programas[k] = { nome, ordem, itens: Object.fromEntries(ls.map((i) => [i.id, true as const])) } }
  por('m', 'Monitoramentos', 1, l.filter((i) => i.formato !== 'obra')); por('o', 'Obras', 2, l.filter((i) => i.formato === 'obra'))
  return { id: SEM_OBJETIVO, objetivo: 'Sem meta', prazo: Number.MAX_SAFE_INTEGER, por: '', em: 0, estado: 'valendo', programas }
}

/* ------------------------------------------------------------------ por que está assim e o que acontece se nada mudar */
/** O que basta para ler o ritmo de um projeto (a Central usa o projeto inteiro; o aviso antes do atraso, só isto). */
export type NoRitmo = Pick<ProjetoG, 'i' | 'l' | 'ini'>
export const ultimaNovidade = (x: NoRitmo) => Math.max(x.ini, ...Object.values(x.i.registros ?? {}).filter((r) => r.tipo !== 'cobranca').map((r) => r.em))
export const diasSemNovidade = (x: NoRitmo, agora = Date.now()) => Math.max(0, Math.floor((agora - ultimaNovidade(x)) / DIA))
/** Fase onde o projeto está: a primeira com etapa por fazer. */
export const faseAtual = (x: NoRitmo) => listaCartoes(x.i.etapas).find((c) => c.etapas.some((e) => !e.feito))
export function porQue(x: ProjetoG, agora = Date.now()): { causa: string; seNada: string; e: Estado } {
  const s = situacaoProjeto(x, agora), parado = diasSemNovidade(x, agora), f = faseAtual(x), fase = f?.titulo === 'Etapas' ? undefined : f // etapas postas pela equipe, sem dividir em fases
  if (s.t === 'Entregue') return { causa: 'Todas as etapas foram entregues.', seNada: '', e: 'bom' }
  // dono 25/12: o projeto nasce vazio e a equipe monta as etapas
  if (!listaCartoes(x.i.etapas).some((c) => c.etapas.length) && !x.l.feito && s.e === 'bom') return { causa: 'A equipe ainda vai montar as etapas.', seNada: '', e: 'bom' }
  const onde = fase ? `Está na fase "${fase.titulo}"` : ''
  const causa = parado > 7 ? `${fase ? `Parou na fase "${fase.titulo}"` : 'Está parado'} e ninguém atualiza há ${dias(parado)}.`
    : s.e === 'bom' ? `${onde || 'Está andando'} e segue no ritmo.`
    : `${onde || 'Está andando'}, mas anda mais devagar do que o prazo pede.`
  if (x.i.prazo < agora) return { causa, seNada: 'O prazo já passou.', e: 'pes' }
  const fim = fimPrevisto(x, agora)
  if (s.e === 'bom') return { causa, seNada: '', e: 'bom' }
  if (fim == null || !x.l.atraso) return { causa, seNada: 'Ainda não há avanço registrado para prever o fim.', e: s.e }
  const passa = fim > x.plano.prazo ? ' e passa do prazo da meta' : ''
  return { causa, seNada: `Se nada mudar, termina ${dias(x.l.atraso)} depois do prazo${passa}.`, e: s.e }
}

/** Fases do projeto na linha do tempo. O sistema não pede data de cada fase: o prazo é dividido pelo número de etapas de cada uma. */
export type FaseT = { titulo: string; de: number; ate: number; e: 'pronta' | 'andando' | 'atrasada' | 'depois' }
export function fasesNoTempo(x: ProjetoG, agora = Date.now()): FaseT[] {
  const cs = listaCartoes(x.i.etapas).filter((c) => c.etapas.length)
  const total = cs.reduce((s, c) => s + c.etapas.length, 0)
  let k = 0, achou = false
  return cs.map((c) => {
    const de = x.ini + ((x.i.prazo - x.ini) * k) / total; k += c.etapas.length
    const ate = x.ini + ((x.i.prazo - x.ini) * k) / total
    const pronta = c.feitas === c.etapas.length
    const e: FaseT['e'] = pronta ? 'pronta' : ate < agora ? 'atrasada' : !achou || de <= agora ? 'andando' : 'depois'
    if (!pronta) achou = true
    return { titulo: c.titulo, de, ate, e }
  })
}

/** Cobrança já escrita (a pessoa lê, muda se quiser e só então envia). */
export function cobrancaPronta(x: NoRitmo, agora = Date.now()): string {
  const fase = faseAtual(x), prox = fase?.etapas.find((e) => !e.feito), parado = diasSemNovidade(x, agora)
  const nome = (x.i.responsavel_nome ?? '').split(/[ ,(]/)[0]
  const quadro = `${x.i.titulo} está com ${x.l.feito}% feito e devia estar com ${x.l.previsto}%.`
  const novidade = parado > 7 ? ` Não há atualização há ${dias(parado)}.` : ''
  const pedido = prox ? ` O que falta para concluir "${prox.texto}" e em que data fica pronto?` : ' O que está segurando e em que data volta ao ritmo?'
  return `${nome ? nome + ', ' : ''}${quadro}${novidade}${pedido}`.slice(0, 500)
}

/* ------------------------------------------------------------------ resumo no topo */
export type FiltroArvore = 'todos' | 'ritmo' | 'atrasando' | 'atrasado'
export const grupoDe = (x: ProjetoG, agora = Date.now()): Exclude<FiltroArvore, 'todos'> => { const e = situacaoProjeto(x, agora).e; return e === 'bom' ? 'ritmo' : e === 'reg' ? 'atrasando' : 'atrasado' }
export function contar(projs: ProjetoG[], agora = Date.now()) {
  const n = { todos: projs.length, ritmo: 0, atrasando: 0, atrasado: 0 }
  for (const x of projs) n[grupoDe(x, agora)]++
  return n
}
/** A frase grande do alto e o que puxa o atraso (texto do Nosso Time, sem cargo fixo). */
export function fraseTopo(arv: Objetivo[], projs: ProjetoG[]): { titulo: string; apoio: string; alvo?: ProjetoG } {
  if (!projs.length) return { titulo: 'A gestão ainda não tem projetos valendo.', apoio: 'Escreva a primeira meta e o Nosso Time propõe os projetos.' }
  const o = lerObjetivo(projs), dif = o.previsto - o.feito
  const titulo = dif > 0 ? `A gestão está ${dif} ${dif === 1 ? 'ponto' : 'pontos'} atrás do previsto.` : dif < 0 ? `A gestão está ${-dif} ${dif === -1 ? 'ponto' : 'pontos'} à frente do previsto.` : 'A gestão está no previsto.'
  const atras = projs.filter((x) => x.l.e !== 'bom' && x.i.status !== 'resolvido').sort((a, b) => PESO[a.l.e] - PESO[b.l.e] || (b.l.atraso ?? 0) - (a.l.atraso ?? 0))
  if (!atras.length) return { titulo, apoio: 'Todos os projetos seguem no ritmo.' }
  const obj = arv.filter((a) => a.p.id !== SEM_OBJETIVO && a.ps.length && situacaoGrupo(a.ps).e === 'pes')
  const apoio = obj.length === 1 ? `Uma meta puxa o atraso: ${obj[0].p.objetivo}.` : obj.length > 1 ? `${obj.length} metas puxam o atraso.` : `${atras.length} ${atras.length === 1 ? 'projeto precisa' : 'projetos precisam'} de atenção.`
  return { titulo, apoio, alvo: atras[0] }
}

/* ------------------------------------------------------------------ metas mês a mês (jan a dez) */
/** % que o projeto tinha feito numa data passada. null = não dá para saber pelos registros. */
export function feitoEm(i: Item, t: number): number | null {
  if (i.criado_em > t && (i.plano?.inicio ?? i.criado_em) > t) return 0
  const es = listaCartoes(i.etapas).flatMap((c) => c.etapas)
  if (es.length) return Math.round((es.filter((e) => e.feito && e.feito.em <= t).length / es.length) * 100)
  const rs = Object.values(i.registros ?? {}).filter((r) => r.tipo === 'progresso' && !r.pendente && r.em <= t).sort((a, b) => a.em - b.em)
  if (!rs.length) return null
  const com = rs.filter((r) => typeof r.pct === 'number')
  if (com.length) return Math.max(0, Math.min(100, com[com.length - 1].pct!))
  return rs.some((r) => r.inc) ? Math.max(0, Math.min(100, rs.reduce((s, r) => s + (r.inc ?? 0), 0))) : null
}
export type Mes = { m: number; devia: number | null; feito: number | null; e: Estado | 'futuro' | 'fora' }
/** Cada mês do ano: quanto devia estar feito no fim dele e quanto estava (no mês de hoje, a conta é a de hoje). */
export function mesAMes(ps: ProjetoG[], ano: number, agora = Date.now()): Mes[] {
  const ini = Math.min(...ps.map((x) => x.ini)), fim = Math.max(...ps.map((x) => x.i.prazo))
  return Array.from({ length: 12 }, (_, m) => {
    const comeca = new Date(ano, m, 1).getTime(), acaba = new Date(ano, m + 1, 1).getTime() - 1
    if (!ps.length || acaba < ini || comeca > fim) return { m, devia: null, feito: null, e: 'fora' as const }
    const t = agora >= comeca && agora <= acaba ? agora : acaba
    const devia = Math.round(ps.reduce((s, x) => s + Math.max(0, Math.min(1, (t - x.ini) / Math.max(DIA, x.i.prazo - x.ini))) * 100, 0) / ps.length)
    if (comeca > agora) return { m, devia, feito: null, e: 'futuro' as const }
    const l = t === agora ? ps.map((x) => x.l.feito) : ps.map((x) => feitoEm(x.i, t))
    const lidos = l.filter((v): v is number => v != null)
    if (lidos.length < l.length) return { m, devia, feito: null, e: 'fora' as const }
    const feito = Math.round(lidos.reduce((s, v) => s + v, 0) / lidos.length), dif = devia - feito
    return { m, devia, feito, e: dif > 10 ? 'pes' as const : dif > 2 ? 'reg' as const : 'bom' as const }
  })
}

/* ------------------------------------------------------------------ situação por secretaria (ou por responsável, dentro da secretaria) */
export type Grupo = { k: string; nome: string; ps: ProjetoG[]; feito: number; previsto: number; atrasados: number; s: { t: string; e: Estado } }
export function agrupar(projs: ProjetoG[], de: (x: ProjetoG) => string): Grupo[] {
  const m = new Map<string, ProjetoG[]>()
  for (const x of projs) { const k = de(x); m.set(k, [...(m.get(k) ?? []), x]) }
  return [...m].map(([nome, ps]) => { const o = lerObjetivo(ps); return { k: nome, nome, ps, feito: o.feito, previsto: o.previsto, atrasados: o.atrasados, s: situacaoGrupo(ps) } })
    .sort((a, b) => (b.previsto - b.feito) - (a.previsto - a.feito) || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/* ------------------------------------------------------------------ reunião: pauta e decisões */
export const ehMonitoramento = (r: Pick<Reuniao, 'assunto' | 'meta'>) => Boolean(r.meta) || /^Reunião de monitoramento\b/.test(r.assunto ?? '') // dono 27/12: só as que o Nosso Time nomeou; a reunião da meta nova tem a meta gravada
/** Pauta pronta: o que a pessoa levou à reunião primeiro, depois os fora do ritmo, do mais grave ao menos. */
export function montarPauta(projs: ProjetoG[], riscos: { x: ProjetoG }[], ultima = 0, max = 8): ProjetoG[] {
  const levados = projs.filter((x) => (x.i.plano?.pauta?.em ?? 0) > ultima).sort((a, b) => a.i.plano!.pauta!.em - b.i.plano!.pauta!.em)
  return [...new Map([...levados, ...riscos.map((r) => r.x)].map((x) => [x.i.id, x])).values()].slice(0, Math.max(max, levados.length))
}
/** A decisão é um comando: cumprida quando fecha, vencida quando o prazo passa. Quem responde não muda nada aqui. */
export type SitDecisao = { k: 'cumprida' | 'vencida' | 'noprazo' | 'cancelada'; t: string; e: Estado }
export function lerDecisao(i: Pick<Item, 'status' | 'prazo'>, agora = Date.now()): SitDecisao {
  if (i.status === 'resolvido') return { k: 'cumprida', t: 'Cumprida', e: 'bom' }
  if (i.status === 'cancelado' || i.status === 'rejeitado') return { k: 'cancelada', t: i.status === 'cancelado' ? 'Cancelada' : 'Recusada', e: 'reg' }
  if (i.prazo < agora) return { k: 'vencida', t: `Não cumprida, venceu há ${dias(Math.max(1, Math.floor((agora - i.prazo) / DIA)))}`, e: 'pes' }
  const f = Math.ceil((i.prazo - agora) / DIA)
  return { k: 'noprazo', t: f <= 1 ? 'Vence até amanhã' : `No prazo, faltam ${dias(f)}`, e: f <= 2 ? 'reg' : 'bom' }
}
const ORD = { vencida: 0, noprazo: 1, cumprida: 2, cancelada: 3 }
/** Decisões separadas entre as de hoje e as prometidas antes (as cumpridas há mais de 60 dias saem da lista). */
export function separarDecisoes<T extends Item>(itens: T[], agora = Date.now()): { hoje: T[]; antes: T[] } {
  const d0 = new Date(agora); d0.setHours(0, 0, 0, 0)
  const l = itens.filter((i) => i.da_reuniao)
  const antes = l.filter((i) => i.da_reuniao!.em < d0.getTime() && (!['cumprida', 'cancelada'].includes(lerDecisao(i, agora).k) || i.da_reuniao!.em > agora - 60 * DIA))
  return { hoje: l.filter((i) => i.da_reuniao!.em >= d0.getTime()).sort((a, b) => b.da_reuniao!.em - a.da_reuniao!.em),
    antes: antes.sort((a, b) => ORD[lerDecisao(a, agora).k] - ORD[lerDecisao(b, agora).k] || a.prazo - b.prazo) }
}

/** O que se escreveu é pergunta (vai para o Nosso Time responder) ou é só uma procura por nome? */
export const ehPergunta = (q: string) => { const t = q.trim(); return t.length >= 8 && (/\?$/.test(t) || /^(o que|oque|qual|quais|quem|quando|quanto|quantos|quantas|como|onde|por que|porque|por quê|me diga|me mostre|existe|tem algum|tem alguma|está|estão|vai|vão)\b/i.test(t)) }
