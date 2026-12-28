/*
 * A apresentação da meta (dono 27/12: "se ele quiser montar uma apresentação, ter a opção, pode ser por vídeo ou PDF"; modelo A: o número
 * gigante e a estrada). Daqui saem as telas, iguais para passar na hora, para o PDF e para o vídeo. O chefe muda qualquer texto.
 * Contas puras; quem desenha é src/lib/desenhoDaMeta.ts.
 */
import { diferenca, fraseDaPrevisao, lerAnalise, mesesDe, porLinha, VAZIA, type Entrega, type Previsao, type TextoAnalise } from './analiseMeta'
import { mostrar } from './metaCentral'
import type { Conclusao, FotoMeta } from './conclusao'
import type { Plano } from './plano'

export type TelaMeta = { k: string; a: string; b: string } & (
  | { tipo: 'capa'; cima: string; n: number; antes: string; depois: string; casas: number; v: Previsao | null }
  | { tipo: 'estrada'; v: Previsao }
  | { tipo: 'lista'; itens: string[] }
  | { tipo: 'antes'; antes: FotoMeta; depois: FotoMeta }
  | { tipo: 'foto'; foto: FotoMeta }
  | { tipo: 'fim'; v: Previsao | null }
)
export type DadosDaMeta = {
  titulo: string; curto: string; v: Previsao | null; texto: TextoAnalise; /** quem fez, uma linha por pessoa ou projeto */ quem: string[]
  antes?: FotoMeta; depois?: FotoMeta; fotos: FotoMeta[]; concluida?: boolean; mudou?: Record<string, { a?: string; b?: string }> | null
}
const EXT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze']
const meses = (n: number) => (n >= 24 && n % 12 === 0 ? `${EXT[n / 12] ?? n / 12} anos` : `${EXT[n] ?? n} ${n === 1 ? 'mês' : 'meses'}`)
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const mesAno = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
const minuscula = (t: string) => (/^[A-ZÀ-Ý]{2}/.test(t) ? t : t.charAt(0).toLowerCase() + t.slice(1))

