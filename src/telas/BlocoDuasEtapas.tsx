/** Configurações: ligar/desligar "Entrar em 2 etapas" (código por SMS) e escolher o modelo da tela do código. */
import { useState } from 'react'
import { auth } from '../lib/firebase'
import { celularCadastrado, confirmarAtivar, desligarDuasEtapas, guardarModelo2E, lerModelo2E, mandarCodigoAtivar, MODELOS_2E, normalizarCelular, temDuasEtapas } from '../lib/duasEtapas'
import { useAcao } from '../ui'
import { TelaCodigo } from './DuasEtapas'

export function BlocoDuasEtapas() {
  const u = auth.currentUser
  const [ligado, setLigado] = useState(() => temDuasEtapas(u))
  const [celular, setCelular] = useState('')
  const [pedindo, setPedindo] = useState(false)
  const [modelo, setModelo] = useState(lerModelo2E)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  if (!u) return null
  if (pedindo) return (
    <section className="bloco">
      <TelaCodigo destino={normalizarCelular(celular)} rotulo="Ligar 2 etapas" enviar={() => mandarCodigoAtivar(u, celular)}
        confirmar={async (vid, c) => { await confirmarAtivar(u, vid, c); setLigado(true); setPedindo(false); setAviso('Pronto: as 2 etapas estão ligadas.') }}
        voltar={() => setPedindo(false)} />
    </section>
  )
  return (
    <section className="bloco">
      <h2>🔐 Entrar em 2 etapas</h2>
      <Mensagens />
      {ligado ? (
        <>
          <p className="dica">Ligado. Ao entrar num aparelho novo, depois da senha chega um código por SMS em <b>{celularCadastrado(u)}</b>.</p>
          <button disabled={ocupado} onClick={() => void executar(async () => { await desligarDuasEtapas(u); setLigado(false); setAviso('As 2 etapas foram desligadas.') })}>Desligar</button>
        </>
      ) : (
        <>
          <p className="dica">Mais segurança: além da senha, um código de 6 números chega por SMS no seu celular quando você entrar num aparelho.</p>
          <div className="linha-botoes">
            <input type="tel" inputMode="tel" autoComplete="tel" placeholder="Celular com DDD, ex.: 82 99999-9999" value={celular} onChange={(e) => setCelular(e.target.value)} />
            <button className="primario" disabled={celular.replace(/\D/g, '').length < 10} onClick={() => { if (!u.emailVerified) setAviso('Confirme o seu e-mail primeiro (link que chegou na caixa de entrada).'); else setPedindo(true) }}>Ligar</button>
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
