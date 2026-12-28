/*
 * Análise do time sobre uma meta (dono 27/12 13h18: "avaliar se aquilo vai ser cumprido ou não e sugerir mudanças nas etapas"; 21h40:
 * modelo A, "a previsão do número"). Aqui ficam as contas: onde o número vai parar no prazo, quanto falta e as entregas de cada um.
 * O texto (o que mudar, o que travou) vem do Nosso Time (functions/analise-meta.js) e o chefe muda ou apaga o que quiser. Sem resposta na
 * hora, ou antes de pedir, valem as frases feitas daqui, só com as contas. Contas puras, conferidas pela trava em scripts/travas.mjs.
 */
import type { ProjetoG } from './gestao'
import { mostrar, type LeituraMeta, type Numero } from './metaCentral'
import type { Plano } from './plano'
import { EQUIPE, etapasDoTime } from './etapaTime'
import { fechado } from './modelo'

const DIA = 864e5
export type Ponto = { em: number; v: number }
export type Regua = { u: '' | '%' | 'un' | 'R$'; casas: number }
export type Previsao = Regua & {
  /** o caminho do número até hoje */ pontos: Ponto[]; base: number; hoje: number; alvo: number; desde: number; prazo: number; agora: number
  /** onde vai parar no dia do prazo; null = cedo demais para dizer, ou já acabou */ fim: number | null
  /** quanto falta para a meta no dia do prazo (0 = chega) */ falta: number
  e: 'chegou' | 'chega' | 'nao' | 'cedo' | 'venceu'; /** o número é a parte pronta dos projetos */ obra: boolean; /** meta concluída: o último número é o do fim, não o de hoje */ acabou?: boolean
}
type Publicas = Record<string, { meta: number; base: number; desde: number }> | null | undefined

/** O número da meta com o caminho dele. Obra e objetivo sem número andam pelo que os projetos já entregaram. null = falta o número de hoje. */
export function preverMeta(p: Plano, m: Pick<LeituraMeta, 'desde' | 'prazo' | 'alcancada' | 'de'>, ps: ProjetoG[], numeros: Pick<Numero, 'id' | 'atual' | 'u' | 'casas'>[], publicas: Publicas, agora = Date.now()): Previsao | null {
  const mt = p.meta, k = p.indicador ?? (mt && mt.de !== 'mao' && mt.de !== 'obra' ? mt.k : undefined), n = numeros.find((x) => x.id === k), pub = k ? publicas?.[k] : undefined
  let r: Regua, base: number, alvo: number, hoje: number | null | undefined, meio: Ponto[] = [], obra = false
  if (mt && mt.de !== 'obra') { r = { u: mt.u, casas: mt.casas }; base = mt.base; alvo = mt.meta; hoje = mt.de === 'mao' ? mt.atual ?? mt.base : n?.atual; meio = Object.values(mt.leituras ?? {}) }
  else if (n && pub) { r = { u: n.u, casas: n.casas }; base = pub.base; alvo = pub.meta; hoje = n.atual }
  else {
    if (!ps.length) return null
    obra = true; r = { u: '%', casas: 0 }; base = 0; alvo = 100; hoje = Math.round(ps.reduce((s, x) => s + x.l.feito, 0) / ps.length)
    // cada tarefa concluída é um passo do caminho
    const dias = ps.flatMap((x) => Object.values(x.i.etapas?.cartoes ?? {}).flatMap((c) => Object.values(c?.etapas ?? {}).flatMap((e) => (e?.feito?.em ? [e.feito.em] : [])))).sort((a, b) => a - b)
    meio = dias.map((em, j) => ({ em, v: (hoje as number) * ((j + 1) / dias.length) }))
  }
  if (hoje == null) return null
  const passou = agora - m.desde, resta = m.prazo - agora
  const pontos = [{ em: m.desde, v: base }, ...enxugar(meio.filter((x) => x.em > m.desde + passou * 0.05 && x.em < agora - passou * 0.05).sort((a, b) => a.em - b.em), 5), { em: Math.max(agora, m.desde + 1), v: hoje }]
  const b = { ...r, pontos, base, hoje, alvo, desde: m.desde, prazo: m.prazo, agora, obra }, desce = alvo < base, longe = (v: number) => Math.max(0, desce ? v - alvo : alvo - v)
  if (m.alcancada || longe(hoje) === 0) return { ...b, fim: null, falta: 0, e: 'chegou' }
  if (resta <= 0) return { ...b, fim: null, falta: longe(hoje), e: 'venceu' }
  if (passou < (obra ? 7 : 30) * DIA) return { ...b, fim: null, falta: longe(hoje), e: 'cedo' }
  let fim = hoje + ((hoje - base) / passou) * resta
  fim = r.u === '%' ? Math.max(0, Math.min(100, fim)) : Math.max(Math.min(0, base, alvo), fim)
  // passou da meta: a conta para nela, para não prometer além
  if (longe(fim) === 0) return { ...b, fim: alvo, falta: 0, e: 'chega' }
  fim = Number(fim.toFixed(r.casas))
  return longe(fim) === 0 ? { ...b, fim: alvo, falta: 0, e: 'chega' } : { ...b, fim, falta: longe(fim), e: 'nao' }
}
const enxugar = (l: Ponto[], max: number) => (l.length <= max ? l : Array.from({ length: max }, (_, k) => l[Math.round((k * (l.length - 1)) / (max - 1))]))

