import { ConfigEmOrbita } from './fone/Completa'
import { useOrbita } from './fone/Orbita'
import { ESTILOS_FONE, escolherEstiloFone, useEstiloFone } from '../lib/estiloFone'
import { AJUDA } from '../lib/ajuda'
import { Ajuda } from './Ajuda'
import { TEMAS, usarTema, verCorPadrao } from '../lib/banco'
import { useMeuPainel } from '../lib/meuPainel'
import { useEffect, useState, type ReactNode } from 'react'
import { GuiaIphone, precisaGuiaIphone } from './GuiaIphone'
import { marcaGuardada } from '../lib/marcaApp'
import { sair } from '../lib/acesso'
import { ativarAlertas, alertar, ativos, bloqueados, instalado, instalar, passosInstalacao, podeInstalar, prefs, suportado } from '../lib/alertas'
import { assinatura, type Membro } from '../lib/modelo'
import { Titulo, useAcao } from '../ui'
import { APARENCIAS, useAparencia } from '../lib/aparencia'
import { comBlocos, escolherLayoutInicio, LAYOUT_PADRAO, LAYOUTS_INICIO, useLayoutInicio } from '../lib/layoutInicio'
import { ESTILOS, INICIO_DO_ESTILO, useEstilo } from '../lib/estilo'
import { EscolherEstilo } from './inicio/Inicio'
import { auth } from '../lib/firebase'
import { temDuasEtapas } from '../lib/duasEtapas'
import { BlocoDuasEtapas } from './BlocoDuasEtapas'
import { BlocoSenha } from './BlocoSenha'
import { BlocoFerias } from './Ferias'
import { escutarFerias } from '../lib/dados'
import { seloFerias, type Ferias } from '../lib/ferias'
import '../visual.css'
import { guardarModeloAviso, lerModeloAviso, MODELOS_AVISO } from '../lib/fixados'
import { TrocarFoto } from '../lib/fotoPerfil'
import { lerMeuWhats, limparUsuario, mascaraWhats, normalizarWhats, salvarPerfil, semArroba, sugerirUsuario, usuarioLivre, usuarioValido } from '../lib/perfil'
import { rolarTela } from '../lib/rolarTela'

const CABE_DO_LADO = '(min-width:1181px)'

/**
 * Dono 24/12: um modelo só, o Cockpit (src/lib/aparencia.ts). O que se escolhe é o Layout da página principal e as Cores do app.
 */
/** Dono 24/12: só o Cockpit (4). O modelo antigo guardado no aparelho não vale mais. */
export function modeloAtual(): string { return '4' }

/**
 * Configurações sem poluição (regra geral do dono, 30/11): a tela mostra só uma lista de botões,
 * um por assunto. Cada botão abre a sua própria tela, com "‹ Configurações" para voltar.
 */
type Parte = 'tela' | 'cores' | 'avisos' | 'alertas' | 'instalar' | 'duas' | 'senha' | 'nome' | 'ferias'

const ICONES_CFG: Record<Parte, string> = {
  cores: '<path d="M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.2-1-1.4-1-2.4s.8-1.5 1.8-1.5H17a4 4 0 0 0 4-4c0-4.7-4-8.5-9-8.5Z" /><circle cx="7.5" cy="11" r="1.2" /><circle cx="11" cy="7.5" r="1.2" /><circle cx="16" cy="9" r="1.2" />',
  tela: '<circle cx="12" cy="12" r="9" /><circle cx="8" cy="10" r="1.2" /><circle cx="12" cy="7.5" r="1.2" /><circle cx="16" cy="10" r="1.2" /><path d="M12 21a2 2 0 0 1 0-4h2a2 2 0 0 0 0-4" />',
  avisos: '<path d="M9 3h6l-1 6 3 3H7l3-3-1-6Z" /><path d="M12 12v9" />',
  alertas: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" />',
  instalar: '<rect x="7" y="3" width="10" height="18" rx="2" /><path d="M12 8v6m-3-3 3 3 3-3" />',
  duas: '<rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />',
  senha: '<circle cx="8" cy="15" r="4" /><path d="m11 12 9-9m-4 4 2 2m-4-1 2 2" />',
  nome: '<path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m14 6 4 4" />',
  ferias: '<rect x="3.5" y="5" width="17" height="15" rx="2" /><path d="M8 3v4m8-4v4M3.5 10h17" /><path d="m9.5 14.5 2 2 3.5-3.5" />',
}
const IconeCfg = ({ p }: { p: Parte }) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONES_CFG[p] }} />

