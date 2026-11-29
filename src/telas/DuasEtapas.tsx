/*
 * Tela do código das 2 etapas (SMS). 3 modelos aprovados pelo dono em 29/11: A Cartão (padrão), B Noite, C Briefing.
 * Serve para entrar (login) e para ligar as 2 etapas em Configurações.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { traduzirErro } from '../lib/firebase'
import { lerModelo2E, MODELOS_2E, guardarModelo2E, type Modelo2E } from '../lib/duasEtapas'

type Props = {
  marca?: ReactNode
  destino: string
  enviar: () => Promise<string>
  confirmar: (vid: string, codigo: string) => Promise<void>
  voltar: () => void
  rotulo?: string
}

export function TelaCodigo({ marca, destino, enviar, confirmar, voltar, rotulo = 'Entrar' }: Props) {
  const [modelo, setModelo] = useState<Modelo2E>(lerModelo2E)
  const [vid, setVid] = useState('')
  const [cod, setCod] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [espera, setEspera] = useState(0)
  const campo = useRef<HTMLInputElement>(null)
  const pedido = useRef(false)

  async function mandar() {
    setErro(''); setOcupado(true)
    try { setVid(await enviar()); setEspera(60); campo.current?.focus() } catch (e) { setErro(traduzirErro(e)) } finally { setOcupado(false) }
  }
  useEffect(() => { if (!pedido.current) { pedido.current = true; void mandar() } }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (espera <= 0) return; const t = setTimeout(() => setEspera((s) => s - 1), 1000); return () => clearTimeout(t) }, [espera])

  async function ok(c = cod) {
    if (c.length !== 6 || !vid || ocupado) return
    setErro(''); setOcupado(true)
    try { await confirmar(vid, c) } catch (e) { setErro(traduzirErro(e)); setCod('') } finally { setOcupado(false) }
  }
  const digitar = (v: string) => { const c = v.replace(/\D/g, '').slice(0, 6); setCod(c); if (c.length === 6) void ok(c) }
  const tecla = (k: string) => digitar(k === '⌫' ? cod.slice(0, -1) : cod + k)

  const caixas = (
    <label className="e2-caixas" onClick={() => campo.current?.focus()}>
      {Array.from({ length: 6 }, (_, i) => <b key={i} className={i === cod.length ? 'on' : ''}>{cod[i] ?? ''}</b>)}
      <input ref={campo} className="e2-campo" inputMode="numeric" autoComplete="one-time-code" aria-label="Código de 6 números"
        value={cod} onChange={(e) => digitar(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void ok() }} autoFocus />
    </label>
  )
  const reenviar = (
    <button type="button" className="e2-link" disabled={espera > 0 || ocupado} onClick={() => void mandar()}>
      {espera > 0 ? `Não chegou? Mandar de novo (em ${espera}s)` : 'Mandar de novo'}
    </button>
  )
  const botao = <button type="button" className="primario e2-botao" disabled={ocupado || cod.length !== 6} onClick={() => void ok()}>{ocupado ? 'Aguarde…' : rotulo}</button>
  const msg = erro && <p className="erro e2-erro" role="alert">{erro}</p>
  const trocar = (
    <div className="e2-modelos" aria-label="Modelo desta tela">
      {MODELOS_2E.map((m) => <button type="button" key={m.id} className={modelo === m.id ? 'on' : ''} title={m.dica} onClick={() => { setModelo(m.id); guardarModelo2E(m.id) }}>{m.nome}</button>)}
    </div>
  )
  const texto = <p>Mandamos um código de 6 números por SMS para <b>{destino}</b>.</p>

  if (modelo === 'B') return (
    <section className="e2 e2-b">
      {marca}
      <h2>Digite o código</h2>
      <p>Chegou por SMS em <b>{destino}</b>. Vale por poucos minutos.</p>
      {caixas}{msg}
      <div className="e2-teclado">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0'].map((k) => <button type="button" key={k} onClick={() => tecla(k)} aria-label={k === '⌫' ? 'Apagar' : k}>{k}</button>)}
        <button type="button" onClick={() => void ok()} aria-label="Confirmar" disabled={cod.length !== 6}>✓</button>
      </div>
      {reenviar}
      <button type="button" className="e2-link" onClick={voltar}>Voltar</button>
      {trocar}
    </section>
  )
  if (modelo === 'C') return (
    <section className="e2 e2-c">
      <header>{marca}<div className="e2-passos"><span>1 · Senha ✓</span><span><b>2 · Código</b></span></div></header>
      <div className="e2-corpo">
        <h2>Segunda etapa</h2>
        <p>Para proteger os dados, confirme o código que mandamos por SMS para <b>{destino}</b>.</p>
        {caixas}{msg}{botao}
        <div className="e2-rodape">{reenviar}<button type="button" className="e2-link" onClick={voltar}>Voltar</button></div>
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
      {texto}{caixas}{msg}{botao}{reenviar}
      <button type="button" className="e2-link" onClick={voltar}>Voltar</button>
      {trocar}
    </section>
  )
}