/** "350", "4 pontos" ou "R$ 200": o tamanho de uma diferença. */
export function diferenca(r: Regua, v: number): string {
  if (r.u !== '%') return mostrar(r, Math.abs(v))
  const t = mostrar({ u: '', casas: r.casas }, Math.abs(v)); return `${t} ${t === '1' ? 'ponto' : 'pontos'}`
}
const mes = (t: number, agora: number) => { const d = new Date(t); return d.toLocaleDateString('pt-BR', { month: 'long' }) + (d.getFullYear() !== new Date(agora).getFullYear() ? ` de ${d.getFullYear()}` : '') }
/** A frase grande em duas partes: a segunda leva a cor. */
export function fraseDaPrevisao(v: Previsao | null): { a: string; b: string; tom: 'bom' | 'atencao' | 'ruim' | '' } {
  if (!v) return { a: 'Falta informar o número de hoje', b: '', tom: '' }
  if (v.e === 'chegou') return { a: v.obra ? 'O trabalho ' : 'A meta ', b: v.obra ? 'terminou' : 'foi alcançada', tom: 'bom' }
  if (v.e === 'venceu') return { a: 'O prazo passou e ', b: `faltaram ${v.obra ? mostrar(v, v.falta) : diferenca(v, v.falta)}`, tom: 'ruim' }
  if (v.e === 'cedo') return { a: 'Ainda é cedo ', b: 'para prever', tom: '' }
  return v.e === 'chega' ? { a: 'No ritmo de hoje, ', b: 'chega no prazo', tom: 'bom' } : { a: 'No ritmo de hoje, ', b: 'não chega', tom: 'atencao' }
}
/** Quando os projetos e o número contam histórias diferentes, a tela diz por quê. */
export function avisoDoRitmo(v: Previsao | null, m: Pick<LeituraMeta, 'chega' | 'prazo' | 'pelo'>): string {
  if (!v || v.obra || m.pelo !== 'projetos' || m.chega == null) return ''
  if (v.e === 'nao' && m.chega <= m.prazo) return 'Os projetos terminam no prazo, mas o número anda devagar.'
  if (v.e === 'chega' && m.chega > m.prazo) return 'O número vai bem, mas os projetos terminam depois do prazo.'
  return ''
}

