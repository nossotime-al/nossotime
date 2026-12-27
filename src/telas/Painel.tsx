import { DataMudou } from './DataDaReuniao'
import { abreLink } from '../lib/salaVideo'
import { Ajuda } from './Ajuda'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { SeloCobrado } from './SeloCobrado'
import { EquipeOnline } from './EquipeOnline'
import { cobrar, monitorar, responderReuniao } from '../lib/dados'
import { contaEtapas } from '../lib/etapas'
import { andamento as andamentoDe, atrasado, cartao, tituloChefe, fechado, nomeFormato, percentual, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { Barra, CartaoItem, Titulo, useAcao } from '../ui'
import { InspecaoResumo } from './InspecaoResumo'
import { CartaoTimeEmCampo } from './TimeEmCampo'
import { PedidosExternos, usePedidosEntreSecretarias } from './PedidosExternos'
import { TimeOperacao } from './TimeOperacao'
import { RankingDiretorias } from './RankingDiretorias'
import { Diligencias } from './Diligencias'
import { AddCartao, AddComplementos, AgoraEAgenda, BlocoSolto, destaquesDoTopo, estiloDoModelo, MeusBlocos, PosItem, PARTES_TOPO, TopoPainel, useBlocosVisiveis, type ParteTopo } from './PainelEstilo'
import { onValue, set } from 'firebase/database'
import { no, ORG } from '../lib/firebase'
import { toque } from '../lib/toque'
import { abrirFolha, FolhaDetalhe } from './Folha'
import { modeloAtual } from './Ajustes'
import { BotaoRelatorio, relatorioItens, relatorioReunioes } from './Relatorio'
import { resumoCiencia } from './Ciencia'
import { ChefeMandou, MeusComandos } from './ChefeMandou'
import { definirNumeros } from './Atualizar'
import { cargoChefe, doChefe, ehChefe, ehNucleo, ehResponsavel, monitorado, numeros } from '../lib/modelo'
import { temCentral } from '../lib/central'
import { MesaEditavel, type Peca } from './MesaEditavel'
import { useVigiaCentral } from './Central'
import { SalaGestao } from './Gestao'
import { BancoPeca } from './banco/Banco'
import { BancoDados } from './banco/dados'
import { tituloCartao } from './banco/cartoes'
import { BOTOES, cargoBanco, itemBanco, servePara } from '../lib/banco'
import { useMeuPainel } from '../lib/meuPainel'
import { ehEstado } from '../lib/modelo'
import { Arrastavel } from './Arrastavel'
import { AlertasRecursos } from './AlertasRecursos'
import { areaDaPasta, areaDoOrgao } from './DadosTela'
import { CardAlfabetizacao } from './DadosPublicos'
import { useTravado } from '../lib/bloqueio'
import { BotaoLayout, Inicio, type QuadroInicio } from './inicio/Inicio'
import { InicioEmCena } from './inicio/InicioEmCena'
import { BotaoLayoutPaginas, type QuadroPalco } from './inicio/Palco'
import { comBlocos, comNumeros, escolherLayoutInicio } from '../lib/layoutInicio'
import { COMANDO, TAREFA } from '../lib/inicio'
import { InicioCelular } from './Celular'
import { AtasParaFazer, ReunioesDaCentral } from './Ata'
import { atasParaFazer } from '../lib/ata'
import { MeuGabinete } from './MeuGabinete'
import { BotoesTelasChefe, QuemVeMinhaTela, useAcessoTelas } from './TelaChefe'

type P = { eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; reunioes: Reuniao[]; ir: (h: string) => void; premium?: boolean; veTudo: boolean; nomeOrg?: string; /** página 1 em tela cheia (dono 24/12): layout escolhido, barras e sino */ quadro?: QuadroInicio; /** vê todas as secretarias (Prefeito, Governador, Gabinete, dono) */ todas?: boolean; /** páginas 4, 5, 6...: uma para cada dado público (dono 08/12) */ dados?: PaginasDados }
export type PaginasDados = { fontes: { id: string; nome: string; icone: string; assunto?: string }[]; pagina: (fonte: string, avisos?: ReactNode) => ReactNode }

/** Ordem fixa: urgente primeiro, depois atrasado, depois prazo mais perto. */
export const ordenar = (a: Item, b: Item) =>
  Number(fechado(a)) - Number(fechado(b)) || Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || Number(atrasado(b)) - Number(atrasado(a)) || a.prazo - b.prazo

/** Reuniões que pedem resposta minha agora (cartão vermelho ou amarelo). */
export function pendentesDeResposta(eu: Membro, rs: Reuniao[]) {
  return rs.filter((r) => r.status !== 'encerrada' && r.participantes?.[eu.id]?.status === 'convidado')
}

export function CartaoReuniao({ r, eu, ir }: { r: Reuniao; eu: Membro; ir: (h: string) => void }) {
  const [recusa, setRecusa] = useState(false)
  const [just, setJust] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const cor = cartao(r)
  return (
    <div className={'reuniao ' + cor}>
      <p className="sobre">{cor === 'vermelho' ? 'CONVOCAÇÃO DO SECRETÁRIO' : 'CONVITE DE REUNIÃO'}</p>
      <button className="link" onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong></button>
      <small>{quando(r.quando)}{r.local ? ' · ' + r.local : ''}{r.link ? ' · online' : ''} · {r.criador_nome}</small>
      <DataMudou r={r} />
      <Mensagens />
      {cor === 'vermelho'
        ? <button className="perigo largo" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'ciente'))}>Ciente</button>
        : recusa ? (
          <div className="recusa">
            <textarea placeholder="Justificativa (obrigatória)" value={just} onChange={(e) => setJust(e.target.value)} />
            <div className="linha-botoes">
              <button className="perigo" disabled={ocupado} onClick={() => void executar(async () => { if (!just.trim()) throw new Error('Escreva a justificativa.'); await responderReuniao(r.id, eu, 'recusado', just) })}>Recusar</button>
              <button className="quieto" onClick={() => setRecusa(false)}>Voltar</button>
            </div>
          </div>
        ) : (
          <div className="linha-botoes">
            <button className="primario" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'aceito'))}>Aceitar</button>
            <button disabled={ocupado} onClick={() => setRecusa(true)}>Recusar</button>
          </div>
        )}
    </div>
  )
}

