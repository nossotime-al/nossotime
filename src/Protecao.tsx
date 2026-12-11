import { Component, type ReactNode } from 'react'
import { relatar } from './lib/sentinela'

/* Nunca mais tela branca (02/12):
   1) se uma publicação nova trocou os arquivos enquanto o app estava aberto, recarrega sozinho (uma vez);
   2) se algo quebrar ao desenhar a tela, mostra um aviso com o erro e o botão Recarregar. */
const CHAVE = 'nt-recarregou'
addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  try { if (sessionStorage.getItem(CHAVE)) return; sessionStorage.setItem(CHAVE, '1') } catch { /* sem armazenamento */ }
  location.reload()
})
setTimeout(() => { try { sessionStorage.removeItem(CHAVE) } catch { /* */ } }, 15000)

let ultimaTentativa = 0
export class Protecao extends Component<{ children: ReactNode }, { erro: string | null; aviso: boolean }> {
  state = { erro: null as string | null, aviso: false }
  static getDerivedStateFromError(e: unknown) { return { erro: e instanceof Error ? e.message : String(e) } }
  // 11/12: anota o erro (sentinela) e tenta desenhar de novo sozinho uma vez, em silêncio; só mostra o aviso se quebrar de novo
  componentDidCatch(e: unknown) {
    relatar('tela', e)
    if (Date.now() - ultimaTentativa > 10000) { ultimaTentativa = Date.now(); setTimeout(() => this.setState({ erro: null }), 250) }
    else this.setState({ aviso: true })
  }
  // troca de tela (voltar, link) tenta abrir de novo, sem precisar recarregar
  componentDidMount() { addEventListener('hashchange', this.limpar) }
  componentWillUnmount() { removeEventListener('hashchange', this.limpar) }
  limpar = () => { if (this.state.erro) this.setState({ erro: null, aviso: false }) }
  render() {
    if (!this.state.erro) return this.props.children
    if (!this.state.aviso) return null // tentando de novo, em silêncio
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, fontFamily: 'Inter,system-ui,sans-serif', background: '#061630', color: '#E8EEF8', textAlign: 'center' }}>
        <div style={{ maxWidth: 420 }}>
          <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>A tela não abriu direito</h1>
          <p style={{ color: '#A8B8D0', margin: '0 0 18px' }}>Toque em Recarregar. Se continuar, mande uma foto desta tela para o suporte.</p>
          <button onClick={() => location.reload()} style={{ minHeight: 48, padding: '0 28px', borderRadius: 14, border: 0, background: '#4FB3F2', color: '#061630', fontWeight: 700, fontSize: 16, cursor: 'pointer' }}>Recarregar</button>
          <p style={{ color: '#6f86ad', fontSize: 12, marginTop: 18, overflowWrap: 'anywhere' }}>{this.state.erro}</p>
        </div>
      </div>
    )
  }
}
