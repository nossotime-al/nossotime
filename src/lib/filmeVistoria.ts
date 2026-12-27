import { indicesDe, respostaRuim, type ModeloFormulario, type Resposta } from './formulariosCatalogo'
import { notaDe, corNota, indice, type VisitaNota } from './notaVistoria'

/*
 * A vistoria do Time em Campo em filme (dono 24/12: "quando você clicar em péssimas, regulares e boas, ou no nome da unidade,
 * tem que mostrar as fotos, em um estilo cinematográfico... todas as fotos e o ambiente daquela foto... isso para todas as vistorias").
 * Aqui a visita vira uma lista de cenas; quem mostra é src/telas/CinemaVistoria.tsx. Nada sai do Nosso Time (dono 24/12:
 * "é o time em campo dentro dos cartões daquilo que você quer ver").
 */
export type Foto = { id: string; type?: string; caption?: string; room?: string; obs?: string; drive?: string; tirada_em?: string }
export type Ambiente = { id?: string; name: string; situacao?: string; descricao?: string; categoria_problema?: string; findings?: { issue?: string; point?: string; media?: Foto[] }[] }
export type VisitaCompleta = Omit<VisitaNota, 'rooms'> & {
  unit_id: number; status: string; inspected_on: string; inspector?: string; rooms?: Ambiente[]; photos?: Foto[]
  observacoes?: { id: string; quem?: string; texto?: string }[]; chegada?: { foto?: Foto; lat?: number; lng?: number; fora?: boolean; distancia_m?: number }
}

export type Tom = 'verm' | 'ouro' | 'verde' | 'azul'
/** Uma foto (ou, quando o ambiente ruim ficou sem foto, só o que foi escrito dele). url = endereço na nuvem; path = onde ela está guardada. */
export type Cena = { id: string; url?: string; path?: string; ambiente: string; situacao?: string; tom: Tom; texto?: string; problema?: string; quando?: string; quem?: string }
export type Filme = { chave: string; nome: string; sub: string; data: string; quem?: string; nota: string; tom: Tom; resumo: string; cenas: Cena[]; fotos: number; /** não é vistoria (foto de comando, reunião, chamado): o que dizer no lugar de "Vistoria de..." */ livre?: string }
export type Sessao = {
  titulo: string; filmes: Filme[]
  /** abre nesta visita */ chave?: string
  /** abre só com esta nota (Péssima, Regular, Boa...); as outras ficam a um toque */ nota?: string
  /** abre direto na primeira cena que serve (um ambiente, um tipo de problema) */ cena?: (c: Cena) => boolean
}

