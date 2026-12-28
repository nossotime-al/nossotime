/*
 * O livro da gestão (dono 27/12 13h: "no final do mandato [...] vai ser um book que poderá ser baixado e feito um livro", "o book já vem
 * configurado para impressão, tudo certinho"; modelo A, a estrada). Daqui sai a ordem das páginas: capa, a estrada dos anos, a palavra do
 * chefe, um capítulo por ano (ou por área, quando o livro é de um ano só) e cada meta com a foto de um lado e o número do outro.
 * Contas puras; quem desenha é src/lib/desenhoDoLivro.ts.
 */
import { NOME_RES, noPeriodo, type FotoMeta, type MetaNoMapa, type Periodo, type Resultado } from './conclusao'
import { mostrar } from './metaCentral'
import { capaDe, dadosDaConcluida } from './slidesDaMeta'
import type { Previsao } from './analiseMeta'
import type { Plano } from './plano'

/** O que o chefe guardou deste livro (orgaos/{org}/livros/{k}). `escolha` só leva o que ele mudou: a cumprida entra sozinha. */
export type LivroGuardado = { lugar?: string; frase?: string; palavra?: string; escolha?: Record<string, boolean>; em?: number; por?: string }
export type MetaDoLivro = { id: string; org: string; pid: string; fase?: string; titulo: string; faixa: string; quando: number; desde: number; res: Resultado; valor: string; numero: string; frase: string; texto: string; alvo: string; quem: string; v: Previsao | null; antes?: FotoMeta; depois?: FotoMeta; fotos: FotoMeta[] }
export type Parada = { nome: string; n: number }
export type Pagina = { k: string; nome: string } & (
  | { tipo: 'capa'; lugar: string; periodo: string; n: number; frase: string }
  | { tipo: 'contracapa'; lugar: string; periodo: string; frase: string }
  | { tipo: 'rosto'; lugar: string; periodo: string; titulo: string; quem: string }
  | { tipo: 'mapa'; lado: 0 | 1; titulo: string; paradas: Parada[] }
  | { tipo: 'palavra'; texto: string; quem: string }
  | { tipo: 'abre'; titulo: string; n: number; frase: string }
  | { tipo: 'lista'; titulo: string; itens: { t: string; valor: string; res: Resultado }[] }
  | { tipo: 'imagem'; m: MetaDoLivro }
  | { tipo: 'meta'; m: MetaDoLivro; foto?: FotoMeta }
  | { tipo: 'fotos'; titulo: string; fotos: FotoMeta[] }
  | { tipo: 'fecho'; texto: string }
  | { tipo: 'credito'; lugar: string; periodo: string; texto: string }
  | { tipo: 'vazia' }
)
export const mesAno = (t: number) => new Date(t).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
export const quandoFoi = (m: Pick<MetaDoLivro, 'quando' | 'faixa'>) => `${m.faixa}, ${mesAno(m.quando)}`
export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`

/** As metas concluídas do período, na ordem em que terminaram. */
export function metasDoLivro(metas: { org: string; p: Plano }[], mapa: MetaNoMapa[], p: Periodo): MetaDoLivro[] {
  return noPeriodo(mapa, p).filter((m) => m.res !== 'aberta').flatMap((m): MetaDoLivro[] => {
    const [pid, fase] = m.id.split('~'), g = metas.find((x) => x.p.id === pid && x.org === m.org), c = g && (fase ? g.p.fases?.[fase] : g.p.conclusao)
    if (!g || !c) return []
    const d = dadosDaConcluida(g.p, fase), s = capaDe(d), mu = d.mudou?.capa
    // com frase, o número é o quanto mudou; sem frase, é como terminou, com o nome da meta embaixo
    const dita = mu?.a || (d.texto.frase && s.a), n = !d.v || (d.v.obra && d.v.hoje >= 100) ? '' : dita ? `${s.antes}${mostrar({ u: '', casas: s.casas }, s.n)}${s.depois}` : mostrar(d.v, d.v.hoje)
    return [{ id: m.id, org: g.org, pid, ...(fase ? { fase } : {}), titulo: d.titulo, faixa: m.faixa, quando: c.quando, desde: c.desde, res: c.res, valor: c.hoje, numero: n, frase: (n && dita) || d.titulo, texto: c.texto, alvo: c.alvo,
      quem: [...new Set(Object.values(c.projetos ?? {}).flatMap((x) => (x.quem ?? '').split(', ')).filter(Boolean))].join(', '), v: d.v, antes: c.antes, depois: c.depois, fotos: d.fotos }]
  })
}
export const entraNoLivro = (m: Pick<MetaDoLivro, 'id' | 'res'>, l?: LivroGuardado | null) => l?.escolha?.[m.id] ?? m.res === 'cumprida'
/** Só guarda o que é diferente do normal: meta concluída depois entra sozinha no livro. */
export const escolhaDe = (todas: Pick<MetaDoLivro, 'id' | 'res'>[], dentro: Set<string>): Record<string, boolean> =>
  Object.fromEntries(todas.filter((m) => dentro.has(m.id) !== (m.res === 'cumprida')).map((m) => [m.id, dentro.has(m.id)]))

/** As fotos de cada meta: a página da esquerda, as que sobram e nunca a mesma duas vezes. */
export function fotosDaPagina(m: MetaDoLivro): { par?: [FotoMeta, FotoMeta]; so?: FotoMeta; resto: FotoMeta[] } {
  const par = m.antes && m.depois && m.antes.url !== m.depois.url ? [m.antes, m.depois] as [FotoMeta, FotoMeta] : undefined, so = par ? undefined : m.depois ?? m.antes ?? m.fotos[m.fotos.length - 1]
  const usadas = new Set([...(par ?? []), ...(so ? [so] : [])].map((f) => f.url))
  return { par, so, resto: m.fotos.filter((f) => !usadas.has(f.url)) }
}
export type DadosDoLivro = { metas: MetaDoLivro[]; lugar: string; periodo: string; quem: string; guardado?: LivroGuardado | null; gerado: string }
const POR_LISTA = 20, POR_EXTENSO = ['', '', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze']
/** Capítulo por ano; livro de um ano só ganha um capítulo por área. */
export function capitulos(metas: MetaDoLivro[]): { nome: string; ano: boolean; metas: MetaDoLivro[] }[] {
  const anos = new Set(metas.map((m) => new Date(m.quando).getFullYear())), porAno = anos.size > 1, g = new Map<string, MetaDoLivro[]>()
  for (const m of [...metas].sort((a, b) => a.quando - b.quando)) { const k = porAno ? String(new Date(m.quando).getFullYear()) : m.faixa; g.set(k, [...(g.get(k) ?? []), m]) }
  const l = [...g].map(([nome, ms]) => ({ nome, ano: porAno, metas: ms }))
  return porAno ? l : l.sort((a, b) => b.metas.length - a.metas.length || a.nome.localeCompare(b.nome, 'pt-BR'))
}
export const lugarDe = (d: DadosDoLivro) => d.guardado?.lugar || d.lugar
export function fraseDaCapa(metas: MetaDoLivro[], g?: LivroGuardado | null): { n: number; frase: string } {
  const c = metas.filter((m) => m.res === 'cumprida').length, n = c || metas.length
  return { n, frase: g?.frase || (c ? (n === 1 ? 'meta cumprida' : 'metas cumpridas') : n === 1 ? 'meta concluída' : 'metas concluídas') }
}
export function capaDoLivro(d: DadosDoLivro): { capa: Pagina; contra: Pagina } {
  const f = fraseDaCapa(d.metas, d.guardado), x = { lugar: lugarDe(d), periodo: d.periodo }
  return { capa: { k: 'capa', nome: 'Capa', tipo: 'capa', ...x, ...f }, contra: { k: 'contracapa', nome: 'Contracapa', tipo: 'contracapa', ...x, frase: `${f.n} ${f.frase}` } }
}
/**
 * As páginas de dentro. A página 1 fica à direita; daí em diante cada par abre junto (2 e 3, 4 e 5...), por isso a foto da meta é sempre
 * par e o texto sempre ímpar. A conta fecha em múltiplo de 4, que é como a gráfica dobra o papel.
 */
export function miolo(d: DadosDoLivro): Pagina[] {
  const caps = capitulos(d.metas), l: Pagina[] = [], f = fraseDaCapa(d.metas, d.guardado), x = { lugar: lugarDe(d), periodo: d.periodo }
  l.push({ k: 'rosto', nome: 'Abertura', tipo: 'rosto', ...x, titulo: `${f.n} ${f.frase}`, quem: d.quem })
  const paradas = caps.slice(0, 8).map((c) => ({ nome: c.nome, n: c.metas.length })), anos = caps.length, titulo = caps[0]?.ano ? `A estrada de ${POR_EXTENSO[anos] ?? anos} anos` : `A estrada de ${d.metas[0] ? new Date(d.metas[0].quando).getFullYear() : d.periodo}`
  l.push({ k: 'mapa0', nome: 'A estrada', tipo: 'mapa', lado: 0, titulo, paradas }, { k: 'mapa1', nome: 'A estrada', tipo: 'mapa', lado: 1, titulo, paradas })
  const palavra = d.guardado?.palavra?.trim()
  if (palavra) l.push({ k: 'antes-palavra', nome: 'Palavra de abertura', tipo: 'fecho', texto: '' }, { k: 'palavra', nome: 'Palavra de abertura', tipo: 'palavra', texto: palavra, quem: d.quem })
  for (const c of caps) {
    const cu = c.metas.filter((m) => m.res === 'cumprida').length, itens = c.metas.map((m) => ({ t: m.titulo, valor: m.valor, res: m.res })), n = c.metas.length
    l.push({ k: `abre-${c.nome}`, nome: c.nome, tipo: 'abre', titulo: c.nome, n, frase: cu === n ? (n === 1 ? 'meta cumprida' : 'metas cumpridas') : `${n === 1 ? 'meta' : 'metas'}, ${plural(cu, 'cumprida', 'cumpridas')}` })
    const partes = Math.ceil(itens.length / POR_LISTA)
    for (let i = 0; i < partes; i++) l.push({ k: `lista-${c.nome}-${i}`, nome: c.nome, tipo: 'lista', titulo: c.ano ? `As metas de ${c.nome}` : 'As metas', itens: itens.slice(i * POR_LISTA, (i + 1) * POR_LISTA) })
    if (partes % 2 === 0) l.push({ k: `pausa-${c.nome}`, nome: c.nome, tipo: 'vazia' })
    for (const m of c.metas) {
      const { resto } = fotosDaPagina(m)
      l.push({ k: `foto-${m.id}`, nome: m.titulo, tipo: 'imagem', m }, { k: `meta-${m.id}`, nome: m.titulo, tipo: 'meta', m, ...(resto.length === 1 ? { foto: resto[0] } : {}) })
      if (resto.length > 1) { const q = resto.slice(0, 4), meio = Math.floor(q.length / 2); l.push({ k: `mais0-${m.id}`, nome: m.titulo, tipo: 'fotos', titulo: m.titulo, fotos: q.slice(0, meio) }, { k: `mais1-${m.id}`, nome: m.titulo, tipo: 'fotos', titulo: m.titulo, fotos: q.slice(meio) }) }
    }
  }
  l.push({ k: 'fecho', nome: 'Final', tipo: 'fecho', texto: 'A estrada continua.' }, { k: 'credito', nome: 'Final', tipo: 'credito', ...x, texto: d.gerado })
  while (l.length % 4) l.push({ k: `fim-${l.length}`, nome: 'Final', tipo: 'vazia' })
  return l
}
/** O que abre junto na tela: a capa, a página 1 sozinha, os pares e a contracapa. null = lado sem página. */
export function folhasAbertas(capa: Pagina, dentro: Pagina[], contra: Pagina, uma: boolean): (Pagina | null)[][] {
  if (uma) return [capa, ...dentro, contra].map((p) => [p])
  const l: (Pagina | null)[][] = [[null, capa], [null, dentro[0]]]
  for (let i = 1; i < dentro.length; i += 2) l.push([dentro[i], dentro[i + 1] ?? null])
  return [...l, [contra, null]]
}

/* ------------------------------------------------------------------ a gráfica */
/** Medidas em milímetros. `folga` é a borda de papel onde ficam as marcas de corte e quem gerou: a gráfica corta fora. */
export const LIVRO = { larg: 210, alt: 280, sangria: 3, folga: 14, dpi: 300 }
/** Largura da lombada, para papel couché 150 g (0,12 mm por folha). Até 48 páginas o livro é grampeado, sem lombada. */
export const lombada = (paginas: number) => (paginas <= 48 ? 0 : Math.round((paginas / 2) * 0.12 * 2) / 2)
export function fichaDaGrafica(paginas: number): string[] {
  const e = lombada(paginas)
  return [`Tamanho fechado: ${LIVRO.larg / 10} x ${LIVRO.alt / 10} cm, em pé`, `Miolo: ${paginas} páginas, colorido dos dois lados, couché 150 g`, e ? `Capa: aberta, com lombada de ${e.toLocaleString('pt-BR')} mm` : 'Capa: aberta, sem lombada (livro grampeado)', `Sangria de ${LIVRO.sangria} mm e marcas de corte já nos arquivos`, 'Imagens em 300 pontos por polegada, cores em RGB']
}
export const resultadoDe = (r: Resultado) => NOME_RES[r]
