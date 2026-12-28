import { VideoPorta } from './telas/VideoPorta'
import { TimeEmCampoTela } from './telas/TimeEmCampo'
import { CinemaVistoria } from './telas/CinemaVistoria'
import { JanelaSenha } from './telas/PedirSenha'
import { AvisoVisualizei } from './AvisoVisualizei'
import { useLigarMeuPainel } from './lib/meuPainel'
import { useEstilo, useEstiloDaConta } from './lib/estilo'
import { estiloFoneDaConta } from './lib/estiloFone'
import { RostoTimi } from './telas/fone/Timi'
import { Assessor, avisosDoTimi, BotaoTimi } from './telas/Assessor'
import { Abertura, Cenario } from './telas/inicio/Abertura'
import { EscolherEstilo } from './telas/inicio/Inicio'
import { TopoCheio } from './telas/inicio/TopoCheio'
import { useEffect, useMemo, useRef, useState } from 'react'
import { comGuardado } from './lib/arquivo'
import { pedirGuardado, useGuardado } from './lib/usarArquivo'
import { onAuthStateChanged, type User } from 'firebase/auth'
import { get, onValue, ref } from 'firebase/database'
import { auth, db, INST, lerVisita, no, noInst, ORG, sairDaVisita, usarOrgao } from './lib/firebase'
import { FaixaVisita } from './telas/Visita'
import { escolherOrgao, linkTimeOperacao, meusOrgaos, orgaoDaReuniao, type OrgaoNT } from './lib/acesso'
import { type Conversa, escutarAvisos, escutarConversas, escutarSecretarias, garantirGabinete, escutarSouGabinete, escutarItens, escutarMembros, escutarOnline, escutarReunioes, limparAvisosAntigos, marcarPresenca, type Aviso } from './lib/dados'
import { alertar, ativos, suportado, ativarAlertas, vibrar, primeiraVezNoAparelho } from './lib/alertas'
import { assinatura, cartao, cargoChefe, soAcompanha, definirEsfera, esferaGuardada, nomeGoverno, nomeTipo, ehChefe, ehGabinetePrefeito, definirGovernanca, definirCriaMeta, podeCriarMeta, perfilGovernanca, podeLembrete, tituloChefe, type Item, type Membro, type Reuniao } from './lib/modelo'
import { RelatorioSemanal, relatorioItens } from './telas/Relatorio'
import { RankingMes } from './telas/RankingMes'
import { LoginTV } from './telas/LoginTV'
import { abrirLixeiraPainel, useQtdLixeira } from './lib/lixeiraPainel'
import { Antessala } from './telas/Antessala'
import { LembretePerfil } from './telas/LembretePerfil'
import { HistoricoTrimestre } from './telas/HistoricoTrimestre'
import { Complementos } from './telas/Complementos'
import { Entrada } from './telas/Entrada'
import { Painel, pendentesDeResposta, type PaginasDados } from './telas/Painel'
import { ROTAS_DA_TELA_GRANDE, SoNaTelaGrande } from './telas/SoNaTelaGrande'
import { PAGINA_CENTRAL } from './telas/MesaEditavel'
import { ProtecaoBloco } from './ProtecaoBloco'
import { Ajuda } from './telas/Ajuda'
import { registrarMeuEmail } from './lib/perfil'
import { Caixa } from './telas/Caixa'
import { Anotacoes } from './telas/Anotacoes'
import { SinoNotificacoes, useNotificacoes } from './telas/Notificacoes'
import { JanelaCiencia } from './telas/Ciencia'
import { JanelaCobranca } from './telas/Cobranca'
import { JanelaPergunta } from './telas/PerguntaProjeto'
import { marcarNotifLida, novidadesPorCartao } from './lib/notificacoes'
import { NovoItem } from './telas/NovoItem'
import { FaixaVoltaAnalise } from './telas/AnaliseIA'
import { ApresentacoesSalvas } from './telas/Apresentacao'
import { definirEquipe } from './lib/equipeAtual'
import { CriarTela } from './telas/CriarTela'
import { ArquivoTelas } from './telas/ArquivoTelas'
import { BloqueioTela } from './telas/BloqueioTela'
import { dispositivoAgora } from './lib/bloqueio'
import { Arrastavel } from './telas/Arrastavel'
import { ItemFora } from './telas/ItemFora'
import { TelaChefe } from './telas/TelaChefe'
import { ItemTela } from './telas/ItemTela'
import { FILTRO_REUNIOES, Reunioes, ReuniaoTela } from './telas/Reunioes'
import { Chat } from './telas/Chat'
import { Adm } from './telas/Adm'
import { Ajustes } from './telas/Ajustes'
import { Suporte } from './telas/Suporte'
import { Marca } from './telas/fone/Completa'
import { EnsinoDoTimi } from './telas/fone/Ensino'
import { PrimeiroUso } from './telas/PrimeiroUso'
import { reverPrimeiroUso } from './lib/primeiroUso'
import { ProtecaoTela, pedirMostrarAoSuporte } from './telas/ProtecaoTela'
import { Prefeitura, Secretaria } from './telas/Prefeitura'
import { Icone, unidadesDe } from './icones'
import { emModoCheio, entrarCheia, sairCheia, useTelaCheia } from './lib/telaCheia'
import { vaiSair, vaiVoltar } from './lib/paginaDado'
import { useDispositivo } from './lib/bloqueio'
import { telaDeCelular, useLayoutInicio, useLayoutPaginas } from './lib/layoutInicio'
import { Sala } from './telas/Sala'
import logoPadrao from './assets/nosso-time.svg'
import iconeNT from './assets/icone-nt.svg'
import { aplicarMarcaDoCliente, nomeDaMarca } from './lib/marcaApp'
import { registrarPush, pushNesteAparelho } from './lib/push'
import { useAceiteDoTermo } from './termo/ligar'
import { lerLateral } from './lib/lateral'
import { GuiaIphone, precisaGuiaIphone } from './telas/GuiaIphone'
import { AvisoVersao, BotaoAtualizar } from './telas/Atualizar'
import { abrirComPasse } from './lib/passe'
import { definirPasta } from './lib/donoDoAssunto'
import { marcaVisitaAdm, useEspelho } from './lib/espelho'
import { sair } from './lib/acesso'
import { AvisosNaTela, AvisosTela } from './telas/AvisosFixados'
import { escutarFixados, lerModeloAviso, podeEnviarAviso, type Fixado } from './lib/fixados'
import { escutarMinhaAntessala, escutarOrgGabinete, escutarOrgGovernanca } from './lib/dados'
import { MinhasCobrancas } from './telas/MinhasCobrancas'
import { paginasRecebidas, useRecebidos } from './telas/DadosRecebidos'
import { DadosTela, areaDaPasta, areaDoOrgao, fontesDados } from './telas/DadosTela'
import { PenteFino } from './telas/PenteFino'
import { BotaoVideo } from './telas/BotaoVideo'
import { SalasNaTelaGrande, SalasNoFone } from './telas/Salas'
import { SalaDeVideo } from './telas/SalaVideo'
import { podeEntrarNaSala, reuniaoDoLinkCurto, salaAberta } from './lib/salaVideo'
import { SEM_SECS, useOuvirSalas } from './lib/salasAoVivo'
import { LigarMuse } from './telas/LigarMuse'
import { rolarTela } from './lib/rolarTela'

