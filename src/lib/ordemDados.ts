/*
 * Ordem dos dados públicos para cada chefe. Nenhum dado sai, só muda a ordem.
 * Governador, Prefeito, gabinetes e supersecretaria (area null): por assunto, começando por Saúde e Educação (dono 23/12, 19h55:
 * "tira os principais, deixe só por assunto"). O que pede ação vem antes, em "Precisa de você hoje".
 * Secretário: primeiro os assuntos da área dele; depois o dinheiro, as contas e as obras da pasta.
 */
const DINHEIRO = ['Dinheiro que chega', 'Contas e compras']

type ComOrdem = { id: string; assunto?: string; areas?: readonly string[]; breve?: boolean }
export function ordenarDados<T extends ComOrdem>(lista: readonly T[], area: string | null): T[] {
  if (area == null) return [...lista]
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
