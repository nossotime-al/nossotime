/*
 * Tela do código das 2 etapas. 3 modelos aprovados pelo dono em 29/11: A Cartão (padrão), B Noite, C Briefing.
 * Dono 13/12: SMS saiu. O código vem pelo WhatsApp ou pelo app autenticador; com as duas ligadas, a pessoa troca com um toque.
 * Serve para entrar (login), para confirmar que é você antes de mudar algo e para ligar o WhatsApp em Configurações.
 * Layout igual ao de antes: só os textos e o link de trocar a forma mudaram.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { traduzirErro } from '../lib/firebase'
import { lerModelo2E, MODELOS_2E, guardarModelo2E, type Metodos, type Modelo2E, type Via } from '../lib/duasEtapas'

type Props = {
  marca?: ReactNode
  /** Número do WhatsApp (com parte escondida) para "mandamos para ...". */
  destino: string
  metodos: Metodos
  voltar: () => void
  rotulo?: string
}

export function TelaCodigo({ marca, destino, metodos, voltar, rotulo = 'Entrar' }: Props) {
  const vias: Via[] = [...(metodos.app ? ['app' as const] : []), ...(metodos.whats ? ['whats' as const] : [])]
  const [via, setVia] = useState<Via>(vias[0] ?? 'whats')
  const [modelo, setModelo] = useState<Modelo2E>(lerModelo2E)
  const [desafio, setDesafio] = useState('')
  const [cod, setCod] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [espera, setEspera] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  const pedido = useRef(false)
  const whats = via === 'whats'

  async function mandar() {
    if (!metodos.whats) return
    setErro(''); setOcupado(true)
    try { setDesafio(await metodos.whats.enviar()); setEspera(60); campo.current?.focus() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  // WhatsApp: manda sozinho na primeira vez que a forma aparece. App: nada a mandar, o número já está no app.
  useEffect(() => { if (whats && !pedido.current) { pedido.current = true; void mandar() } }, [whats]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera((s) => s - 1), 1000); return () => clearTimeout(t) }, [espera])

  const pronto = whats ? !!desafio : true
  async function ok(c = cod) {
    if (c.length !== 6 || !pronto || ocupado) return
    setErro(''); setOcupado(true)
    try {
      if (whats) await metodos.whats!.confirmar(desafio, c)
      else await metodos.app!.confirmar(c)
    } catch (e) { setErro(traduzirErro(e)); setCod('') } finally { setOcupado(false) }
  }
  const digitar = (v: string) => { const c = v.replace(/\D/g, '').slice(0, 6); setCod(c); if (c.length === 6) void ok(c) }
  const tecla = (k: string) => digitar(k === '⌫' ? cod.slice(0, -1) : cod + k)
  const trocarVia = () => { setVia(whats ? 'app' : 'whats'); setCod(''); setErro(''); campo.current?.focus() }

  const caixas = (
    <label className="e2-caixas" onClick={() => campo.current?.focus()}>
      {Array.from({ length: 6 }, (_, i) => <b key={i} className={i === cod.length ? 'on' : ''}>{cod[i] ?? ''}</b>)}
      <input ref={campo} className="e2-campo" inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 6 números"
        value={cod} onChange={(e) => digitar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ok() }} autoFocus />
    </label>
  )
  const reenviar = whats ? (
    <button type="button" className="e2-link" disabled={espera > 0 || ocupado} onClick={() => void mandar()}>
      {espera > 0 ? `Não chegou? Mandar de novo (em ${espera}s)` : 'Mandar de novo pelo WhatsApp'}
    </button>
  ) : null
  const outraVia = vias.length > 1 && (
    <button type="button" className="e2-link" disabled={ocupado} onClick={trocarVia}>
      {whats ? 'Usar o app autenticador' : 'Receber pelo WhatsApp'}
    </button>
  )
  const botao = <button type="button" className="primario e2-botao" disabled={ocupado || cod.length !== 6 || !pronto} onClick={() => void ok()}>{ocupado ? 'Aguarde…' : rotulo}</button>
  const msg = erro && <p className="erro e2-erro" role="alert">{erro}</p>
  const trocar = (
    <div className="e2-modelos" aria-label="Modelo desta tela">
      {MODELOS_2E.map((m) => <button type="button" key={m.id} className={modelo === m.id ? 'on' : ''} title={m.dica} onClick={() => { setModelo(m.id); guardarModelo2E(m.id) }}>{m.nome}</button>)}
    </div>
  )
  const texto = whats
    ? <p>Mandamos um código de 6 números pelo WhatsApp para <b>{destino}</b>.</p>
    : <p>Abra o app autenticador no seu celular e digite os 6 números de <b>Nosso Time</b>.</p>

  if (modelo === 'B') return (
    <section className="e2 e2-b">
      {marca}
      <h2>Digite o código</h2>
      {whats ? <p>Chegou pelo WhatsApp em <b>{destino}</b>. Vale por 5 minutos.</p> : <p>Está no app autenticador, em <b>Nosso Time</b>. Muda a cada 30 segundos.</p>}
      {caixas}{msg}
      <div className="e2-teclado">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].map((k) => <button type="button" key={k} onClick={() => tecla(k)} aria-label={k === '⌫' ? 'Apagar' : k}>{k}</button>)}
        <button type="button" onClick={() => void ok()} aria-label="Confirmar" disabled={cod.length !== 6 || !pronto}>✓</button>
      </div>
      {reenviar}{outraVia}
      <button type="button" className="e2-link" onClick={voltar}>Voltar</button>
      {trocar}
    </section>
  )
  if (modelo === 'C') return (
    <section className="e2 e2-c">
      <header>{marca}<div className="e2-passos"><span>1 · Senha ✓</span><span><b>2 · Código</b></span></div></header>
      <div className="e2-corpo">
        <h2>Segunda etapa</h2>
        {whats
          ? <p>Para proteger os dados, confirme o código que mandamos pelo WhatsApp para <b>{destino}</b>.</p>
          : <p>Para proteger os dados, digite o código que aparece no app autenticador, em <b>Nosso Time</b>.</p>}
        {caixas}{msg}{botao}
        <div className="e2-rodape">{reenviar}{outraVia}<button type="button" className="e2-link" onClick={voltar}>Voltar</button></div>
        <small>O código é pedido só quando você entra de novo neste aparelho.</small>
        {trocar}
      </div>
    </section>
  )
  return (
    <section className="cartao entrada e2 e2-a">
      {marca}
      <div className="e2-icone" aria-hidden="true">🔐</div>
      <h2>Confirme que é você</h2>
      {texto}{caixas}{msg}{botao}{reenviar}{outraVia}
      <button type="button" className="e2-link" onClick={voltar}>Voltar</button>
      {trocar}
    </section>
  )
}
