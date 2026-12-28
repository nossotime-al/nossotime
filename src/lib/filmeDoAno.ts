/*
 * O filme da gestão (dono 27/12 13h: "no final do ano se cria um resumo [...] isso vira uma apresentação e um filme para a gestão, no filme
 * todos os anexos de fotos importantes das metas são incluídos, filtrar para não colocar docs juntos"; 28/12 0h00, modelo B: as fotos na tela
 * toda). Daqui saem as cenas, iguais para o filme, para a apresentação e para o PDF. Só entram fotos: documento já fica fora ao concluir a
 * meta (src/lib/conclusao.ts). Contas puras; quem desenha é src/lib/desenhoDoFilme.ts.
 */
import type { FotoMeta } from './conclusao'
import { entraNoLivro, fotosDaPagina, fraseDaCapa, mesAno, quandoFoi, type MetaDoLivro } from './livroDaGestao'

/** O que o chefe guardou deste filme (orgaos/{org}/filmes/{k}). Só o que ele mudou: a meta cumprida e as fotos dela entram sozinhas. */
export type FilmeGuardado = { metas?: Record<string, boolean>; fotos?: Record<string, boolean>; textos?: Record<string, { a: string; b: string }>; em?: number; por?: string }
export type Cena = { k: string; /** título, que o chefe muda */ a: string; b: string } & (
  | { tipo: 'abre' | 'ano' | 'conta' | 'fim'; foto?: FotoMeta }
  | { tipo: 'antes' | 'foto'; foto: FotoMeta }
  | { tipo: 'meta'; numero: string; foto?: FotoMeta }
  | { tipo: 'dupla'; fotos: [FotoMeta, FotoMeta] }
  | { tipo: 'nomes'; nomes: string[] }
)
export type DadosDoFilme = { metas: MetaDoLivro[]; lugar: string; periodo: string; guardado?: FilmeGuardado | null }
/** Um nome curto e fixo para cada foto, para guardar a escolha. */
export function chaveDaFoto(url: string): string { let a = 5381, b = 52711; for (let k = 0; k < url.length; k++) { const c = url.charCodeAt(k); a = (Math.imul(a, 33) ^ c) >>> 0; b = (Math.imul(b, 31) + c) >>> 0 } return `f${a.toString(36)}${b.toString(36)}` }
export const metaNoFilme = (m: MetaDoLivro, g?: FilmeGuardado | null) => entraNoLivro(m, { escolha: g?.metas })
export const fotoNoFilme = (f: FotoMeta, g?: FilmeGuardado | null) => g?.fotos?.[chaveDaFoto(f.url)] !== false
/** Todas as fotos da meta, na ordem do tempo e sem repetir. */
export function fotosDaMeta(m: MetaDoLivro): FotoMeta[] { const v = new Set<string>(); return [m.antes, ...m.fotos, m.depois].filter((f): f is FotoMeta => Boolean(f && !v.has(f.url) && v.add(f.url))).sort((a, b) => a.em - b.em) }
/** A meta que não chegou lá diz como terminou, nunca aparece como cumprida. */
export const comoFoi = (m: MetaDoLivro) => (m.res === 'cumprida' ? quandoFoi(m) : `${m.res === 'parte' ? 'Cumprida em parte' : 'Não cumprida'}. ${quandoFoi(m)}`)
const semFora = (m: MetaDoLivro, g?: FilmeGuardado | null): MetaDoLivro => { const ok = (f?: FotoMeta) => (f && fotoNoFilme(f, g) ? f : undefined); return { ...m, antes: ok(m.antes), depois: ok(m.depois), fotos: m.fotos.filter((f) => fotoNoFilme(f, g)) } }
const Mes = (t: number) => { const s = mesAno(t); return s.charAt(0).toUpperCase() + s.slice(1) }
const POR_TELA = 8

