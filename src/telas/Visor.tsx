/*
 * Visor dos links do painel (pedido do dono, 29/11 · Modelo A Lista institucional):
 * tocar numa câmera, relatório ou link abre SÓ aquela tela, em tela cheia dentro do app, com uma barra fina em cima.
 * Embaixo, os outros links do painel para trocar sem voltar.
 */
import { useEffect, useRef, useState } from 'react'
import { urlSegura, type Bloco } from './PainelEstilo'
import './visor.css'

const Ic = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="vs-i"><path d={d} /></svg>
const VOLTAR = 'M15 5l-7 7 7 7', CHEIA = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', FECHAR = 'M6 6l12 12M18 6L6 18', FORA = 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6'
const CAM = 'M3 7h12v10H3zM15 10l6-3v10l-6-3', BAR = 'M4 20V10M10 20V4M16 20v-7M22 20H2', LINK = 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1'
export const iconeBloco = (t: Bloco['tipo']) => t === 'video' ? CAM : t === 'pagina' ? BAR : LINK
const sub = (b: Bloco) => b.tipo === 'video' ? 'Ao vivo' : b.tipo === 'pagina' ? 'Relatório' : 'Link'

export function Visor({ blocos, inicial, fechar }: { blocos: Bloco[]; inicial: string; fechar: () => void }) {
  const [id, setId] = useState(inicial)
  const caixa = useRef<HTMLDivElement>(null)
  const b = blocos.find((x) => x.id === id) ?? blocos[0]
  const u = b ? urlSegura(b.url) : ''
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) fechar() }
    const voltar = () => fechar()
    history.pushState({ visor: 1 }, '')
    addEventListener('keydown', tecla); addEventListener('popstate', voltar)
    document.body.style.overflow = 'hidden'
    return () => { removeEventListener('keydown', tecla); removeEventListener('popstate', voltar); document.body.style.overflow = '' }
  }, [fechar])
  if (!b || !u) return null
  const sair = () => { if (history.state?.visor) history.back(); else fechar() }
  async function ampliar() {
    const el = caixa.current; if (!el) return
    try {
      if (document.fullscreenElement) { await document.exitFullscreen(); return }
      await el.requestFullscreen()
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }
      await o.lock?.('landscape').catch(() => undefined)
    } catch { /* aparelho sem tela cheia */ }
  }
  const outros = blocos.filter((x) => urlSegura(x.url))
  return (
    <div className="vs" role="dialog" aria-modal="true" aria-label={b.titulo}>
      <div className="vs-barra">
        <button className="vs-volta" onClick={sair} aria-label="Voltar"><Ic d={VOLTAR} /></button>
        <div className="vs-nome"><b>{b.titulo}</b><small>{new URL(u).hostname.replace(/^www\./, '')}</small></div>
        {b.tipo === 'video' && <span className="vs-vivo">AO VIVO</span>}
      </div>
      <div className="vs-tela" ref={caixa}>
        <iframe key={b.id} src={u} title={b.titulo} referrerPolicy="no-referrer" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-forms" />
      </div>
      <div className="vs-acoes">
        <button onClick={() => void ampliar()}><Ic d={CHEIA} />Ampliar</button>
        <a href={u} target="_blank" rel="noopener noreferrer" title="Se a tela ficar em branco, o site não deixa mostrar aqui dentro"><Ic d={FORA} />Abrir fora</a>
        <button onClick={sair}><Ic d={FECHAR} />Fechar</button>
      </div>
      {outros.length > 1 && (
        <div className="vs-outros">
          <small>Outros links do painel</small>
          {outros.map((x) => (
            <button key={x.id} className={x.id === b.id ? 'on' : ''} onClick={() => setId(x.id)}>
              <i><Ic d={iconeBloco(x.tipo)} /></i><span><b>{x.titulo}</b><em>{sub(x)}{x.id === b.id ? ' · aberto agora' : ''}</em></span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