/** O número gigante: quanto já mudou; sem mudança ou andando para trás, o número de hoje. */
export function capaDe(d: DadosDaMeta): Extract<TelaMeta, { tipo: 'capa' }> {
  const v = d.v, cima = `${d.curto}, ${new Date(v?.agora ?? Date.now()).getFullYear()}`, base = { tipo: 'capa' as const, k: 'capa', cima, v }
  if (!v) return { ...base, n: 0, antes: '', depois: '', casas: 0, a: d.titulo, b: '' }
  const andou = v.hoje - v.base, certo = andou !== 0 && andou < 0 === v.alvo < v.base, tempo = `em ${meses(mesesDe(v.desde, v.agora))}`, real = v.u === 'R$' ? 'R$ ' : ''
  if (v.obra) return { ...base, n: v.hoje, antes: '', depois: '%', casas: 0, a: v.hoje >= 100 ? 'do trabalho pronto' : `do trabalho pronto ${tempo}`, b: `${d.titulo}. O prazo é ${mesAno(v.prazo)}.` }
  const b = `De ${mostrar(v, v.base)} para ${mostrar(v, v.hoje)}. A meta ${d.concluida ? 'era' : 'é'} ${mostrar(v, v.alvo)} até ${mesAno(v.prazo)}.`
  if (!certo) return { ...base, n: v.hoje, antes: real, depois: v.u === '%' ? '%' : '', casas: v.casas, a: `${minuscula(d.curto)}, ${d.concluida ? 'no fim' : 'hoje'}`, b: andou ? b : `A meta ${d.concluida ? 'era' : 'é'} ${mostrar(v, v.alvo)} até ${mesAno(v.prazo)}.` }
  const lado = andou < 0 ? 'a menos' : 'a mais', frase = d.texto.frase.replace(/\s+em \S+ (?:m[eê]s|meses|anos?)$/i, '')
  return { ...base, n: Math.abs(andou), antes: real, depois: '', casas: v.casas, a: frase ? `${frase} ${tempo}` : `${v.u === '%' ? `${diferenca({ u: '%', casas: v.casas }, andou).endsWith('ponto') ? 'ponto' : 'pontos'} ` : ''}${lado} em ${minuscula(d.curto)}, ${tempo}`, b }
}
/** As telas, na ordem. A que não tem o que dizer não entra: nada de tela vazia. */
export function telasDaMeta(d: DadosDaMeta): TelaMeta[] {
  const v = d.v, l: TelaMeta[] = [capaDe(d)], f = fraseDaPrevisao(v), t = d.texto
  if (v) l.push({ tipo: 'estrada', k: 'estrada', a: d.concluida ? (v.falta ? `Terminou a ${diferenca(v, v.falta)} da meta` : 'A meta foi alcançada') : `${f.a}${f.b}`, b: d.titulo, v })
  if (t.deu.length) l.push({ tipo: 'lista', k: 'deu', a: 'O que deu certo', b: '', itens: t.deu })
  if (d.antes && d.depois && d.antes.url !== d.depois.url) l.push({ tipo: 'antes', k: 'antes', a: 'Antes e depois', b: '', antes: d.antes, depois: d.depois })
  const usadas = new Set([d.antes?.url, d.depois?.url])
  d.fotos.filter((x) => l.every((s) => s.tipo !== 'antes') || !usadas.has(x.url)).slice(0, 4).forEach((foto, i) => l.push({ tipo: 'foto', k: `foto${i}`, a: foto.de ?? d.curto, b: data(foto.em), foto }))
  if (d.quem.length) l.push({ tipo: 'lista', k: 'quem', a: 'Quem fez', b: '', itens: d.quem.slice(0, 6) })
  if (!d.concluida && t.mudar.length) l.push({ tipo: 'lista', k: 'mudar', a: 'O que vem agora', b: '', itens: t.mudar })
  l.push({ tipo: 'fim', k: 'fim', a: d.concluida ? d.titulo : v && !v.obra ? `A meta é ${mostrar(v, v.alvo)}` : 'O próximo passo é terminar', b: d.concluida ? (v ? `Concluída em ${mesAno(v.agora)}.` : '') : v ? `Até ${mesAno(v.prazo)}.` : '', v })
  return l.map((s) => mudar(s, d.mudou?.[s.k]))
}
/** O texto do chefe por cima. Na tela de lista, cada linha é um item. */
function mudar(s: TelaMeta, m?: { a?: string; b?: string }): TelaMeta {
  if (!m) return s
  const a = m.a || s.a
  return s.tipo === 'lista' ? { ...s, a, itens: m.b ? m.b.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6) : s.itens } : { ...s, a, b: m.b ?? s.b }
}
export const textoDeBaixo = (s: TelaMeta) => (s.tipo === 'lista' ? s.itens.join('\n') : s.b)
/** Quem fez: só o que foi entregue. Na apresentação ninguém aparece pelo que falta. */
export const quemFez = (es: Entrega[]) => es.filter((e) => e.feitas > 0).map((e) => `${e.nome}: ${e.feitas} ${e.feitas === 1 ? 'tarefa concluída' : 'tarefas concluídas'}`)
/** A mesma conta para a meta que já terminou, com a foto que o histórico guardou. */
export function previsaoDaConclusao(c: Conclusao): Previsao | null {
  const n = c.numero, ps = Object.values(c.projetos ?? {})
  if (!n && !ps.length) return null
  const hoje = n ? n.fim : Math.round(ps.reduce((s, p) => s + p.feito, 0) / ps.length), base = n?.base ?? 0, alvo = n?.meta ?? 100, falta = Math.max(0, alvo < base ? hoje - alvo : alvo - hoje)
  const meio = n ? Object.values(c.pontos ?? {}).filter((p) => p.em > c.desde && p.em < c.quando).sort((a, b) => a.em - b.em).slice(-5) : []
  return { u: n?.u ?? '%', casas: n?.casas ?? 0, pontos: [{ em: c.desde, v: base }, ...meio, { em: Math.max(c.quando, c.desde + 1), v: hoje }], base, hoje, alvo, desde: c.desde, prazo: c.prazo, agora: c.quando, fim: null, falta, e: falta ? 'venceu' : 'chegou', obra: !n, acabou: true }
}
/** Os dados da meta concluída, ou de uma fase que passou, do jeito que a apresentação e o livro pedem. */
export function dadosDaConcluida(p: Plano, fase?: string): DadosDaMeta {
  const c = (fase ? p.fases?.[fase] : p.conclusao)!, titulo = p.objetivo.replace(/\.$/, ''), an = lerAnalise(fase ? p.fases?.[fase]?.analise : p.analise)
  return { titulo, curto: p.meta?.nome ?? titulo, v: previsaoDaConclusao(c), texto: an ?? { ...VAZIA, deu: porLinha(c.texto.replace(/\. /g, '.\n')) }, quem: Object.values(c.projetos ?? {}).map((x) => (x.quem ? `${x.t}: ${x.quem}` : x.t)),
    antes: c.antes, depois: c.depois, fotos: Object.values(c.fotos ?? {}), concluida: true, mudou: fase ? p.fases?.[fase]?.apresentacao : p.apresentacao }
}
/** Quantos segundos cada tela fica no vídeo. */
export const segundos = (s: TelaMeta) => (s.tipo === 'capa' ? 6 : s.tipo === 'estrada' ? 8 : s.tipo === 'lista' ? 3 + 1.6 * s.itens.length : s.tipo === 'antes' ? 6 : s.tipo === 'foto' ? 4 : 4.5)