const useHash = () => {
  const [h, setH] = useState(location.hash || '#painel')
  useEffect(() => { const f = () => { setH(location.hash || '#painel'); rolarTela({ top: 0 }) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  return h
}
const ir = (h: string) => { location.hash = h }

/* Perfil guardado no aparelho para abrir sem a espera do logo (só nome/cargo; os dados seguem protegidos pelas regras). */
const chavePerfil = (uid: string) => `nt_eu:${uid}:${INST}:${ORG}`
function perfilGuardado(uid: string): Membro | undefined {
  try { const m = JSON.parse(localStorage.getItem(chavePerfil(uid)) || 'null') as Membro | null; return m && m.ativo && m.id === uid ? m : undefined } catch { return undefined }
}
function guardarPerfil(uid: string, m: Membro | null) {
  try { if (m) localStorage.setItem(chavePerfil(uid), JSON.stringify(m)); else localStorage.removeItem(chavePerfil(uid)) } catch { /* sem armazenamento */ }
}
function esquecerPerfis() {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('nt_eu:')) localStorage.removeItem(k) } catch { /* */ }
}

import { useTemaBanco } from './telas/banco/Banco'
import { FotoOu } from './lib/fotoPerfil'
export default function App() {
  useTemaBanco()
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [eu, setEu] = useState<Membro | null | undefined>(undefined)
  const [versao, setVersao] = useState(0)
  useEffect(() => onAuthStateChanged(auth, (u) => { setUser(u); if (!u) { setEu(null); esquecerPerfis() } }), [])
  // Governo do Estado (modelo 2 no Time ADM): igual ao Modo Prefeitura, mas com "Governador"
  // dono 28/12: a esfera segue o órgão em uso. Antes lia só o órgão da hora do login e não seguia a troca para o órgão da pessoa,
  // e no Governo de Alagoas a saudação saía "Prefeito(a)". O app só abre quando a esfera deste órgão é conhecida.
  const orgDaEsfera = INST + '/' + ORG
  const [esferaDe, setEsferaDe] = useState(''), [, setVezEsfera] = useState(0)
  useEffect(() => {
    if (!user) return
    const o = ORG, chave = orgDaEsfera, g = esferaGuardada(o)
    if (g !== null) { definirEsfera(g, o); setEsferaDe(chave) }
    const sem = setTimeout(() => setEsferaDe(chave), 6000)
    const fim = onValue(ref(db, `orgaos/${o}/config/modelo`), (s) => { clearTimeout(sem); definirEsfera(s.val() === 2, o); setEsferaDe(chave); setVezEsfera((n) => n + 1) }, () => { clearTimeout(sem); setEsferaDe(chave) })
    return () => { clearTimeout(sem); fim() }
  }, [user, orgDaEsfera])
  const [orgaos, setOrgaos] = useState<OrgaoNT[]>([])
  useEffect(() => {
    if (!user) return
    // dono 14/12 ("delay na entrada"): abre direto com o perfil guardado neste aparelho (mesmo cliente e órgão)
    // enquanto confere no banco; o banco continua mandando (perfil novo, desativado ou trocado de órgão)
    setEu(lerVisita() ? undefined : perfilGuardado(user.uid))
    let fim = () => {}
    let vivo = true
    void meusOrgaos(user.uid).then(async (l) => {
      // dono 27/12: a entrada pelo Time ADM fica na secretaria clicada. Antes, se a conta do dono tinha cadastro em outro órgão
      // (o Gabinete, por exemplo), o app trocava para ele sozinho e mostrava os dados de lá, com os assuntos de todos.
      const pelaAdm = marcaVisitaAdm(await user.getIdTokenResult().then((t) => t.claims as Record<string, unknown>).catch(() => undefined), INST, ORG)
      if (!vivo) return
      // link curto da reunião (dono 27/12): leva para a secretaria da pessoa onde a reunião está
      await orgaoDaReuniao(l, reuniaoDoLinkCurto(location.search, location.hash))
      if (!vivo) return
      const vis = lerVisita()
      const emVisita = Boolean(vis && vis.inst === INST && vis.org === ORG && !l.some((o) => o.inst === INST && o.org === ORG))
      if (!emVisita && !pelaAdm) escolherOrgao(l)
      setOrgaos(l)
      // B2-16: chefe do topo visitando uma secretaria entra com o perfil do Gabinete (Prefeito/Governador, Vice, Gabinete deles)
      const comoTopo = async (): Promise<Membro | null> => {
        if (!emVisita || !vis) return null
        const s = await get(ref(db, `instituicoes/${INST}/orgaos/${vis.volta}/membros/${user.uid}`)).catch(() => null)
        const m = s?.val() as Membro | null
        if (m?.ativo && ehGabinetePrefeito(m.tipo)) return { ...m, id: user.uid, visita: vis.volta }
        // super secretaria (dono, 08/12): Secretário e Gabinete dela visitam as outras secretarias como o Governador
        const gov = (await get(ref(db, `instituicoes/${INST}/config/governanca_org`)).catch(() => null))?.val() as string | null
        return m?.ativo && gov === vis.volta && perfilGovernanca(m.tipo) ? { ...m, id: user.uid, visita: vis.volta } : null
      }
      // Pacotão (dono 21/12): só o clique no Time ADM (entrada marcada, aba própria) abre o cliente como ADM, vendo tudo como o chefe.
      // A conta do dono logada direto aqui é um usuário como qualquer outro: entra só onde tem cadastro, sem superioridade.
      const comoDono = async (): Promise<Membro | null> => {
        const claims = await user.getIdTokenResult().then((t) => t.claims as Record<string, unknown>).catch(() => undefined)
        return marcaVisitaAdm(claims, INST, ORG) ? { id: user.uid, nome: 'Time ADM', tipo: 'secretario', setor_id: 'gabinete', setor_nome: 'Gabinete', ativo: true, adm: true, visitante: true, dono: true } : null
      }
      const semPerfil = () => void comoTopo().then(async (m) => {
        if (m) return setEu(m)
        if (emVisita) { sairDaVisita(); setVersao((v) => v + 1); return }
        setEu(await comoDono())
      })
      fim = onValue(no('membros', user.uid), (s) => {
        if (!s.exists()) { guardarPerfil(user.uid, null); return semPerfil() }
        const m = { ...(s.val() as Membro), id: user.uid }
        guardarPerfil(user.uid, m); setEu(m)
      }, semPerfil)
    })
    return () => { vivo = false; fim() }
  }, [user, versao])

  // dono 25/12: o app só aparece quando o layout desta pessoa já está no lugar; nunca a tela de antes primeiro
  useLigarMeuPainel(user?.uid, eu?.tipo, INST)
  const layoutPronto = useEstiloDaConta(user?.uid), uidFone = user?.uid
  useEffect(() => { if (uidFone) void estiloFoneDaConta(uidFone) }, [uidFone])

  // dono 27/12: só entra depois de aceitar a versão atual do termo de uso (src/termo)
  const aceitouTermo = useAceiteDoTermo(user && eu?.ativo ? user.uid : undefined)
  const rotaMuse = useHash() === '#muse'
  if (location.hash === '#tv') return <LoginTV orgaoNome={ORG} />
  if (user === undefined || (user && eu === undefined)) return <div className="carregando"><img src={logoPadrao} alt="Nosso Time" /></div>
  if (!user || !eu || !eu.ativo) return <main className="publico"><AvisoVersao /><Entrada sessao={Boolean(user)} temPerfil={Boolean(eu)} ativo={Boolean(eu?.ativo)} aoMudar={() => setVersao((v) => v + 1)} /></main>
  // dono 26/12: autorizar ou desligar o Muse da Meta (página própria, depois do login)
  if (rotaMuse) return <LigarMuse sair={() => ir('#painel')} />
  if (!layoutPronto) return <div className="carregando"><img src={logoPadrao} alt="Nosso Time" /></div>
  if (!aceitouTermo) return <div className="carregando"><img src={logoPadrao} alt="Nosso Time" /></div>
  if (esferaDe !== INST + '/' + ORG) return <div className="carregando"><img src={logoPadrao} alt="Nosso Time" /></div>
  return <Logado key={INST + '/' + ORG} eu={eu} orgaos={orgaos} trocar={(o) => { usarOrgao(o.inst, o.org); setVersao((v) => v + 1) }} />
}

function Logado({ eu, orgaos, trocar }: { eu: Membro; orgaos: OrgaoNT[]; trocar: (o: OrgaoNT) => void }) {
  const hash = useHash()
  const [itensCru, setItens] = useState<Item[]>([])
  // sugestão 10 (14/12): cartão fechado há mais de 90 dias vem leve; o histórico guardado entra quando foi buscado
  const guardado = useGuardado()
  const itens = useMemo(() => comGuardado(itensCru, guardado), [itensCru, guardado])
  const [membros, setMembros] = useState<Membro[]>([])
  const [reunioes, setReunioes] = useState<Reuniao[]>([])
  const [online, setOnline] = useState<Set<string>>(new Set())
  const [logo, setLogo] = useState('')
  const [nomeOrg, setNomeOrg] = useState('') // vem do cliente (config/nome); nada fixo
  const [toast, setToast] = useState<Aviso | null>(null)
  const [alertasOk, setAlertasOk] = useState(ativos())
  const [guiaIos, setGuiaIos] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [suporteAberto, setSuporteAberto] = useState(false)
  const [bloqueioAberto, setBloqueioAberto] = useState(false)
  const [chatsSemLer, setChatsSemLer] = useState<Conversa[]>([]), chatsNovos = chatsSemLer.length
  const estilo = useEstilo()
  useEffect(() => { void registrarMeuEmail(eu.id, auth.currentUser?.email) }, [eu.id])
  useEffect(() => escutarConversas(eu.id, (c) => setChatsSemLer(c.filter((x) => !x.lida))), [eu.id])
  // Prefeito e Vice veem tudo do Gabinete do Prefeito; o Secretário, tudo da secretaria dele
  const veTudo = ehChefe(eu.tipo) || Boolean(eu.dono) || Boolean(eu.visita)
  // Super secretaria (dono, 08/12): o Secretário e o Gabinete da secretaria marcada no Time ADM como governança têm os
  // mesmos poderes do Governador/Prefeito (todas as secretarias, todos os dados públicos, comandos e avisos para todas)
  const [govOrg, setGovOrg] = useState('')
  useEffect(() => escutarOrgGovernanca(setGovOrg), [])
  const [gabOrg, setGabOrg] = useState('')
  useEffect(() => escutarOrgGabinete(setGabOrg), [])
  const governanca = Boolean(govOrg) && perfilGovernanca(eu.tipo) && !eu.dono && (eu.visita ? eu.visita === govOrg : ORG === govOrg)
  definirGovernanca(governanca)
  definirCriaMeta(podeCriarMeta(eu))
  definirPasta(nomeOrg)
  const doGabinete = ehGabinetePrefeito(eu.tipo) || governanca
  const adm = Boolean(eu.adm || eu.dono)
  // Dados públicos (regra do dono, SEMPRE): Prefeito/Governador, Vice, Gabinete deles, super secretaria e o dono veem o lugar
  // inteiro (município ou estado); o Secretário vê só a área da secretaria dele. Igual ao escopoDe de functions/ia.js e à
  // regra de analises_ia/todas (gabinete da instituição ou dono).
  // pacotão item 4 (dono 21/12): secretaria comum vê só a própria pasta, mesmo quando o nome não bate com uma área
  // Dono 22/12: o Time ADM entrando numa secretaria vê o que a secretaria vê (só a pasta); o lugar inteiro, só no
  // Gabinete do Governador/Prefeito ou na super secretaria. Antes a conta do dono contava como topo em qualquer secretaria.
  const admNoTopo = Boolean(eu.dono) && (ORG === gabOrg || ORG === govOrg)
  // dono 27/12: dentro de uma secretaria, os dados são os dela também para o chefe que a visita e para quem tem perfil de topo
  // cadastrado nela. O lugar inteiro fica no Gabinete e na super secretaria.
  const naSecretaria = Boolean(gabOrg) && ORG !== gabOrg && ORG !== govOrg && (Boolean(eu.visita) || areaDoOrgao(nomeOrg) != null)
  const areaDados = (doGabinete && !naSecretaria) || admNoTopo ? null : areaDaPasta(nomeOrg, ORG)
  // Sugestão 22: metas nos Dados. Gabinete do Prefeito, super secretaria e o dono põem as de todas as pastas; o Secretário,
  // só as da área dele (igual à regra de instituicoes_extensoes/{inst}/metas); os outros só olham.
  // dono 27/12: só os chefes e a super secretaria põem meta (o Gabinete do Prefeito deixou de pôr)
  const podeMetas = (doGabinete && podeCriarMeta(eu)) || admNoTopo ? 'todas' as const : eu.tipo === 'secretario' && areaDados ? 'pasta' as const : null
  // (o núcleo da secretaria, o gabinete e o Time ADM, o mesmo da regra planos/ do banco)
  // Modo Prefeitura: o Gabinete da prefeitura (marcado pelo dono) vê todas as secretarias
  const [marcadoGab, setGabinete] = useState(false)
  // Prefeito, Vice e Gabinete do Prefeito veem todas as secretarias (perfis fixos, regra do dono 30/11)
  // Regra do dono (30/11, 2º aviso): perfis de secretaria (Secretário, Gabinete do Secretário, Servidor) NUNCA veem outras secretarias,
  // mesmo marcados antes como Gabinete ou sendo o dono logado com perfil de Secretário. Só Prefeito/Governador, Vice, Gabinete deles
  // e o dono entrando como visitante (sem perfil no órgão) veem todas.
  // B2-16: visitando uma secretaria, o chefe vê a tela dela como o Secretário (sem o Modo Prefeitura)
  // Dono 22/12: o Time ADM numa secretaria vê só aquela secretaria; todas as secretarias, só no gabinete ou na super secretaria
  const verTodas = !eu.visita && (doGabinete || Boolean(eu.prefeito) || admNoTopo)
  const gabinete = doGabinete || (marcadoGab && verTodas)
  useEffect(() => { void garantirGabinete(eu, governanca) }, [eu.id, eu.tipo, governanca])
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const nSecs = secs.length
  useEffect(() => escutarSouGabinete(eu.id, setGabinete), [eu.id])
  useEffect(() => escutarSecretarias(setSecs), [])
  // Só Prefeito/Governador, Vice e o Gabinete deles (e o dono) veem todas as secretarias. Secretário vê só a dele (pedido do dono 30/11).
  const modoPrefeitura = nSecs > 0 && verTodas
  const minhaSec = !modoPrefeitura && veTudo
  const un = unidadesDe(nomeOrg)

  // Avisos fixados (pedido do dono 30/11): ficam na tela ao abrir o app até a pessoa fechar
  const [fixados, setFixados] = useState<Fixado[]>([])
  useEffect(() => escutarFixados(setFixados), [])
  const [modeloAviso, setModeloAviso] = useState(lerModeloAviso)
  useEffect(() => { const f = () => setModeloAviso(lerModeloAviso()); addEventListener('nt-aviso', f); return () => removeEventListener('nt-aviso', f) }, [])
  // B2-18: quem cuida da antessala do chefe (convite ou Time ADM); o Gabinete do chefe e o dono também abrem a tela
  const [minhaAntessala, setMinhaAntessala] = useState(false)
  useEffect(() => escutarMinhaAntessala(eu.id, setMinhaAntessala), [eu.id])
  const veAntessala = Boolean(gabOrg) && (minhaAntessala || Boolean(eu.antessala) || ehGabinetePrefeito(eu.tipo) || Boolean(eu.dono))
  const [modeloCliente, setModeloCliente] = useState<number | null>(null)
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/config/modelo`), (s) => setModeloCliente(typeof s.val() === 'number' ? (s.val() as number) : null), () => undefined), [])
  const enviaAvisos = podeEnviarAviso(eu, ORG, gabOrg, modeloCliente) || (governanca && !eu.visita)
  const doGabineteNoOrgao = (doGabinete && ORG === gabOrg) || (governanca && !eu.visita) || admNoTopo
  const cargoAviso = eu.dono ? 'Equipe Nosso Time' : ehGabinetePrefeito(eu.tipo) ? nomeTipo(eu.tipo) : `Secretário(a) · ${nomeOrg}`

  useEffect(() => escutarItens(eu.id, veTudo, setItens), [eu.id, veTudo])
  useEffect(() => escutarMembros(setMembros), [])
  const [reunioesChegaram, setReunioesChegaram] = useState(false)
  useEffect(() => escutarReunioes((l) => { setReunioes(l); setReunioesChegaram(true) }), [])
  useEffect(() => escutarOnline(setOnline), [])
  // entrada do dono como outra pessoa (13/12): sem janelas que pedem o visto ou a ciência dela
  const espelho = Boolean(useEspelho().espelho)
  useEffect(() => marcarPresenca(eu.id, eu.nome), [eu.id, eu.nome])
  useEffect(() => onValue(noInst('config', 'logo_url'), (s) => setLogo((s.val() as string) || ''), () => undefined), [])
  useEffect(() => onValue(no('config', 'nome'), (s) => { if (s.val()) setNomeOrg(s.val() as string) }, () => undefined), [])
  // ícone do app = brasão da prefeitura (só aqui, depois do login)
  const [marcaNome, setMarcaNome] = useState('')
  const [outraPlataforma, setOutraPlataforma] = useState('')
  useEffect(() => { void linkTimeOperacao(eu.id).then(setOutraPlataforma) }, [eu.id])
  useEffect(() => onValue(noInst('config', 'marca_nome'), (s) => setMarcaNome((s.val() as string) || ''), () => undefined), [])
  // dono 27/12: o nome do cliente ("Alagoas", "Maceió") vem do cliente, nunca do local da pessoa ("Gabinete do Governador" virava "Governador")
  const [marcaDoOrgao, setMarcaDoOrgao] = useState(''), [nomeInst, setNomeInst] = useState('')
  useEffect(() => onValue(ref(db, `orgaos/${ORG}/config/marca_nome`), (s) => setMarcaDoOrgao((s.val() as string) || ''), () => undefined), [])
  useEffect(() => onValue(noInst('config', 'nome'), (s) => setNomeInst((s.val() as string) || ''), () => undefined), [])
  const marca = marcaNome || marcaDoOrgao || nomeDaMarca(nomeInst)
  useEffect(() => { aplicarMarcaDoCliente(marca, '', logo) }, [logo, marca])
  useEffect(() => { void limparAvisosAntigos(eu.id) }, [eu.id])
  useEffect(() => { if (alertasOk) void registrarPush(eu.id) }, [eu.id, alertasOk])
  useEffect(() => escutarAvisos(eu.id, (a) => {
    setToast(a)
    // dono 27/12: um alerta só por aviso. Se o servidor já manda para este aparelho, o app não repete; em várias abas, só a primeira avisa.
    if (!pushNesteAparelho(eu.id) && primeiraVezNoAparelho(a.id)) void alertar(a.titulo, a.texto, a.urgente, a.item ? './#item/' + a.item : a.reuniao ? './#reuniao/' + a.reuniao : './', 'aviso-' + a.id)
    setTimeout(() => setToast((t) => (t?.id === a.id ? null : t)), 6000)
  }), [eu.id])

  // cartão vermelho: vibra de tempos em tempos até o Ciente (no máximo 6 vezes; nunca em loop contínuo)
  const vermelhos = pendentesDeResposta(eu, reunioes).filter((r) => cartao(r) === 'vermelho').length
  useEffect(() => {
    if (!vermelhos) return
    let n = 0
    vibrar(true)
    const t = setInterval(() => { if (++n >= 6) clearInterval(t); else vibrar(true) }, 15000)
    return () => clearInterval(t)
  }, [vermelhos])

  // menu na barra lateral no computador: 3 modelos aprovados (A padrão), escolha em Configurações
  // tela cheia em todas as telas (dono 08/12): Demandas, cartão, reuniões, chat, relatórios etc.
  const telaCheia = useTelaCheia('tela-cheia-geral')
  const [lateral, setLateral] = useState(lerLateral)
  useEffect(() => { const f = () => setLateral(lerLateral()); addEventListener('nt-lateral', f); return () => removeEventListener('nt-lateral', f) }, [])
  const [largo, setLargo] = useState(() => matchMedia('(min-width:900px)').matches)
  useEffect(() => { const m = matchMedia('(min-width:900px)'); const f = () => setLargo(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  const membrosAtivos = useMemo(() => membros.filter((m) => m.ativo), [membros])
  // dono 21/12: o briefing da apresentação manda os comandos e marca a reunião; ele lê a equipe daqui
  useEffect(() => definirEquipe(eu, membrosAtivos), [eu, membrosAtivos])
  // botão do meio pisca com o número de itens novos para mim (ainda não iniciados)
  const [rotaPedida, arg] = hash.slice(1).split('/')
  const noCelularAgora = useDispositivo() === 'celular'
  // dono 28/12: "em versão de celular não se vê dado público e nem se cria meta! Isso é tarefa de tela grande". O Timi responde na conversa
  const soNaGrande = noCelularAgora && ROTAS_DA_TELA_GRANDE.includes(rotaPedida), rota = soNaGrande ? 'so-na-grande' : rotaPedida
  const abertoAgora = rota === 'item' ? itensCru.find((i) => i.id === arg) : undefined
  useEffect(() => { if (abertoAgora?.arquivado) pedirGuardado([abertoAgora]) }, [abertoAgora])
  // B2-03: notificações (sino) e cartões com novidade; abrir o cartão marca as notificações dele como lidas
  const notificacoes = useNotificacoes(eu.id, itens)
  avisosDoTimi(notificacoes)
  const cartoesNovos = novidadesPorCartao(notificacoes).size, avisosNovos = notificacoes.filter((n) => !n.lido).length
  useEffect(() => {
    if (rota !== 'item' || !arg) return
    for (const n of notificacoes) if (!n.lido && n.item === arg) void marcarNotifLida(eu.id, n)
  }, [rota, arg, notificacoes, eu.id])
  const novosParaMim = useMemo(() => itens.filter((i) => i.status === 'aberto' && !i.iniciado_em && i.criador !== eu.id && i.participantes?.[eu.id] && !soAcompanha(i, eu.id) && i.participantes[eu.id].aceito !== false).length, [itens, eu.id])
  // Dados públicos (Bloco 1): todos os chefes (Prefeito, Governador, Vice, Secretário), o Gabinete e o dono
  const veDados = ehChefe(eu.tipo) || ehGabinetePrefeito(eu.tipo) || governanca || Boolean(eu.dono)
  // o Timi responde aos chefes e gabinetes sobre dados públicos, metas e pente-fino, no celular e do lado da tela grande (dono 27/12)
  const gestaoTimi = veDados ? { area: areaDados, topo: areaDados == null, inst: INST, org: ORG } : undefined
  // dono 08/12: uma página do painel para cada dado público (4, 5, 6...), cada uma exclusiva do dado
  // dono 22/12: "quando se clicar em qualquer dado público, qualquer outra configuração do site não deve aparecer (colunas do lado,
  // barra)... sempre com botão de voltar e sair, isso tem que abrir a tela toda, vale pra todas as páginas".
  // Aqui some a barra do topo, o menu lateral e a contagem; só fica o dado, com Voltar e Sair. No celular as páginas 4+ não existem.
  // dono 27/12: dado que outro sistema manda (Time ADM > Conexões), na página escolhida ou numa página só dele, no fim da lista
  const recebidos = useRecebidos(veDados, areaDados == null)
  const fontesDaqui = veDados ? [...fontesDados(areaDados), ...paginasRecebidas(recebidos)] : []
  // dono 22/12: a Central abre direto na tela toda, como os dados e o pente-fino, só com o botão de Voltar
  const veCentral = Boolean(eu.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu.tipo)
  const centralNaTelaToda = veCentral && rota === 'painel' && arg === 'central' && !noCelularAgora
  const cobrancasNaTelaToda = veDados && rota === 'cobrancas'
  // dono 24/12 0h42: "tela cheia viu, igual a central": a página 1 (Estrada, Origem, Um por vez) também ocupa a tela toda.
  // No celular a barra de baixo continua.
  const layoutInicio = useLayoutInicio()
  // dono 27/12: as salas de vídeo acontecendo; o topo vê as de todas as secretarias
  // só depois da marca do gabinete: antes dela as regras do banco ainda não deixam ler as outras
  const salasVivas = useOuvirSalas(eu, reunioes, nomeOrg, modoPrefeitura && (marcadoGab || Boolean(eu.dono)) ? secs : SEM_SECS)
  const salasNaTelaToda = rota === 'video' && !arg && !noCelularAgora
  // a sala de vídeo aberta: ocupa a tela toda, no celular e na tela grande
  const aSala = rota === 'video' && arg ? (reunioes.some((r) => r.id === arg) ? { r: reunioes.find((r) => r.id === arg)!, org: ORG, org_nome: nomeOrg } : salasVivas.salas.find((s) => s.r.id === arg)) : undefined
  const naSala = aSala && podeEntrarNaSala(aSala.r, eu) && salaAberta(aSala.r, Date.now()) ? aSala : undefined
  const naPagina1 = (!rota || rota === 'painel') && (!arg || arg === '1')
  // dono 24/12: páginas 2 e 3 na mesma pegada (Palco, Mural, Índice). No celular não há páginas 2 e 3.
  const layoutPaginas = useLayoutPaginas()
  const naPagina23 = !noCelularAgora && (rota === 'painel2' || (rota === 'painel' && (arg === '2' || arg === '3')))
  const inicioCheio = naPagina1 && layoutInicio !== 'cartoes'
  const inicioNaTelaToda = (inicioCheio && !noCelularAgora) || (naPagina23 && layoutPaginas !== 'cartoes')
  const dadoNaTelaToda = centralNaTelaToda || (fontesDaqui.length > 0 && (rota === 'dados' || (rota === 'painel' && Number(arg) > 3 && !noCelularAgora))) || cobrancasNaTelaToda || inicioNaTelaToda
  const veioDe = useRef('#painel')
  // #dados é a lista de todos os dados; #dados/{fonte} abre só o dado. Quem escolheu na lista volta para ela
  const pelaLista = useRef(false)
  useEffect(() => { if (hash === '#dados') pelaLista.current = true; else if (rota !== 'dados') pelaLista.current = false; if (!dadoNaTelaToda || inicioNaTelaToda) veioDe.current = ['novo', 'item'].includes(rota) ? '#painel' : hash }, [dadoNaTelaToda, rota, hash])
  // dono 23/12: o Pente-fino também ("tô no painel, cliquei no pente fino, ela abre a tela toda por completo, igual ao dado público e à central")
  // dono 24/12 10h47: nos estilos novos "se resolve tudo em tela cheia"; meia tela, com as barras, é só do Cockpit
  const emCena = estilo !== 'cockpit' && !telaDeCelular()
  const cheiaDeVerdade = dadoNaTelaToda || (rota === 'pentefino' && veDados) || salasNaTelaToda || Boolean(naSala) || emCena
  // a tela toda mesmo: esconde também as barras do navegador e do computador (Esc devolve; no celular fica como está)
  useEffect(() => {
    if (!cheiaDeVerdade || noCelularAgora) return
    entrarCheia()
    // quem estava no modo tela cheia continua nele ao sair do dado ou da Central (dono 22/12)
    return () => { if (!emModoCheio()) sairCheia() }
  }, [cheiaDeVerdade, noCelularAgora])
  // o navegador só deixa a tela cheia começar num toque da pessoa: ao abrir o app, ou depois do Esc, vale o primeiro toque
  useEffect(() => {
    if (!emCena) return
    const f = (e: MouseEvent) => { if (!document.fullscreenElement && !(e.target as Element | null)?.closest?.('input, textarea, select, label, [download], [target=_blank]')) entrarCheia() }
    addEventListener('click', f); return () => removeEventListener('click', f)
  }, [emCena])
  const voltarDoDado = () => { if (rota === 'dados' && arg && pelaLista.current) return ir('#dados'); vaiVoltar(); ir(veioDe.current) }
  // Minhas cobranças (dono 23/12): Voltar leva para a tela de onde a pessoa veio (o dado, o painel ou o menu)
  const antesDasCobrancas = useRef('#painel')
  useEffect(() => { if (!['cobrancas', 'novo', 'item', 'fora'].includes(rota)) antesDasCobrancas.current = hash || '#painel' }, [rota, hash])
  const antesDasSalas = useRef('#painel')
  useEffect(() => { if (rota !== 'video') antesDasSalas.current = hash || '#painel' }, [rota, hash])
  const sairDoDado = () => { vaiSair(); ir('#painel') }
  const quemUsa = { eu, membros: membrosAtivos, secretarias: secs }
  const paginasDados: PaginasDados | undefined = veDados ? { fontes: fontesDaqui, pagina: (f, avisos) => <DadosTela recebidos={recebidos} quem={quemUsa} avisos={avisos} voltar={voltarDoDado} sair={sairDoDado} fonte={f} ir={ir} nomeOrg={nomeOrg} area={areaDados} /> } : undefined
  const barrasDaCena = { sino: <SinoNotificacoes uid={eu.id} lista={notificacoes} ir={ir} />, menu: () => setMenuAberto(true) }
  useEffect(() => { if (!menuAberto) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenuAberto(false) }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [menuAberto])
  let tela
  if (soNaGrande) tela = <SoNaTelaGrande ir={ir} />
  else if (rota === 'caixa') tela = <Caixa itens={itens} filtro={arg ?? ''} ir={ir} veTudo={veTudo} eu={eu} notificacoes={notificacoes} />
  else if (rota === 'criar-tela') tela = <CriarTela eu={eu} />
  // Minhas anotações (dono 27/12): só da pessoa; na tela grande abre com a senha, no celular direto
  else if (rota === 'anotacoes') tela = <Anotacoes eu={eu} />
  else if (rota === 'arquivo-telas') tela = <ArquivoTelas eu={eu} />
  else if (rota === 'ranking') tela = <RankingMes eu={eu} periodo={arg || new Date().toISOString().slice(0, 7)} />
  else if (rota === 'historico') tela = <HistoricoTrimestre eu={eu} periodo={arg || new Date().toISOString().slice(0, 7)} />
  else if (rota === 'novo') tela = <NovoItem avisos={notificacoes} itens={itens} reunioes={reunioes} eu={eu} membros={membrosAtivos} online={online} ir={ir} secretarias={secs} gestao={gestaoTimi} />
  else if (rota === 'item' && largo && lateral === 'B') tela = <div className="dividido"><Caixa itens={itens} filtro="abertos" ir={ir} veTudo={veTudo} notificacoes={notificacoes} /><div className="dividido-det"><ItemTela reunioes={reunioes} key={arg} item={itens.find((i) => i.id === arg)} eu={eu} membros={membros} online={online} veTudo={veTudo} adm={adm} ir={ir} /></div></div>
  // B2-13: comando que o topo mandou direto para outra secretaria (#fora/{org}/{id})
  else if (rota === 'fora' && arg) tela = <ItemFora key={hash} eu={eu} org={arg} id={hash.slice(1).split('/')[2] ?? ''} nomeOrg={secs.find((s) => s.org === arg)?.nome ?? 'Secretaria'} ir={ir} />
  else if (rota === 'tela-chefe' && arg) tela = <TelaChefe key={arg} eu={eu} chefe={arg} ir={ir} />
  else if (rota === 'item') tela = <ItemTela reunioes={reunioes} key={arg} item={itens.find((i) => i.id === arg)} eu={eu} membros={membros} online={online} veTudo={veTudo} adm={adm} ir={ir} />
  else if (rota === 'reunioes') tela = <Reunioes eu={eu} reunioes={reunioes} membros={membrosAtivos} online={online} ir={ir} itens={itens} adm={adm} gestao={gestaoTimi} />
  else if (rota === 'video' && !arg) tela = <SalasNoFone eu={eu} ir={ir} />
  else if (rota === 'video') tela = <VideoPorta key={arg} r={reunioes.find((r) => r.id === arg) ?? salasVivas.salas.find((s) => s.r.id === arg)?.r} aqui={reunioes.some((r) => r.id === arg)} eu={eu} chegou={reunioesChegaram && salasVivas.chegou} ir={ir} />
  else if (rota === 'reuniao') tela = <ReuniaoTela key={arg} r={reunioes.find((r) => r.id === arg)} eu={eu} membros={membrosAtivos} online={online} adm={adm} ir={ir} reunioes={reunioes} itens={itens} metas={gestaoTimi} />
  else if (rota === 'chat') tela = <Chat eu={eu} membros={membrosAtivos} online={online} com={arg ?? ''} ir={ir} gabinete={doGabinete} secretarias={secs} />
  else if (rota === 'adm' && adm) tela = <Adm eu={eu} />
  else if (rota === 'complementos' && adm) tela = <Complementos ir={ir} />
  // dono 21/12: apresentações especiais salvas (da Reunião com o time de técnicos)
  else if (rota === 'apresentacoes' && veDados) tela = <ApresentacoesSalvas ir={ir} />
  // dono 21/12: Pente-fino dos contratos e gastos, página exclusiva dos chefes (senha de 6 dígitos; o servidor confere o cargo)
  // pacotão item 9, peça 1 (dono 21/12): Plano da gestão, modelo Cockpit, pensado para tela grande
  // Central da gestão (dono 22/12, Sala de Situação): o Plano saiu do menu e mora na aba Plano da Central; o endereço antigo leva para lá
  else if (rota === 'plano' && (veTudo || gabinete)) { if (typeof location !== 'undefined') location.replace('#painel/central/plano'); tela = null }
  // o Pente-fino abre na tela toda, sem o menu e as barras do app (mais abaixo, antes do return do app)
  else if (rota === 'pentefino' && veDados) tela = null
  else if (rota === 'dados' && veDados) tela = <DadosTela recebidos={recebidos} quem={quemUsa} voltar={voltarDoDado} sair={sairDoDado} fonte={arg} ir={ir} nomeOrg={nomeOrg} area={areaDados} podeMetas={podeMetas} />
  else if (rota === 'cobrancas' && veDados) tela = <MinhasCobrancas quem={{ ...quemUsa, areaDoOrgao }} area={areaDados} ir={ir} voltar={() => { vaiVoltar(); ir(antesDasCobrancas.current) }} sair={sairDoDado} />
  // cartão mãe Time em Campo (dono 07/12): tela cheia dos formulários das equipes
  else if (rota === 'campo' && (veTudo || veDados)) tela = <TimeEmCampoTela key={arg ?? ''} todas={(ehGabinetePrefeito(eu.tipo) || doGabinete || Boolean(modoPrefeitura)) && areaDoOrgao(nomeOrg) == null} form={arg} ir={ir} nomes={Object.fromEntries(secs.map((x) => [x.org, x.nome]))} />
  else if (rota === 'ajustes') tela = <Ajustes key={arg ?? ''} eu={eu} abrir={arg === 'perfil' ? 'nome' : arg === 'cores' || arg === 'tela' ? arg : undefined} />
  else if (rota === 'antessala' && veAntessala) tela = <Antessala eu={eu} gabOrg={gabOrg} />
  else if (rota === 'avisos' && enviaAvisos) tela = <AvisosTela eu={eu} cargo={cargoAviso} secretarias={doGabineteNoOrgao ? secs : []} gabineteOrg={gabOrg} />
  else if (rota === 'prefeitura' && modoPrefeitura) tela = <Prefeitura orgaos={orgaos} trocar={trocar} />
  else if (rota === 'prefeitura' && minhaSec) tela = <Secretaria s={{ org: ORG, nome: nomeOrg }} itens={itens} unidades={un.nome} />
  else if (rota === 'premium' && (veTudo || gabinete)) tela = <Painel area={areaDados} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} premium veTudo={veTudo} />
  // dono 27/12: a aba Reunião da Central virou a página única de Reuniões; o endereço antigo cai nela, nas das metas
  else if (rota === 'painel' && arg === 'central' && /^#painel\/central\/reuniao/.test(location.hash)) { try { sessionStorage.setItem(FILTRO_REUNIOES, 'metas') } catch { /* abre em Todas */ } location.replace('#reunioes'); tela = null }
  // Central de monitoramento (dono 21/12): #painel/central, entre a página 3 e os dados
  else if (rota === 'painel' && arg === 'central') tela = <Painel key="pg-central" area={areaDados} pagina={PAGINA_CENTRAL} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} veTudo={veTudo} nomeOrg={nomeOrg} todas={modoPrefeitura} dados={paginasDados} />
  else if (rota === 'painel2' || (rota === 'painel' && Number(arg) > 1)) tela = <Painel area={areaDados} palco={naPagina23 ? { layout: layoutPaginas, ...barrasDaCena } : undefined} key={'pg' + (rota === 'painel2' ? 2 : Number(arg))} pagina={rota === 'painel2' ? 2 : Math.min(3 + (paginasDados?.fontes.length ?? 0), Number(arg))} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} veTudo={veTudo} nomeOrg={nomeOrg} todas={modoPrefeitura} dados={paginasDados} />
  else tela = <Painel area={areaDados} quadro={{ layout: layoutInicio, ...barrasDaCena }} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} veTudo={veTudo} nomeOrg={nomeOrg} todas={modoPrefeitura} dados={paginasDados} />
  if (['caixa', 'reunioes', 'reuniao', 'item', 'chat', 'ajustes', 'adm', 'avisos', 'prefeitura', 'complementos', 'ranking', 'historico'].includes(rota)) tela = <Arrastavel key={rota} chave={'tela:' + rota}>{tela}</Arrastavel>
  // Telas que já têm o próprio botão de tela cheia: painel (páginas), Dados públicos e Todas as secretarias
  const qtdLixeira = useQtdLixeira()
  const temCheiaPropria = !rota || rota === 'painel' || rota === 'painel2' || rota === 'premium' || rota === 'relatorio-semanal' || ((rota === 'dados' || rota === 'cobrancas') && veDados) || (rota === 'prefeitura' && Boolean(modoPrefeitura))
  const cheiaGeral = telaCheia.cheia && !temCheiaPropria && !emCena
  // dono 22/12: trocar de tela não tira a tela cheia; a tela com tela cheia própria assume e, ao voltar, continua cheia
  useEffect(() => { if (temCheiaPropria) { if (telaCheia.cheia) telaCheia.soltar() } else if (emModoCheio() && !telaCheia.cheia) telaCheia.pegar() }, [temCheiaPropria, rota])
  if (rota === 'relatorio-semanal') tela = <>{tela}<RelatorioSemanal fechar={() => ir('#painel')} gerar={(d) => relatorioItens(itens, d, 'Relatório da semana', `${tituloChefe(eu)}${eu.nome ? ' · ' + eu.nome : ''}`)} /></>

  const aba = (r: string, icone: string, nome: string, extra = 0) => (
    <a href={'#' + r} data-visita={({ caixa: 'demandas', prefeitura: 'secretarias' } as Record<string, string>)[r] ?? r} className={rota === r || (r === 'painel' && !['caixa', 'reunioes', 'chat', 'anotacoes', 'novo', 'prefeitura', 'painel2', 'ajustes'].includes(rota)) ? 'on' : ''}>
      <i><Icone n={icone} /></i>{nome}{extra > 0 && <b className="contador">{extra}</b>}
    </a>
  )
  // dono 27/12 10h58 a 11h03: na tela grande, fora do painel fica só a própria tela; Painel, Demandas, Secretarias, Reuniões e Chat saem dali (nos layouts em tela cheia não há essa linha em lugar nenhum)
  const soEstaTela = !['painel', 'painel2'].includes(rota) && !noCelularAgora
  const reunioesPend = pendentesDeResposta(eu, reunioes).length
  // dono 15/12: proteção contra prints em todas as telas (menos o dono)
  const protecao = <ProtecaoTela dono={Boolean(eu.dono)} nome={eu.nome} orgao={ORG} />
  // dono 22/12 ("Aplica a A", proposta Trilho lateral): "Isso tem que abrir a tela toda, não tem que aparecer outras configurações do
  // app nem barras". O Pente-fino abre sem o menu lateral e sem a barra do topo do app; só o trilho dele, com "← Nosso Time".
  // Ficam a proteção de tela, a janela da senha, a faixa de quem está dentro de outra secretaria e a faixa do Time ADM
  // (montada à parte, em src/telas/FaixaEspelho.tsx). Trava em scripts/travas.mjs.
  if (rota === 'pentefino' && veDados) return <>{protecao}<JanelaSenha />{eu.visita && <FaixaVisita nomeOrg={nomeOrg} />}<ProtecaoBloco tela chave={hash}><PenteFino key={INST + ORG} inst={INST} org={ORG} soPasta={areaDados != null} eu={eu} /></ProtecaoBloco></>
  if (naSala) return <>{protecao}<JanelaSenha /><ProtecaoBloco tela chave={hash}><div className="sv-cheia"><SalaDeVideo key={naSala.r.id} r={naSala.r} org={naSala.org} orgNome={naSala.org_nome} minhaOrg={nomeOrg} eu={eu} membros={membrosAtivos} online={online} podeConvidar={naSala.org === ORG && (naSala.r.criador === eu.id || adm)} tituloDe={(id) => itens.find((i) => i.id === id)?.titulo} inst={INST} celular={noCelularAgora} voltar={() => ir(salasVivas.salas.length ? '#video' : antesDasSalas.current)} /></div></ProtecaoBloco></>
  if (salasNaTelaToda) return <>{protecao}<JanelaSenha />{eu.visita && <FaixaVisita nomeOrg={nomeOrg} />}<ProtecaoBloco tela chave={hash}><div className="sv-cheia"><SalasNaTelaGrande eu={eu} ir={ir} voltar={() => ir(antesDasSalas.current)} /></div></ProtecaoBloco></>
  if ((rota === 'telao' || rota === 'sala') && (veTudo || gabinete)) return <>{protecao}<Sala key={rota} cheia={rota === 'telao'} eu={eu} area={areaDados} reunioes={reunioes} itens={itens} membros={membros} nomeOrg={nomeOrg} gabinete={gabinete || admNoTopo} todas={modoPrefeitura} />{rota === 'sala' && <FaixaVoltaAnalise rota={rota} ir={ir} />}<CinemaVistoria /></>
  return (
    <div className={'app' + (dadoNaTelaToda && !inicioNaTelaToda ? ' app-dado' : '') + (emCena && !dadoNaTelaToda ? ' sem-barras' : '')} data-lateral={dadoNaTelaToda ? undefined : lateral}>
      {protecao}
      {emCena && !dadoNaTelaToda && <Cenario />}
      <JanelaSenha />
      {!espelho && <AvisoVisualizei eu={eu} />}
      {/* B2-04: ciência dos comandos do chefe (Modelo B, sem travar; volta ao abrir de novo) */}
      {!espelho && <JanelaCiencia eu={eu} itens={itens} membros={membros} ir={ir} />}
      {!espelho && <JanelaCobranca eu={eu} itens={itens} ir={ir} />}
      {!espelho && <JanelaPergunta eu={eu} itens={itens} ir={ir} />}
      <CinemaVistoria />
      {/* dono 26/12: no primeiro uso o Timi explica cada coisa e cada botão; dá para rever em Menu > Conhecer o app. Em todos os aparelhos (dono 27/12 9h57) */}
      {!espelho && !eu.visita && <><PrimeiroUso eu={eu} ir={ir} sozinho={!eu.dono} /><EnsinoDoTimi eu={eu} itens={itens} ir={ir} /></>}
      {bloqueioAberto && <BloqueioTela fechar={() => setBloqueioAberto(false)} />}
      {suporteAberto && <Suporte fechar={() => setSuporteAberto(false)} nome={eu.nome} app="Nosso Time" orgao={ORG} />}
      {/* só aparece se a tela do dado ainda não abriu ou falhou: nunca ficar preso sem Voltar nem Sair */}
      {dadoNaTelaToda && !inicioNaTelaToda && (centralNaTelaToda
        ? <button className="btn dado-saida" onClick={() => ir(veioDe.current.startsWith('#painel/central') ? '#painel' : veioDe.current)}><Icone n="voltar" t={18} />Voltar</button>
        : <button className="btn dado-saida" onClick={sairDoDado}><Icone n="fechar" t={18} />Sair</button>)}
      {emCena && !dadoNaTelaToda && <TopoCheio hash={hash} ir={ir} layout={layoutPaginas} sino={<SinoNotificacoes uid={eu.id} lista={notificacoes} ir={ir} />} menu={() => setMenuAberto(true)} />}
      {!dadoNaTelaToda && !emCena && <header className="topo">
        {noCelularAgora ? <a href="#painel" className="marca-topo marca-fone" title="Início" aria-label="Nosso Time, voltar ao início"><Marca />{marca && <small>{logo && <img src={logo} alt="" onError={() => setLogo('')} />}<span>{marca}</span></small>}</a> : <a href="#painel" className="marca-topo" title="Início" aria-label="Voltar ao início">
          {logo ? <img src={logo} alt="" className="logo-inst" onError={() => setLogo('')} /> : <img src={iconeNT} alt="Nosso Time" className="logo-inst nt" />}
          <span><b>Nosso Time</b>{marca && <small>{marca}</small>}</span>
        </a>}
        {/* numeração das páginas do painel (1, 2, 3 e "4 a 10 · Dados") na barra mais alta, só no computador (dono 08/12) */}
        {(rota === 'painel' || rota === 'painel2') && <div id="paginas-slot" className="paginas-slot" />}
        <div className="topo-acoes">
          {/* dono 21/12: saem do topo os botões "Sala de Comando" e "Início" para a contagem das páginas caber fixa, sem barra de rolar.
              A Sala de Comando segue no menu; o início segue na marca (logo) do topo. */}
          <BotaoVideo classe="so-desktop btn quieto" />
          {veDados && <a href="#apresentacoes" className="so-desktop btn quieto btn-apres" title="Apresentações salvas"><Icone n="tv" t={18} /><span>Apresentações</span></a>}
          <SinoNotificacoes uid={eu.id} lista={notificacoes} ir={ir} />
          {/* dono 21/12: no painel, o botão de tela cheia fica aqui (cheia-slot), separado do sino, e não mais na contagem das páginas */}
          {(rota === 'painel' || rota === 'painel2') && <span id="cheia-slot" className="cheia-slot" />}
          {!temCheiaPropria && <button className="btn quieto btn-cheia" onClick={telaCheia.alternar} title="Tela cheia" aria-label="Tela cheia"><Icone n="tela-cheia" t={18} /></button>}
          <BotaoAtualizar className="btn quieto" />
          <button className="btn quieto menu-btn" data-visita="menu" aria-label="Menu" title="Menu" aria-expanded={menuAberto} onClick={() => setMenuAberto(!menuAberto)}><Icone n="menu" t={20} />{!alertasOk && (suportado() || precisaGuiaIphone()) && <i className="ponto" />}</button>
          <Ajuda chave="g6-topo" />
        </div>
      </header>}
        {menuAberto && (!dadoNaTelaToda || inicioNaTelaToda) && (() => { const noCelular = dispositivoAgora() === 'celular'; return (
          <div className="menu-fundo" onClick={() => setMenuAberto(false)}>
            <div className="menu-painel" role="menu" onClick={(e) => { e.stopPropagation(); if ((e.target as HTMLElement).closest('a')) setMenuAberto(false) }}>
              <button type="button" className="menu-fechar" aria-label="Fechar menu" onClick={() => setMenuAberto(false)}><Icone n="fechar" t={18} /></button>
              <p className="menu-quem"><span className="menu-av" aria-hidden="true"><FotoOu uid={eu.id}>{(eu.nome || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase() || <Icone n="pessoa" t={18} />}</FotoOu></span><span><b>{eu.nome}</b><small>{assinatura(eu)}</small></span></p>
              {!noCelular && <EscolherEstilo depois={() => setMenuAberto(false)} />}
              {/* dono 27/12 11h01: Demandas e Chat saem do menu (painel e Timi abrem). 11h19: "reuniões deve ter" */}
              {noCelularAgora && <a href="#anotacoes" className="menu-item" data-menu="anotacoes"><Icone n="lapis" t={20} />Minhas anotações<Ajuda chave="g6-menu-anotacoes" /></a>}
              {noCelularAgora && podeLembrete(eu.tipo) && <a href="#caixa/meus" className="menu-item" data-menu="lembretes"><Icone n="relogio" t={20} />Meus lembretes<Ajuda chave="g6-menu-lembretes" /></a>}
              {!noCelularAgora && <a href="#reunioes" className="menu-item"><Icone n="reunioes" t={20} />Reuniões{reunioesPend > 0 && <span className="menu-conta">{reunioesPend}</span>}</a>}
              {!alertasOk && (suportado() || precisaGuiaIphone()) && <button className="menu-item destaque" onClick={() => { setMenuAberto(false); if (precisaGuiaIphone()) { setGuiaIos(true); return } void ativarAlertas().then(() => setAlertasOk(true)).catch((e) => alert((e as Error).message)) }}><Icone n="alerta" t={20} />Ativar alertas<Ajuda chave="g6-menu-alertas" /></button>}
              {!noCelular && <button className="menu-item" onClick={() => { setMenuAberto(false); setBloqueioAberto(true) }}><Icone n="cadeado" t={20} />Bloqueio de tela<Ajuda chave="bloqueio" /></button>}
              {!espelho && !eu.visita && <button className="menu-item" onClick={() => { setMenuAberto(false); reverPrimeiroUso() }}><Icone n="livro" t={20} />Conhecer o app<Ajuda chave="g6-menu-conhecer" /></button>}
              <button className="menu-item" onClick={() => { setMenuAberto(false); setSuporteAberto(true) }}><Icone n="suporte" t={20} />Suporte<Ajuda chave="g6-menu-suporte" /></button>
              {!eu.dono && <button className="menu-item" onClick={() => { setMenuAberto(false); setTimeout(pedirMostrarAoSuporte, 250) }}><Icone n="documento" t={20} />Mostrar esta tela ao suporte<Ajuda chave="g6-menu-mostrar" /></button>}
              {(veTudo || gabinete) && <a href="#sala" className="menu-item so-desktop"><Icone n="sala" t={20} />Sala de Comando<Ajuda chave="sala" /></a>}
              {modoPrefeitura && <a href="#prefeitura" className="menu-item"><Icone n="secretarias" t={20} />{nomeGoverno()} (todas as secretarias)<Ajuda chave="secretarias" /></a>}
              {minhaSec && <a href="#prefeitura" className="menu-item"><Icone n={un.icone} t={20} />{un.nome} da secretaria</a>}
              {!noCelular && veDados && <a href="#apresentacoes" className="menu-item"><Icone n="tv" t={20} />Apresentações salvas</a>}
              {!noCelular && veDados && <a href="#dados" className="menu-item"><Icone n="grafico" t={20} />Dados públicos<Ajuda chave="dados" /></a>}
              {!noCelular && <>{veDados && <a href="#cobrancas" className="menu-item"><Icone n="alvo" t={20} />Minhas cobranças</a>}</>}
              {!noCelular && adm && <a href="#adm" className="menu-item"><Icone n="adm" t={20} />ADM<Ajuda chave="adm" /></a>}
              {outraPlataforma && !noCelular && <a className="menu-item" href={outraPlataforma} target="_blank" rel="noopener" onClick={(e) => { e.preventDefault(); void abrirComPasse(outraPlataforma) }}><Icone n="trocar" t={20} />Ir para o Time em Campo<Ajuda chave="ir-campo" /></a>}
              {orgaos.length > 1 && <>
                <p className="menu-titulo">Trocar de órgão</p>
                {orgaos.map((o) => <button key={o.inst + '/' + o.org} className={'menu-item' + (o.inst === INST && o.org === ORG ? ' ativo' : '')} onClick={() => { setMenuAberto(false); trocar(o) }}>{o.nome}</button>)}
              </>}
              {!noCelular && veAntessala && <a href="#antessala" className="menu-item"><Icone n="tv" t={20} />Antessala do(a) {cargoChefe()}<Ajuda chave="antessala" /></a>}
              {enviaAvisos && <a href="#avisos" className="menu-item"><Icone n="avisos" t={20} />Avisos<Ajuda chave="avisos" /></a>}
              {/* dono 21/12: a Lixeira saiu da barra do painel para ganhar espaço na tela; fica aqui no menu */}
              {(rota === 'painel' || rota === 'painel2') && qtdLixeira !== null && <button className="menu-item" onClick={() => { setMenuAberto(false); abrirLixeiraPainel() }}><Icone n="lixeira" t={20} />Lixeira do painel{qtdLixeira > 0 && <span className="menu-conta">{qtdLixeira}</span>}<Ajuda chave="g6-menu-lixeira" /></button>}
              <a href="#ajustes" className="menu-item"><Icone n="config" t={20} />Configurações<Ajuda chave="ajustes" /></a>
              <a href="#termo" className="menu-item"><Icone n="escudo" t={20} />Termo de uso e privacidade</a>
              {/* B3-07 (dono 07/12, Modelo A): o celular é só para agir; dados, ADM e antessala ficam no computador */}
              {noCelular && (veDados || adm || veAntessala) && <p className="balao-pc">Para mais configurações e dados, acesse pela tela do seu computador.<Ajuda chave="cel-pc" /></p>}
              {/* dono 27/12 11h33: "Coloque o botão para sair do aplicativo nesse menu também... no final". No celular continua só em Configurações */}
              {!noCelularAgora && <button className="menu-item menu-sair" onClick={() => { setMenuAberto(false); void sair() }}><Icone n="sair" t={20} />Sair do Nosso Time</button>}
            </div>
          </div>
        )})()}
      {/* dono 27/12: o Timi puxa a conversa em qualquer tela e, na tela grande, fica no lugar do Criar */}
      <Assessor eu={eu} itens={itens} reunioes={reunioes} rota={rota} arg={arg} ir={ir} celular={noCelularAgora} calado={espelho} mensagens={chatsSemLer} conversa={(fechar) => <NovoItem doLado={fechar} chat={chatsNovos} gestao={gestaoTimi} avisos={notificacoes} itens={itens} reunioes={reunioes} eu={eu} membros={membrosAtivos} online={online} ir={ir} secretarias={secs} />} />
      <AvisoVersao />
      {(!dadoNaTelaToda || inicioNaTelaToda) && <AvisosNaTela eu={eu} lista={fixados} modelo={modeloAviso} rota={rota} marca={marca} nomeOrg={nomeOrg} logo={logo} />}
      {guiaIos && <GuiaIphone nome={'Nosso Time ' + marca} fechar={() => setGuiaIos(false)} />}
      {toast && <button className={'toast' + (toast.urgente ? ' urg' : '')} onClick={() => { setToast(null); if (toast.item) ir('#item/' + toast.item); else if (toast.reuniao) ir('#reuniao/' + toast.reuniao) }}><b>{toast.titulo}</b><span>{toast.texto}</span></button>}
      <main className={'conteudo' + (cheiaGeral ? ' conteudo-cheio' : '')}>{cheiaGeral && <button className="sair-cheia" onClick={telaCheia.sair} title="Sair da tela cheia" aria-label="Sair da tela cheia"><Icone n="tela-normal" t={19} /><span>Sair da tela cheia</span></button>}{eu.visita && <FaixaVisita nomeOrg={nomeOrg} />}{rota !== 'ajustes' && !dadoNaTelaToda && !inicioCheio && <LembretePerfil eu={eu} ir={ir} />}<FaixaVoltaAnalise rota={rota} ir={ir} />{emCena && !dadoNaTelaToda && <Abertura rota={rota} arg={arg} eu={eu} itens={itens} reunioes={reunioes} online={online.size} naoLidas={chatsNovos} porResponder={reunioesPend} ir={ir} />}<ProtecaoBloco tela chave={hash}>{tela}</ProtecaoBloco></main>
      {/* dono 23/12: "Na opção de celular, não quero esse botão de secretarias aí... e nenhum outro perfil". No celular a barra de baixo
          não tem Secretarias em perfil nenhum; as secretarias seguem no menu (☰). Tablet e computador ficam como estão. */}
      {!dadoNaTelaToda && !emCena && <nav className={'dock' + (ehGabinetePrefeito(eu.tipo) && modoPrefeitura && !noCelularAgora ? ' seis' : '')}>
        <a href="#painel" className="dock-marca so-lateral"><img src={logo || iconeNT} alt="" /><span><b>Nosso Time</b>{marca && <small>{marca}</small>}</span></a>
        {soEstaTela && <a href="#painel" className="dock-voltar" onClick={(e) => { if (history.length > 1) { e.preventDefault(); history.back() } }}><i><Icone n="voltar" /></i>Voltar</a>}
        {!soEstaTela && aba('painel', 'painel', 'Painel')}
        {/* pacotão item 3 (dono 21/12): o gabinete do Governador/Prefeito tem Demandas e Secretarias, um não tira o outro */}
        {!soEstaTela && aba('caixa', 'demandas', 'Demandas', cartoesNovos)}
        {!soEstaTela && ehGabinetePrefeito(eu.tipo) && !noCelularAgora && modoPrefeitura && aba('prefeitura', 'secretarias', 'Secretarias')}
        {noCelularAgora ? <a href="#novo" className={'central com-timi' + (novosParaMim ? ' pisca-central' : '')} data-visita="criar" aria-label="Timi, seu assessor">{avisosNovos > 0 && <b className="contador-central" title="Avisos novos">{avisosNovos > 9 ? '9+' : avisosNovos}</b>}<i><RostoTimi avisos={notificacoes.filter((n) => !n.lido)} /></i><span>Timi</span></a> : <BotaoTimi classe="central central-timi" />}
        {!soEstaTela && aba('reunioes', 'reunioes', 'Reuniões', reunioesPend)}
        {/* dono 28/12 08h50: "Volte o chat para o lugar das anotações". No celular, Minhas anotações e os lembretes ficam no Menu. Trava: scripts/trava-chat-na-barra.mjs */}
        {!soEstaTela && aba('chat', 'chat', 'Chat', chatsNovos)}
        <div id="lateral-slot" className="lateral-slot so-lateral" data-lateral-slot />
        <span className="dock-base so-lateral">
          {(veTudo || gabinete) && <a href="#sala"><i><Icone n="sala" /></i>Sala de Comando</a>}
          <a href="#ajustes" className={rota === 'ajustes' ? 'on' : ''}><i><Icone n="config" /></i>Configurações</a>
          <span className="dock-eu"><b>{eu.nome}</b><small>{assinatura(eu)}{online.has(eu.id) ? ' · online' : ''}</small></span>
        </span>
      </nav>}
    </div>
  )
}
