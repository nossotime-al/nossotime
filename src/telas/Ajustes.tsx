import { TEMAS, usarTema } from '../lib/banco'
import { useMeuPainel } from '../lib/meuPainel'
import { useEffect, useState, type ReactNode } from 'react'
import { GuiaIphone, precisaGuiaIphone } from './GuiaIphone'
import { marcaGuardada } from '../lib/marcaApp'
import { sair } from '../lib/acesso'
import { ativarAlertas, alertar, ativos, bloqueados, instalado, instalar, passosInstalacao, podeInstalar, prefs, suportado } from '../lib/alertas'
import { assinatura, type Membro } from '../lib/modelo'
import { Titulo, useAcao } from '../ui'
import { carregarFontes } from '../lib/visual'
import { auth } from '../lib/firebase'
import { temDuasEtapas } from '../lib/duasEtapas'
import { BlocoDuasEtapas } from './BlocoDuasEtapas'
import { BlocoSenha } from './BlocoSenha'
import { Ajuda } from './Ajuda'
import '../visual.css'
import { guardarTelaCelular, lerTelaCelular, TELAS_CELULAR } from '../lib/telaCelular'
import { guardarLateral, lerLateral, MODELOS_LATERAL } from '../lib/lateral'
import { guardarLayoutPainel, lerLayoutPainel, LAYOUTS_PAINEL } from '../lib/layoutPainel'
import { guardarModeloAviso, lerModeloAviso, MODELOS_AVISO } from '../lib/fixados'
import { lerMeuWhats, limparUsuario, mascaraWhats, normalizarWhats, salvarPerfil, semArroba, sugerirUsuario, usuarioLivre, usuarioValido } from '../lib/perfil'

export const MODELOS = [
  { id: '4', nome: 'Cockpit · noite (padrão)', cores: ['#061630', '#4FB3F2', '#D9A637'] },
  { id: '5', nome: 'Cartão premium · claro', cores: ['#0B2A5B', '#2563EB', '#E0A100'] },
  { id: '6', nome: 'Briefing · as 3 coisas do dia', cores: ['#FBFAF7', '#0A2540', '#b5841f'] },
]
/** No máximo 3 aparências (pedido do dono): Noite, Cartão e Briefing. Quem tinha uma antiga volta para a Noite. */
export function modeloAtual(): string { try { const m = localStorage.getItem('nt-modelo') || '4'; return ['4', '5', '6'].includes(m) ? m : '4' } catch { return '4' } }
export function aplicarModelo(id = modeloAtual()) {
  document.documentElement.dataset.modelo = id
  const cor = ({ '2': '#0b1220', '3': '#ffffff', '4': '#061630', '5': '#EEF2F8', '6': '#FBFAF7' } as Record<string, string>)[id] ?? '#103656'
  if (Number(id) >= 4) carregarFontes()
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', cor)
}

/**
 * Configurações sem poluição (regra geral do dono, 30/11): a tela mostra só uma lista de botões,
 * um por assunto. Cada botão abre a sua própria tela, com "‹ Configurações" para voltar.
 */
type Parte = 'tela' | 'cores' | 'celular' | 'avisos' | 'alertas' | 'instalar' | 'duas' | 'senha' | 'nome'

const ICONES_CFG: Record<Parte, string> = {
  cores: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4s.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5Z" /><circle cx="7.5" cy="11" r="1.2" /><circle cx="11" cy="7.5" r="1.2" /><circle cx="16" cy="9" r="1.2" />',
  celular: '<rect x="7" y="2.5" width="10" height="19" rx="2" /><path d="M11 18.5h2" />',
  tela: '<circle cx="12" cy="12" r="9" /><circle cx="8" cy="10" r="1.2" /><circle cx="12" cy="7.5" r="1.2" /><circle cx="16" cy="10" r="1.2" /><path d="M12 21a2 2 0 0 1 0-4h2a2 2 0 0 0 0-4" />',
  avisos: '<path d="M9 3h6l-1 6 3 3H7l3-3-1-6Z" /><path d="M12 12v9" />',
  alertas: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" />',
  instalar: '<rect x="7" y="3" width="10" height="18" rx="2" /><path d="M12 8v6m-3-3 3 3 3-3" />',
  duas: '<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />',
  senha: '<circle cx="8" cy="15" r="4" /><path d="m11 12 9-9m-4 4 2 2m-4-1 2 2" />',
  nome: '<path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m14 6 4 4" />',
}
const IconeCfg = ({ p }: { p: Parte }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONES_CFG[p] }} />

