/*
 * O Timi se mexe (dono 27/12 1h16): "coloque o Timi pra se movimentar, fazer movimentos conforme as notificações e interações com ele".
 * As peças (cabeça, corpo, braços, olhos) saíram do mesmo desenho 3D; o movimento é só CSS (timi-vivo.css). Quem pede menos movimento no
 * aparelho vê o Timi parado, com a cara certa.
 */
import { useEffect, useRef, useState } from 'react'
import luz from '../../assets/timi/vivo/luz.webp'
import corpo from '../../assets/timi/vivo/corpo.webp'
import esquerdo from '../../assets/timi/vivo/esquerdo.webp'
import direito from '../../assets/timi/vivo/direito.webp'
import cabeca from '../../assets/timi/vivo/cabeca.webp'
import olhos from '../../assets/timi/vivo/olhos.webp'
import rosto from '../../assets/timi/vivo/rosto.webp'
import rostoOlhos from '../../assets/timi/vivo/rosto-olhos.webp'
import { humorDaResposta, type Humor } from '../../lib/humor'
import type { Fala } from '../../lib/timi'
import './timi-vivo.css'

/** parado: respira e pisca. oi: acena. atento: a pessoa escreve. fala: responde. aviso: chama. feliz: notícia boa. preocupado: notícia ruim. feito: comemora. duvida: não entendeu. */
export type Gesto = 'parado' | 'oi' | 'atento' | 'ouvindo' | 'pensando' | 'fala' | 'aviso' | 'feliz' | 'preocupado' | 'feito' | 'duvida'
/** A notícia chegou: a cara dela. */
export const gestoDoHumor = (h: Humor | undefined, neutro: Gesto): Gesto => (h === 'ruim' ? 'preocupado' : h === 'bom' ? 'feliz' : neutro)
const fundo = (u: string) => ({ backgroundImage: `url(${u})` })

/** De corpo inteiro. Com tocar, ele responde ao toque. */
export function TimiVivo({ gesto = 'parado', className = '', tocar }: { gesto?: Gesto; className?: string; tocar?: () => void }) {
  const partes = <em className="tv-tudo">
    <em style={fundo(luz)} className="tv-luz" />
    <em style={fundo(esquerdo)} className="tv-esq" /><em style={fundo(corpo)} className="tv-corpo" /><em style={fundo(direito)} className="tv-dir" />
    <em className="tv-cab"><em style={fundo(cabeca)} /><em style={fundo(olhos)} className="tv-olhos" /></em>
  </em>
  return tocar ? <button type="button" className={`tv ${className}`} data-gesto={gesto} aria-label="Timi" onClick={tocar}>{partes}</button> : <em className={`tv ${className}`} data-gesto={gesto} role="img" aria-label="Timi">{partes}</em>
}
/** Só o rosto, no círculo: barra de baixo e alto da conversa. */
export const RostoVivo = ({ gesto = 'parado', className = '' }: { gesto?: Gesto; className?: string }) => <em className={`tv-rosto ${className}`} data-gesto={gesto} aria-hidden="true"><em className="tv-r"><em style={fundo(rosto)} /><em style={fundo(rostoOlhos)} className="tv-olhos" /></em></em>

/** O gesto do momento: a fala que acabou de chegar decide, por alguns segundos; o resto é o que está acontecendo agora. */
export function useGesto({ grava, pensa, texto, ultima, abrindo }: { grava: boolean; pensa: boolean; texto: string; ultima?: Fala; abrindo: boolean }): [Gesto, (g: Gesto) => void] {
  const [momento, setMomento] = useState<Gesto | null>('oi'), conhecida = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (abrindo) return
    const id = ultima?.id ?? '', nova = conhecida.current !== undefined && conhecida.current !== id; conhecida.current = id
    if (nova && ultima?.de === 'timi') setMomento(ultima.aviso ? gestoDoHumor(ultima.aviso.humor, 'aviso') : ultima.feito ? 'feito' : /^(?:Não entendi|Não achei|Não leio)/.test(ultima.texto) ? 'duvida' : gestoDoHumor(humorDaResposta(ultima.texto), 'fala'))
  }, [ultima?.id, abrindo])
  useEffect(() => { if (!momento) return; const t = setTimeout(() => setMomento(null), ['aviso', 'feliz', 'preocupado'].includes(momento) ? 4600 : 2600); return () => clearTimeout(t) }, [momento, ultima?.id])
  return [grava ? 'ouvindo' : pensa ? 'pensando' : momento ?? (texto.trim() ? 'atento' : 'parado'), setMomento]
}
