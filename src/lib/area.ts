import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, ORG } from './firebase'

/*
 * B3-01 (dono 06/12): a área da secretaria (orgaos/{ORG}/config/area, gravada pelo Time ADM) muda as palavras
 * dos cartões do Time em Campo no painel: escolas, unidades de saúde ou prédios públicos.
 */
export type Palavras = { Plural: string; plural: string; Singular: string; das: string; area: 'educacao' | 'saude' | 'infraestrutura' | 'assistencia' | 'outra' }
const P: Record<Palavras['area'], Palavras> = {
  educacao: { area: 'educacao', Plural: 'Escolas', plural: 'escolas', Singular: 'Escola', das: 'das escolas' },
  saude: { area: 'saude', Plural: 'Unidades de saúde', plural: 'unidades de saúde', Singular: 'Unidade', das: 'das unidades de saúde' },
  infraestrutura: { area: 'infraestrutura', Plural: 'Prédios públicos', plural: 'prédios públicos', Singular: 'Prédio', das: 'dos prédios públicos' },
  // dono 07/12: Assistência Social também vistoria os prédios (CRAS, CREAS, abrigos)
  assistencia: { area: 'assistencia', Plural: 'Unidades', plural: 'unidades', Singular: 'Unidade', das: 'das unidades' },
  // dono 08/12: secretaria de "Outra área" (Turismo, Cultura, Fazenda...): palavras neutras
  outra: { area: 'outra', Plural: 'Unidades', plural: 'unidades', Singular: 'Unidade', das: 'das unidades' },
}
export const palavrasDe = (a?: string | null): Palavras => (/sa[uú]de/i.test(a ?? '') ? P.saude : /infra/i.test(a ?? '') ? P.infraestrutura : /assist/i.test(a ?? '') ? P.assistencia : /outra/i.test(a ?? '') ? P.outra : P.educacao)
export function usePalavras(): Palavras {
  const [a, setA] = useState<string | null>(null)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/config/area`), (s) => setA(s.val() as string | null), () => setA(null)), [])
  return palavrasDe(a)
}
