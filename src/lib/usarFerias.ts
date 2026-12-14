/** Sugestão 7 (14/12): férias marcadas no órgão, para mostrar o selo "de férias · Maria recebe junto" ao escolher pessoas. */
import { useEffect, useState } from 'react'
import { escutarFerias } from './dados'
import type { Ferias } from './ferias'

export function useFeriasOrgao(): Record<string, Ferias> {
  const [todas, setTodas] = useState<Record<string, Ferias>>({})
  useEffect(() => escutarFerias(setTodas), [])
  return todas
}