/* ------------------------------------------------------------------ entregas de cada um */
export type Entrega = { id: string; nome: string; feitas: number; total: number; /** há quantos dias espera a tarefa aberta mais antiga */ parada: number; /** uma tarefa aberta, para citar */ aberta?: string; tom: 'bom' | 'reg' | 'ruim' }
/** Junta as tarefas de cada pessoa em todos os projetos da meta. Tarefa antiga, sem dono, conta para quem concluiu ou para a equipe. */
export function entregasDe(ps: ProjetoG[], agora = Date.now()): Entrega[] {
  const g = new Map<string, Omit<Entrega, 'tom'>>()
  for (const x of ps) for (const e of etapasDoTime(x.i)) for (const f of e.faixas) for (const t of f.tarefas) {
    const id = f.id || t.feito?.uid || EQUIPE, nome = f.id ? f.nome : t.feito?.nome ?? 'Equipe', d = g.get(id) ?? { id, nome, feitas: 0, total: 0, parada: 0 }
    d.total++
    if (t.feito) d.feitas++
    else { const desde = Math.max(e.origem?.em ?? x.ini, ...Object.values(t.notas ?? {}).map((n) => n.em)), dias = fechado(x.i) ? 0 : Math.floor((agora - desde) / DIA); if (!d.aberta || dias > d.parada) { d.parada = Math.max(0, dias); d.aberta = t.texto } }
    g.set(id, d)
  }
  return [...g.values()].map((d): Entrega => ({ ...d, tom: d.feitas === d.total ? 'bom' : d.feitas / d.total >= 0.6 ? 'reg' : 'ruim' })).sort((a, b) => b.feitas / b.total - a.feitas / a.total || b.total - a.total || a.nome.localeCompare(b.nome, 'pt-BR'))
}

/* ------------------------------------------------------------------ o texto da análise */
export type TextoAnalise = { deu: string[]; travou: string[]; mudar: string[]; /** por que não chega, ou como chegou */ porque: string; /** o esforço da equipe */ esforco: string; /** completa o número grande da apresentação */ frase: string }
export type Analise = TextoAnalise & { em: number; por: string; quem: string; /** quando o chefe mudou o texto */ mudou?: number }
export const VAZIA: TextoAnalise = { deu: [], travou: [], mudar: [], porque: '', esforco: '', frase: '' }
export const MAX_ITENS = 5
const linhas = (l: unknown) => Object.values((l ?? {}) as Record<string, unknown>).filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_ITENS)
/** O banco não guarda lista vazia: a leitura devolve sempre as partes todas. */
export const lerAnalise = (a?: Partial<Analise> | null): Analise | null => (a?.em ? { em: a.em, por: a.por ?? '', quem: a.quem ?? '', mudou: a.mudou, deu: linhas(a.deu), travou: linhas(a.travou), mudar: linhas(a.mudar), porque: a.porque ?? '', esforco: a.esforco ?? '', frase: a.frase ?? '' } : null)
export const porLinha = (t: string) => t.split('\n').map((l) => l.replace(/^\s*(?:\d{1,2}\s*[.)-]|[-•*])\s*/, '').trim().slice(0, 200)).filter((l) => l.length >= 3).slice(0, MAX_ITENS)

