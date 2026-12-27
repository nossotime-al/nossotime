/** Desenho pequeno de cada modelo da apresentação da reunião (dono 27/12). */
import { MINI } from './inicio/ApresViva'

export function MiniModelo({ id }: { id: string }) {
  if (id.startsWith('v:')) return <svg className="rmi ini-mini" viewBox="0 0 108 64" aria-hidden="true">{MINI[id.slice(2) as keyof typeof MINI]}</svg>
  return <svg className="rmi" viewBox="0 0 108 64" aria-hidden="true">{id === 'caminho' ? <><path className="p" d="M-4 54C20 50 36 40 58 37" /><path className="d" d="M58 37C80 34 84 18 112 10" /><circle className="a" cx="58" cy="37" r="7" /></>
    : id === 'cartas' ? <><rect className="fp" x="12" y="20" width="26" height="33" rx="4" transform="rotate(-6 25 36)" /><rect className="fd" x="70" y="20" width="26" height="33" rx="4" transform="rotate(6 83 36)" /><rect className="a" x="34" y="12" width="40" height="41" rx="5" /></>
    : <><rect className="fp" x="9" y="14" width="30" height="4" rx="2" /><rect className="fp" x="9" y="23" width="25" height="4" rx="2" /><rect className="t" x="9" y="33" width="42" height="8" rx="2" /><text className="a" x="56" y="58" fontSize="42" fontWeight="700" letterSpacing="-3">60</text></>}</svg>
}
