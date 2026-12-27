/** Configurações › Senha: trocar a senha aqui mesmo (senha atual + nova) ou receber o link por e-mail. */
import { useState } from 'react'
import { updatePassword, type MultiFactorResolver } from 'firebase/auth'
import { auth, problemaDaSenha } from '../lib/firebase'
import { redefinirSenha } from '../lib/acesso'
import { confirmarSenhaAtual, metodosDe, whatsDoLogin, type Metodos } from '../lib/duasEtapas'
import { useAcao } from '../ui'
import { emEspelho } from '../lib/espelho'
import { TelaCodigo } from './DuasEtapas'
import { Ajuda } from './Ajuda'

export function BlocoSenha() {
  const u = auth.currentUser
  const [atual, setAtual] = useState('')
  const [nova, setNova] = useState('')
  const [repete, setRepete] = useState('')
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null)
  const { ocupado, executar, setAviso, setErro, Mensagens } = useAcao()
  if (!u) return null
  // entrada do dono como outra pessoa (13/12): a senha e as 2 etapas da pessoa não mudam por aqui
  if (emEspelho()) return <p className="dica" role="note">Você está entrando como outra pessoa. A senha dela fica travado aqui; só ela muda.</p>
  const pronto = () => { setAtual(''); setNova(''); setRepete(''); setResolver(null); setAviso('Senha trocada.') }
  if (resolver) return (
    <TelaCodigo destino={whatsDoLogin(resolver)} rotulo="Trocar senha" voltar={() => setResolver(null)}
      metodos={trocarDepois(metodosDe(resolver, u.email ?? '', atual), async () => { await updatePassword(auth.currentUser ?? u, nova); pronto() })} />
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
      })}>Trocar senha <Ajuda chave="g7-trocar-senha" /></button>
      <p className="dica">Esqueceu a senha atual?</p>
      <button className="largo" disabled={ocupado || !u.email} onClick={() => void executar(async () => { await redefinirSenha(u.email ?? ''); setAviso('Mandamos um link para ' + u.email + '.') })}>Receber link por e-mail <Ajuda chave="g7-link-senha" /></button>
    </>
  )
}

/** Depois do código certo (WhatsApp ou app), a conta está com login recente: troca a senha. */
function trocarDepois(m: Metodos, entao: () => Promise<void>): Metodos {
  return {
    whats: m.whats && { enviar: m.whats.enviar, confirmar: async (d, c) => { await m.whats!.confirmar(d, c); await entao() } },
    app: m.app && { confirmar: async (c) => { await m.app!.confirmar(c); await entao() } },
  }
}