export function Ajustes({ eu, abrir }: { eu: Membro; abrir?: Parte }) {
  const [parte, setParte] = useState<Parte | null>(abrir ?? null)
  const [modelo, setModelo] = useState(modeloAtual())
  const [lateral, setLateral] = useState(lerLateral)
  const [telaCel, setTelaCel] = useState(lerTelaCelular)
  const [layoutP, setLayoutP] = useState(lerLayoutPainel)
  const [avisoM, setAvisoM] = useState(lerModeloAviso)
  const [vib, setVib] = useState(prefs.vibrar)
  const [som, setSom] = useState(prefs.som)
  const [, forca] = useState(0)
  const [guiaIos, setGuiaIos] = useState(false)
  const cfgP = useMeuPainel()
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [parte])

  const nomeModelo = MODELOS.find((m) => m.id === modelo)?.nome.split(' · ')[0] ?? 'Noite'
  const nomeAviso = MODELOS_AVISO.find((m) => m.id === avisoM)?.nome.replace(/^\w+\s·\s/, '') ?? ''
  const estadoAlertas = ativos() ? 'Ligados' : bloqueados() ? 'Bloqueados no aparelho' : 'Desligados'
  const duasLigado = temDuasEtapas(auth.currentUser)

  const itens: [Parte, string, string, string][] = [
    ['tela', '', 'Estilo da tela', nomeModelo],
    ['cores', '', 'Cores do app', TEMAS.find((t) => t.id === (cfgP.tema ?? 'marinho'))?.titulo ?? ''],
    ['celular', '', 'Tela do celular', TELAS_CELULAR.find((t) => t.id === telaCel)?.nome.replace(' (padrão)', '') ?? ''],
    ['avisos', '', 'Avisos fixados', nomeAviso],
    ['alertas', '', 'Notificações', estadoAlertas],
    ...(!instalado() ? [['instalar', '', 'Instalar como aplicativo', 'Ícone na tela de início'] as [Parte, string, string, string]] : []),
    ['duas', '', 'Entrar em 2 etapas', duasLigado ? 'Ligado' : 'Desligado'],
    ['senha', '', 'Senha', 'Trocar a senha'],
    ['nome', '', 'Meu perfil', [eu.nome, !semArroba(eu.tipo) && (eu.usuario ? '@' + eu.usuario : 'sem @usuário')].filter(Boolean).join(' · ')],
  ]
  const titulo = (p: Parte) => itens.find((i) => i[0] === p)?.[2] ?? ''

  if (!parte) return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Configurações" />
      <nav className="cfg-lista" aria-label="Configurações">
        {itens.map(([id, , t, estado]) => (
          <button key={id} className="cfg-item" onClick={() => setParte(id)}>
            <i aria-hidden="true"><IconeCfg p={id} /></i><span><b>{t}</b><small>{estado}</small></span><em aria-hidden="true">›</em>
          </button>
        ))}
      </nav>
      <button className="quieto largo" onClick={() => void sair()}>Sair do Nosso Time</button>
    </>
  )

  let corpo: ReactNode = null
  if (parte === 'tela') corpo = (
    <>
      <p className="dica">Aparência do app e do painel neste aparelho.</p>
      <div className="modelos">
        {MODELOS.map((m) => (
          <button key={m.id} className={'modelo' + (modelo === m.id ? ' on' : '')} onClick={() => { try { localStorage.setItem('nt-modelo', m.id) } catch { /* */ } aplicarModelo(m.id); setModelo(m.id) }}>
            <span className="amostra">{m.cores.map((c) => <i key={c} style={{ background: c }} />)}</span>{m.nome}
          </button>
        ))}
      </div>
      <section className="bloco">
        <h2>Layout do painel</h2>
        <div className="modelos-lateral">
          {LAYOUTS_PAINEL.map((m) => (
            <button key={m.id} className={'modelo' + (layoutP === m.id ? ' on' : '')} aria-pressed={layoutP === m.id} onClick={() => { setLayoutP(m.id); guardarLayoutPainel(m.id) }}>
              <b>{m.nome}</b><small>{m.desc}</small>
            </button>
          ))}
        </div>
      </section>
      <section className="bloco so-desktop-bloco">
        <h2>Menu no computador</h2>
        <div className="modelos-lateral">
          {MODELOS_LATERAL.map((m) => (
            <button key={m.id} className={'modelo' + (lateral === m.id ? ' on' : '')} aria-pressed={lateral === m.id} onClick={() => { setLateral(m.id); guardarLateral(m.id) }}>
              <b>{m.nome}</b><small>{m.desc}</small>
            </button>
          ))}
        </div>
      </section>
    </>
  )
  else if (parte === 'cores') corpo = (
    <>
      <p className="dica">As cores valem no computador e no celular, em todas as telas. O layout não muda. Você pode trocar quando quiser.</p>
      <div className="gb-grade cfg-cores">{TEMAS.map((t) => (
        <button key={t.id} type="button" className={'gb-cor' + ((cfgP.tema ?? 'marinho') === t.id ? ' on' : '')} aria-pressed={(cfgP.tema ?? 'marinho') === t.id} onClick={() => usarTema(t.id)}>
          <i style={t.fundo ? { background: t.fundo, color: t.texto } : { background: t.id === 'auto' ? 'linear-gradient(90deg,#f3f6fa 50%,#05070d 50%)' : 'conic-gradient(#c0392b,#f1c40f,#27ae60,#2980b9,#c0392b)' }}><u style={{ background: t.acento || '#888' }} /><u style={{ background: t.ouro || '#ccc', width: '55%' }} /></i><b>{t.titulo}</b></button>))}</div>
    </>
  )
  else if (parte === 'celular') corpo = (
    <>
      <p className="dica">Como o início aparece no seu celular. No computador a tela continua completa.<Ajuda chave="cel-tela" /></p>
      <div className="modelos-lateral">
        {TELAS_CELULAR.map((m) => (
          <button key={m.id} className={'modelo' + (telaCel === m.id ? ' on' : '')} aria-pressed={telaCel === m.id} onClick={() => { setTelaCel(m.id); guardarTelaCelular(m.id) }}>
            <b>{m.nome}</b><small>{m.desc}</small>
          </button>
        ))}
      </div>
    </>
  )
  else if (parte === 'avisos') corpo = (
    <>
      <p className="dica">Como os avisos aparecem quando você abre o app:</p>
      <div className="modelos-lateral">
        {MODELOS_AVISO.map((m) => (
          <button key={m.id} className={'modelo' + (avisoM === m.id ? ' on' : '')} aria-pressed={avisoM === m.id} onClick={() => { setAvisoM(m.id); guardarModeloAviso(m.id) }}>
            <b>{m.nome}</b><small>{m.desc}</small>
          </button>
        ))}
      </div>
    </>
  )
  else if (parte === 'alertas') corpo = (
    <>
      <Mensagens />
      <p className="dica">{ativos() ? '✅ Alertas ativados neste aparelho.' : bloqueados() ? '⛔ Alertas bloqueados. Libere as notificações deste site nos ajustes do aparelho.' : suportado() ? 'Os alertas ainda não foram ativados.' : precisaGuiaIphone() ? 'No iPhone, os alertas precisam do app instalado na Tela de Início. Toque em Ativar Alertas para ver como.' : 'Este navegador não mostra alertas.'}</p>
      <div className="linha-botoes">
        {!ativos() && <button className="primario" disabled={ocupado} onClick={() => { if (precisaGuiaIphone()) { setGuiaIos(true); return } void executar(async () => { await ativarAlertas(); forca((x) => x + 1) }) }}>Ativar alertas</button>}
        {ativos() && <button disabled={ocupado} onClick={() => void executar(async () => { await alertar('Teste do Nosso Time', 'Se você está vendo isto, os alertas funcionam.'); setAviso('Teste enviado.') })}>Testar alerta</button>}
      </div>
      {guiaIos && <GuiaIphone nome={'Nosso Time ' + (marcaGuardada() || '')} fechar={() => setGuiaIos(false)} />}
      <label className="troca"><input type="checkbox" checked={vib} onChange={(e) => { prefs.vibrar = e.target.checked; setVib(e.target.checked) }} /> Vibrar</label>
      <label className="troca"><input type="checkbox" checked={som} onChange={(e) => { prefs.som = e.target.checked; setSom(e.target.checked) }} /> Som</label>
    </>
  )
  else if (parte === 'instalar') corpo = podeInstalar() ? <button className="primario largo" onClick={() => void instalar()}>Instalar</button> : <p className="dica">{passosInstalacao()}</p>
  else if (parte === 'duas') corpo = <BlocoDuasEtapas />
  else if (parte === 'senha') corpo = <BlocoSenha />
  else if (parte === 'nome') corpo = <MeuPerfil eu={eu} />

  return (
    <>
      <button className="cfg-voltar" onClick={() => setParte(null)}>‹ Configurações</button>
      <Titulo titulo={titulo(parte)} />
      <section className="bloco cfg-parte">{corpo}</section>
    </>
  )
}