/** As cenas, na ordem do ano. A que não tem o que mostrar não entra. */
export function cenasDoFilme(d: DadosDoFilme): Cena[] {
  const ms = d.metas.filter((m) => metaNoFilme(m, d.guardado)).sort((a, b) => a.quando - b.quando).map((m) => semFora(m, d.guardado)); if (!ms.length) return []
  const l: Cena[] = [], capas = ms.flatMap((m) => { const f = m.depois ?? m.fotos[m.fotos.length - 1]; return f ? [f] : [] }), anos = new Set(ms.map((m) => new Date(m.quando).getFullYear()))
  l.push({ k: 'abre', tipo: 'abre', a: d.periodo, b: d.lugar, foto: capas[0] })
  let ano = 0
  for (const m of ms) {
    const este = new Date(m.quando).getFullYear(), { par, so, resto } = fotosDaPagina(m)
    if (anos.size > 1 && este !== ano) { ano = este; const n = ms.filter((x) => new Date(x.quando).getFullYear() === este); l.push({ k: `ano${este}`, tipo: 'ano', a: String(este), b: conta(n), foto: undefined }) }
    if (par) l.push({ k: `${m.id}_antes`, tipo: 'antes', a: 'Antes', b: Mes(par[0].em), foto: par[0] })
    l.push({ k: m.id, tipo: 'meta', numero: m.numero, a: m.frase, b: comoFoi(m), foto: par?.[1] ?? so })
    for (let i = 0; i < resto.length; i += 2) {
      const [x, y] = [resto[i], resto[i + 1]], k = `${m.id}_${chaveDaFoto(x.url)}`, a = x.de && (!y || y.de === x.de) ? x.de : m.titulo
      l.push(y ? { k, tipo: 'dupla', a, b: Mes(y.em), fotos: [x, y] } : { k, tipo: 'foto', a, b: Mes(x.em), foto: x })
    }
  }
  l.push({ k: 'conta', tipo: 'conta', a: conta(ms), b: `${d.lugar}, ${d.periodo}`, foto: capas[capas.length - 1] })
  const nomes = [...new Set(ms.flatMap((m) => m.quem.split(', ')).filter(Boolean))]
  for (let i = 0; i < nomes.length; i += POR_TELA) l.push({ k: `nomes${i / POR_TELA}`, tipo: 'nomes', a: 'Quem fez', b: '', nomes: nomes.slice(i, i + POR_TELA) })
  l.push({ k: 'fim', tipo: 'fim', a: d.lugar, b: d.periodo })
  return l.map((c) => { const t = d.guardado?.textos?.[c.k]; return t ? { ...c, a: t.a || c.a, b: t.b } : c })
}
function conta(ms: MetaDoLivro[]) { const f = fraseDaCapa(ms); return `${f.n} ${f.frase}` }
export const fotosDaCena = (c: Cena): FotoMeta[] => (c.tipo === 'dupla' ? c.fotos : 'foto' in c && c.foto ? [c.foto] : [])
/** Cena de foto só entra quando a foto abriu; a da meta continua, com o número no fundo do filme. */
export const comAsFotos = (l: Cena[], abriu: (url: string) => boolean): Cena[] => l.flatMap((c): Cena[] => {
  if (c.tipo === 'dupla') { const f = c.fotos.filter((x) => abriu(x.url)); return f.length === 2 ? [c] : f.length ? [{ k: c.k, a: c.a, b: c.b, tipo: 'foto', foto: f[0] }] : [] }
  if (!('foto' in c) || !c.foto || abriu(c.foto.url)) return [c]
  return c.tipo === 'antes' || c.tipo === 'foto' ? [] : [{ ...c, foto: undefined } as Cena]
})

const BASE: Record<Cena['tipo'], number> = { abre: 5, ano: 3.2, antes: 3.6, meta: 5.4, foto: 3.6, dupla: 4, conta: 5, nomes: 5, fim: 4 }, CURTA = 2.4, LONGO = 180
/** Quantos segundos cada cena fica. Filme comprido encurta as fotos e as metas, sem tirar nenhuma. */
export function tempos(l: Cena[]): number[] {
  const t = l.map((c) => BASE[c.tipo] + (c.tipo === 'nomes' ? c.nomes.length * 0.25 : 0)), soma = t.reduce((s, x) => s + x, 0), z = Math.min(1, LONGO / Math.max(1, soma))
  return t.map((x) => Math.max(Math.min(x, CURTA), x * z))
}
export const duracao = (l: Cena[]) => tempos(l).reduce((s, x) => s + x, 0)
/** Em que cena está o segundo `t` do filme, e há quanto tempo ela começou. */
export function cenaEm(ts: number[], t: number): { k: number; x: number } { let k = 0, x = Math.max(0, t); while (k < ts.length - 1 && x >= ts[k]) x -= ts[k++]; return { k, x: Math.min(x, ts[k] ?? 0) } }
export const relogio = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
