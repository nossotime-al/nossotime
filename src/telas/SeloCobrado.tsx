import { Icone } from '../icones'
import { cobrado, type Item } from '../lib/modelo'

/**
 * Selo de cobrado (dono, 21/12): em todo cartão aberto que já foi cobrado, para todos os perfis,
 * mostra quantas vezes e a data da última cobrança. Modelo A (pílula vermelha abaixo do título).
 * curto: só "Cobrado 2×" (linhas apertadas do celular).
 */
const FUSO = 'America/Maceio'
const diaMes = (ms: number) => new Date(ms).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' })

/** Texto do selo (o dono pode trocar o nome; um lugar só). */
export const textoSelo = (n: number) => `Cobrado ${n}×`

export function SeloCobrado({ i, curto }: { i: Item; curto?: boolean }) {
  const c = cobrado(i)
  if (!c) return null
  const txt = textoSelo(c.n)
  const quando = c.ultima ? diaMes(c.ultima) : ''
  return (
    <span className="selo-cobrado" data-selo-cobrado={c.n} title={`${txt}${quando ? ' · última cobrança em ' + quando : ''}`}>
      <Icone n="relogio" t={12} /><b>{txt}</b>{!curto && quando && <i> · última {quando}</i>}
    </span>
  )
}
