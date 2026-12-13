/**
 * Configurações › Entrar em 2 etapas. Dono 13/12: SMS saiu; o código vem pelo WhatsApp e/ou pelo app autenticador.
 * Cada forma liga e desliga sozinha. Toda mudança confirma a senha (e o código, se já houver 2 etapas): o Firebase pede login recente.
 * Mesmo bloco, mesmos campos e botões de antes; o SMS virou WhatsApp e entrou a linha do app.
 */
import { useMemo, useState } from 'react'
import { auth } from '../lib/firebase'
import type { MultiFactorResolver, TotpSecret } from 'firebase/auth'
import {
  confirmarSenhaAtual, desligar, guardarModelo2E, lerModelo2E, ligarApp, linkDoApp, metodosDe, metodosLigarWhats, MODELOS_2E, normalizarCelular,
  segredoDoApp, temApp, temWhats, whatsCadastrado, whatsDoLogin, type Metodos,
} from '../lib/duasEtapas'
import { caminhoQr, gerarQr } from '../lib/qr'
import { useAcao } from '../ui'
import { emEspelho } from '../lib/espelho'
import { TelaCodigo } from './DuasEtapas'

type Passo = 'ligar-whats' | 'desligar-whats' | 'ligar-app' | 'desligar-app'

export function BlocoDuasEtapas() {
  const u = auth.currentUser
  const [, mudou] = useState(0)
  const [celular, setCelular] = useState('')
  const [senha, setSenha] = useState('')
  // passo à espera do código de quem já tem 2 etapas (confirmar que é você)
  const [resolver, setResolver] = useState<{ r: MultiFactorResolver; passo: Passo } | null>(null)
  const [codigoWhats, setCodigoWhats] = useState('') // número para onde vai o código de ligar o WhatsApp
  const [segredo, setSegredo] = useState<TotpSecret | null>(null)
  const [modelo, setModelo] = useState(lerModelo2E)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  if (!u) return null
  // entrada do dono como outra pessoa (13/12): a senha e as 2 etapas da pessoa não mudam por aqui
  if (emEspelho()) return <p className="dica" role="note">Você está entrando como outra pessoa. Entrar em 2 etapas dela fica travado aqui; só ela muda.</p>
  const whats = temWhats(u), app = temApp(u)
  const atualizar = () => mudou((n) => n + 1)

  /** Depois da senha (e do código, se precisar), faz a mudança. */
  async function seguir(passo: Passo) {
    const conta = auth.currentUser ?? u!
    if (passo === 'ligar-whats') { setCodigoWhats(normalizarCelular(celular)); return }
    if (passo === 'ligar-app') { setSegredo(await segredoDoApp(conta)); return }
    await desligar(conta, passo === 'desligar-app' ? 'app' : 'whats')
    setSenha(''); atualizar()
    setAviso(passo === 'desligar-app' ? 'O app autenticador foi desligado.' : 'O WhatsApp foi desligado das 2 etapas.')
  }
  const pedir = (passo: Passo) => void executar(async () => {
    if (passo.startsWith('ligar') && !u.emailVerified) { setAviso('Confirme o seu e-mail primeiro (link que chegou na caixa de entrada).'); return }
    if (passo === 'ligar-whats' && app) { setAviso('Com o app autenticador ligado, o WhatsApp não muda. Desligue o app, ligue o WhatsApp e depois ligue o app de novo.'); return }
    const r = await confirmarSenhaAtual(u, senha)
    if (r) { setResolver({ r, passo }); return }
    await seguir(passo)
  })

  if (resolver) return (
    <section className="bloco">
      <TelaCodigo destino={whatsDoLogin(resolver.r)} rotulo="Confirmar" voltar={() => setResolver(null)}
        metodos={depois(metodosDe(resolver.r, u.email ?? '', senha), async () => { const p = resolver.passo; setResolver(null); await seguir(p) })} />
    </section>
  )
  if (codigoWhats) return (
    <section className="bloco">
      <TelaCodigo destino={codigoWhats} rotulo="Ligar WhatsApp"
        metodos={depois(metodosLigarWhats(codigoWhats), async () => {
          setCodigoWhats(''); setCelular(''); setSenha(''); atualizar(); setAviso('Pronto: o código das 2 etapas chega pelo WhatsApp.')
        })}
        voltar={() => setCodigoWhats('')} />
    </section>
  )
  if (segredo) return (
    <section className="bloco">
      <QrDoApp segredo={segredo} conta={u.email ?? ''} />
      <TelaCodigo destino="" rotulo="Ligar app autenticador" voltar={() => setSegredo(null)}
        metodos={{ app: { confirmar: async (c) => {
          await ligarApp(auth.currentUser ?? u, segredo, c)
          setSegredo(null); setSenha(''); atualizar(); setAviso('Pronto: o app autenticador está ligado.')
        } } }} />
    </section>
  )

  const campoSenha = <input type="password" autoComplete="current-password" placeholder="Sua senha de entrar (para confirmar)" value={senha} onChange={(e) => setSenha(e.target.value)} />
  return (
    <section className="bloco">
      <Mensagens />
      <p className="dica">{whats || app
        ? 'Ligado. Ao entrar num aparelho novo, depois da senha pedimos um código de 6 números.'
        : 'Mais segurança: além da senha, um código de 6 números quando você entrar num aparelho. Ligue uma forma ou as duas.'}</p>
      {campoSenha}

      <p className="dica"><b>WhatsApp</b> · {whats ? <>o código chega em <b>{whatsCadastrado(u)}</b>.</> : 'o código chega numa mensagem.'}</p>
      <div className="linha-botoes">
        {!app && <input type="tel" inputMode="tel" autoComplete="tel" placeholder={whats ? 'Outro número com DDD' : 'WhatsApp com DDD, ex.: 82 99999-9999'} value={celular} onChange={(e) => setCelular(e.target.value)} />}
        {!app && <button className={whats ? '' : 'primario'} disabled={ocupado || celular.replace(/\D/g, '').length < 10 || !senha} onClick={() => pedir('ligar-whats')}>{whats ? 'Trocar número' : 'Ligar'}</button>}
        {whats && <button disabled={ocupado || !senha} onClick={() => pedir('desligar-whats')}>Desligar</button>}
      </div>
      {whats && app && <p className="dica">Para trocar o número, desligue o app autenticador, troque e ligue o app de novo.</p>}

      <p className="dica"><b>App autenticador</b> · {app ? 'ligado. O código aparece no app, mesmo sem internet.' : 'Google Authenticator, Microsoft Authenticator ou outro. Funciona sem internet.'}</p>
      <div className="linha-botoes">
        {app
          ? <button disabled={ocupado || !senha} onClick={() => pedir('desligar-app')}>Desligar</button>
          : <button className={whats ? 'primario' : ''} disabled={ocupado || !senha} onClick={() => pedir('ligar-app')}>Ligar</button>}
      </div>

      <p className="dica">Modelo da tela do código neste aparelho:</p>
      <div className="e2-modelos e2-modelos-cfg">
        {MODELOS_2E.map((m) => <button key={m.id} className={modelo === m.id ? 'on' : ''} onClick={() => { setModelo(m.id); guardarModelo2E(m.id) }}><b>{m.nome}</b> <small>{m.dica}</small></button>)}
      </div>
    </section>
  )
}

