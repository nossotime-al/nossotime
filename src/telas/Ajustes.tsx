import { useEffect, useState, type ReactNode } from 'react'
import { GuiaIphone, precisaGuiaIphone } from './GuiaIphone'
import { marcaGuardada } from '../lib/marcaApp'
import { sair } from '../lib/acesso'
import { ativarAlertas, alertar, ativos, bloqueados, instalado, instalar, passosInstalacao, podeInstalar, prefs, suportado } from '../lib/alertas'
import { mudarMembro } from '../lib/acesso'
import { assinatura, type Membro } from '../lib/modelo'
import { Titulo, useAcao } from '../ui'
import { carregarFontes } from '../lib/visual'
import { auth } from '../lib/firebase'
import { temDuasEtapas } from '../lib/duasEtapas'
import { BlocoDuasEtapas } from './BlocoDuasEtapas'
import { BlocoSenha } from './BlocoSenha'
import '../visual.css'
import { guardarLateral, lerLateral, MODELOS_LATERAL } from '../lib/lateral'
import { guardarModeloAviso, lerModeloAviso, MODELOS_AVISO } from '../lib/fixados'

export const MODELOS = [
  { id: '4', nome: 'Noite · premium (padrão)', cores: ['#061630', '#4FB3F2', '#D9A637'] },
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
type Parte = 'tela' | 'avisos' | 'alertas' | 'instalar' | 'duas' | 'senha' | 'nome'

export function Ajustes({ eu }: { eu: Membro }) {
  const [parte, setParte] = useState<Parte | null>(null)
  const [modelo, setModelo] = useState(modeloAtual())
  const [lateral, setLateral] = useState(lerLateral)
  const [avisoM, setAvisoM] = useState(lerModeloAviso)
  const [vib, setVib] = useState(prefs.vibrar)
  const [som, setSom] = useState(prefs.som)
  const [nome, setNome] = useState(eu.nome)
  const [, forca] = useState(0)
  const [guiaIos, setGuiaIos] = useState(false)
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  useEffect(() => { window.scrollTo({ top: 0 }) }, [parte])

  const nomeModelo = MODELOS.find((m) => m.id === modelo)?.nome.split(' · ')[0] ?? 'Noite'
  const nomeAviso = MODELOS_AVISO.find((m) => m.id === avisoM)?.nome.replace(/^\w+\s·\s/, '') ?? ''
  const estadoAlertas = ativos() ? 'Ligados' : bloqueados() ? 'Bloqueados no aparelho' : 'Desligados'
  const duasLigado = temDuasEtapas(auth.currentUser)

  const itens: [Parte, string, string, string][] = [
    ['tela', '🎨', 'Estilo da tela', nomeModelo],
    ['avisos', '📌', 'Avisos fixados', nomeAviso],
    ['alertas', '🔔', 'Notificações', estadoAlertas],
    ...(!instalado() ? [['instalar', '📲', 'Instalar como aplicativo', 'Ícone na tela de início'] as [Parte, string, string, string]] : []),
    ['duas', '🔐', 'Entrar em 2 etapas', duasLigado ? 'Ligado' : 'Desligado'],
    ['senha', '🔑', 'Senha', 'Trocar a senha'],
    ['nome', '✏️', 'Meu nome', eu.nome],
  ]
  const titulo = (p: Parte) => itens.find((i) => i[0] === p)?.[2] ?? ''

  if (!parte) return (
    <>
      <Titulo sobre={assinatura(eu)} titulo="Configurações" />
      <nav className="cfg-lista" aria-label="Configurações">
        {itens.map(([id, ic, t, estado]) => (
          <button key={id} className="cfg-item" onClick={() => setParte(id)}>
            <i aria-hidden="true">{ic}</i><span><b>{t}</b><small>{estado}</small></span><em aria-hidden="true">›</em>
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
        {!ativos() && <button className="primario" disabled={ocupado} onClick={() => { if (precisaGuiaIphone()) { setGuiaIos(true); return } void executar(async () => { await ativarAlertas(); forca((x) => x + 1) }) }}>🔔 Ativar Alertas</button>}
        {ativos() && <button disabled={ocupado} onClick={() => void executar(async () => { await alertar('Teste do Nosso Time', 'Se você está vendo isto, os alertas funcionam.'); setAviso('Teste enviado.') })}>🔔 Testar alerta</button>}
      </div>
      {guiaIos && <GuiaIphone nome={'Nosso Time ' + (marcaGuardada() || '')} fechar={() => setGuiaIos(false)} />}
      <label className="troca"><input type="checkbox" checked={vib} onChange={(e) => { prefs.vibrar = e.target.checked; setVib(e.target.checked) }} /> Vibrar</label>
      <label className="troca"><input type="checkbox" checked={som} onChange={(e) => { prefs.som = e.target.checked; setSom(e.target.checked) }} /> Som</label>
    </>
  )
  else if (parte === 'instalar') corpo = podeInstalar() ? <button className="primario largo" onClick={() => void instalar()}>📲 Instalar</button> : <p className="dica">{passosInstalacao()}</p>
  else if (parte === 'duas') corpo = <BlocoDuasEtapas />
  else if (parte === 'senha') corpo = <BlocoSenha />
  else if (parte === 'nome') corpo = (
    <>
      <Mensagens />
      <div className="campos-col"><input value={nome} onChange={(e) => setNome(e.target.value)} /></div>
      <button className="primario largo" disabled={ocupado || !nome.trim()} onClick={() => void executar(async () => { await mudarMembro(eu.id, { nome: nome.trim() }); setAviso('Nome salvo.') })}>Salvar</button>
    </>
  )

  return (
    <>
      <button className="cfg-voltar" onClick={() => setParte(null)}>‹ Configurações</button>
      <Titulo titulo={titulo(parte)} />
      <section className="bloco cfg-parte">{corpo}</section>
    </>
  )
}
