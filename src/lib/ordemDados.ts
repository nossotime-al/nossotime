import { ehEstado } from './modelo'

/*
 * Ordem dos dados públicos para cada chefe (dono 23/12, no cartão: "Sim, os principais primeiro"). Nenhum dado sai, só muda a ordem.
 * Governador, Prefeito, gabinetes e supersecretaria (area null): os principais da gestão abrem as páginas, num grupo próprio, e o
 * resto segue por assunto, cada assunto num bloco só (dono 16/12).
 * Secretário: primeiro os assuntos da área dele; depois o dinheiro, as contas e as obras da pasta.
 */
export const PRINCIPAIS = {
  estado: ['siconfi', 'compras', 'despesaestado', 'obras', 'transferencias', 'emendas', 'cauc', 'datasus', 'educacao', 'seguranca'],
  municipio: ['siconfi', 'compras', 'obras', 'transferencias', 'repasses', 'emendas', 'cauc', 'datasus', 'educacao', 'seguranca'],
} as const
export const GRUPO_PRINCIPAIS = 'Principais'
const DINHEIRO = ['Dinheiro que chega', 'Contas e compras']

type ComOrdem = { id: string; assunto?: string; areas?: readonly string[]; breve?: boolean }
export function ordenarDados<T extends ComOrdem>(lista: readonly T[], area: string | null, estado = ehEstado()): T[] {
  if (area == null) {
    const ids: readonly string[] = PRINCIPAIS[estado ? 'estado' : 'municipio']
    const primeiros = ids.map((id) => lista.find((f) => f.id === id)).filter((f): f is T => Boolean(f)).map((f) => ({ ...f, assunto: GRUPO_PRINCIPAIS }))
    const metas = lista.filter((f) => f.id === 'metas')
    return [...metas, ...primeiros, ...lista.filter((f) => f.id !== 'metas' && !ids.includes(f.id))]
  }
  // o assunto com mais dados da área abre; a obra conta para a Infraestrutura
  const conta = new Map<string, number>()
  for (const f of lista) if (f.assunto && !DINHEIRO.includes(f.assunto) && (f.areas?.[0] === area || (f.id === 'obras' && area === 'urbanismo'))) conta.set(f.assunto, (conta.get(f.assunto) ?? 0) + 1)
  const peso = (f: T) => {
    const n = conta.get(f.assunto ?? '') ?? 0
    return f.id === 'metas' ? -1000 : f.breve ? 1000 : n ? -n : DINHEIRO.includes(f.assunto ?? '') ? 1 : f.id === 'obras' ? 2 : 3
  }
  const pesoDoAssunto = new Map<string, number>()
  for (const f of lista) if (f.assunto) pesoDoAssunto.set(f.assunto, Math.min(peso(f), pesoDoAssunto.get(f.assunto) ?? 999))
  const p = (f: T) => (f.assunto ? pesoDoAssunto.get(f.assunto)! : peso(f))
  // cada assunto num bloco só: empate de peso segue a ordem da lista
  return [...lista].sort((a, b) => p(a) - p(b) || lista.findIndex((f) => f.assunto === a.assunto) - lista.findIndex((f) => f.assunto === b.assunto))
}
