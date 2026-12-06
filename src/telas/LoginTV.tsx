import { useEffect, useState } from 'react'
import { signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { get, onValue, ref } from 'firebase/database'
import { auth, db, INST, no, ORG } from '../lib/firebase'
import { escutarReunioes } from '../lib/dados'
import type { Reuniao } from '../lib/modelo'
import { TelaTVChefe, type CompromissoTV, type ConteudoTV } from './ModoTVChefe'
import './antessala.css'

/** Entrada da TV da antessala (opção A, cartão claro). Depois de entrar, mostra só o Modo TV da secretaria. */
export function LoginTV({ orgaoNome }: { orgaoNome: string }) {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [entrou, setEntrou] = useState(!!auth.currentUser)
  const [conteudo, setConteudo] = useState<ConteudoTV | null>(null)
  const [reunioes, setReunioes] = useState<Reuniao[]>([])
  const [agenda, setAgenda] = useState<CompromissoTV[]>([])
  // nome do órgão na TV (ex.: "Gabinete do Prefeito"), não o endereço interno
  const [nome, setNome] = useState('')
  useEffect(() => { if (!entrou) return; return onValue(no('config', 'nome'), (s) => setNome((s.val() as string) || ''), () => undefined) }, [entrou])
  // B2-18: agenda de hoje do chefe (atualiza sozinha; vira o dia à meia-noite pela próxima leitura)
  useEffect(() => {
    if (!entrou) return
    return onValue(no('agenda'), (s) => {
      const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d1 = d0.getTime() + 864e5
      setAgenda(Object.entries((s.val() ?? {}) as Record<string, Omit<CompromissoTV, 'id'>>).map(([id, x]) => ({ ...x, id })).filter((c) => c.quando >= d0.getTime() && c.quando < d1).sort((a, b) => a.quando - b.quando))
    }, () => setAgenda([]))
  }, [entrou])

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
    // B2-18: quem cuida da antessala do chefe entra na TV do Gabinete mesmo lotado numa secretaria
    const idx = (await get(ref(db, `instituicoes/${INST}/antessala/${uid}`)).catch(() => null))?.val() as { org?: string } | null
    const gab = idx ? ((await get(ref(db, `instituicoes/${INST}/config/gabinete_org`)).catch(() => null))?.val() as string | null) : null
    const m = idx && gab === ORG ? { ativo: true, tv_antessala: true } : (await get(ref(db, `instituicoes/${INST}/orgaos/${ORG}/membros/${uid}`)).catch(() => null))?.val() as { ativo?: boolean; tv_antessala?: boolean; antessala?: boolean } | null
    if (!m || m.ativo !== true || (m.tv_antessala !== true && m.antessala !== true)) { await signOut(auth); setErro('Esta conta não tem acesso à TV da antessala. Peça ao ADM para liberar.'); return }
    setEntrou(true)
  }

  if (entrou && conteudo) return (
    <>
      <button type="button" onClick={() => { void signOut(auth); setEntrou(false) }} style={{ position: 'fixed', right: 12, top: 12, opacity: .6 }}>Sair</button>
      <TelaTVChefe orgao={nome || orgaoNome || ORG} reunioes={reunioes} conteudo={conteudo} agenda={agenda} />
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
