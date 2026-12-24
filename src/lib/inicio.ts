/*
 * Página principal em tela cheia (dono 24/12 0h50: "faça esse"): só as contas e as frases, sem tela.
 * Tudo sai dos prazos e do histórico dos comandos. Não usa análise nenhuma: a mesma lista dá sempre a mesma tela.
 * Sem imports de execução, para as travas (scripts/travas.mjs) rodarem este arquivo direto.
 */
import type { Item, Membro } from './modelo'

const DIA = 864e5
const FUSO = 'America/Maceio'
export type Genero = 'm' | 'f'
/** Como a tela chama o que está aberto: chefe tem comandos; os outros perfis, tarefas. */
export type Palavra = { um: string; varios: string; g: Genero }
export const COMANDO: Palavra = { um: 'comando', varios: 'comandos', g: 'm' }
export const TAREFA: Palavra = { um: 'tarefa', varios: 'tarefas', g: 'f' }

const M = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez']
export const extenso = (n: number, g: Genero = 'm') => (g === 'f' && n === 1 ? 'uma' : g === 'f' && n === 2 ? 'duas' : M[n] ?? String(n))
export const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

const chaveDia = (ms: number) => new Date(ms).toLocaleDateString('en-CA', { timeZone: FUSO })
/** Dias de calendário (fuso de Maceió) de `ref` até `ms`: 0 = mesmo dia, 1 = amanhã, -2 = anteontem. */
export const diasDeCalendario = (ms: number, ref: number) => Math.round((Date.parse(chaveDia(ms)) - Date.parse(chaveDia(ref))) / DIA)

/** "5 dias de atraso", "venceu hoje", "vence hoje", "vence amanhã", "4 dias". */
export function rotuloPrazo(prazo: number, ref: number): string {
  const n = diasDeCalendario(prazo, ref)
  if (prazo < ref) return n >= 0 ? 'venceu hoje' : `${-n} ${n === -1 ? 'dia' : 'dias'} de atraso`
  return n <= 0 ? 'vence hoje' : n === 1 ? 'vence amanhã' : `${n} dias`
}
/** A mesma conta na frase grande: "Cinco dias de atraso.", "Vence em quatro dias." */
export function prazoFalado(prazo: number, ref: number): string {
  const n = diasDeCalendario(prazo, ref)
  if (prazo < ref) return n >= 0 ? 'Venceu hoje.' : `${maiuscula(extenso(-n))} ${n === -1 ? 'dia' : 'dias'} de atraso.`
  return n <= 0 ? 'Vence hoje.' : n === 1 ? 'Vence amanhã.' : `Vence em ${extenso(n)} dias.`
}

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado']
export const diaDaSemana = (ms: number) => DIAS[new Date(chaveDia(ms) + 'T12:00:00Z').getUTCDay()]
/** "hoje", "amanhã", "terça" (n dias à frente). */
export const diaFalado = (n: number, agora: number) => (n <= 0 ? 'hoje' : n === 1 ? 'amanhã' : diaDaSemana(agora + n * DIA))
const noDia = (n: number, agora: number) => { const d = diaFalado(n, agora); return n <= 1 ? maiuscula(d) : (d === 'sábado' || d === 'domingo' ? 'No ' : 'Na ') + d }

const passou = (i: Item, ref: number) => i.prazo < ref
export const atrasadosEm = (itens: Item[], ref: number) => itens.filter((i) => passou(i, ref)).length
/** Do mais atrasado ao que tem mais folga. */
export const emOrdem = (itens: Item[]) => [...itens].sort((a, b) => a.prazo - b.prazo || a.id.localeCompare(b.id))

/** Os que cabem na cena: os mais atrasados e os que vencem antes. Se há atrasados demais, guarda dois lugares para o que ainda vai vencer. */
export function naCena(itens: Item[], agora: number, vagas: number): Item[] {
  const l = emOrdem(itens), atr = l.filter((i) => passou(i, agora)), vem = l.filter((i) => !passou(i, agora))
  const reserva = Math.min(2, vem.length)
  const a = atr.slice(0, Math.max(0, vagas - reserva))
  return [...a, ...vem.slice(0, vagas - a.length)]
}

