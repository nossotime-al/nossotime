import { BotaoTimi } from '../Assessor'
import { useEffect, useRef, type ReactNode } from 'react'
import { Icone } from '../../icones'
import type { LayoutPaginas } from '../../lib/layoutInicio'
import { BotaoAtualizar } from '../Atualizar'
import { BotaoLayoutPaginas } from './Palco'
import { BotaoVideo } from '../BotaoVideo'
import './topo-cheio.css'

/**
 * O alto das telas nos estilos novos, no lugar da barra do lado e da barra de cima (dono 24/12 10h47: "os novos layouts todos se abrem em
 * tela cheia... se resolve tudo em tela cheia"). É a mesma linha das páginas 1 a 3; o que ficava nas barras está no botão de menu.
 */
export function TopoCheio({ rota, hash, telas, sino, menu, ir, layout }: { rota: string; hash: string; /** vazio esconde a linha das telas */ telas: [string, string, number][]; sino: ReactNode; menu: () => void; ir: (h: string) => void; layout: LayoutPaginas }) {
  // Voltar anda pelas telas por onde a pessoa passou; sem nenhuma antes, vai para o painel
  const passos = useRef<string[]>([])
  useEffect(() => { const p = passos.current; if (p.at(-2) === hash) p.pop(); else if (p.at(-1) !== hash) p.push(hash) }, [hash])
  const voltar = () => ir(passos.current.at(-2) || '#painel')
  return (
    <header className="tc">
      <button type="button" className="ini-bt tc-voltar" onClick={voltar}><Icone n="voltar" t={19} /><span>Voltar</span></button>
      {telas.length > 0 && <nav className="tc-telas" aria-label="Telas">
        <a href="#painel">Painel</a>
        {telas.map(([r, nome, novos]) => <a key={r} href={'#' + r} className={rota === r ? 'on' : ''} aria-current={rota === r ? 'page' : undefined}>{nome}{novos > 0 && <i>{novos}</i>}</a>)}
      </nav>}
      <div className="tc-botoes">
        <BotaoTimi classe="ini-bt tc-criar" />
        <BotaoVideo />
        <BotaoLayoutPaginas layout={layout} />
        {sino}
        <BotaoAtualizar className="ini-bt so-icone" />
        <button type="button" data-visita="menu" className="ini-bt so-icone" onClick={menu} aria-label="Menu" title="Menu"><Icone n="menu" t={20} /></button>
      </div>
    </header>
  )
}
