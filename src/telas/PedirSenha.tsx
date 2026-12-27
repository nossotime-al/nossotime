import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { auth, db } from '../lib/firebase'
import { confirmarPin, criarPin, formatoPin, temPin, trocarPin } from '../lib/pin'
import { confirmarSenhaAtual } from '../lib/duasEtapas'
import { conferirPinDoDono, emEspelho } from '../lib/espelho'
import { Ajuda } from './Ajuda'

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
  // Dono 22/12: "No time Adm entra sem senha em tudo, sem exceção". Na entrada pelo Time ADM, nenhuma janela de senha abre:
  // a ação segue direto (o servidor também não pede a senha dentro da entrada registrada).
  if (emEspelho()) return (executar ? executar('') : Promise.resolve()).then(() => true)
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
  // "Esqueci a senha de 6 dígitos" (dono 14/12): a senha de entrar no lugar da antiga; o servidor só aceita com entrada recente
  const [esqueci, setEsqueci] = useState(false)
  const [senhaLogin, setSenhaLogin] = useState('')
  const uid = auth.currentUser?.uid ?? ''
  useEffect(() => {
    if (!p) return
    setPin(''); setRep(''); setErro(''); setTem(null); setEsqueci(false); setSenhaLogin('')
    // entrada do dono como outra pessoa (13/12): vale a senha DO DONO, conferida no servidor; nunca cria senha para a pessoa
    if (emEspelho()) { setTem(true); return }
    void temPin(db, uid).then(setTem).catch(() => setTem(false))
  }, [p, uid])
  if (!p) return null
  const executar = p.executar
  const fechar = (ok: boolean) => { const f = p.fim; atual = null; avisar(); f(ok) }
  const criar = tem === false
  const novaSenha = criar || esqueci
  const pronto = formatoPin(pin) && (!novaSenha || formatoPin(rep)) && (!esqueci || Boolean(senhaLogin))
  async function confirmar() {
    if (!pronto || ocupado) return
    setOcupado(true); setErro('')
    try {
      if (criar) {
        if (pin !== rep) throw new Error('As duas senhas não são iguais.')
        await criarPin(db, uid, pin)
        if (executar) await executar(pin)
      } else if (esqueci) {
        if (pin !== rep) throw new Error('As duas senhas não são iguais.')
        const u = auth.currentUser
        if (!u) throw new Error('Entre de novo no app.')
        await confirmarSenhaAtual(u, senhaLogin)
        await trocarPin(null, pin).catch((x) => {
          // conta com 2 etapas: a senha de entrar sozinha não renova a entrada; precisa sair e entrar de novo
          if ((x as { codigo?: string }).codigo === 'entrar-de-novo') throw new Error('Por segurança, saia do app e entre de novo. Depois toque em "Esqueci" em até 5 minutos.')
          throw x
        })
        if (executar) await executar(pin)
      } else if (executar) await executar(pin)
      else if (emEspelho()) await conferirPinDoDono(pin)
      else await confirmarPin(db, uid, pin)
      fechar(true)
    } catch (e) {
      const c = (e as { code?: string }).code
      setErro(c === 'auth/invalid-credential' || c === 'auth/wrong-password' ? 'Senha de entrar errada.' : (e as Error).message); setPin(''); setRep('')
    } finally { setOcupado(false) }
  }
  return (
    <div className="fo-fundo senha-fundo" onClick={() => fechar(false)}>
      <form className="senha-janela" role="dialog" aria-modal="true" aria-label="Senha de 6 dígitos" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void confirmar() }}>
        <svg viewBox="0 0 24 24" className="senha-ic" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.7" /><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.7" /></svg>
        <b>{criar ? 'Crie sua senha de 6 dígitos' : esqueci ? 'Crie uma senha de 6 dígitos nova' : emEspelho() ? 'Digite a sua senha de 6 dígitos de dono' : 'Digite sua senha de 6 dígitos'}</b>
        <p className="senha-motivo">{p.motivo}</p>
        {tem === null ? <p className="dica">Conferindo…</p> : <>
          {esqueci && <><p className="dica">Digite a sua senha de entrar no app</p>
            <input type="password" autoComplete="current-password" value={senhaLogin} onChange={(e) => setSenhaLogin(e.target.value)} disabled={ocupado} aria-label="Senha de entrar" />
            <p className="dica">Nova senha de 6 dígitos</p></>}
          <CaixasPin valor={pin} onChange={setPin} disabled={ocupado} foco />
          {novaSenha && <><p className="dica">Digite de novo para confirmar</p><CaixasPin valor={rep} onChange={setRep} disabled={ocupado} /></>}
          {!criar && !emEspelho() && <button type="button" className="quieto" onClick={() => { setEsqueci(!esqueci); setErro(''); setPin(''); setRep('') }}>{esqueci ? 'Lembrei a senha de 6 dígitos' : 'Esqueci a senha de 6 dígitos'} <Ajuda chave="g4-esqueci-pin" /></button>}
        </>}
        {criar && <p className="dica">É diferente da senha de entrar. Vale no Nosso Time, no Time em Campo e no Time ADM.</p>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="linha-botoes">
          <button type="button" className="quieto" onClick={() => fechar(false)}>Cancelar</button>
          <button type="submit" className="primario" disabled={!pronto || ocupado}>{ocupado ? 'Conferindo…' : criar ? 'Criar e continuar' : esqueci ? 'Salvar e continuar' : 'Confirmar'}</button>
        </div>
      </form>
    </div>
  )
}
