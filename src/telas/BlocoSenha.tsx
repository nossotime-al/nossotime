/** Configurações › Senha: trocar a senha aqui mesmo (senha atual + nova) ou receber o link por e-mail. */
import { useState } from 'react'
import { updatePassword, type MultiFactorResolver } from 'firebase/auth'
import { auth, problemaDaSenha } from '../lib/firebase'
import { redefinirSenha } from '../lib/acesso'
import { celularDoLogin, confirmarLogin, confirmarSenhaAtual, mandarCodigoLogin } from '../lib/duasEtapas'
import { useAcao } from '../ui'
import { TelaCodigo } from './DuasEtapas'

export function BlocoSenha() {
  const u = auth.currentUser
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [repete, setRepete] = useState('')
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null)
  const { ocupado, executar, setAviso, setErro, Mensagens } = useAcao()
  if (!u) return null
  const pronto = () => { setAtual(''); setNova(''); setRepete(''); setResolver(null); setAviso('Senha trocada.') }
  if (resolver) return (
    <TelaCodigo destino={celularDoLogin(resolver)} rotulo="Trocar senha" enviar={() => mandarCodigoLogin(resolver)}
      confirmar={async (vid, c) => { await confirmarLogin(resolver, vid, c); await updatePassword(auth.currentUser ?? u, nova); pronto() }}
      voltar={() => setResolver(null)} />
  )
  const problema = nova ? problemaDaSenha(nova) : ''
  return (
    <>
      <Mensagens />
      <p className="dica">Ninguém (nem o ADM) vê a sua senha.</p>
      <div className="campos-col">
        <input type="password" autoComplete="current-password" placeholder="Senha atual" value={atual} onChange={(e) => setAtual(e.target.value)} />
        <input type="password" autoComplete="new-password" placeholder="Nova senha" value={nova} onChange={(e) => setNova(e.target.value)} />
        <input type="password" autoComplete="new-password" placeholder="Repita a nova senha" value={repete} onChange={(e) => setRepete(e.target.value)} />
      </div>
      <p className="dica">{problema || 'Pelo menos 8 caracteres, 1 letra maiúscula, 1 número e 1 caractere especial.'}</p>
      <button className="primario largo" disabled={ocupado || !atual || !nova || Boolean(problema)} onClick={() => void executar(async () => {
        if (nova !== repete) { setErro('As duas senhas novas não são iguais.'); return }
        const r = await confirmarSenhaAtual(u, atual)
        if (r) { setResolver(r); return }
        await updatePassword(u, nova); pronto()
      })}>Trocar senha</button>
      <p className="dica">Esqueceu a senha atual?</p>
      <button className="largo" disabled={ocupado || !u.email} onClick={() => void executar(async () => { await redefinirSenha(u.email ?? ''); setAviso('Mandamos um link para ' + u.email + '.') })}>✉️ Receber link por e-mail</button>
    </>
  )
}
