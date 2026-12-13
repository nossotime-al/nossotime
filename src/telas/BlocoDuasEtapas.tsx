/** Configurações › Entrar em 2 etapas: ligar/desligar "Entrar em 2 etapas" (código por SMS) e escolher o modelo da tela do código. */
import { useState } from 'react'
import { auth } from '../lib/firebase'
import type { MultiFactorResolver } from 'firebase/auth'
import { celularCadastrado, celularDoLogin, confirmarAtivar, confirmarLogin, confirmarSenhaAtual, mandarCodigoLogin, desligarDuasEtapas, guardarModelo2E, lerModelo2E, mandarCodigoAtivar, MODELOS_2E, normalizarCelular, temDuasEtapas } from '../lib/duasEtapas'
import { useAcao } from '../ui'
import { emEspelho } from '../lib/espelho'
import { TelaCodigo } from './DuasEtapas'

export function BlocoDuasEtapas() {
  const u = auth.currentUser
  const [ligado, setLigado] = useState(() => temDuasEtapas(u))
  const [celular, setCelular] = useState('')
  const [pedindo, setPedindo] = useState(false)
  // Por segurança o Firebase pede login recente para ligar/desligar: confirmamos a senha aqui mesmo
  const [senha, setSenha] = useState('')
  const [resolver, setResolver] = useState<MultiFactorResolver | null>(null)
  const [modelo, setModelo] = useState(lerModelo2E)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  if (!u) return null
  // entrada do dono como outra pessoa (13/12): a senha e as 2 etapas da pessoa não mudam por aqui
  if (emEspelho()) return <p className="dica" role="note">Você está entrando como outra pessoa. Entrar em 2 etapas dela fica travado aqui; só ela muda.</p>
  if (resolver) return (
    <section className="bloco">
      <TelaCodigo destino={celularDoLogin(resolver)} rotulo="Desligar 2 etapas" enviar={() => mandarCodigoLogin(resolver)}
        confirmar={async (vid, c) => { await confirmarLogin(resolver, vid, c); await desligarDuasEtapas(u); setResolver(null); setSenha(''); setLigado(false); setAviso('As 2 etapas foram desligadas.') }}
        voltar={() => setResolver(null)} />
    </section>
  )
  const campoSenha = <input type="password" autoComplete="current-password" placeholder="Sua senha de entrar (para confirmar)" value={senha} onChange={(e) => setSenha(e.target.value)} />
  if (pedindo) return (
    <section className="bloco">
      <TelaCodigo destino={normalizarCelular(celular)} rotulo="Ligar 2 etapas" enviar={() => mandarCodigoAtivar(u, celular)}
        confirmar={async (vid, c) => { await confirmarAtivar(u, vid, c); setLigado(true); setPedindo(false); setAviso('Pronto: as 2 etapas estão ligadas.') }}
        voltar={() => setPedindo(false)} />
    </section>
  )
  return (
    <section className="bloco">
      <Mensagens />
      {ligado ? (
        <>
          <p className="dica">Ligado. Ao entrar num aparelho novo, depois da senha chega um código por SMS em <b>{celularCadastrado(u)}</b>.</p>
          <div className="linha-botoes">
            {campoSenha}
            <button disabled={ocupado || !senha} onClick={() => void executar(async () => {
              const r = await confirmarSenhaAtual(u, senha)
              if (r) { setResolver(r); return }
              await desligarDuasEtapas(u); setSenha(''); setLigado(false); setAviso('As 2 etapas foram desligadas.')
            })}>Desligar</button>
          </div>
        </>
      ) : (
        <>
          <p className="dica">Mais segurança: além da senha, um código de 6 números chega por SMS no seu celular quando você entrar num aparelho.</p>
          <div className="linha-botoes">
            <input type="tel" inputMode="tel" autoComplete="tel" placeholder="Celular com DDD, ex.: 82 99999-9999" value={celular} onChange={(e) => setCelular(e.target.value)} />
            {campoSenha}
            <button className="primario" disabled={ocupado || celular.replace(/\D/g, '').length < 10 || !senha} onClick={() => void executar(async () => {
              if (!u.emailVerified) { setAviso('Confirme o seu e-mail primeiro (link que chegou na caixa de entrada).'); return }
              await confirmarSenhaAtual(u, senha); setSenha(''); setPedindo(true)
            })}>Ligar</button>
          </div>
        </>
      )}
      <p className="dica">Modelo da tela do código neste aparelho:</p>
      <div className="e2-modelos e2-modelos-cfg">
        {MODELOS_2E.map((m) => <button key={m.id} className={modelo === m.id ? 'on' : ''} onClick={() => { setModelo(m.id); guardarModelo2E(m.id) }}><b>{m.nome}</b> <small>{m.dica}</small></button>)}
      </div>
    </section>
  )
}