function Radar({ eu, itens, ir }: { eu: Membro; itens: Item[]; ir: (h: string) => void }) {
  const atr = itens.filter((i) => atrasado(i)).sort((a, b) => a.prazo - b.prazo)
  const [aberto, setAberto] = useState('')
  const [texto, setTexto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  if (!atr.length) return (
    <section className="bloco radar">
      <h2>🎯 Radar do {tituloChefe(eu)} · atrasados</h2>
      <button className="fx-vazio" onClick={() => abrirFolha({ tipo: 'lista', titulo: 'Atrasados', linhas: [], vazio: 'Nada atrasado. Tudo em dia!', atalho: { t: 'Ver em Demandas', ir: '#caixa/atrasados' } })}>Nada atrasado agora.<small>Toque para abrir</small></button>
    </section>
  )
  return (
    <section className="bloco radar">
      <h2>🎯 Radar do {tituloChefe(eu)} · atrasados</h2>
      <Mensagens />
      {atr.map((i) => (
        <div key={i.id} className="radar-linha">
          <button className="link radar-abre" onClick={() => ir('#item/' + i.id)}><strong>{i.titulo}</strong>
          <small>{nomeFormato(i)} · prazo {quando(i.prazo)} · {Object.values(i.participantes ?? {}).map((p) => p.nome.split(' ')[0]).join(', ')}</small><SeloCobrado i={i} /></button>
          {aberto === i.id ? (
            <>
              <textarea placeholder="Cobrança escrita de follow-up" value={texto} onChange={(e) => setTexto(e.target.value)} />
              <div className="linha-botoes">
                <button className="primario" disabled={ocupado} onClick={() => void executar(async () => { await cobrar(i, eu, texto); setTexto(''); setAberto('') })}>Enviar cobrança</button>
                <button className="quieto" onClick={() => setAberto('')}>Cancelar</button>
              </div>
            </>
          ) : <button className="mini" onClick={() => setAberto(i.id)}>Cobrar</button>}
        </div>
      ))}
    </section>
  )
}

/** Reunião acontecendo agora da qual EU participo: destaque no topo do painel (celular e computador). */
export function minhasReunioesAgora(eu: Membro, reunioes: Reuniao[], agora = Date.now()) {
  const minha = (r: Reuniao) => r.criador === eu.id || (r.participantes?.[eu.id] && r.participantes[eu.id].status !== 'recusado')
  return reunioes.filter((r) => minha(r) && (r.status === 'ativa' || (r.status === 'agendada' && r.quando <= agora + 10 * 6e4 && r.quando >= agora - 90 * 6e4)))
    .sort((a, b) => Number(b.status === 'ativa') - Number(a.status === 'ativa') || a.quando - b.quando)
}
/** No painel o aviso é um bloco como os outros (arrasta pela página); no modo premium continua com posição livre. */
function Envolve({ solta, pos, children }: { solta?: boolean; pos?: { x: number; y: number }; children: React.ReactNode }) {
  if (solta) return <>{children}</>
  return <PosItem id="alerta-reuniao" pos={pos} editando salvar={(x, y) => void set(no('config', 'posicoes', 'alerta-reuniao'), { x, y }).catch(() => undefined)}>{children}</PosItem>
}
function ReuniaoAgora({ eu, reunioes, ir, solta }: { eu: Membro; reunioes: Reuniao[]; ir: (h: string) => void; solta?: boolean }) {
  const agora = Date.now()
  const rs = minhasReunioesAgora(eu, reunioes, agora)
  const [pos, setPos] = useState<{ x: number; y: number } | undefined>(undefined)
  useEffect(() => onValue(no('config', 'posicoes', 'alerta-reuniao'), (x) => setPos(x.val() ?? undefined), () => setPos(undefined)), [])
  if (!rs.length) return null
  return (
    <Envolve solta={solta} pos={pos}>
    <div className="reuniao-agora" role="region" aria-label="Reunião agora">
      {rs.length > 1 && <div className="ra-contador" aria-live="polite"><b>{rs.length}</b> reuniões agora</div>}
      {rs.map((r) => {
        const ps = Object.values(r.participantes ?? {}).filter((p) => p.status !== 'recusado')
        const inicio = r.quando > agora ? `começa em ${Math.max(1, Math.round((r.quando - agora) / 6e4))} min` : `começou às ${new Date(r.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}`
        return (
          <div key={r.id} className={'ra-cartao' + (r.status === 'ativa' ? ' viva' : '')}>
            <button className="ra-corpo" onClick={() => ir('#reuniao/' + r.id)}>
              <span className="ra-selo"><i />{r.status === 'ativa' ? 'REUNIÃO ACONTECENDO AGORA' : 'SUA REUNIÃO VAI COMEÇAR'}</span>
              <b>{r.assunto}</b>
              <small>{inicio}{r.local ? ' · 📍 ' + r.local : r.link ? ' · online' : ''} · {ps.length} {ps.length === 1 ? 'participante' : 'participantes'} · chamada por {r.criador_nome}</small>
            </button>
            <span className="ra-acoes">
              {r.link && /^https:\/\//.test(r.link) && <a className="btn primario" {...abreLink(r.link)}>▶ Entrar</a>}
              <button className={r.link ? 'quieto' : 'primario'} onClick={() => ir('#reuniao/' + r.id)}>Abrir pauta</button>
            </span>
          </div>
        )
      })}
    </div>
    </Envolve>
  )
}

/** Dono 11/12: saúde por assunto. Página 4 (rede e atendimento) e página 5 (mulheres, crianças e doenças): cada aviso na página do seu assunto. */
const SAUDE_PAGINA: Record<string, string[]> = { datasus: ['sih', 'sia'], datasus2: ['sinan', 'pni', 'sim', 'sinasc', 'siscan', 'sisvan'] }

export function Painel({ eu, itens: todosItens, membros, online, reunioes, ir, premium, veTudo, nomeOrg, todas, dados, area, quadro, palco, pagina = 1 }: P & { /** páginas 2 e 3 em tela cheia (dono 24/12) */ palco?: QuadroPalco; pagina?: number; /** área dos dados decidida no App (null = lugar inteiro) */ area?: string | null }) {
  // dono 23/12 16h49: monitoramento e obra moram na Central; os cartões daqui (atrasados, ritmo, lista, equipe) contam só comandos.
  // Quem não tem Central (diretoria, setor, assessoria) continua vendo tudo o que é dele aqui.
  // No celular, que não abre a Central, fica também o projeto que a própria pessoa executa.
  const celular = useTravado().disp === 'celular'
  const itens = useMemo(() => (temCentral(eu) ? todosItens.filter((i) => !monitorado(i) || (celular && (i.participantes?.[eu.id]?.papel === 'destino' || ehResponsavel(i, eu.id)))) : todosItens), [todosItens, eu, celular])
  const blocosSoltos = useBlocosVisiveis(eu)
  const acessosTela = useAcessoTelas(eu.id)
  // B3-10: banco do painel (só computador, só chefes e gabinetes, e o dono)
  const cfgPainel = useMeuPainel()
  const comBanco = !celular && !premium && (Boolean(eu.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu.tipo))
  // Central de monitoramento (dono 21/12): dos chefes e gabinetes, no computador; o vigia grava cada mudança no histórico
  const comCentral = !premium && (Boolean(eu.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu.tipo))
  // pacotão item 4: fora do topo, a central e os dados ficam na pasta (secretaria sem área pelo nome não vê o lugar inteiro)
  // Dono 22/12: a área dos dados vem do App (a mesma das telas de Dados); sem ela, a regra antiga sem o dono.
  const areaCentral = area !== undefined ? area : (Boolean(todas) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo)) && areaDoOrgao(nomeOrg ?? '') == null ? null : areaDaPasta(nomeOrg ?? '', ORG)
  useVigiaCentral(comCentral, areaCentral, todosItens, reunioes)
  const agora = Date.now()
  const estilo = premium ? null : estiloDoModelo(modeloAtual())
  const abertos = itens.filter((i) => !fechado(i))
  const atrasados = abertos.filter((i) => atrasado(i, agora))
  const andamento = abertos.filter((i) => !atrasado(i, agora))
  const ativas = reunioes.filter((r) => r.status === 'ativa' || (r.status === 'agendada' && Math.abs(r.quando - agora) < 3 * 3600e3))
  const pendentes = pendentesDeResposta(eu, reunioes)
  const on = membros.filter((m) => m.ativo && online.has(m.id))
  const obras = itens.filter((i) => i.formato === 'obra' && !fechado(i))
  // nos estilos premium a lista não repete o que o topo já mostra (no celular, no máximo 4; o computador mostra mais)
  // chefe (Secretário, Prefeito, Governador e seu núcleo): prioridades só com os comandos e monitoramentos dele;
  // os chamados da equipe ficam num bloco à parte, nunca misturados
  const chefe = ehNucleo(eu.tipo)
  const ehMeu = (i: Item) => !chefe || doChefe(i, eu.id)
  const itensChefe = chefe ? itens.filter(ehMeu) : itens
  const doTopo = estilo ? new Set(destaquesDoTopo(itensChefe, agora)) : null
  const meusAbertos = abertos.filter(ehMeu)
  // tarefa da equipe que o chefe marcou "Monitorar" sobe para os comandos dele, em destaque (primeiro da fila)
  const monitoro = (i: Item) => chefe && Boolean(i.monitores?.[eu.id]) && i.criador !== eu.id
  const fila = meusAbertos.filter((i) => !doTopo?.has(i.id)).sort((a, b) => Number(monitoro(b)) - Number(monitoro(a)) || ordenar(a, b))
  // pedidos entre secretarias (dono, 11/12): o que o secretário monitora e o que veio da super secretaria entram nas prioridades dele
  const pedidosSec = usePedidosEntreSecretarias(eu)
  const pedidosFila = chefe ? pedidosSec.prioridades : []
  const verPedidos = () => { const el = document.getElementById('pedidos-externos'); el?.scrollIntoView({ behavior: 'smooth', block: 'start' }); el?.querySelector<HTMLElement>('h2')?.focus?.() }
  // fila de resolvidas: quem resolveu e o que foi feito (as mais recentes primeiro)
  const resolvidas = chefe ? itens.filter((i) => ehMeu(i) && i.status === 'resolvido' && i.fechamento).sort((a, b) => (b.fechamento?.em ?? 0) - (a.fechamento?.em ?? 0)).slice(0, 5) : []
  const daEquipe = chefe ? abertos.filter((i) => !ehMeu(i)).sort(ordenar) : []
  const hora = Number(new Date().toLocaleString('en-US', { timeZone: 'America/Maceio', hour: 'numeric', hour12: false }))
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const setores = new Map<string, { abertos: number; atrasados: number; resolvidos: number }>()
  if (premium) for (const i of itens) for (const pid of Object.keys(i.participantes ?? {})) {
    const m = membros.find((x) => x.id === pid); const s = m ? (m.tipo === 'setor' ? m.setor_nome || 'Setor' : 'Núcleo') : '—'
    const v = setores.get(s) ?? { abertos: 0, atrasados: 0, resolvidos: 0 }
    if (i.status === 'resolvido') v.resolvidos++; else if (!fechado(i)) { v.abertos++; if (atrasado(i)) v.atrasados++ }
    setores.set(s, v)
  }
  // números desta tela para o "Seu dia em números" do botão 🔄
  const n = numeros(itens, agora)
  const FUSO = 3 * 3600e3, dia = (ms: number) => new Date(ms - FUSO).toISOString().slice(0, 10)
  const semana = Array.from({ length: 7 }, (_, k) => dia(agora - (6 - k) * 86400e3)).map((d) => itens.filter((i) => i.status === 'resolvido' && i.fechamento?.em && dia(i.fechamento.em) === d).length)
  const entregas7 = semana.reduce((a, b) => a + b, 0)
  useEffect(() => definirNumeros([
    { rotulo: 'Precisam de você', numero: atrasados.length, cor: atrasados.length ? '#ff7b7b' : '#4fe3a1', texto: atrasados.length ? `${atrasados.length === 1 ? 'item atrasado' : 'itens atrasados'} no seu painel${atrasados[0] ? ` · o mais antigo: ${[...atrasados].sort((a, b) => a.prazo - b.prazo)[0].titulo}` : ''}` : 'nada atrasado. Tudo em dia!' },
    { rotulo: 'Entregas na semana', numero: entregas7, cor: '#4fe3a1', texto: `${andamento.length} em andamento agora`, serie: semana },
    { rotulo: 'Ritmo de hoje', numero: n.pct, sufixo: '%', cor: '#4FB3F2', texto: 'das demandas dentro do prazo' },
  ]), [atrasados.length, entregas7, n.pct, andamento.length])

  const topoParte = (parte?: ParteTopo) => estilo && <TopoPainel parte={parte} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} veTudo={veTudo} pendentes={pendentes.length} titulo={tituloChefe(eu)} estilo={estilo} soMeus={chefe ? ehMeu : undefined}
    convocacoes={pendentes.map((r) => <CartaoReuniao key={r.id} r={r} eu={eu} ir={ir} />)} />
  const topo = premium ? <div className="sala-cab"><Titulo sobre="SÓ NO COMPUTADOR" titulo="Sala de Comando" /><span className="linha-botoes"><a href="#sala" className="btn">📺 Cockpit</a><a href="#telao" className="btn primario">⛶ Tela cheia (telão)</a></span></div>
    : estilo ? topoParte()
    : <p className="ola">{saud},<b>{eu.nome ? (eu.tipo === 'setor' ? `${eu.setor_nome} - ${eu.nome.split(' ')[0]}` : eu.nome) : ''}</b></p>
  // resumo do dia em uma frase (proposta "Cockpit vivo", 01/12)
  const frase = [
    atrasados.length ? `${atrasados.length} atrasado${atrasados.length > 1 ? 's' : ''}` : 'nada atrasado',
    `${andamento.length} em andamento`,
    ativas.length ? `${ativas.length} reunião${ativas.length > 1 ? 'ões' : ''} ativa${ativas.length > 1 ? 's' : ''}` : 'nenhuma reunião ativa',
  ].join(' · ')
  // Cockpit vivo (aprovado 01/12): saudação que diz quanto pede você + resumo inteligente com a próxima ação
  const pior = [...atrasados].sort((a, b) => a.prazo - b.prazo)[0]
  const proximo = [...andamento].filter((i) => i.prazo).sort((a, b) => a.prazo - b.prazo)[0]
  const quanto = (ms: number) => { const m = Math.max(1, Math.round(Math.abs(ms) / 60e3)); return m < 60 ? `${m} min` : m < 2880 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} dias` }
  const partes: string[] = []
  if (pior) partes.push(`"${pior.titulo}" está atrasado há ${quanto(agora - pior.prazo)}${pior.responsavel_nome ? ' com ' + pior.responsavel_nome.split(' ')[0] : ''}.`)
  if (proximo) partes.push(`"${proximo.titulo}" vence em ${quanto(proximo.prazo - agora)}.`)
  if (ativas.length) partes.push(ativas.length === 1 ? 'Uma reunião está ativa agora.' : `${ativas.length} reuniões ativas agora.`)
  const alvo = pior ?? proximo
  const resumoDia = (
    <section className="ck-resumo" aria-label="Resumo do dia">
      <h2 className="ck-saud"><span>{atrasados.length ? `${atrasados.length} ${atrasados.length === 1 ? 'coisa pede' : 'coisas pedem'} você.` : 'Tudo em dia.'}</span></h2>
      <div className="ck-resumo-barra" role="status">
        <span aria-hidden="true">✦</span>
        <p><b>Resumo do dia:</b> {partes.length ? partes.join(' ') : frase}</p>
        {alvo && <button type="button" onClick={() => abrirI(alvo)}>{pior ? 'Ver atrasado' : 'Ver próximo'}<Ajuda chave="g5-resumo-ver" /></button>}
      </div>
    </section>
  )
  // anel de ritmo do Cockpit: % no prazo, com atrasados em vermelho
  const totalAb = atrasados.length + andamento.length
  const fatiaAtr = totalAb ? (atrasados.length / totalAb) * 100 : 0
  const anel = (
    <section className="ck-ritmo-card" aria-label="Ritmo de hoje" data-abre="" onClick={() => ir('#caixa/abertos')}>
      <div className="ck-ritmo-anel" style={{ background: `conic-gradient(#4FB3F2 0 ${n.pct}%, #ff5a5a ${n.pct}% ${Math.min(100, n.pct + fatiaAtr)}%, rgba(127,140,160,.18) 0)` }}>
        <div><b>{n.pct}%</b><small>no prazo</small></div>
      </div>
      <ul>
        <li {...toque(() => ir('#caixa/atrasados'))}><b className="verm">{atrasados.length}</b> atrasado{atrasados.length === 1 ? '' : 's'}</li>
        <li {...toque(() => ir('#caixa/abertos'))}><b className="azul">{andamento.length}</b> em andamento</li>
        <li {...toque(() => ir('#caixa/fechados'))}><b className="verde">{entregas7}</b> entregue{entregas7 === 1 ? '' : 's'} na semana</li>
      </ul>
    </section>
  )
  const kpis = (premium || !estilo) && <div className="kpis">
    <button className="kpi vermelho" onClick={() => ir('#caixa/atrasados')}><span>Atrasados</span><b>{atrasados.length}</b></button>
    <button className="kpi azul" onClick={() => ir('#caixa/abertos')}><span>Em andamento</span><b>{andamento.length}</b></button>
    <button className="kpi verde" onClick={() => ir('#chat')}><span>Online agora</span><b>{on.length}</b></button>
    <button className="kpi ouro" onClick={() => ir('#reunioes')}><span>Reuniões ativas</span><b>{ativas.length}</b></button>
  </div>
  const { ocupado: ocupMon, executar: execMon, Mensagens: MsgMon } = useAcao()
  const abrirI = (i: Item) => (premium ? ir('#item/' + i.id) : abrirFolha({ tipo: 'item', item: i }))
  const relatorio = <div className="rel-canto"><BotaoRelatorio gerar={(d) => {
    const r = relatorioItens(itens, d, premium ? 'Relatório da Sala de Comando' : 'Relatório geral', `${tituloChefe(eu)}${eu.nome ? ' · ' + eu.nome : ''}`)
    const rr = relatorioReunioes(reunioes, d)
    return { ...r, numeros: [...r.numeros, { rotulo: 'Reuniões', valor: rr.numeros[0].valor }], secoes: [...r.secoes, ...rr.secoes] }
  }} /></div>
  const lista = (
    <section className="bloco mesa-lista">
      <h2>{chefe ? (estilo && fila.length < meusAbertos.length ? (temCentral(eu) ? 'Outros comandos' : 'Outros comandos e monitoramentos') : temCentral(eu) ? 'Comandos em aberto' : 'Meus comandos e monitoramentos') : estilo && fila.length < abertos.length ? 'Outros comandos e tarefas' : 'Comandos e Tarefas'} <small>{fila.length + pedidosFila.length}</small></h2>
      {chefe && (() => { const c = resumoCiencia(itens, eu.id); return c.total > 0 && <p className={'ci-resumo' + (c.pendentes ? ' pend' : '')}>Ciência dos seus comandos: <b>{c.comTodos} de {c.total}</b> com ciência de todos{c.pendentes ? ` · ${c.pendentes} com ciência pendente` : ''}</p> })()}
      {!fila.length && !pedidosFila.length && <button className="fx-vazio" onClick={() => ir('#novo')}>{chefe ? 'Nenhum comando seu em aberto.' : 'Nada em aberto.'}<small>Toque para criar</small></button>}
      <div className="mesa-rola">{pedidosFila.map((p) => (
        <div key={'ped-' + p.dest + p.id} className="monitorado"><span className="monitorado-tag">{pedidosSec.daSuper(p) ? 'Super secretaria · pedido para você' : 'Monitorando · pedido entre secretarias'}</span>
          <button type="button" className={'item' + (pedidosSec.daSuper(p) ? ' urg' : '') + (p.prazo && p.prazo < agora ? ' atr' : '')} onClick={verPedidos}>
            <span className="l1">{pedidosSec.daSuper(p) && <span className="tag u">SUPER SECRETARIA</span>}{p.prazo && p.prazo < agora && <span className="tag a">ATRASADO</span>}<span className="tag">Pedido</span></span>
            <strong>{p.titulo}</strong>
            <small>{p.de_nome} → {pedidosSec.nomeOrg(p.dest, p)}{p.para_nome ? ` · aos cuidados de ${p.para_nome}` : ''} · prazo {quando(p.prazo)}</small>
          </button></div>))}
      {fila.slice(0, premium ? 50 : 30).map((i) => monitoro(i)
        ? <div key={i.id} className="monitorado"><span className="monitorado-tag">Monitorando · tarefa da equipe</span><CartaoItem i={i} abrir={() => abrirI(i)} /></div>
        : <CartaoItem key={i.id} i={i} abrir={() => abrirI(i)} />)}</div>
      {resolvidas.length > 0 && <div className="resolvidas">
        <h3>Resolvidas</h3>
        {resolvidas.map((i) => <button key={i.id} type="button" className="resolvida" onClick={() => abrirI(i)}>
          <b>{i.titulo}</b>
          <small>Resolvida por <strong>{i.fechamento?.nome}</strong>{i.fechamento?.em ? ` · ${quando(i.fechamento.em)}` : ''}</small>
          {i.fechamento?.texto && <span>{i.fechamento.texto}</span>}
        </button>)}
      </div>}
      {!premium && <div className="mesa-pe">{(chefe ? meusAbertos : abertos).length > (estilo ? 4 : 12) && <button className="quieto" onClick={() => ir('#caixa/abertos')}>Ver todos ({(chefe ? meusAbertos : abertos).length})</button>}{relatorio}</div>}
    </section>
  )
  const equipe = chefe && (
    <section className="bloco mesa-lista mesa-equipe">
      <h2>Tarefas da equipe <small>{daEquipe.length}{daEquipe.some((i) => atrasado(i, agora)) ? ` · ${daEquipe.filter((i) => atrasado(i, agora)).length} atrasados` : ''}</small></h2>
      <MsgMon />
      {!daEquipe.length && <button className="fx-vazio" onClick={() => abrirFolha({ tipo: 'lista', titulo: 'Tarefas da equipe', linhas: [], vazio: 'Nenhuma tarefa da equipe em aberto.', atalho: { t: 'Ver em Demandas', ir: '#caixa/abertos' } })}>Nenhuma tarefa da equipe em aberto.<small>Toque para abrir</small></button>}
      <div className="mesa-rola">{daEquipe.slice(0, premium ? 50 : 30).map((i) => (
        <div key={i.id} className="tarefa-equipe">
          <CartaoItem i={i} abrir={() => abrirI(i)} />
          {veTudo && <button type="button" className="mini monitorar-btn" disabled={ocupMon} onClick={() => void execMon(() => monitorar(i, eu, true))}>Monitorar</button>}
        </div>
      ))}</div>
      {daEquipe.length > (estilo ? 4 : 12) && <div className="mesa-pe"><button className="quieto" onClick={() => ir('#caixa/abertos')}>Ver todos ({daEquipe.length})</button></div>}
    </section>
  )
  const lado = <>
    {estilo && <div className="pe-agenda-pc"><AgoraEAgenda eu={eu} membros={membros} reunioes={reunioes} titulo={`Agenda do ${tituloChefe(eu)}`} cartao={estilo === 'cartao'} /></div>}
    {!estilo && <section className="bloco">
      <h2>Equipe online</h2>
      <EquipeOnline pessoas={on.filter((m) => m.id !== eu.id)} ir={ir} />
    </section>}
    {ativas.length > 0 && !estilo && (
      <section className="bloco">
        <h2>Reuniões ativas</h2>
        {ativas.map((r) => <button key={r.id} className={'item reuniao-mini ' + cartao(r)} onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong><small>{quando(r.quando)} · {r.criador_nome}</small></button>)}
      </section>
    )}
    {obras.length > 0 && (
      <section className={'bloco' + (estilo ? ' so-desktop-bloco' : '')}>
        <h2>Obras em destaque</h2>
        {obras.slice(0, premium ? 20 : 3).map((i) => (
          <button key={i.id} className="item obra" onClick={() => ir('#item/' + i.id)}>
            <strong>{i.titulo}</strong><small>{i.local ? i.local + ' · ' : ''}Resp.: {i.responsavel_nome || 'sem responsável'} · {andamentoDe(i)}</small>{contaEtapas(i.etapas).total > 0 && <Barra pct={percentual(i)} />}
          </button>
        ))}
      </section>
    )}
    {premium && setores.size > 0 && (
      <section className="bloco">
        <h2>Por setor</h2>
        <table className="tabela"><thead><tr><th>Setor</th><th>Abertos</th><th>Atrasados</th><th>Resolvidos</th></tr></thead>
          <tbody>{[...setores].sort(([a], [b]) => a.localeCompare(b, 'pt-BR')).map(([s, v]) => <tr key={s} className="clicavel" onClick={() => ir('#caixa/abertos')}><td>{s}</td><td>{v.abertos}</td><td className={v.atrasados ? 'alerta' : ''}>{v.atrasados}</td><td>{v.resolvidos}</td></tr>)}</tbody></table>
      </section>
    )}
  </>
  const operacao = <>
    {veTudo && <TimeOperacao premium={premium} />}
    {veTudo && <InspecaoResumo premium={premium} />}
  </>

  if (premium) return (
    <Arrastavel chave="premium"><div className="premium">
      <ReuniaoAgora eu={eu} reunioes={reunioes} ir={ir} />
      {topo}{resumoDia}{anel}{kpis}{relatorio}
      {pendentes.map((r) => <CartaoReuniao key={r.id} r={r} eu={eu} ir={ir} />)}
      <MeusBlocos eu={eu} />
      {(ehChefe(eu.tipo) || eu.dono) && <CardAlfabetizacao ir={ir} />}
      <div className="colunas"><div>{veTudo && <Radar eu={eu} itens={itensChefe} ir={ir} />}{operacao}{lista}{equipe}</div><div>{lado}</div></div>
    </div></Arrastavel>
  )
  /* "Mesa": no celular é uma coluna só; no computador vira 3 colunas que cabem na tela, sem rolar a página.
     Cada bloco pode ser arrastado, maximizado ou tirado (com senha); "＋ Adicionar" põe qualquer dado (30/11). */
  const T = tituloChefe(eu)
  const podeCartao = eu.adm || eu.dono || ehChefe(eu.tipo)
  // Dados públicos: dentro de uma secretaria com área (SEMED = Educação, SMS = Saúde), todos veem só a área dela,
  // até o dono (pedido do dono 06/12). Tudo junto só no Gabinete do Prefeito/Governador.
  const areaOrg = areaCentral
  const dadosTodos = areaOrg == null
  // Pedido do dono (06/12): páginas 1 a 3 só com as telas operacionais dos chefes. Da página 4 em diante, os
  // Dados públicos (e o que vier depois): recursos e contas (B1-07), alertas de saúde (B1-09) e os quadros das fontes.
  // A alfabetização (B1-01) fica no quadro "Dados do IBGE".
  // no celular não há página 4: os alertas ficam na tela única (B3-07: celular só para agir)
  const verSaude = dadosTodos || ((eu.tipo === 'secretario' || eu.dono) && areaOrg === 'saude')
  // B3-07 (dono 07/12): no celular a tela é outra, só para agir (3 modelos, escolha em Configurações)
  // 11/12: o "Abrir" e o "Ver" da lista do celular abrem a folha do item; sem a folha aqui, o toque não fazia nada
  // Dono 24/12 0h50: a página principal em tela cheia (Estrada, Origem, Um por vez); Cartões é o painel de antes, inteiro
  const comInicio = Boolean(quadro) && quadro!.layout !== 'cartoes' && !comBlocos(quadro!.layout) && pagina === 1
  const inicio = comInicio && !celular && comNumeros(quadro!.layout) ? <InicioEmCena quadro={quadro!} eu={eu} itens={chefe ? meusAbertos : abertos} central={comCentral} reunioes={reunioes} ir={ir} palavra={chefe ? COMANDO : TAREFA} pct={n.pct} podeMandar={(veTudo && !eu.visita) || Boolean(eu.adm)}
    pedidos={pedidosFila.length} verPedidos={() => dispatchEvent(new CustomEvent('nt-ver-bloco', { detail: 'pedidos' }))} /> : comInicio ? <Inicio quadro={quadro!} eu={eu} itens={chefe ? meusAbertos : abertos} membros={membros} central={comCentral} reunioes={reunioes} ir={ir} celular={celular} palavra={chefe ? COMANDO : TAREFA} pct={n.pct} entregas7={entregas7} podeMandar={(veTudo && !eu.visita) || Boolean(eu.adm)}
    pedidos={pedidosFila.length} verPedidos={() => { if (celular) { escolherLayoutInicio('cartoes'); setTimeout(verPedidos, 400) } else dispatchEvent(new CustomEvent('nt-ver-bloco', { detail: 'pedidos' })) }}
    avisos={celular && (ehChefe(eu.tipo) || eu.dono) ? <><AlertasRecursos eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} />{verSaude && <AlertasRecursos tipo="saude" eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} />}</> : undefined} /> : undefined
  const botaoLayout = quadro && pagina === 1 && !celular ? <BotaoLayout layout={quadro.layout} /> : undefined
  // dono 24/12 9h20: a página 1 também mostra os blocos dela no estilo novo (Palco, Mural e Índice)
  const palcoDaPagina1 = quadro && pagina === 1 && comBlocos(quadro.layout) ? { ...quadro, layout: quadro.layout, botaoLayout } : undefined
  if (celular && inicio) return <>{inicio}<FolhaDetalhe eu={eu} membros={membros} ir={ir} /></>
  if (celular) return <>
    <InicioCelular botaoLayout={botaoLayout} eu={eu} itens={itens} membros={membros} online={online} reunioes={reunioes} ir={ir} nomeOrg={nomeOrg} alertasTodas={dadosTodos} verSaude={Boolean(verSaude)} />
    <FolhaDetalhe eu={eu} membros={membros} ir={ir} />
  </>
  // Dono 08/12: uma página exclusiva para cada dado (4 IBGE, 5 Emendas...). Os avisos vão para a página do dado a que se referem.
  const ALERTAS_DA_PAGINA: Record<string, string[]> = { emendas: ['emendas'], transferencias: ['transferencias_federais'], convenios: ['convenios_federais'], siconfi: ['siconfi'], repasses: ['repasses_estado'], assistencia: ['cadunico'], cauc: ['cauc'], obras: ['obras_federais'], emendaspix: ['emendas_pix'], cvli: ['cvli_bairros'], aprendizagem: ['educacao_aprendizagem'], contasmandato: ['contas_mandato'], chuva: ['chuva_defesa_civil'] }
  const paginasDados = dados?.fontes.map((f) => ({ id: f.id, nome: f.nome, assunto: f.assunto, no: dados.pagina(f.id, <div className="pd-alertas">
      {ALERTAS_DA_PAGINA[f.id] && <AlertasRecursos eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} fontes={ALERTAS_DA_PAGINA[f.id]} />}
      {SAUDE_PAGINA[f.id] && verSaude && <AlertasRecursos tipo="saude" eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} fontes={SAUDE_PAGINA[f.id]} />}
    </div>) }))
  const pecas: Peca[] = [
    ...(minhasReunioesAgora(eu, reunioes).length ? [{ id: 'reuniao-agora', titulo: 'Reunião acontecendo agora', col: 'resumo' as const, no: <ReuniaoAgora eu={eu} reunioes={reunioes} ir={ir} solta /> }] : []),
    // cada pedaço do topo é um bloco solto (02/12: nada geminado)
    ...(estilo ? PARTES_TOPO[estilo].map((t) => ({ id: 'topo-' + t.id, titulo: t.titulo, col: 'resumo' as const, no: topoParte(t.id) })) : [{ id: 'topo', titulo: 'Números', col: 'resumo' as const, fixa: true, no: topo }]),
    { id: 'cockpit', titulo: 'O que pede você', col: 'meio', primeiro: true, no: resumoDia },
    // dono 25/12: quem ficou de fazer uma ata vê na primeira página; o chefe acompanha as reuniões da Central e quem faz cada ata
    ...(atasParaFazer(eu.id, reunioes).length ? [{ id: 'ata-para-fazer', titulo: 'Você faz a ata', col: 'meio' as const, primeiro: true, no: <AtasParaFazer eu={eu} reunioes={reunioes} ir={ir} /> }] : []),
    ...(comCentral ? [{ id: 'reunioes-central', titulo: 'Reuniões da Central', col: 'meio' as const, no: <ReunioesDaCentral eu={eu} reunioes={reunioes} membros={membros} ir={ir} /> }] : []),
    // B2-15: telas de chefe que o Time ADM liberou para esta pessoa acompanhar
    ...(acessosTela.length ? [{ id: 'telas-chefe', titulo: 'Telas que você acompanha', col: 'meio' as const, primeiro: true, no: <BotoesTelasChefe acessos={acessosTela} ir={ir} /> }] : []),
    // B2-06: comandos que eu enviei para o time (quem manda: chefes, secretários e gabinetes)
    ...(['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete'].includes(eu.tipo) ? [{ id: 'meus-comandos', titulo: 'Meus comandos', col: 'meio' as const, no: <><MeusComandos eu={eu} itens={itens} ir={ir} /><QuemVeMinhaTela uid={eu.id} /></> }] : []),
    // B2-27: diligências de auditoria (só o chefe: Secretário(a), topo e dono)
    ...(veTudo || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo) ? [{ id: 'diligencias', titulo: 'Diligências de auditoria', col: 'meio' as const, no: <Diligencias ir={ir} /> }] : []),
    // B2-17 (Modelo C): o gabinete na tela do chefe (Prefeito/Governador, Vice, Secretário)
    ...(['prefeito', 'vice_prefeito', 'secretario'].includes(eu.tipo) && !eu.visita ? [{ id: 'meu-gabinete', titulo: 'Meu gabinete', col: 'meio' as const, no: <MeuGabinete eu={eu} itens={itens} membros={membros} online={online} ir={ir} /> }] : []),
    // B2-05: comandos do chefe acima (Prefeito, Vice, Governador, Secretário); quem está no topo não recebe comando
    ...(!['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo) ? [{ id: 'chefe-mandou', titulo: eu.tipo === 'secretario' ? `${cargoChefe()} me mandou` : 'Chefe me mandou', col: 'meio' as const, no: <ChefeMandou eu={eu} itens={itens} membros={membros} ir={ir} /> },
      // B2-08: comandos do Gabinete (do Prefeito/Governador ou do Secretário) num cartão à parte
      { id: 'gabinete-mandou', titulo: 'Gabinete me mandou', col: 'meio' as const, no: <ChefeMandou de="gabinete" eu={eu} itens={itens} membros={membros} ir={ir} /> }] : []),
    { id: 'ritmo', titulo: 'Ritmo de hoje', col: 'resumo', primeiro: true, no: anel },
    ...(kpis ? [{ id: 'kpis', titulo: 'Números da semana', col: 'resumo' as const, no: kpis }] : []),
    ...(veTudo && !estilo ? [{ id: 'radar', titulo: `Radar do ${T}`, col: 'resumo' as const, no: <Radar eu={eu} itens={itensChefe} ir={ir} /> }] : []),
    { id: 'pedidos', titulo: 'Pedidos de outras secretarias', col: 'resumo', no: <PedidosExternos eu={eu} ir={ir} /> },
    ...(!estilo && pendentes.length ? [{ id: 'convocacoes', titulo: 'Convites de reunião', col: 'resumo' as const, no: <>{pendentes.map((r) => <CartaoReuniao key={r.id} r={r} eu={eu} ir={ir} />)}</> }] : []),
    { id: 'lista', titulo: chefe ? (temCentral(eu) ? 'Comandos em aberto' : 'Meus comandos e monitoramentos') : 'Comandos e Tarefas', col: 'meio', no: lista },
    ...(equipe ? [{ id: 'equipe', titulo: 'Tarefas da equipe', col: 'meio' as const, no: equipe }] : []),
    ...(estilo ? [{ id: 'lado', titulo: `Agenda do ${T}`, col: 'lado' as const, no: <div className="pe-agenda-solta"><AgoraEAgenda eu={eu} membros={membros} reunioes={reunioes} titulo={`Agenda do ${T}`} cartao={estilo === 'cartao'} /></div> }] : []),
    ...(!estilo ? [{ id: 'online', titulo: 'Equipe online', col: 'lado' as const, no: <section className="bloco"><h2>Equipe online</h2><EquipeOnline pessoas={on.filter((m) => m.id !== eu.id)} ir={ir} /></section> }] : []),
    ...(ativas.length > 0 && !estilo ? [{ id: 'reunioes-ativas', titulo: 'Reuniões ativas', col: 'lado' as const, no: <section className="bloco"><h2>Reuniões ativas</h2>{ativas.map((r) => <button key={r.id} className={'item reuniao-mini ' + cartao(r)} onClick={() => ir('#reuniao/' + r.id)}><strong>{r.assunto}</strong><small>{quando(r.quando)} · {r.criador_nome}</small></button>)}</section> }] : []),
    ...((eu.tipo === 'secretario' || eu.tipo === 'gabinete') ? [{ id: 'ranking-dir', titulo: 'Ranking das diretorias', col: 'lado' as const, no: <RankingDiretorias itens={itens} membros={membros} /> }] : []),
    ...(obras.length > 0 ? [{ id: 'obras', titulo: 'Obras em destaque', col: 'lado' as const, no: <section className={'bloco' + (estilo ? ' so-desktop-bloco' : '')}><h2>Obras em destaque</h2>{obras.slice(0, 3).map((i) => <button key={i.id} className="item obra" onClick={() => ir('#item/' + i.id)}><strong>{i.titulo}</strong><small>{i.local ? i.local + ' · ' : ''}Resp.: {i.responsavel_nome || 'sem responsável'} · {andamentoDe(i)}</small>{contaEtapas(i.etapas).total > 0 && <Barra pct={percentual(i)} />}</button>)}</section> }] : []),
    // Cartão mãe "Time em Campo" (dono 07/12, Modelo A): formulários das equipes, nasce na página 2
    ...(veTudo || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo) ? [{ id: 'time-em-campo', titulo: 'Time em Campo', col: 'meio' as const, pagina: 2, no: <CartaoTimeEmCampo todas={dadosTodos} ir={ir} /> }] : []),
    ...(veTudo ? [{ id: 'operacao', titulo: 'Time Resolve · Chamados', col: 'lado' as const, no: <TimeOperacao /> }, { id: 'inspecao', titulo: 'Time em Campo · Inspeção', col: 'lado' as const, no: <InspecaoResumo /> }] : []),
    ...(celular && (ehChefe(eu.tipo) || eu.dono) ? [{ id: 'recursos', titulo: 'Recursos e contas', col: 'lado' as const, no: <AlertasRecursos eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} /> }] : []),
    ...(celular && verSaude ? [{ id: 'alertas-saude', titulo: 'Alertas de saúde', col: 'lado' as const, no: <AlertasRecursos tipo="saude" eu={eu} todas={dadosTodos} nomeOrg={nomeOrg ?? ''} /> }] : []),
    ...blocosSoltos.map((b) => ({ id: 'bloco-' + b.id, titulo: b.titulo, col: 'lado' as const, no: <BlocoSolto b={b} /> })),
    ...(podeCartao ? [{ id: 'novo-cartao', titulo: 'Novo cartão', col: 'lado' as const, no: <AddCartao /> }] : []),
    ...(comBanco ? Object.keys(cfgPainel.banco ?? {}).filter((k) => { const b = itemBanco(k, cfgPainel.banco?.[k]?.titulo); return b && servePara(b, areaOrg, cargoBanco(eu.tipo), ehEstado()) }).map((k) => {
      const b = itemBanco(k, cfgPainel.banco?.[k]?.titulo)!; const botao = BOTOES.includes(b)
      return { id: 'bk-' + k, titulo: botao ? b.titulo : tituloCartao(k, b.titulo), col: (b.col ?? (botao ? 'resumo' : 'lado')) as Peca['col'], no: <BancoPeca id={k} /> }
    }) : []),
    ...((eu.adm || eu.dono) ? [{ id: 'complementos', titulo: 'Complementos do painel', col: 'lado' as const, no: <AddComplementos /> }] : []),
  ]
  const topoBanco = Boolean(todas) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo)
  const serveBanco = comBanco ? (b: Parameters<typeof servePara>[0]) => servePara(b, areaOrg, cargoBanco(eu.tipo), ehEstado()) : undefined
  return (
    <BancoDados base={{ eu, itens, itensCentral: todosItens, membros, reunioes, online, ir, todas: topoBanco, area: areaOrg, nomeOrg: nomeOrg ?? '' }}>
    <MesaEditavel area={areaCentral} inicio={inicio} quadroInicio={pagina === 1 ? quadro : undefined} palco={palco ?? palcoDaPagina1} botaoLayout={palco ? <BotaoLayoutPaginas layout={palco.layout} /> : botaoLayout} banco={serveBanco} pagina={pagina} central={comCentral ? <SalaGestao topo={topoBanco} eu={eu} itens={todosItens} reunioes={reunioes} ir={ir} area={areaCentral} membros={membros} nomeOrg={nomeOrg ?? ''} podeMetas={Boolean(eu.dono) || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo) || eu.tipo === 'secretario'} /> : undefined} paginasDados={paginasDados} pecas={pecas} todas={Boolean(todas)} executivo={['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario'].includes(eu.tipo)} nomeOrg={nomeOrg ?? ''} colClasse={{ meio: equipe ? 'com-equipe' : '' }}
      classe={'mesa' + (estilo ? ' mesa-' + estilo : ' mesa-classico')}
      depois={<FolhaDetalhe eu={eu} membros={membros} ir={ir} />} />
    </BancoDados>
  )
}
