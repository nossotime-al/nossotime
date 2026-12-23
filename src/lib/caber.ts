/**
 * Escolhe o tamanho do conteúdo de um cartão com altura limitada. Tenta do maior para o menor; antes de tirar qualquer
 * detalhe (aperto 1 a 3) encolhe até 85%, para a letra nunca ficar pequena demais. Arquivo puro: a trava confere.
 */
export const MENOR = 0.85
export function menorAperto(maior: number, limitado: boolean, cabe: (z: number, aperto: number) => boolean): { z: number; aperto: number; coube: boolean } {
  if (!limitado) { cabe(1, 0); return { z: 1, aperto: 0, coube: true } }
  for (let z = maior; z > 1.001; z = Math.round((z - 0.1) * 100) / 100) if (cabe(z, 0)) return { z, aperto: 0, coube: true }
  for (let aperto = 0; aperto <= 3; aperto++) for (const z of [1, 0.92, MENOR]) if (cabe(z, aperto)) return { z, aperto, coube: true }
  return { z: MENOR, aperto: 3, coube: false }
}
