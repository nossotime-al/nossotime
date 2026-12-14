import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { auth, db } from '../lib/firebase'
import { confirmarPin, criarPin, formatoPin, temPin } from '../lib/pin'
import { conferirPinDoDono, emEspelho } from '../lib/espelho'

/*
 * Regra geral de segurança (pedido do dono, 30/11): tirar qualquer informação importante do painel
 * ou excluir qualquer coisa pede a senha de 6 dígitos (Modelo A, Caixinhas). É a mesma senha dos 3 apps
 * (pins/{uid}). Quem ainda não tem cria ali mesmo, digitando duas vezes.
 *
 *   if (await pedirSenha('Tirar "Chamados da SEMED" do painel')) { ...tira... }
 */
/** executar: a ação feita NO SERVIDOR com a senha digitada (ex.: "Configurar ação padrão"); o servidor confere a senha e faz. */
type Pedido = { motivo: string; fim: (ok: boolean) => void; executar?: (pin: string) => Promise<void> }
let atual: Pedido | null = null
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((o) => o())

export function pedirSenha(motivo: string, executar?: (pin: string) => Promise<void>): Promise<boolean> {
  return new Promise((fim) => { atual?.fim(false); atual = { motivo, fim, executar }; avisar() })
}

export function CaixasPin({ valor, onChange, disabled, foco }: { valor: string; onChange: (v: string) => void; disabled?: boolean; foco?: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (foco) setTimeout(() => ref.current?.focus(), 60) }, [foco])
  return (
    <label className="caixas-pin">
      <input ref={ref} type="password" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={valor} disabled={disabled} aria-label="Senha de 6 dígitos"
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <span className="caixas-desenho" aria-hidden="true">{Array.from({ length: 6 }, (_, i) => <i key={i} className={i < valor.length ? 'on' : i === valor.length ? 'cur' : ''}>{i < valor.length ? '•' : ''}</i>)}</span>
    </label>
  )
}

/** Fica uma vez no app. Abre quando alguém chama pedirSenha(). */
export function JanelaSenha() {
  const p = useSyncExternalStore((o) => { ouvintes.add(o); return () => { ouvintes.delete(o) } }, () => atual)
  const [tem, setTem] = useState<boolean | null>(null)
  const [pin, setPin] = useState('')
  const [rep, setRep] = useState('')
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const uid = auth.currentUser?.uid ?? ''
  useEffect(() => {
    if (!p) return
    setPin(''); setRep(''); setErro(''); setTem(null)
    // entrada do dono como outra pessoa (13/12): vale a senha DO DONO, conferida no servidor; nunca cria senha para a pessoa
    if (emEspelho()) { setTem(true); return }
    void temPin(db, uid).then(setTem).catch(() => setTem(false))
  }, [p, uid])
  if (!p) return null
  const executar = p.executar
  const fechar = (ok: boolean) => { const f = p.fim; atual = null; avisar(); f(ok) }
  const criar = tem === false
  const pronto = formatoPin(pin) && (!criar || formatoPin(rep))
  async function confirmar() {
    if (!pronto || ocupado) return
    setOcupado(true); setErro('')
    try {
      if (criar) {
        if (pin !== rep) throw new Error('As duas senhas não são iguais.')
        await criarPin(db, uid, pin)
        if (executar) await executar(pin)
      } else if (executar) await executar(pin)
      else if (emEspelho()) await conferirPinDoDono(pin)
      else await confirmarPin(db, uid, pin)
      fechar(true)
    } catch (e) { setErro((e as Error).message); setPin(''); setRep('') } finally { setOcupado(false) }
  }
  return (
    <div className="fo-fundo senha-fundo" onClick={() => fechar(false)}>
      <form className="senha-janela" role="dialog" aria-modal="true" aria-label="Senha de 6 dígitos" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void confirmar() }}>
        <svg viewBox="0 0 24 24" className="senha-ic" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
        <b>{criar ? 'Crie sua senha de 6 dígitos' : emEspelho() ? 'Digite a sua senha de 6 dígitos de dono' : 'Digite sua senha de 6 dígitos'}</b>
        <p className="senha-motivo">{p.motivo}</p>
        {tem === null ? <p className="dica">Conferindo…</p> : <>
          <CaixasPin valor={pin} onChange={setPin} disabled={ocupado} foco />
          {criar && <><p className="dica">Digite de novo para confirmar</p><CaixasPin valor={rep} onChange={setRep} disabled={ocupado} /></>}
        </>}
        {criar && <p className="dica">É diferente da senha de entrar. Vale no Nosso Time, no Time em Campo e no Time ADM.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="linha-botoes">
          <button type="button" className="quieto" onClick={() => fechar(false)}>Cancelar</button>
          <button type="submit" className="primario" disabled={!pronto || ocupado}>{ocupado ? 'Conferindo…' : criar ? 'Criar e continuar' : 'Confirmar'}</button>
        </div>
      </form>
    </div>
  )
}
