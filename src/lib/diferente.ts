/*
 * "Fazer diferente" (dono 23/12 23h41): "em todas as apresentações que o app faz, tem que existir a possibilidade de cada nova ser
 * diferente da anterior; os padrões que hoje já faz, ser o padrão". Um visual são quatro escolhas (cores, letra, arranjo e entrada).
 * O próximo muda as quatro ao mesmo tempo e não repete nenhum dos últimos: nunca fica parecido com o que acabou de passar.
 * Sem visual (null) = o padrão do Nosso Time. As cores e formas ficam em src/telas/diferente.css. Trava em scripts/travas.mjs.
 */
export type Visual = { f: number; l: number; a: number; e: number }
export type TipoApres = 'reuniao' | 'tecnicos' | 'pente' | 'painel'
/** quantas opções de cada: cores, letra, arranjo, entrada */
export const OPCOES = { f: 8, l: 6, a: 5, e: 5 } as const
const DIM = ['f', 'l', 'a', 'e'] as const
export const chaveVisual = (v: Visual) => DIM.map((d) => v[d]).join('')
/** Um visual que difere do último em tudo e que não está entre os usados há pouco. */
export function proximoVisual(usados: Visual[], sorte: () => number = Math.random): Visual {
  const ult = usados[usados.length - 1], ja = new Set(usados.map(chaveVisual))
  const um = (d: (typeof DIM)[number]) => { const n = OPCOES[d]; return ult ? (ult[d] + 1 + Math.floor(sorte() * (n - 1))) % n : Math.floor(sorte() * n) }
  let v: Visual = { f: um('f'), l: um('l'), a: um('a'), e: um('e') }
  for (let k = 0; k < 40 && ja.has(chaveVisual(v)); k++) v = { f: um('f'), l: um('l'), a: um('a'), e: um('e') }
  return v
}
const CH = (t: TipoApres) => 'nt-diferente-' + t
export const usadosDe = (t: TipoApres): Visual[] => { try { const l = JSON.parse(localStorage.getItem(CH(t)) || '[]') as Visual[]; return Array.isArray(l) ? l.filter((v) => v && DIM.every((d) => Number.isInteger(v[d]))) : [] } catch { return [] } }
export function fazerDiferente(t: TipoApres): Visual {
  const l = usadosDe(t), v = proximoVisual(l)
  try { localStorage.setItem(CH(t), JSON.stringify([...l, v].slice(-60))) } catch { /* sem espaço: só não lembra */ }
  return v
}
/** O que vai na raiz da apresentação para o visual valer. */
export const atributos = (v: Visual | null | undefined) => (v ? { 'data-df': '1', 'data-df-f': v.f, 'data-df-l': v.l, 'data-df-a': v.a, 'data-df-e': v.e } : {})
