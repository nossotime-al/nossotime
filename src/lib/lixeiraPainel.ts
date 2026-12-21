/* Dono 21/12: a Lixeira do painel fica no menu (☰) do topo, não mais na barra do painel.
 * O menu abre a lixeira com um evento; o painel conta os blocos tirados para o menu mostrar o número. */
import { useEffect, useState } from 'react'

export const EVENTO_LIXEIRA = 'nt:abrir-lixeira-painel'
const EVENTO_QTD = 'nt:qtd-lixeira-painel'
let qtd: number | null = null

export function abrirLixeiraPainel() { dispatchEvent(new Event(EVENTO_LIXEIRA)) }
/** null = o painel não está na tela (o menu esconde o item) */
export function avisarQtdLixeira(n: number | null) { qtd = n; dispatchEvent(new Event(EVENTO_QTD)) }
export function useQtdLixeira() {
  const [n, setN] = useState(qtd)
  useEffect(() => { const f = () => setN(qtd); f(); addEventListener(EVENTO_QTD, f); return () => removeEventListener(EVENTO_QTD, f) }, [])
  return n
}