const PESO: Record<string, number> = { 'Péssimo': 0, Regular: 1, Bom: 2 }
const tomDe = (s?: string): Tom => (s === 'Péssimo' ? 'verm' : s === 'Regular' ? 'ouro' : s === 'Bom' ? 'verde' : 'azul')
const lista = <T,>(v: T[] | Record<string, T> | undefined | null): T[] => (Array.isArray(v) ? v : Object.values(v ?? {})).filter(Boolean)
const conta = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`
const dataBR = (d?: string) => (d ?? '').slice(0, 10).split('-').reverse().join('/')
export const momento = (t?: string | number) => { const d = new Date(t ?? NaN); return Number.isNaN(d.getTime()) ? undefined : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'America/Maceio' }) }

/** A visita de uma unidade: a chegada abre, depois os ambientes do pior para o melhor, cada foto com o ambiente dela. */
export function filmeDaVistoria(v: VisitaCompleta, onde: { org: string; id: string; nome: string; sub?: string }): Filme {
  const rooms = lista(v.rooms), obs = new Map(lista(v.observacoes).map((o) => [o.id, o]))
  const guardada = (m: Foto, pasta?: string) => `orgaos/${onde.org}/inspecoes/${onde.id}/${pasta ?? 'geral'}/${m.id}.jpg`
  const imagem = (m?: Foto): m is Foto => Boolean(m?.id) && !/pdf|audio|video/.test(m!.type ?? '')
  const cenas: Cena[] = [], usadas = new Set<string>()
  const por = (m: Foto, c: Omit<Cena, 'id' | 'url' | 'path' | 'quando'>, pasta?: string) => { if (usadas.has(m.id)) return; usadas.add(m.id); cenas.push({ ...c, id: m.id, url: m.drive, path: guardada(m, pasta), quando: momento(m.tirada_em) }) }

  if (imagem(v.chegada?.foto)) por(v.chegada!.foto!, { ambiente: 'Chegada', tom: 'azul' }, v.chegada!.foto!.room)
  const fotos = lista(v.photos).filter(imagem)
  const ordem = rooms.map((r, i) => ({ r, i })).sort((a, b) => (PESO[a.r.situacao ?? ''] ?? 3) - (PESO[b.r.situacao ?? ''] ?? 3) || a.i - b.i)
  for (const { r, i } of ordem) {
    const problemas = lista(r.findings), base = { ambiente: r.name, situacao: r.situacao, tom: tomDe(r.situacao), problema: r.categoria_problema }
    const texto = r.descricao?.trim() || problemas.map((f) => f.issue || f.point).filter(Boolean).join('. ') || undefined
    const antes = cenas.length
    for (const m of fotos) if (r.id ? m.room === r.id : m.room === r.name) por(m, { ...base, texto: (m.obs && obs.get(m.obs)?.texto?.trim()) || texto }, m.room)
    for (const f of problemas) for (const m of lista(f.media)) if (imagem(m)) por(m, { ...base, texto: f.issue || texto }, m.room)
    // ambiente ruim sem nenhuma foto também aparece: o que foi escrito dele não pode sumir
    if (cenas.length === antes && (r.situacao === 'Péssimo' || r.situacao === 'Regular')) cenas.push({ ...base, id: `sem-foto-${r.id ?? i}`, texto })
  }
  for (const m of fotos) { const legenda = m.caption?.trim(); por(m, { ambiente: legenda && legenda.length < 60 ? legenda : 'Foto geral da visita', tom: 'azul', texto: m.obs ? obs.get(m.obs)?.texto?.trim() : undefined }, m.room) }

  const n = (s: string) => rooms.filter((r) => r.situacao === s).length
  const partes = [n('Péssimo') && conta(n('Péssimo'), 'péssimo', 'péssimos'), n('Regular') && conta(n('Regular'), 'regular', 'regulares'), n('Bom') && conta(n('Bom'), 'bom', 'bons')].filter(Boolean).join(', ')
  return {
    chave: `${onde.org}|${onde.id}`, nome: onde.nome, sub: onde.sub ?? '', data: dataBR(v.inspected_on), quem: v.inspector, nota: notaDe(indice(v)), tom: corNota(indice(v)),
    resumo: rooms.length ? conta(rooms.length, 'ambiente', 'ambientes') + (partes ? `: ${partes}` : '') : '', cenas, fotos: usadas.size,
  }
}

/** A visita de um formulário das equipes: a foto de entrada abre, depois as outras, com as respostas. */
export function filmeDoFormulario(f: ModeloFormulario, r: Resposta, onde: { org: string; sub?: string }): Filme {
  const respondidas = f.perguntas.map((p) => ({ p, v: r.r?.[p.id] })).filter((x) => x.v != null && x.v !== '' && !(Array.isArray(x.v) && !x.v.length))
  const linha = (l: typeof respondidas) => l.map(({ p, v }) => `${p.texto.replace(/[?:]\s*$/, '')}: ${Array.isArray(v) ? v.join(', ') : v}`).join('. ')
  const ruins = respondidas.filter(({ p, v }) => respostaRuim(p, v)), fora = Boolean(r.entrada?.fora), ruim = ruins.length > 0 || fora, quando = momento(r.entrada?.em ?? r.em)
  const nome = r.unidade_nome ?? r.entrada?.endereco ?? r.endereco ?? f.nome
  const cenas: Cena[] = []
  if (r.entrada?.foto) cenas.push({ id: r.id + '-entrada', url: r.entrada.foto.url, path: r.entrada.foto.path, ambiente: 'Entrada', tom: fora ? 'verm' : 'azul', situacao: fora ? 'Fora da unidade' : undefined, texto: r.entrada.endereco, quando })
  lista(r.fotos).forEach((x, i) => cenas.push({ id: `${r.id}-${i}`, url: x.url, path: x.path, ambiente: f.nome, tom: ruins.length ? 'verm' : 'verde', situacao: ruins.length ? 'Com problema' : undefined, texto: linha(ruins.length ? ruins : respondidas) || r.obs, quando: momento(r.em) }))
  if (!cenas.length || (ruins.length && !r.fotos?.length)) cenas.push({ id: r.id + '-respostas', ambiente: f.nome, tom: ruins.length ? 'verm' : 'azul', situacao: ruins.length ? 'Com problema' : undefined, texto: linha(ruins.length ? ruins : respondidas) || r.obs })
  return {
    chave: `${onde.org}|${f.id}|${r.id}`, nome, sub: [nome === f.nome ? '' : f.nome, onde.sub].filter(Boolean).join(' · '), data: new Date(r.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }), quem: r.por_nome,
    nota: ruim ? 'Com problema' : 'Sem problema', tom: ruim ? 'verm' : 'verde', resumo: indicesDe(f, [r]).slice(0, 3).map((i) => `${i.pergunta.texto.replace(/[?:]\s*$/, '')}: ${i.texto}`).join(' · '), cenas, fotos: cenas.filter((c) => c.url || c.path).length,
  }
}

/* quem abre avisa; a tela, montada uma vez no app, mostra por cima de tudo */
const EVENTO = 'nt-cinema'
/** Devolve se alguma tela mostrou (quem mostra avisa com preventDefault). */
export const abrirFilme = (s: Sessao): boolean => s.filmes.length > 0 && !dispatchEvent(new CustomEvent<Sessao>(EVENTO, { detail: s, cancelable: true }))
export const aoAbrirFilme = (f: (s: Sessao) => void) => { const g = (e: Event) => { e.preventDefault(); f((e as CustomEvent<Sessao>).detail) }; addEventListener(EVENTO, g); return () => removeEventListener(EVENTO, g) }
