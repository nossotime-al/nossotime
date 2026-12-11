import { Component, type ReactNode } from 'react'
import { relatar } from './lib/sentinela'

/* Proteção por bloco e por tela (10/12): se um bloco (ou uma tela do menu) quebrar por um dado
   que veio vazio, só ele mostra o aviso; o resto do app continua aberto.
   Volta sozinho quando o conteúdo muda (chave) ou quando a pessoa troca de tela. */
type P = { children: ReactNode; titulo?: string; chave?: string; tela?: boolean }
export class ProtecaoBloco extends Component<P, { erro: string | null; chave?: string }> {
  state = { erro: null as string | null, chave: this.props.chave }
  static getDerivedStateFromError(e: unknown) { return { erro: e instanceof Error ? e.message : String(e) } }
  static getDerivedStateFromProps(p: P, s: { erro: string | null; chave?: string }) {
    return p.chave !== s.chave ? { erro: null, chave: p.chave } : null
  }
  tentou = 0
  // 11/12: anota o erro (sentinela) e tenta abrir o bloco de novo sozinho uma vez, antes de mostrar o aviso
  componentDidCatch(e: unknown) {
    console.error('[Nosso Time] bloco quebrou:', this.props.titulo ?? '', e)
    relatar(this.props.tela ? 'tela' : 'bloco', e, `${location.hash || location.pathname} ${this.props.titulo ?? ''}`.trim())
    if (Date.now() - this.tentou > 10000) { this.tentou = Date.now(); setTimeout(this.limpar, 250) }
  }
  componentDidMount() { addEventListener('hashchange', this.limpar) }
  componentWillUnmount() { removeEventListener('hashchange', this.limpar) }
  limpar = () => { if (this.state.erro) this.setState({ erro: null }) }
  render() {
    if (!this.state.erro) return this.props.children
    if (this.props.tela) return (
      <section className="bloco">
        <h2>Esta tela não abriu agora</h2>
        <p className="dica">O resto do app continua funcionando. Toque em Início ou tente de novo.</p>
        <button className="btn" onClick={this.limpar}>Tentar de novo</button>
        <p className="dica" style={{ fontSize: 11, overflowWrap: 'anywhere' }}>{this.state.erro}</p>
      </section>
    )
    return (
      <section className="bloco">
        {this.props.titulo && <h2>{this.props.titulo}</h2>}
        <p className="dica">Este bloco não abriu agora. Os outros continuam funcionando.</p>
      </section>
    )
  }
}
