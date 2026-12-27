import { Icone } from '../icones'
import { useSalas } from '../lib/salasAoVivo'
import './salas.css'
import { Ajuda } from './Ajuda'

/** O botão: verde quando a pessoa é esperada numa sala agora; senão, quantas salas estão acontecendo. */
export function BotaoVideo({ classe = 'ini-bt', nome = 'Vídeo' }: { classe?: string; nome?: string }) {
  const { salas, minha, porta } = useSalas(), n = salas.length
  return <button type="button" onClick={() => { location.hash = porta }} data-visita="video" className={classe + ' sv-botao' + (minha ? ' sv-agora' : '')} title={minha ? `Entrar agora: ${minha.r.assunto}` : 'Videoconferência'}><Icone n="video" t={19} /><span>{minha ? 'Entrar agora' : nome}</span><Ajuda chave="g1-video" />{!minha && n > 0 && <i className="sv-n" aria-label={n === 1 ? 'uma sala acontecendo' : `${n} salas acontecendo`}>{n}</i>}</button>
}
