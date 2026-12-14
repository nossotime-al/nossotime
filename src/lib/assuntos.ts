/*
 * Sugestão 9 (dono, 14/12): assuntos nos cartões. Etiquetas como Obras, Imprensa ou Ministério Público, para filtrar
 * as demandas e montar relatório por assunto. Cada secretaria tem a sua lista (orgaos/{org}/assuntos); quem está ativo
 * cria um assunto novo na hora de marcar. O cartão guarda só os ids (assuntos: { id: true }), no máximo 3.
 * Arquivo puro (sem banco): as regras e os testes usam as mesmas medidas.
 */
import type { Item } from './modelo'

// as mesmas contas de src/lib/modelo.ts (aqui sem importar nada, para a trava ler este arquivo sozinho)
const fechado = (i: Pick<Item, 'status'>) => i.status === 'resolvido' || i.status === 'rejeitado' || i.status === 'cancelado'
const atrasado = (i: Pick<Item, 'status' | 'prazo'>) => !fechado(i) && i.prazo < Date.now()

export const CORES_ASSUNTO = ['azul', 'verde', 'ambar', 'vermelho', 'roxo', 'teal', 'coral', 'cinza'] as const
export type CorAssunto = (typeof CORES_ASSUNTO)[number]
export type Assunto = { id: string; nome: string; cor: CorAssunto; criado_por: string; em: number; arquivado?: boolean }

export const MAX_ASSUNTOS_ITEM = 3
/** Assunto escolhido no filtro das Demandas (fica na aba; o toque numa etiqueta do cartão aberto põe aqui). */
export const FILTRO_ASSUNTO = 'nt_filtro_assunto'
export const MAX_NOME_ASSUNTO = 30
export const MAX_ASSUNTOS_ORGAO = 60
/** Primeiros assuntos que a tela oferece quando a secretaria ainda não tem nenhum (só viram assunto se alguém tocar). */
export const ASSUNTOS_SUGERIDOS = ['Obras', 'Imprensa', 'Ministério Público', 'Ouvidoria', 'Câmara de Vereadores', 'Tribunal de Contas', 'Licitação', 'Redes sociais']

/** Comparação sem acento e sem diferença de maiúscula, para não nascer "Obras" e "obras". */
export const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

export function limparNome(s: string) {
  const t = s.replace(/\s+/g, ' ').trim()
  return t ? t[0].toLocaleUpperCase('pt-BR') + t.slice(1) : ''
}

export function erroNomeAssunto(nome: string, existentes: Assunto[]): string {
  const t = limparNome(nome)
  if (t.length < 2) return 'Escreva o nome do assunto.'
  if (t.length > MAX_NOME_ASSUNTO) return `Use até ${MAX_NOME_ASSUNTO} letras.`
  if (existentes.some((a) => !a.arquivado && normalizar(a.nome) === normalizar(t))) return 'Esse assunto já existe.'
  if (existentes.filter((a) => !a.arquivado).length >= MAX_ASSUNTOS_ORGAO) return `A secretaria já tem ${MAX_ASSUNTOS_ORGAO} assuntos.`
  return ''
}

/** Cor do assunto novo: a menos usada na lista, na ordem da paleta (assim os vizinhos não repetem). */
export function proximaCor(existentes: Assunto[]): CorAssunto {
  const uso = new Map<CorAssunto, number>(CORES_ASSUNTO.map((c) => [c, 0]))
  existentes.filter((a) => !a.arquivado).forEach((a) => uso.set(a.cor, (uso.get(a.cor) ?? 0) + 1))
  return [...CORES_ASSUNTO].sort((a, b) => uso.get(a)! - uso.get(b)! || CORES_ASSUNTO.indexOf(a) - CORES_ASSUNTO.indexOf(b))[0]
}

export const idsDoItem = (i: Pick<Item, 'assuntos'>) => Object.keys(i.assuntos ?? {})

/** Os assuntos do cartão, na ordem da lista da secretaria; ids que não existem mais ficam de fora. */
export function assuntosDoItem(i: Pick<Item, 'assuntos'>, todos: Assunto[]): Assunto[] {
  const ids = new Set(idsDoItem(i))
  return todos.filter((a) => ids.has(a.id))
}

/** Assuntos cujo nome aparece no título ou na descrição (só sugestão: a pessoa confirma tocando). */
export function sugerirAssuntos(texto: string, todos: Assunto[], ja: string[] = []): string[] {
  const t = ` ${normalizar(texto).replace(/[^a-z0-9 ]/g, ' ')} `
  return todos.filter((a) => !a.arquivado && !ja.includes(a.id) && t.includes(` ${normalizar(a.nome)} `)).map((a) => a.id).slice(0, MAX_ASSUNTOS_ITEM)
}

/** Liga ou desliga um assunto respeitando o máximo do cartão. */
export function alternar(ids: string[], id: string): string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id)
  return ids.length >= MAX_ASSUNTOS_ITEM ? ids : [...ids, id]
}

export type ContaAssunto = { total: number; abertos: number; atrasados: number; resolvidos: number }
/** Quantos cartões em cada assunto ('' = sem assunto). */
export function contarPorAssunto(itens: Item[]): Map<string, ContaAssunto> {
  const m = new Map<string, ContaAssunto>()
  const soma = (k: string, i: Item) => {
    const x = m.get(k) ?? { total: 0, abertos: 0, atrasados: 0, resolvidos: 0 }
    x.total++
    if (!fechado(i)) x.abertos++
    if (atrasado(i)) x.atrasados++
    if (i.status === 'resolvido') x.resolvidos++
    m.set(k, x)
  }
  for (const i of itens) { const ids = idsDoItem(i); if (!ids.length) soma('', i); else ids.forEach((k) => soma(k, i)) }
  return m
}

/** Filtro por assunto: '' = todos; '-' = só os sem assunto; senão o id. */
export function passaAssunto(i: Pick<Item, 'assuntos'>, filtro: string) {
  if (!filtro) return true
  if (filtro === '-') return !idsDoItem(i).length
  return Boolean(i.assuntos?.[filtro])
}

/** Ordem da lista: mais usados primeiro, depois por nome. */
export function ordenarAssuntos(todos: Assunto[], conta?: Map<string, ContaAssunto>) {
  return todos.filter((a) => !a.arquivado).sort((a, b) => (conta?.get(b.id)?.total ?? 0) - (conta?.get(a.id)?.total ?? 0) || a.nome.localeCompare(b.nome, 'pt-BR'))
}