/** B2-20: Meu perfil = nome, @usuário (menos chefes) e WhatsApp (em sigilo). */
function MeuPerfil({ eu }: { eu: Membro }) {
  const [nome, setNome] = useState(eu.nome)
  const [usuario, setUsuario] = useState(eu.usuario ?? (semArroba(eu.tipo) ? '' : sugerirUsuario(eu.nome.split(' ')[0], eu.nome.split(' ').slice(1).join(' '))))
  const [whats, setWhats] = useState('')
  const [livre, setLivre] = useState<boolean | null>(null)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  const comArroba = !semArroba(eu.tipo)
  useEffect(() => { void lerMeuWhats(eu.id).then((w) => setWhats(mascaraWhats(w))) }, [eu.id])
  useEffect(() => {
    setLivre(null)
    if (!comArroba || !usuarioValido(usuario) || usuario === eu.usuario) return
    const t = setTimeout(() => { void usuarioLivre(usuario, eu.id).then(setLivre) }, 400)
    return () => clearTimeout(t)
  }, [usuario, comArroba, eu.usuario, eu.id])
  return (
    <>
      <Mensagens />
      <div className="campos-col">
        <label className="campo">Nome e sobrenome<input value={nome} onChange={(e) => setNome(e.target.value)} /></label>
        {comArroba ? (
          <label className="campo">Nome de usuário
            <span className="campo-arroba"><b>@</b><input autoCapitalize="none" autoCorrect="off" spellCheck={false} value={usuario} onChange={(e) => setUsuario(limparUsuario(e.target.value))} placeholder={sugerirUsuario(nome, nome.split(' ').slice(1).join(' ')) || 'ana.lima'} /></span>
            <small className={'dica' + (livre === false ? ' erro-txt' : livre ? ' ok-txt' : '')}>{!usuario ? 'Crie o seu @ para as pessoas te acharem ao marcar.' : !usuarioValido(usuario) ? 'De 3 a 30 letras ou números; pode usar ponto.' : usuario === eu.usuario ? 'Este é o seu @.' : livre === null ? 'Conferindo…' : livre ? `@${usuario} está livre.` : `@${usuario} já é de outra pessoa.`}</small>
          </label>
        ) : <p className="dica">O seu cargo não tem @usuário: ninguém marca nem manda mensagem para você pelo @ (regra do sistema).</p>}
        <label className="campo">WhatsApp (com DDD)<input type="tel" inputMode="tel" value={whats} onChange={(e) => setWhats(mascaraWhats(e.target.value))} placeholder="(82) 99999-1234" />
          <small className="dica">Para os avisos importantes. Só você e o ADM veem.</small></label>
      </div>
      <button className="primario largo" disabled={ocupado || !nome.trim()} onClick={() => void executar(async () => {
        if (comArroba && usuario && !usuarioValido(usuario)) throw new Error('O @usuário precisa ter de 3 a 30 letras ou números.')
        const fone = whats.trim() ? normalizarWhats(whats) : ''
        if (whats.trim() && !fone) throw new Error('Escreva o WhatsApp com DDD. Ex.: (82) 99999-1234.')
        await salvarPerfil(eu, { nome, usuario, whatsapp: fone })
        setAviso('Perfil salvo.')
      })}>Salvar</button>
    </>
  )
}