/** Frase do alto. adiante = dias adiantados na barra (0 = agora). */
export function fraseEstrada(itens: Item[], agora: number, adiante: number, p: Palavra): { t: string; s: string } {
  const at = atrasadosEm(itens, agora + adiante * DIA), n = extenso(at, p.g), f = p.g === 'f'
  if (!itens.length) return { t: `${f ? 'Nenhuma' : 'Nenhum'} ${p.um} em aberto.`, s: 'Quando você criar, o prazo aparece aqui.' }
  if (adiante > 0) {
    const q = noDia(adiante, agora), nada = f ? 'nenhuma' : 'nenhum'
    return { t: at === 0 ? `${q}, ${nada} terá passado.` : `${q}, ${n} ${at === 1 ? 'terá' : 'terão'} passado.`, s: 'Só se ninguém entregar até lá. É uma conta, nada muda agora.' }
  }
  if (!at) return { t: `${f ? 'Nenhuma' : 'Nenhum'} ${p.um} passou do prazo.`, s: 'O tempo vem na sua direção. Arraste a barra e veja o que vence primeiro.' }
  return { t: `${maiuscula(n)} ${at === 1 ? p.um + ' passou' : p.varios + ' passaram'} do prazo.`, s: 'O tempo vem na sua direção. Vermelho é o que já passou por você.' }
}

/** Quem responde pelo comando: o responsável; sem ele, quem recebeu. */
export function quemResponde(i: Item): { id: string; nome: string } | null {
  const r = Object.entries(i.responsaveis ?? {})[0] ?? (i.responsavel ? [i.responsavel, i.responsavel_nome ?? ''] : null)
  if (r) return { id: r[0] as string, nome: (r[1] as string) || i.participantes?.[r[0] as string]?.nome || '' }
  const ps = Object.entries(i.participantes ?? {}), p = ps.find(([, x]) => x.papel === 'destino') ?? ps[0]
  return p ? { id: p[0], nome: p[1].nome } : null
}

export type No = { k: string; nome: string; sub: string; itens: Item[]; atrasados: number }
/** De onde vem cada comando: a secretaria ou o setor de quem responde; sem isso, a própria pessoa. No máximo `max` quadros. */
export function origens(itens: Item[], membros: Pick<Membro, 'id' | 'setor_nome'>[], agora: number, max: number): No[] {
  const setor = new Map(membros.map((m) => [m.id, (m.setor_nome ?? '').trim()]))
  const mapa = new Map<string, No & { pessoas: Set<string> }>()
  for (const i of emOrdem(itens)) {
    const q = quemResponde(i), s = q ? setor.get(q.id) ?? '' : ''
    const k = !q ? '-' : s ? 's:' + s : 'p:' + q.id
    const n = mapa.get(k) ?? { k, nome: !q ? 'Sem responsável' : s || q.nome, sub: '', itens: [], atrasados: 0, pessoas: new Set<string>() }
    n.itens.push(i); if (passou(i, agora)) n.atrasados++
    if (q && s) n.pessoas.add(q.nome)
    mapa.set(k, n)
  }
  const l = [...mapa.values()].sort((a, b) => b.atrasados - a.atrasados || b.itens.length - a.itens.length || a.nome.localeCompare(b.nome, 'pt-BR'))
    .map(({ pessoas, ...n }) => { const ps = [...pessoas]; return { ...n, sub: ps.length > 2 ? `${ps.length} pessoas` : ps.join(' e ') } })
  if (l.length <= max) return l
  const resto = l.slice(max - 1)
  return [...l.slice(0, max - 1), { k: '+', nome: `Mais ${resto.length}`, sub: '', itens: resto.flatMap((n) => n.itens), atrasados: resto.reduce((s, n) => s + n.atrasados, 0) }]
}

export type Grupo = { g: 0 | 1 | 2; titulo: string; curto: string; itens: Item[] }
const PERTO = 4
export const grupoDe = (i: Item, agora: number): 0 | 1 | 2 => (passou(i, agora) ? 0 : diasDeCalendario(i.prazo, agora) <= PERTO ? 1 : 2)
export function grupos(itens: Item[], agora: number): Grupo[] {
  const l = emOrdem(itens), ate = diaDaSemana(agora + PERTO * DIA)
  return ([0, 1, 2] as const).map((g) => {
    const x = l.filter((i) => grupoDe(i, agora) === g), um = x.length === 1
    const curto = g === 0 ? (um ? 'passou do prazo' : 'passaram do prazo') : g === 1 ? `${um ? 'vence' : 'vencem'} até ${ate}` : 'com folga'
    return { g, titulo: `${x.length} ${curto}`, curto, itens: x }
  })
}

