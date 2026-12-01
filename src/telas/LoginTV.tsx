import { useEffect, useState } from 'react'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { get, onValue, ref } from 'firebase/database'
import { auth, db, INST, no, ORG } from '../lib/firebase'
import { escutarReunioes } from '../lib/dados'
import type { Reuniao } from '../lib/modelo'
import { TelaTVChefe, type ConteudoTV } from './ModoTVChefe'

/** Entrada da TV da antessala (opção A, cartão claro). Depois de entrar, mostra só o Modo TV da secretaria. */
export function LoginTV({ orgaoNome }: { orgaoNome: string }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [entrou, setEntrou] = useState(!!auth.currentUser)
  const [conteudo, setConteudo] = useState<ConteudoTV | null>(null)
  const [reunioes, setReunioes] = useState<Reuniao[]>([])

  useEffect(() => { if (!entrou) return; return escutarReunioes(setReunioes) }, [entrou])

  useEffect(() => {
    if (!entrou) return
    return onValue(no('tv'), (snap) => setConteudo(snap.exists() ? (snap.val() as ConteudoTV) : { mostrarReunioes: true, mostrarAgenda: true, recado: '' }))
  }, [entrou])

  async function entrar(e: React.FormEvent) {
    e.preventDefault()
    setErro('')
    let uid = ''
    try { const c = await signInWithEmailAndPassword(auth, email.trim(), senha); uid = c.user.uid } catch { setErro('E-mail ou senha incorretos.'); return }
    const m = (await get(ref(db, `instituicoes/${INST}/orgaos/${ORG}/membros/${uid}`))).val() as { ativo?: boolean; tv_antessala?: boolean } | null
    if (!m || m.ativo !== true || m.tv_antessala !== true) { await signOut(auth); setErro('Esta conta não tem acesso à TV da antessala. Peça ao ADM para liberar.'); return }
    setEntrou(true)
  }

  if (entrou && conteudo) return (
    <>
      <button type="button" onClick={() => { void signOut(auth); setEntrou(false) }} style={{ position: 'fixed', right: 12, top: 12, opacity: .6 }}>Sair</button>
      <TelaTVChefe orgao={orgaoNome || ORG} reunioes={reunioes} conteudo={conteudo} />
    </>
  )

  return (
    <div style={{ minHeight: '100vh', background: '#eef3f8', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
      <form onSubmit={entrar} className="cartao" style={{ width: 320, padding: 26 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase', letterSpacing: '.06em' }}>TV da antessala</div>
        <h1 style={{ fontSize: 22, margin: '6px 0 4px' }}>Entrar na TV</h1>
        <p style={{ color: '#5b6b7d', fontSize: 14, margin: '0 0 12px' }}>{orgaoNome}</p>
        <label className="campo">E-mail da TV<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="campo">Senha<input type="password" value={senha} onChange={(e) => setSenha(e.target.value)} required /></label>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <button type="submit" className="botao-principal" style={{ width: '100%', marginTop: 14, background: '#7c3aed', borderColor: '#7c3aed' }}>Entrar</button>
      </form>
    </div>
  )
}