/** Depois que o código confere (a conta fica com login recente), segue para a mudança pedida. */
function depois(m: Metodos, entao: () => Promise<void>): Metodos {
  return {
    whats: m.whats && { enviar: m.whats.enviar, confirmar: async (d, c) => { await m.whats!.confirmar(d, c); await entao() } },
    app: m.app && { confirmar: async (c) => { await m.app!.confirmar(c); await entao() } },
  }
}

/** QR para o app autenticador ler, a chave para digitar à mão e o atalho para abrir no próprio celular. */
function QrDoApp({ segredo, conta }: { segredo: TotpSecret; conta: string }) {
  const link = linkDoApp(segredo, conta)
  const qr = useMemo(() => caminhoQr(gerarQr(link)), [link])
  const [copiado, setCopiado] = useState(false)
  const chave = segredo.secretKey.replace(/(.{4})/g, '$1 ').trim()
  return (
    <div className="e2-app">
      <p className="dica">1 · Abra o app autenticador e escolha <b>adicionar conta</b>. 2 · Leia o QR (ou digite a chave). 3 · Digite abaixo os 6 números que aparecem.</p>
      <svg className="e2-qr" viewBox={`0 0 ${qr.lado} ${qr.lado}`} role="img" aria-label="QR para o app autenticador" shapeRendering="crispEdges">
        <rect width={qr.lado} height={qr.lado} /><path d={qr.caminho} />
      </svg>
      <div className="linha-botoes">
        <code className="e2-chave" aria-label="Chave do app autenticador">{chave}</code>
        <button type="button" onClick={() => void navigator.clipboard?.writeText(segredo.secretKey).then(() => { setCopiado(true); setTimeout(() => setCopiado(false), 2500) })} aria-live="polite">{copiado ? 'Copiada ✓' : 'Copiar chave'}</button>
        <a className="e2-link" href={link}>Abrir no app deste celular</a>
      </div>
    </div>
  )
}
