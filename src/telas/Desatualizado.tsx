/*
 * Dono 15/12: quando uma fonte cai, o quadro continua com o último dado bom e diz a data dele, em vez de sumir.
 * A coleta (functions/coleta.js) nunca apaga o dado bom: só grava erro e tentativa_em ao lado dele.
 * Aqui só aparece quando há dado antigo (coletado_em) E a última tentativa falhou (erro).
 */
import { Icone } from '../icones'

export type ComFalha = { coletado_em?: number; tentativa_em?: number; erro?: string; falhas_seguidas?: number } | null | undefined

const quando = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const diaCurto = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', year: 'numeric' }) : '')

/** Linha de aviso: "A fonte não respondeu na coleta de 15/12 06:05. Mostrando o último dado bom, de 12/12/2026." */
export function Desatualizado({ d }: { d: ComFalha }) {
  if (!d || !d.erro || !d.coletado_em) return null
  const vezes = d.falhas_seguidas && d.falhas_seguidas > 1 ? ` (${d.falhas_seguidas} coletas seguidas)` : ''
  return (
    <p className="dp-data dp-velho" role="status">
      <Icone n="alerta" t={13} />
      <span>A fonte não respondeu na coleta de {quando(d.tentativa_em)}{vezes}. Mostrando o último dado bom, de {diaCurto(d.coletado_em)}. Tentamos de novo na próxima coleta.</span>
    </p>
  )
}