export function fraseOrigem(nos: No[], p: Palavra): string {
  const a = nos.reduce((s, n) => s + n.atrasados, 0), m = nos.filter((n) => n.k !== '+' && n.k !== '-').sort((x, y) => y.atrasados - x.atrasados)[0]
  if (!nos.length) return `${p.g === 'f' ? 'Nenhuma' : 'Nenhum'} ${p.um} em aberto.`
  if (!a) return 'Nenhum atraso. Veja quem está com o quê.'
  if (!m?.atrasados) return a === 1 ? 'O atraso está sem responsável.' : 'Os atrasos estão sem responsável.'
  // setor ou secretaria: "em Obras"; pessoa: "com Ana Souza"
  const onde = (m.k.startsWith('s:') ? 'em ' : 'com ') + m.nome
  if (a === 1) return `O único atraso está ${onde}.`
  if (m.atrasados === a) return `Os ${extenso(a)} atrasos estão ${onde}.`
  if (m.atrasados > 1) return `${maiuscula(extenso(m.atrasados))} dos ${extenso(a)} atrasos estão ${onde}.`
  return `Os ${extenso(a)} atrasos estão em lugares diferentes.`
}

export type Dica = { t: string; s: string; itens: Item[]; pessoa?: { id: string; nome: string } }
/** O que rende mais agora: uma pessoa com vários atrasos; senão o atraso mais antigo; senão o próximo a vencer. */
export function dica(itens: Item[], agora: number): Dica | null {
  const l = emOrdem(itens), atr = l.filter((i) => passou(i, agora))
  if (!l.length) return null
  const por = new Map<string, { nome: string; itens: Item[] }>()
  for (const i of atr) { const q = quemResponde(i); if (q) por.set(q.id, { nome: q.nome, itens: [...(por.get(q.id)?.itens ?? []), i] }) }
  const [id, m] = [...por].sort((a, b) => b[1].itens.length - a[1].itens.length)[0] ?? []
  if (id && m && m.itens.length > 1) {
    const ts = m.itens.map((i) => i.titulo), dois = ts.length === 2
    return { t: `Uma cobrança mexe em ${extenso(ts.length)} atrasos`, s: `${m.nome} responde por ${dois ? `“${ts[0]}” e “${ts[1]}”` : `“${ts[0]}” e mais ${ts.length - 1}`}.`, itens: m.itens, pessoa: { id, nome: m.nome } }
  }
  const i = atr[0] ?? l[0], q = quemResponde(i) ?? undefined
  return { t: atr.length ? 'O atraso mais antigo' : 'O próximo a vencer', s: `“${i.titulo}”${q?.nome ? ', com ' + q.nome : ''}. ${prazoFalado(i.prazo, agora)}`, itens: [i], pessoa: q }
}

const primeiro = (n?: string) => (n ?? '').trim().split(/\s+/)[0] ?? ''
export const dataCurta = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: FUSO, day: 'numeric', month: 'short' }).replace(' de ', ' ').replace('.', '')
export type Passo = { k: 'mandou' | 'viu' | 'comecou' | 'prazo' | 'hoje'; t: string; s: string; feito: boolean }
/** O caminho de um comando: mandou, viu, começou, prazo e hoje (com o hoje antes do prazo quando ainda dá tempo). */
export function passos(i: Item, eu: string, agora: number): Passo[] {
  const ci = Object.entries(i.ciencias ?? {}).filter(([id]) => id !== i.criador).map(([, c]) => c).sort((a, b) => a.em - b.em)[0]
  const atr = passou(i, agora), n = Math.abs(diasDeCalendario(i.prazo, agora))
  const prazo: Passo = { k: 'prazo', t: 'Prazo', s: dataCurta(i.prazo), feito: atr }
  const hoje: Passo = { k: 'hoje', t: 'Hoje', s: atr && n ? `${n} ${n === 1 ? 'dia' : 'dias'} depois` : dataCurta(agora), feito: true }
  return [
    { k: 'mandou', t: i.criador === eu ? 'Você mandou' : `${primeiro(i.criador_nome) || 'Alguém'} mandou`, s: dataCurta(i.criado_em), feito: true },
    ci ? { k: 'viu', t: `${primeiro(ci.nome)} viu`, s: dataCurta(ci.em), feito: true } : { k: 'viu', t: 'Ninguém viu', s: 'sem ciência', feito: false },
    i.iniciado_em ? { k: 'comecou', t: 'Começou', s: dataCurta(i.iniciado_em), feito: true } : { k: 'comecou', t: 'Não começou', s: 'ninguém iniciou', feito: false },
    ...(atr ? [prazo, hoje] : [hoje, prazo]),
  ]
}