export function Ajustes({ eu, abrir }: { eu: Membro; abrir?: Parte }) {
  const [parte, setParte] = useState<Parte | null>(abrir ?? null)
  const ap = useAparencia(), orbita = useOrbita(), estiloFone = useEstiloFone()
  const layoutIni = useLayoutInicio(), estilo = useEstilo()
  const [largo, setLargo] = useState(() => matchMedia('(min-width:760px)').matches && !orbita)
  const daPagina1 = LAYOUTS_INICIO.filter((l) => (largo ? INICIO_DO_ESTILO[estilo].includes(l.id) : !comBlocos(l.id)))
  useEffect(() => { const m = matchMedia('(min-width:760px)'); const f = () => setLargo(m.matches && !orbita); f(); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [orbita])
  const [avisoM, setAvisoM] = useState(lerModeloAviso)
  const [vib, setVib] = useState(prefs.vibrar)
  const [som, setSom] = useState(prefs.som)
  const [, forca] = useState(0)
  const [guiaIos, setGuiaIos] = useState(false)
  const cfgP = useMeuPainel()
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  useEffect(() => { rolarTela({ top: 0 }) }, [parte])
  // "Ver a cor padrão" só vale com a tela de cores aberta: ao sair dela, volta a cor escolhida
  const [vendoPadrao, setVendoPadrao] = useState(false)
  const verPadrao = (sim: boolean) => { setVendoPadrao(sim); verCorPadrao(sim) }

  const modelo = APARENCIAS.find((a) => a.id === ap) ?? APARENCIAS[0]
  const temaId = cfgP.tema ?? 'marinho'
  const corEscolhida = temaId === 'marinho' ? null : TEMAS.find((t) => t.id === temaId) ?? null
  const nomeAviso = MODELOS_AVISO.find((m) => m.id === avisoM)?.nome.replace(/^\w+\s·\s/, '') ?? ''
  const estadoAlertas = ativos() ? 'Ligados' : bloqueados() ? 'Bloqueados no aparelho' : 'Desligados'
  const duasLigado = temDuasEtapas(auth.currentUser)
  const [minhasFerias, setMinhasFerias] = useState<Ferias | null>(null)
  useEffect(() => escutarFerias((t) => setMinhasFerias(t[eu.id] ?? null)), [eu.id])
  const estadoFerias = seloFerias(minhasFerias) || 'Ninguém no seu lugar'
  // pacotão (dono 21/12): o celular dos avisos do dono saiu daqui e fica no Time ADM, aba Robôs

  const itens: [Parte, string, string, string][] = [
    ['tela', '', 'Estilo do aplicativo', ESTILOS.find((e) => e.id === estilo)?.nome ?? ''],
    ['cores', '', 'Cores do app', corEscolhida?.titulo ?? 'Cor padrão do modelo'],
    ['avisos', '', 'Avisos fixados', nomeAviso],
    ['alertas', '', 'Notificações', estadoAlertas],
    ...(!instalado() ? [['instalar', '', 'Instalar como aplicativo', 'Ícone na tela de início'] as [Parte, string, string, string]] : []),
    ['duas', '', 'Entrar em 2 etapas', duasLigado ? 'Ligado' : 'Desligado'],
    ['senha', '', 'Senha', 'Trocar a senha'],
    // sugestão 7 (14/12): férias e substituto (o visitante do Time ADM não tem férias neste órgão)
    ...(!eu.visitante ? [['ferias', '', 'Férias e substituto', estadoFerias] as [Parte, string, string, string]] : []),
    ['nome', '', 'Meu perfil', [eu.nome, !semArroba(eu.tipo) && (eu.usuario ? '@' + eu.usuario : 'sem @usuário')].filter(Boolean).join(' · ')],
  ]
  const titulo = (p: Parte) => itens.find((i) => i[0] === p)?.[2] ?? ''

  // Aparências (lote 3, aprovado em 13/12): os mesmos itens, na mesma ordem, em grupos; no tablet a lista fica à esquerda e o item aberto à direita
  // os estilos são da tela grande; o celular é o de sempre (dono 24/12 10h43)
  const GRUPOS: [string, Parte[]][] = [['Aparência', largo || orbita ? ['tela', 'cores', 'avisos'] : ['cores', 'avisos']], ['Avisos e aplicativo', ['alertas', 'instalar']], ['Segurança', ['duas', 'senha']], ['Conta', ['nome', 'ferias']]]
  // a opção abre do lado do Timi quando cabe; em tela estreita, abre sozinha com o Voltar
  const [doLado, setDoLado] = useState(() => matchMedia(CABE_DO_LADO).matches && !orbita)
  useEffect(() => { const m = matchMedia(CABE_DO_LADO), v = () => setDoLado(m.matches && !orbita); v(); m.addEventListener('change', v); return () => m.removeEventListener('change', v) }, [orbita])
  const aberto = parte ?? (doLado ? 'nome' : null)
  useEffect(() => { if (aberto !== 'cores') verPadrao(false) }, [aberto])
  useEffect(() => () => verCorPadrao(false), [])
  // celular (dono 26/12 22h31): as opções em volta do Timi, cada uma com a situação de agora e o "?" dela. As mesmas na tela grande (dono 27/12 9h57)
  const NOME_CURTO: Partial<Record<Parte, string>> = { tela: 'Estilo do app', instalar: 'Instalar o app', duas: 'Entrar em 2 etapas', nome: 'Meu perfil' }
  const ESTADO_CURTO: Partial<Record<Parte, string>> = { ...(orbita ? { tela: estiloFone === 'sala' ? 'Sala do Timi' : 'Órbita' } : {}), cores: corEscolhida?.titulo ?? 'Cor padrão', instalar: '', senha: '', nome: '', ferias: minhasFerias ? estadoFerias : '', alertas: ativos() ? 'Ligadas' : bloqueados() ? 'Bloqueadas' : 'Desligadas' }
  const roda = <>
    <div className="cfg-cab"><Titulo titulo="Configurações" /></div>
    <ConfigEmOrbita nome={eu.nome} cargo={assinatura(eu)} sair={() => void sair()} grande={!orbita}
      opcoes={GRUPOS.flatMap(([, ids]) => ids).flatMap((p) => itens.filter(([id]) => id === p)).map(([id, , t, estado]) => ({ id, nome: NOME_CURTO[id] ?? t, estado: ESTADO_CURTO[id] ?? estado, icone: <IconeCfg p={id} />, ajuda: AJUDA['cfg-' + id], aberta: !orbita && aberto === id, abrir: () => setParte(id) }))} />
  </>
  if (!aberto) return roda

  let corpo: ReactNode = null
  if (aberto === 'tela' && orbita) corpo = (
    <>
      <p className="dica">É o desenho do app neste celular. Os botões e as funções são os mesmos nos dois. <Ajuda chave="cfg-tela" /></p>
      <div className="modelos-lateral" role="radiogroup" aria-label="Estilo do app no celular">{ESTILOS_FONE.map((e) => (
        <button key={e.id} type="button" role="radio" aria-checked={estiloFone === e.id} className={'modelo' + (estiloFone === e.id ? ' on' : '')} onClick={() => escolherEstiloFone(eu.id, e.id)}><b>{e.nome}</b><small>{e.dica}</small></button>))}</div>
    </>
  )
  else if (aberto === 'tela') corpo = (
    <>
      <p className="dica">Vale para o aplicativo inteiro e fica até você trocar, também quando entrar em outro computador. Todas as funções continuam em todos. A Central tem o layout dela, no botão Layout de lá.</p>
      <EscolherEstilo />
      {daPagina1.length > 1 && <>
      <h3 className="cfg-sub">Página principal{largo ? ', no mesmo estilo' : ''}</h3>
      <div className="modelos ap-lista" role="radiogroup" aria-label="Layout da página principal">
        {daPagina1.map((l) => (
          <button key={l.id} type="button" role="radio" aria-checked={layoutIni === l.id} className={'modelo ap-op' + (layoutIni === l.id ? ' on' : '')} onClick={() => escolherLayoutInicio(l.id)}>
            <span className="ap-op-t"><b>{l.nome}{!largo && l.id === LAYOUT_PADRAO ? ' (padrão)' : ''}</b><small>{l.dica}</small></span>
          </button>
        ))}
      </div>
      </>}
    </>
  )
  else if (aberto === 'cores') corpo = (
    <>
      <p className="dica">As cores valem no computador e no celular, em todas as telas. {!orbita && 'O modelo não muda. '}Você pode trocar quando quiser. <Ajuda chave="cfg-cores" /></p>
      {corEscolhida && (
        <div className={'cfg-padrao' + (vendoPadrao ? ' vendo' : '')} role="status">
          <span className="amostra" aria-hidden="true">{modelo.cores.map((c) => <i key={c} style={{ background: c }} />)}</span>
          <p>{vendoPadrao
            ? <>Você está vendo a <b>cor padrão{orbita ? ' do Nosso Time' : ` do modelo ${modelo.nome}`}</b>. Sua escolha, {corEscolhida.titulo}, continua guardada.</>
            : <>Você está usando a cor <b>{corEscolhida.titulo}</b>. {orbita ? 'A cor padrão continua guardada.' : `O modelo ${modelo.nome} tem a cor padrão dele.`}</>}</p>
          <div className="linha-botoes">
            {vendoPadrao ? <>
              <button type="button" className="primario" onClick={() => usarTema('marinho')}>Ficar com a cor padrão</button>
              <button type="button" className="quieto" onClick={() => verPadrao(false)}>Voltar para {corEscolhida.titulo}</button>
            </> : <>
              <button type="button" className="quieto" onClick={() => verPadrao(true)}>Ver a cor padrão</button>
              <button type="button" className="primario" onClick={() => usarTema('marinho')}>Voltar à cor padrão</button>
            </>}
          </div>
        </div>
      )}
      <div className="gb-grade cfg-cores">{TEMAS.map((t) => {
        const padrao = t.id === 'marinho'
        const on = temaId === t.id
        // a 1ª opção é a cor padrão do modelo escolhido (sem cor por cima), com a amostra do próprio modelo
        const i = padrao
          ? <i style={{ background: modelo.cores[0], color: modelo.cores[2] }}><u style={{ background: modelo.cores[1] }} /><u style={{ background: modelo.cores[2], width: '55%' }} /></i>
          : <i style={t.fundo ? { background: t.fundo, color: t.texto } : { background: t.id === 'auto' ? 'linear-gradient(90deg,#f3f6fa 50%,#05070d 50%)' : 'conic-gradient(#c0392b,#f1c40f,#27ae60,#2980b9,#c0392b)' }}><u style={{ background: t.acento || '#888' }} /><u style={{ background: t.ouro || '#ccc', width: '55%' }} /></i>
        return (
          <button key={t.id} type="button" className={'gb-cor' + (on ? ' on' : '')} aria-pressed={on} onClick={() => usarTema(t.id)}>
            {i}<b>{padrao ? orbita ? 'Cor padrão do Nosso Time' : `Cor padrão do modelo ${modelo.nome}` : t.titulo}</b></button>
        )
      })}</div>
    </>
  )
  else if (aberto === 'avisos') corpo = (
    <>
      <p className="dica">Como os avisos aparecem quando você abre o app: <Ajuda chave="cfg-avisos" /></p>
      <div className="modelos-lateral">
        {MODELOS_AVISO.map((m) => (
          <button key={m.id} className={'modelo' + (avisoM === m.id ? ' on' : '')} aria-pressed={avisoM === m.id} onClick={() => { setAvisoM(m.id); guardarModeloAviso(m.id) }}>
            <b>{m.nome}</b><small>{m.desc}</small>
          </button>
        ))}
      </div>
    </>
  )
  else if (aberto === 'alertas') corpo = (
    <>
      <Mensagens />
      <p className="dica">{ativos() ? 'Alertas ativados neste aparelho.' : bloqueados() ? 'Alertas bloqueados. Libere as notificações deste site nos ajustes do aparelho.' : suportado() ? 'Os alertas ainda não foram ativados.' : precisaGuiaIphone() ? 'No iPhone, os alertas precisam do app instalado na Tela de Início. Toque em Ativar Alertas para ver como.' : 'Este navegador não mostra alertas.'}</p>
      <div className="linha-botoes">
        {!ativos() && <button className="primario" disabled={ocupado} onClick={() => { if (precisaGuiaIphone()) { setGuiaIos(true); return } void executar(async () => { await ativarAlertas(); forca((x) => x + 1) }) }}>Ativar alertas <Ajuda chave="cfg-alertas" /></button>}
        {ativos() && <button disabled={ocupado} onClick={() => void executar(async () => { await alertar('Teste do Nosso Time', 'Se você está vendo isto, os alertas funcionam.'); setAviso('Teste enviado.') })}>Testar alerta <Ajuda chave="g7-cfg-teste" /></button>}
      </div>
      {guiaIos && <GuiaIphone nome={'Nosso Time ' + (marcaGuardada() || '')} fechar={() => setGuiaIos(false)} />}
      <label className="troca"><input type="checkbox" checked={vib} onChange={(e) => { prefs.vibrar = e.target.checked; setVib(e.target.checked) }} /> Vibrar</label>
      <label className="troca"><input type="checkbox" checked={som} onChange={(e) => { prefs.som = e.target.checked; setSom(e.target.checked) }} /> Som</label>
    </>
  )
  else if (aberto === 'instalar') corpo = podeInstalar() ? <button className="primario largo" onClick={() => void instalar()}>Instalar <Ajuda chave="cfg-instalar" /></button> : <p className="dica">{passosInstalacao()}</p>
  else if (aberto === 'duas') corpo = <BlocoDuasEtapas />
  else if (aberto === 'senha') corpo = <BlocoSenha />
  else if (aberto === 'nome') corpo = <MeuPerfil eu={eu} />
  else if (aberto === 'ferias') corpo = <BlocoFerias eu={eu} />

  const parteAberta = (
    <>
      {!doLado && <button className="cfg-voltar" onClick={() => setParte(null)}>‹ Configurações</button>}
      <Titulo titulo={titulo(aberto)} />
      <section className="bloco cfg-parte">{corpo}</section>
    </>
  )
  if (!doLado) return parteAberta
  return <div className="cfg-duas" data-roda=""><div>{roda}</div><div className="cfg-lado">{parteAberta}</div></div>
}

/** Ícone de sair (linha), no botão do topo das aparências Aurora e Marca. */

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
      {/* dono 14/12: cada pessoa coloca a própria foto (recortada e reduzida no aparelho); vale nos 4 apps */}
      <TrocarFoto uid={eu.id} nome={nome} aoMudar={setAviso} />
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
      })}>Salvar <Ajuda chave="g7-cfg-salvar-perfil" /></button>
    </>
  )
}