const o1 = (n: string) => n.trim().split(/\s+/)[0]
const plural = (n: number, um: string, v: string) => `${n} ${n === 1 ? um : v}`
/** As frases feitas só com as contas: aparecem antes da análise escrita e quando ela não sai na hora. */
export function analiseSozinha(v: Previsao | null, es: Entrega[], ps: ProjetoG[]): TextoAnalise {
  const feitas = es.reduce((s, e) => s + e.feitas, 0), total = es.reduce((s, e) => s + e.total, 0), gente = es.filter((e) => e.id !== EQUIPE)
  const inteiros = gente.filter((e) => e.tom === 'bom'), presos = gente.filter((e) => e.feitas < e.total).sort((a, b) => b.parada - a.parada)
  const atrasados = ps.filter((x) => !fechado(x.i) && (x.l.atraso ?? 0) > 0).sort((a, b) => (b.l.atraso ?? 0) - (a.l.atraso ?? 0))
  const fim = v?.e === 'chegou' || v?.e === 'venceu'
  const mudar = fim ? [] : [
    ...presos.slice(0, 1).map((e) => (inteiros.length && e.total - e.feitas > 1 ? `Passar parte das tarefas de ${o1(e.nome)} para ${o1(inteiros[0].nome)}` : `Resolver com ${o1(e.nome)}: ${e.aberta}`)),
    ...atrasados.slice(0, 1).map((x) => `Rever o ritmo de ${x.i.titulo}`),
    ...(v?.e === 'nao' && !v.obra ? ['Marcar uma reunião para acertar a próxima etapa'] : []),
    ...(!ps.length ? ['Escolher os projetos e quem cuida deles'] : []),
  ]
  return {
    deu: [...(v && !v.obra && v.hoje !== v.base && (v.alvo < v.base) === (v.hoje < v.base) ? [`O número foi de ${mostrar(v, v.base)} para ${mostrar(v, v.hoje)}`] : v?.obra && v.hoje > 0 ? [v.hoje >= 100 ? 'O trabalho ficou pronto' : `${v.hoje}% do trabalho está pronto`] : []), ...(feitas ? [`${plural(feitas, 'tarefa concluída', 'tarefas concluídas')} de ${total}`] : [])],
    travou: presos.filter((e) => e.parada >= 7).slice(0, 3).map((e) => `${plural(e.total - e.feitas, 'tarefa aberta', 'tarefas abertas')} com ${o1(e.nome)}, a mais antiga há ${e.parada} dias`),
    mudar: mudar.slice(0, 3), porque: '', esforco: total ? `${feitas} de ${total} tarefas entregues pela equipe.` : '', frase: '',
  }
}
/** O que vai para o servidor escrever a análise: só as contas que a tela já mostra. */
export const contasDoTexto = (v: Previsao | null) => (v ? { hoje: mostrar(v, v.hoje), comeco: mostrar(v, v.base), alvo: mostrar(v, v.alvo), fim: v.fim == null ? '' : mostrar(v, v.fim), falta: v.falta ? diferenca(v, v.falta) : '', situacao: v.e } : null)

/* ------------------------------------------------------------------ a sugestão dentro do projeto */
export type Sugestao = { em: number; uid: string; nome: string; texto: string; /** quem levou para as tarefas dele */ pegou?: { uid: string; nome: string; em: number } }
export const sugestoesAbertas = (l?: Record<string, Sugestao> | null) => Object.entries(l ?? {}).filter(([, s]) => s && typeof s.texto === 'string' && !s.pegou).map(([id, s]) => ({ ...s, id })).sort((a, b) => a.em - b.em || (a.id < b.id ? -1 : 1))

