import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { NavPaginas } from './Inicio'
import { useFerramentas } from './ferramentas'
import { BotaoAtualizar } from '../Atualizar'
import { telaDeCelular } from '../../lib/layoutInicio'
import { Ajuda } from '../Ajuda'

/** O alto das páginas 1 a 3 em cena: a sequência das páginas de um lado e os botões do outro. Se não couber, aperta em degraus; nada some. */
export function BarraDaCena({ pagina, sino, menu, ir, children }: { pagina: number; sino: ReactNode; menu: () => void; ir: (h: string) => void; children: ReactNode }) {
  const f = useFerramentas(), el = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const b = el.current; if (!b) return
    const medir = () => { for (let d = 0; d <= 5; d++) { b.dataset.aperto = String(d); if (b.scrollWidth <= b.clientWidth + 1) return } }
    medir(); const ro = new ResizeObserver(medir); ro.observe(b); for (const x of b.children) ro.observe(x)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={el} className="ini-barra">
      {f ? <div className="ini-seq">{f.paginas}</div> : <NavPaginas pagina={pagina} ir={ir} />}
      <div className="ini-botoes">
        {children}
        {sino}
        {/* dono 27/12 11h30: "O botão atualizar da tela grande sumiu". No celular ele continua onde está */}
        {!telaDeCelular() && <BotaoAtualizar className="ini-bt so-icone" />}
        <button type="button" data-visita="menu" className="ini-bt so-icone" onClick={menu} aria-label="Menu" title="Menu"><Icone n="menu" t={20} /></button>
        <Ajuda chave="g1-barra" />
      </div>
    </div>
  )
}
/** Adicionar e Banco: os mesmos dos Cartões, com a mesma senha. */
export function BotoesDoPainel() {
  const f = useFerramentas()
  return f && <>
    <button type="button" className="ini-bt ini-bt-add" title="Adicionar ao painel" onClick={f.adicionar}><Icone n="mais" t={19} /><span>Adicionar</span></button>
    {f.banco && <button type="button" className="ini-bt ini-bt-banco" title="Banco do painel" onClick={f.banco}><Icone n="sacola" t={19} /><span>Banco</span></button>}
  </>
}