/* ------------------------------------------------------------------ o desenho da estrada do número */
export type Traco = { x: (t: number) => number; y: (v: number) => number; pontos: [number, number][]; hoje: [number, number]; fim: [number, number] | null; yAlvo: number; /** de onde sai o traço do que falta: a previsão ou, com o prazo passado, o número de hoje */ falta: [number, number] | null }
/** Põe o caminho dentro da caixa (x0..x1, y0..y1). O que é maior fica em cima, então a fila que baixa desce e a cobertura que sobe, sobe. */
export function tracar(v: Previsao, c: { x0: number; x1: number; y0: number; y1: number }): Traco {
  const ult = Math.max(v.agora, v.fim == null ? v.agora : v.prazo), t0 = v.desde, vs = [...v.pontos.map((p) => p.v), v.alvo, ...(v.fim == null ? [] : [v.fim])], lo = Math.min(...vs), hi = Math.max(...vs)
  const x = (t: number) => c.x0 + ((t - t0) / Math.max(1, ult - t0)) * (c.x1 - c.x0), y = (n: number) => (hi === lo ? (c.y0 + c.y1) / 2 : c.y1 - ((n - lo) / (hi - lo)) * (c.y1 - c.y0))
  const pontos = v.pontos.map((p) => [x(p.em), y(p.v)] as [number, number])
  const hoje = pontos[pontos.length - 1], fim: [number, number] | null = v.fim == null ? null : [x(v.prazo), y(v.fim)]
  return { x, y, pontos, hoje, fim, yAlvo: y(v.alvo), falta: v.falta ? fim ?? (v.e === 'venceu' ? hoje : null) : null }
}
export const quandoAcaba = (v: Previsao) => `em ${mes(v.prazo, v.agora)}`
export const mesesDe = (de: number, ate: number) => Math.max(1, Math.round((ate - de) / (30.44 * DIA)))
export type Rotulo = { k: 'inicio' | 'hoje' | 'sub' | 'fim' | 'falta' | 'meta'; x: number; y: number; t: string; a: 'start' | 'middle' | 'end'; tam: number }
/** Os nomes da estrada, sem um por cima do outro. Número que baixa leva o nome em cima da linha; número que sobe, embaixo. */
export function rotulosDaEstrada(v: Previsao, t: Traco, z = 1): Rotulo[] {
  const desce = v.alvo < v.base, l: Rotulo[] = [], x0 = t.pontos[0][0], por = (p: [number, number], k: 'hoje' | 'fim', txt: string, sub: string, a: Rotulo['a']) => {
    l.push({ k, x: p[0], y: p[1] + (desce ? -54 : a === 'end' ? 76 : 66) * z, t: txt, a, tam: 38 * z }, { k: 'sub', x: p[0], y: p[1] + (desce ? -29 : a === 'end' ? 102 : 92) * z, t: sub, a, tam: 17 * z })
  }
  if (t.hoje[0] - x0 > 200 * z) l.push({ k: 'inicio', x: x0 - 8 * z, y: t.pontos[0][1] + (desce ? -36 : 50) * z, t: mostrar(v, v.base), a: 'start', tam: 26 * z })
  const vaoX = t.fim ? t.fim[0] - t.hoje[0] : Infinity, perto = vaoX < 120 * z
  // linha caindo ou subindo depressa: o nome vai para o lado livre
  const ant = t.pontos[t.pontos.length - 2], ingreme = Math.abs(t.hoje[1] - ant[1]) > 0.5 * (t.hoje[0] - ant[0])
  por(t.hoje, 'hoje', mostrar(v, v.hoje), v.acabou ? 'no fim' : v.e === 'venceu' ? 'no fim do prazo' : 'hoje', ingreme && (t.fim || v.acabou) && vaoX > 80 * z ? 'start' : perto ? 'end' : t.fim || t.hoje[0] - x0 < 120 * z ? 'middle' : 'end')
  const vao = t.falta ? Math.abs(t.falta[1] - t.yAlvo) : 0, fala = t.falta ? `${t.fim ? 'faltam' : 'faltaram'} ${v.obra ? mostrar(v, v.falta) : diferenca(v, v.falta)}` : ''
  if (t.fim) por(t.fim, 'fim', mostrar(v, v.fim!), quandoAcaba(v) + (fala && vao < 34 * z ? `, ${fala}` : ''), vaoX < 300 * z ? 'start' : 'middle')
  if (t.falta && vao >= 34 * z) l.push({ k: 'falta', x: t.falta[0] + 16 * z, y: (t.falta[1] + t.yAlvo) / 2 + 7 * z, t: fala, a: 'start', tam: 19 * z })
  l.push({ k: 'meta', x: x0 - 8 * z, y: t.yAlvo + (desce ? 32 : -18) * z, t: v.obra ? 'Tudo pronto' : `Meta: ${mostrar(v, v.alvo)}`, a: 'start', tam: 19 * z })
  return l
}
