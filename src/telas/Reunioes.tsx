import { abrirNaFoto, filmeDosAnexos, noToque } from '../lib/filmeFotos'
import { CenaDaReuniao } from './CenaDoItem'
import { Ajuda } from './Ajuda'
import { TopoDaAta, TopoDaReuniao } from './fone/Completa'
import { pedirSenha } from './PedirSenha'
import { BotaoCentral, nomeQuem, VigiarNoCartao } from './NaCentral'
import { lerReuniao, temCentral } from '../lib/central'
import { daCentral, nomeDaReuniao } from '../lib/ata'
import { lerDecisao, separarDecisoes } from '../lib/arvore'
import { datasAte } from '../lib/metaCentral'
import { useGestaoViva } from './gestaoViva'
import './reunioes-palco.css'
import { useState, type ReactNode } from 'react'
import { OpcoesDoItem } from './fone/Escolha'
import { maiuscula } from '../lib/inicio'
import { useOrbita } from './fone/Orbita'
import { criarReuniao, excluirReuniao, iniciarReuniao, mudarReuniao, remarcarReuniao, responderReuniao } from '../lib/dados'
import { OndeReuniao } from './OndeReuniao'
import { veioDeNovaSala } from '../lib/salasAoVivo'
import { abreLink, ehLinkDaSala, linkDaReuniao, linkDaSala, modoDe, temSala } from '../lib/salaVideo'
import { acimaDe, cartao, doCampo, paraCampo, podeMarcar, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { Icone } from '../icones'
import { Avatar, EscolherPessoas, Titulo, useAcao } from '../ui'
import { enviarVarios } from '../lib/dados'
import { INST, no, ORG } from '../lib/firebase'
import { set as dbSet } from 'firebase/database'
import { CartaoReuniao } from './Painel'
import { DecisoesDaAta, FazerAta, QuemFazAta, querMarcar, TrocarQuemFazAta } from './Ata'
import { AgendaOficial, NovoCompromisso, podeNaAgenda, relatorioAgenda, tirarCompromisso, useAgenda } from './AgendaOficial'
import { deCompromisso } from '../lib/naAgenda'
import './reunioes-mosaico.css'
import { BotaoRelatorio, relatorioReunioes } from './Relatorio'
import type { PreReuniao } from './ComandoVoz'
import { NaAgendaA } from './NaAgenda'
import { LinkDaReuniao } from './LinkDaReuniao'
import { deReuniao } from '../lib/naAgenda'
import { emOutroDia } from '../lib/reuniaoData'
import { comPauta, PassarOuTrocar, PautaDaReuniao, PedidoDeTroca, type Gestao } from './PautaDaReuniao'
import { DataMudou, IniciarOutroDia } from './DataDaReuniao'

/** Reunião falada no botão Criar (Por voz, 14/12): chega pronta e abre o formulário preenchido. */
function lerPreReuniao(): PreReuniao | undefined {
  try { const x = sessionStorage.getItem('pre_reuniao'); sessionStorage.removeItem('pre_reuniao'); return x ? (JSON.parse(x) as PreReuniao) : undefined } catch { return undefined }
}

const STATUS: Record<string, string> = { convidado: 'aguardando resposta', pedido: 'pediu para participar', ciente: 'ciente', aceito: 'aceitou', recusado: 'recusou', participando: 'participando' }

/** Dono 27/12: quem chega pelo endereço antigo da aba Reunião da Central abre Reuniões já nas das metas. */
export const FILTRO_REUNIOES = 'nt_filtro_reunioes'
type Filtro = 'todas' | 'metas'
const lerFiltro = (): Filtro => { try { const x = sessionStorage.getItem(FILTRO_REUNIOES); sessionStorage.removeItem(FILTRO_REUNIOES); return x === 'metas' ? 'metas' : 'todas' } catch { return 'todas' } }
const DIA_MS = 864e5
const horaDe = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })
const diaDe = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
const diaCurto = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit' })
const semanaCurta = (t: number) => maiuscula(new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'short' }).replace('.', ''))

/*
 * Reuniões numa página só (dono 27/12: "a gente tem praticamente 2 páginas de reuniões... está meio confuso"; escolheu o modelo Palco).
 * As reuniões do time e as das metas ficam aqui; a aba Reunião da Central saiu. Um só Marcar reunião, uma só pauta e uma só
 * apresentação (as da própria reunião), e a decisão vira comando pela ata. "Das metas" só os chefes veem.
 */
export function Reunioes({ eu, reunioes, membros, online, ir, itens = [], adm = false, gestao }: { eu: Membro; reunioes: Reuniao[]; membros: Membro[]; online: Set<string>; ir: (h: string) => void; itens?: Item[]; adm?: boolean; /** só para quem vê as metas (os chefes) */ gestao?: Gestao }) {
  const [pre] = useState(lerPreReuniao), orbita = useOrbita()
  const [comSala] = useState(veioDeNovaSala)
  const [nova, setNova] = useState(() => Boolean(pre) || comSala || querMarcar())
  const chefe = Boolean(gestao)
  const [filtro, setFiltro] = useState<Filtro>(() => (chefe ? lerFiltro() : 'todas'))
  const ver = (r: Reuniao) => filtro === 'todas' || daCentral(r)
  const abertas = reunioes.filter((r) => r.status !== 'encerrada' && ver(r)).sort((a, b) => a.quando - b.quando)
  const encerradas = reunioes.filter((r) => r.status === 'encerrada' && ver(r)).sort((a, b) => b.quando - a.quando)
  if (nova) return <NovaReuniao eu={eu} membros={membros} online={online} fim={() => setNova(false)} pre={pre} comSala={comSala} gestao={gestao} itens={itens} />
  const status = (r: Reuniao) => [r.criador_nome, r.participantes?.[eu.id] && STATUS[r.participantes[eu.id].status]].filter(Boolean).join(' · ')
  // dono 28/12: dois botões de relatório na mesma tela confundiam; cada um diz de que é
  const relatorio = <BotaoRelatorio rotulo={<><Icone n="documento" t={15} /> Relatório das reuniões</>} gerar={(d) => relatorioReunioes(reunioes, d)} />
  const filtros = chefe ? <div className={orbita ? 'orb-pilulas' : 'rp-filtro'} role="group" aria-label="Quais reuniões">{([['todas', 'Todas'], ['metas', 'Das metas']] as const).map(([id, nome]) => <button key={id} type="button" aria-pressed={filtro === id} className={filtro === id ? 'on' : undefined} onClick={() => setFiltro(id)}>{nome}</button>)}</div> : null
  const prometido = chefe ? prometidoDe(abertas[0] ?? encerradas[0], reunioes, itens) : null
  if (!orbita) return <Palco eu={eu} abertas={abertas} encerradas={encerradas} reunioes={reunioes} itens={itens} membros={membros} adm={adm} gestao={gestao} ir={ir} filtros={filtros} relatorio={relatorio} marcar={() => setNova(true)} status={status} vazio={filtro === 'metas' ? 'Nenhuma reunião das metas marcada. O dia e a hora são seus.' : 'Nenhuma reunião marcada.'} />
  // dono 28/12: no celular, o Mosaico. A próxima grande em cima; as outras, a agenda e as atas em quadrados; tudo à vista, sem "Mais"
  return <Mosaico eu={eu} abertas={abertas} encerradas={encerradas} reunioes={reunioes} ir={ir} status={status} filtros={filtros} prometido={prometido} marcar={() => setNova(true)} vazio={filtro === 'metas' ? 'Nenhuma reunião das metas marcada.' : 'Nenhuma reunião marcada.'} />
}

const DIA0 = (t: number) => { const d = new Date(new Date(t).toLocaleString('en-US', { timeZone: 'America/Maceio' })); d.setHours(0, 0, 0, 0); return d.getTime() }
/** "AMANHÃ · SEG 28 DEZ": quando é, em poucas letras. */
function quandoCurto(r: Reuniao) {
  const dias = Math.round((DIA0(r.quando) - DIA0(Date.now())) / DIA_MS)
  const rel = r.status === 'ativa' ? 'AGORA' : dias <= 0 ? 'HOJE' : dias === 1 ? 'AMANHÃ' : `EM ${dias} DIAS`
  const d = new Date(r.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '').replace(',', '').replace(/ de /g, ' ')
  return `${rel} · ${d.toUpperCase()}`
}
const diaMesHora = (t: number) => `${new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'short' }).replace('.', '').replace(' de ', ' ')} ${horaDe(t)}`

/** Celular, desenho Mosaico (dono 28/12). As mesmas funções de antes: próxima com Abrir a pauta e Fazer a ata, as outras marcadas,
 * a agenda oficial (pôr no celular, tirar, marcar), as atas, os dois relatórios e o filtro Das metas. Os botões pequenos são só ícone, com o "?". */
function Mosaico({ eu, abertas, encerradas, reunioes, ir, status, filtros, prometido, marcar, vazio }: { eu: Membro; abertas: Reuniao[]; encerradas: Reuniao[]; reunioes: Reuniao[]; ir: (h: string) => void; status: (r: Reuniao) => string; filtros: ReactNode; prometido: ReturnType<typeof prometidoDe>; marcar: () => void; vazio: string }) {
  const agenda = useAgenda(), podeAgenda = podeNaAgenda(eu)
  const hoje0 = DIA0(Date.now()), compromissos = agenda.filter((c) => c.quando >= hoje0)
  const [compromisso, setCompromisso] = useState(false), [atas, setAtas] = useState(false), [aberto, setAberto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const r = abertas[0]
  if (compromisso) return <NovoCompromisso eu={eu} fim={() => setCompromisso(false)} />
  const sua = (x: Reuniao) => x.ata_de?.id === eu.id && x.status !== 'encerrada'
  return (
    <div className="rm">
      {filtros && <div className="rm-topo">{filtros}</div>}
      <Mensagens />
      <div className="rm-grade">
        {r ? <section className="rm-destaque">
          <span className="rm-quando">{quandoCurto(r)}</span>
          <b className="rm-hora">{horaDe(r.quando)}</b>
          <p className="rm-nome">{nomeDaReuniao(r.assunto)}{prometido && prometido.l.length > 0 && <span className="rm-prom"> {prometido.feitas}/{prometido.l.length}</span>}</p>
          <p className="rm-sub">{r.local || status(r)}</p>
          <div className="rm-acoes"><button type="button" className="rm-pauta" onClick={() => ir('#reuniao/' + r.id)}>Abrir a pauta<Ajuda chave="g1-orb-pauta" /></button>{sua(r) && <button type="button" className="rm-ata" onClick={() => ir('#reuniao/' + r.id)}>Fazer a ata</button>}</div>
        </section> : <section className="rm-destaque rm-vazio"><p className="rm-nome">{vazio}</p></section>}
        {abertas.slice(1).map((x) => <button key={x.id} type="button" className="rm-q" onClick={() => ir('#reuniao/' + x.id)}><b>{diaMesHora(x.quando)}</b><span>{nomeDaReuniao(x.assunto)}{sua(x) ? ' · sua ata' : ''}</span></button>)}
        {compromissos.length ? compromissos.map((c) => <div key={c.id} className="rm-q rm-ag">
          <button type="button" className="rm-q-toque" aria-expanded={aberto === c.id} onClick={() => setAberto(aberto === c.id ? '' : c.id)}><b>{diaMesHora(c.quando)}</b><span>{c.titulo}</span></button>
          {aberto === c.id && <span className="rm-q-mais"><small>{c.tipo}{c.local ? ` · ${c.local}` : ''}</small><NaAgendaA evento={deCompromisso(c)} />{podeAgenda && <button type="button" className="mini" disabled={ocupado} title="Tirar da agenda" onClick={() => void executar(() => tirarCompromisso(c))}>✕</button>}</span>}
        </div>) : <div className="rm-q rm-ag rm-apagado"><b>Agenda</b><span>sem compromissos</span></div>}
        <button type="button" className="rm-q rm-apagado" aria-expanded={atas} disabled={!encerradas.length} onClick={() => setAtas(!atas)}><b>Atas</b><span>{encerradas.length ? `${encerradas.length} ${encerradas.length === 1 ? 'encerrada' : 'encerradas'}` : 'nenhuma'}</span></button>
        {atas && encerradas.map((x) => <button key={x.id} type="button" className="rm-q rm-apagado" onClick={() => ir('#reuniao/' + x.id)}><b>{diaMesHora(x.quando)}</b><span>{nomeDaReuniao(x.assunto)}</span></button>)}
      </div>
      <div className="rm-barra">
        <BotaoRelatorio classe="rm-ic" aria="Relatório das reuniões" rotulo={<Icone n="documento" t={20} />} gerar={(d) => relatorioReunioes(reunioes, d)} />
        <button type="button" className="rm-mais" aria-label="Nova reunião" onClick={marcar}><Icone n="mais" t={22} /><Ajuda chave="g5-reu-nova" /></button>
        <span className="rm-vao" />
        {podeAgenda && <button type="button" className="rm-mais rm-ouro" aria-label="Novo compromisso" onClick={() => setCompromisso(true)}><Icone n="mais" t={22} /><Ajuda chave="g5-reu-compromisso" /></button>}
        <BotaoRelatorio classe="rm-ic rm-ouro" aria="Relatório da agenda" rotulo={<Icone n="documento" t={20} />} gerar={relatorioAgenda(agenda)} />
      </div>
    </div>
  )
}

/** O combinado nas reuniões passadas da mesma meta (ou de todas as metas): o que foi cumprido e o que venceu. Vem dos comandos que a ata mandou. */
function prometidoDe(r: Reuniao | undefined, reunioes: Reuniao[], itens: Item[]) {
  if (!r || !daCentral(r)) return null
  const daMeta = new Set(reunioes.filter((x) => (r.meta ? x.meta === r.meta : daCentral(x))).map((x) => x.id))
  const l = separarDecisoes(itens).antes.filter((i) => daMeta.has(i.da_reuniao?.id ?? ''))
  return { l, feitas: l.filter((i) => lerDecisao(i).k === 'cumprida').length, vencidas: l.filter((i) => lerDecisao(i).k === 'vencida') }
}

/** Quanto falta: o anel enche nos 7 dias antes da reunião e fica cheio quando ela começa. */
function Anel({ r }: { r: Reuniao }) {
  const agora = Date.now(), min = Math.round((r.quando - agora) / 6e4), ativa = r.status === 'ativa'
  const k = ativa ? 1 : Math.max(0.04, Math.min(1, 1 - (r.quando - agora) / (7 * DIA_MS))), c = 2 * Math.PI * 112
  const hoje = new Date(r.quando).toDateString() === new Date(agora).toDateString()
  const falta = ativa ? 'acontecendo agora' : min > 0 && min < 60 ? `daqui a ${min} min` : min >= 60 && hoje ? `hoje, daqui a ${Math.round(min / 60)} h` : hoje ? 'hoje' : min < 0 ? 'já passou da hora' : diaDe(r.quando)
  return (
    <div className={'rp-anel' + (ativa ? ' viva' : '')}>
      <svg viewBox="0 0 250 250" aria-hidden="true"><circle className="rp-trilho" cx="125" cy="125" r="112" /><circle className="rp-arco" cx="125" cy="125" r="112" strokeDasharray={`${(k * c).toFixed(1)} ${c.toFixed(1)}`} transform="rotate(-90 125 125)" /></svg>
      <div className="rp-anel-meio"><small>{falta}</small><b>{horaDe(r.quando)}</b>{!(min > 0 && min >= 60 * 24) || hoje ? <small>{diaDe(r.quando)}</small> : null}</div>
    </div>
  )
}

type PropsPalco = { eu: Membro; abertas: Reuniao[]; encerradas: Reuniao[]; reunioes: Reuniao[]; itens: Item[]; membros: Membro[]; adm: boolean; gestao?: Gestao; ir: (h: string) => void; filtros: ReactNode; relatorio: ReactNode; marcar: () => void; status: (r: Reuniao) => string; vazio: string }
/** Modelo Palco (tela grande): a próxima reunião em destaque, com a hora no anel; a pauta ao lado; as outras numa faixa embaixo. */
function Palco({ eu, abertas, encerradas, reunioes, itens, membros, adm, gestao, ir, filtros, relatorio, marcar, status, vazio }: PropsPalco) {
  const [qual, setQual] = useState<string | null>(null), [verEnc, setVerEnc] = useState(false), [verProm, setVerProm] = useState(false)
  const r = abertas.find((x) => x.id === qual) ?? abertas[0]
  const ps = r ? Object.values(r.participantes ?? {}) : [], meu = r?.participantes?.[eu.id]
  const prom = gestao ? prometidoDe(r, reunioes, itens) : null, feitas = prom?.feitas ?? 0, total = prom?.l.length ?? 0
  const outras = abertas.filter((x) => x !== r)
  return (
    <div className="rp">
      <Titulo sobre="AGENDA" titulo="Reuniões"><span className="linha-botoes">{filtros}{relatorio}<button className="primario" onClick={marcar}>+ Marcar reunião<Ajuda chave="g5-reu-nova" /></button></span></Titulo>
      {r ? <div className="rp-palco">
        <section className="rp-cena" aria-label="A próxima reunião">
          <span className="rp-marca">{daCentral(r) ? 'Reunião da meta' : cartao(r) === 'vermelho' ? 'Secretário(a)' : 'Inter-setor'}{meu && <i>{maiuscula(STATUS[meu.status])}</i>}</span>
          <Anel r={r} />
          <h2>{daCentral(r) ? nomeDaReuniao(r.assunto).replace(/^Reunião da meta: /, '') : r.assunto}</h2>
          <p className="rp-sub">{[r.local || (r.link ? 'Online' : ''), r.ata_de ? `${r.ata_de.id === eu.id ? 'Você faz' : r.ata_de.nome + ' faz'} a ata` : '', `${ps.length} ${ps.length === 1 ? 'pessoa' : 'pessoas'}`].filter(Boolean).join(' · ')}</p>
          <div className="rp-botoes">
            {r.link && <a className="btn primario" {...abreLink(r.link)}><Icone n="video" t={18} /> Entrar na reunião online</a>}
            {r.link && r.status !== 'encerrada' && <LinkDaReuniao r={r} />}
            <button type="button" className={r.link ? '' : 'primario'} onClick={() => ir('#reuniao/' + r.id)}>{meu?.status === 'convidado' ? 'Responder ao convite' : r.ata_de?.id === eu.id ? 'Fazer a ata' : 'Abrir a reunião e a ata'}<Ajuda chave="g5-reu-abrir" /></button>
            <VigiarNoCartao eu={eu} r={r} />
          </div>
        </section>
        <section className="rp-lado" aria-label="Pauta">
          {comPauta(r) ? <PautaDaReuniao r={r} eu={eu} membros={membros} adm={adm} reunioes={reunioes} itens={itens} gestao={gestao} />
            : <div className="rp-pauta-livre"><h2>Pauta</h2>{r.pauta ? <p className="descricao">{r.pauta}</p> : <p className="dica">Sem pauta escrita. Quem chamou põe a pauta na reunião.</p>}
              <div className="rp-gente">{Object.entries(r.participantes ?? {}).slice(0, 8).map(([id, p]) => <span key={id}><Avatar nome={p.nome} uid={id} />{p.nome.split(' ')[0]}<small data-status={p.status}>{STATUS[p.status]}</small></span>)}</div></div>}
          {prom && total > 0 && <div className="rp-prometido">
            <svg viewBox="0 0 44 44" role="img" aria-label={`${feitas} de ${total} cumpridas`}><circle className="rp-trilho" cx="22" cy="22" r="18" /><circle className="rp-feito" cx="22" cy="22" r="18" strokeDasharray={`${((feitas / total) * 113.1).toFixed(1)} 113.1`} transform="rotate(-90 22 22)" /></svg>
            <span><b>Prometido antes: {feitas} de {total} {feitas === 1 ? 'cumprida' : 'cumpridas'}</b><small>{prom.vencidas.length ? `${prom.vencidas.length === 1 ? 'Uma venceu' : `${prom.vencidas.length} venceram`}: ${prom.vencidas[0].titulo}${prom.vencidas[0].responsavel_nome ? `, com ${prom.vencidas[0].responsavel_nome.split(' ')[0]}` : ''}.` : 'Nada vencido.'}</small></span>
            <button type="button" aria-expanded={verProm} onClick={() => setVerProm(!verProm)}>{verProm ? 'Fechar' : 'Ver'}</button>
          </div>}
          {prom && verProm && <div className="rp-prometido-lista">{prom.l.map((i) => { const s = lerDecisao(i); return <button key={i.id} type="button" onClick={() => ir('#item/' + i.id)}><span><b>{i.titulo}</b><small>{i.responsavel_nome || 'Sem responsável'}</small></span><em className={'e-' + s.e}>{s.t}</em></button> })}</div>}
        </section>
      </div> : <div className="rp-vazio"><Icone n="reunioes" t={34} /><b>{vazio}</b><button type="button" className="primario" onClick={marcar}>+ Marcar reunião</button></div>}
      {(outras.length > 0 || encerradas.length > 0) && <nav className="rp-doca" aria-label="Outras reuniões">
        {outras.map((x) => <button key={x.id} type="button" className={daCentral(x) ? 'meta' : undefined} onClick={() => { setQual(x.id); setVerProm(false) }}>
          <b>{diaCurto(x.quando)}</b><span><strong>{semanaCurta(x.quando)}, {horaDe(x.quando)}{daCentral(x) ? ' · Meta' : ''}</strong><small>{nomeDaReuniao(x.assunto).replace(/^Reunião da meta: /, '')}</small><small>{status(x)}</small></span></button>)}
        {encerradas.length > 0 && <button type="button" className="rp-enc" aria-expanded={verEnc} onClick={() => setVerEnc(!verEnc)}>Encerradas e atas ({encerradas.length})</button>}
      </nav>}
      {verEnc && <div className="rp-encerradas">{encerradas.map((x) => <button key={x.id} type="button" className="item" onClick={() => ir('#reuniao/' + x.id)}><strong>{nomeDaReuniao(x.assunto)}</strong><small>{quando(x.quando)} · {x.ata ? 'ata registrada' : 'sem ata'}</small></button>)}</div>}
      <AgendaOficial eu={eu} />
    </div>
  )
}

/** Dono 27/12: um só formulário de marcar. Para os chefes, a reunião pode ser de uma meta, repetida até o prazo dela. */
function SobreAMeta({ gestao, itens, valor, mudar }: { gestao: Gestao; itens: Item[]; valor: string; mudar: (m: { id: string; objetivo: string; prazo: number; cuidam: string[] } | null) => void }) {
  const g = useGestaoViva(gestao.topo, itens, gestao.area)
  const metas = g.arvore.filter((o) => !o.p.id.startsWith('_'))
  if (!metas.length) return null
  return <label className="campo">É de uma meta?<select value={valor} onChange={(e) => { const o = metas.find((x) => x.p.id === e.target.value); mudar(o ? { id: o.p.id, objetivo: o.p.objetivo, prazo: o.p.prazo, cuidam: [...new Set(o.ps.flatMap((x) => Object.keys(x.i.participantes ?? {})))] } : null) }}>
    <option value="">Não, é uma reunião comum</option>{metas.map((o) => <option key={o.p.id} value={o.p.id}>{o.p.objetivo}</option>)}</select></label>
}

function NovaReuniao({ eu, membros, online, fim, editar, pre, comSala, gestao, itens = [] }: { eu: Membro; membros: Membro[]; online: Set<string>; fim: () => void; editar?: Reuniao; pre?: PreReuniao; /** veio do botão Nova sala */ comSala?: boolean; /** chefe: pode marcar a reunião de uma meta */ gestao?: Gestao; itens?: Item[] }) {
  const [assunto, setAssunto] = useState(editar?.assunto ?? pre?.assunto ?? '')
  const [pauta, setPauta] = useState(editar?.pauta ?? pre?.pauta ?? '')
  // dono 23/12: o dia e a hora são de quem chama; o campo abre vazio, sem data pronta nossa (só a que veio falada ou a da reunião em edição)
  const [data, setData] = useState(editar?.quando || pre?.quando ? paraCampo((editar?.quando ?? pre?.quando)!) : '')
  const [local, setLocal] = useState(editar?.local ?? pre?.local ?? '')
  // link de fora (Meet, Zoom) só aparece se a reunião já veio com um; senão a sala é a do Nosso Time e o link nasce sozinho
  const deFora = ehLinkDaSala(editar?.link) ? '' : editar?.link ?? pre?.link ?? ''
  const [link, setLink] = useState(deFora)
  const [modo, setModo] = useState(modoDe({ modo: editar?.modo ?? (comSala ? 'online' : undefined), link: editar?.link ?? pre?.link, local: editar?.local ?? pre?.local }))
  // participantes que a IA achou: só entram os desta secretaria (a reunião fica nela)
  // dono 27/12 22h29: "quem marca a reunião é o chefe para o subordinado": quem está acima aparece na busca, mas não se convida
  const podem = membros.filter((m) => m.ativo && m.id !== eu.id && podeMarcar(eu, m)), acima = acimaDe(membros, eu, () => false, podem)
  const [conv, setConv] = useState<string[]>(() => (pre?.participantes ?? []).filter((id) => podem.some((m) => m.id === id)))
  const outraSec = (pre?.participantes ?? []).filter((id) => !podem.some((m) => m.id === id)).length
  // dono 27/12: um só formulário. A reunião de uma meta (dos chefes) ganha o nome, quem cuida dos projetos e a repetição até o prazo
  const [meta, setMeta] = useState<{ id: string; objetivo: string; prazo: number; cuidam: string[] } | null>(null), [cada, setCada] = useState(0), [ataDe, setAtaDe] = useState('')
  const escolherMeta = (m: typeof meta) => {
    setMeta(m); setCada(0)
    if (m) { setAssunto((a) => (!a.trim() || /^Reunião da meta: /.test(a) ? `Reunião da meta: ${m.objetivo}`.slice(0, 140) : a)); setConv((c) => [...new Set([...c, ...m.cuidam.filter((id) => podem.some((x) => x.id === id))])]) }
    else setAssunto((a) => (/^Reunião da meta: /.test(a) ? '' : a))
  }
  const q0 = doCampo(data) ?? NaN, datas = meta && cada && q0 > 0 ? datasAte(q0, cada, meta.prazo) : [q0]
  const { ocupado, executar, Mensagens } = useAcao()
  return (
    <>
      <Titulo sobre={eu.tipo === 'secretario' ? 'CARTÃO VERMELHO · só Ciente' : 'CARTÃO AMARELO · Aceitar / Recusar'} titulo={editar ? 'Editar reunião' : 'Nova reunião'} />
      {pre && <p className="dica">O Nosso Time preencheu a reunião pelo que você falou. Confira e toque em Salvar.{outraSec > 0 && ` ${outraSec === 1 ? '1 pessoa citada é' : `${outraSec} pessoas citadas são`} de outra secretaria e não entra${outraSec === 1 ? '' : 'm'} nesta reunião; convide pelo chat ou peça para a secretaria dela marcar.`}</p>}
      <Mensagens />
      <form className="form" onSubmit={(e) => {
        e.preventDefault()
        void executar(async () => {
          if (!assunto.trim()) throw new Error('Escreva o assunto.')
          const q = doCampo(data)
          if (!editar && !(q > Date.now())) throw new Error(data ? 'Escolha um dia e uma hora que ainda não passaram.' : 'Escolha o dia e a hora.')
          const dados = { assunto: assunto.trim(), pauta: pauta.trim() || undefined, quando: q, modo, local: modo === 'online' ? undefined : local.trim() || undefined, link: link.trim() || undefined }
          // null apaga o que saiu: quem trocou para presencial não pode ficar com o link antigo
          if (editar) await remarcarReuniao(editar, eu, q, { ...dados, pauta: dados.pauta ?? null, local: dados.local ?? null, link: linkDaReuniao(modo, dados.link, linkDaSala(INST, ORG, editar.id)) ?? null })
          else {
            if (!conv.length && !meta) throw new Error('Escolha quem participa.')
            const quemAta = membros.find((m) => m.id === ataDe), lista = meta && cada ? datasAte(q, cada, meta.prazo) : [q]
            for (const [i, d] of lista.entries()) await criarReuniao(eu, { ...dados, quando: d, ...(meta ? { meta: meta.id } : {}), ...(quemAta ? { ata_de: { id: quemAta.id, nome: quemAta.nome } } : {}) }, membros.filter((m) => conv.includes(m.id)), i > 0)
          }
          fim()
        })
      }}>
        {!editar && gestao && <SobreAMeta gestao={gestao} itens={itens} valor={meta?.id ?? ''} mudar={escolherMeta} />}
        <label className="campo">Assunto<input value={assunto} onChange={(e) => setAssunto(e.target.value)} required /></label>
        <label className="campo">Pauta<textarea value={pauta} onChange={(e) => setPauta(e.target.value)} rows={3} /></label>
        <label className="campo">Quando<input type="datetime-local" value={data} onChange={(e) => setData(e.target.value)} required /></label>
        <div className="campo">Como vai ser<OndeReuniao valor={modo} mudar={setModo} trava={ocupado} /></div>
        {modo !== 'online' && <label className="campo">Local<input value={local} onChange={(e) => setLocal(e.target.value)} /></label>}
        {deFora && temSala(modo) && <label className="campo">Link de fora (apague para usar a sala do Nosso Time)<input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://meet…" /></label>}
        {!editar && meta && <label className="campo">Repetir até o prazo da meta<select value={cada} onChange={(e) => setCada(Number(e.target.value))}><option value={0}>Não, só esta</option><option value={7}>Toda semana</option><option value={15}>A cada 15 dias</option><option value={30}>A cada 30 dias</option><option value={60}>A cada 60 dias</option></select></label>}
        {!editar && datas.length > 1 && <p className="dica">São {datas.length} reuniões: {datas.map((d) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')).join('; ')}. Depois você muda ou tira qualquer uma.</p>}
        {!editar && <div className="campo"><QuemFazAta valor={ataDe} mudar={setAtaDe} membros={membros} eu={eu} trava={ocupado} /></div>}
        {!editar && <div className="campo">Participantes<EscolherPessoas membros={podem} acima={acima} escolhidos={conv} mudar={setConv} online={online} /></div>}
        <div className="linha-botoes"><button className="primario" disabled={ocupado}>Salvar<Ajuda chave="g5-reu-salvar" /></button><button type="button" className="quieto" onClick={fim}>Cancelar</button></div>
      </form>
    </>
  )
}

export function ReuniaoTela({ r, eu, membros, online, adm, ir, reunioes, itens, metas }: { reunioes: Reuniao[]; itens: Item[]; /** só para quem vê as metas */ metas?: Gestao; r?: Reuniao; eu: Membro; membros: Membro[]; online: Set<string>; adm: boolean; ir: (h: string) => void }) {
  const orbita = useOrbita()
  const [editar, setEditar] = useState(false)
  const [ata, setAta] = useState(r?.ata?.texto ?? '')
  const [ataLink, setAtaLink] = useState(r?.ata?.link ?? '')
  const [mais, setMais] = useState<string[]>([])
  const [outroDia, setOutroDia] = useState(false)
  const [convidar, setConvidar] = useState(false), [erroDoAnexo, setErroDoAnexo] = useState('')
  // na tela grande, a ata, quem vai e os anexos ficam do lado, um de cada vez
  const [lado, setLado] = useState(''), [opcoes, setOpcoes] = useState(false)
  const { ocupado, executar, Mensagens } = useAcao()
  if (!r) return <p className="dica">Carregando…</p>
  if (editar) return <NovaReuniao eu={eu} membros={membros} online={online} fim={() => setEditar(false)} editar={r} />
  const dono = r.criador === eu.id || adm
  // dono 27/12: em outro dia, primeiro a observação de que a data muda e de quem vai ser avisado
  const iniciar = () => { if (emOutroDia(r, Date.now())) setOutroDia(true); else void executar(() => iniciarReuniao(r, eu)) }
  const meu = r.participantes?.[eu.id], fazAta = r.ata_de?.id === eu.id && r.status !== 'encerrada'
  const ps = Object.entries(r.participantes ?? {})
  const pedidos = ps.filter(([, p]) => p.status === 'pedido')
  // no celular de quem faz a ata, o microfone vem antes da agenda; com link da reunião online, os botões continuam no alto
  const agendaDepois = orbita && fazAta && !r.link
  const agenda = (r.link || r.status !== 'encerrada') && <p className="linha-botoes">{r.link && <a className="btn" {...abreLink(r.link)}><Icone n="video" t={18} /> Entrar na reunião online</a>}{r.link && r.status !== 'encerrada' && <LinkDaReuniao r={r} />}{r.status !== 'encerrada' && <NaAgendaA evento={deReuniao(r)} modo="botao" />}</p>
  const marcas = <><span className={'tag ' + (cartao(r) === 'vermelho' ? 'u' : 'a')}>{cartao(r) === 'vermelho' ? 'Cartão vermelho · Secretário(a)' : 'Cartão amarelo · Inter-setor'}</span>
        <span className="tag">{r.status === 'encerrada' ? 'Encerrada' : r.status === 'ativa' ? 'Ativa agora' : 'Agendada'}</span></>
  const comAta = dono || Boolean(r.ata) || fazAta, comP = comPauta(r), antes = r.status === 'agendada' && r.quando > Date.now()
  // antes da reunião a missão é a pauta; na hora dela e depois, a ata
  const vendo = lado || (comP && (antes || !comAta) ? 'pauta' : comAta ? 'ata' : 'gente'), lados: [string, string, number][] = [...(comP ? [['pauta', 'Pauta', 0] as [string, string, number]] : []), ...(comAta ? [['ata', 'Ata', 0] as [string, string, number]] : []), ['gente', 'Participantes', ps.length], ['anexos', 'Anexos', r.anexos?.length ?? 0]]
  const pauta = comP ? <PautaDaReuniao r={r} eu={eu} membros={membros} adm={adm} reunioes={reunioes} itens={itens} gestao={metas} /> : null
  const comRodape = (dono && r.status !== 'encerrada') || temCentral(eu)
  return (
    <article className={'detalhe' + (fazAta ? ' faz-ata' : '')} data-cena={orbita ? undefined : ''} data-lado={orbita ? undefined : vendo}>
      <button className="quieto voltar" onClick={() => history.back()}>‹ Voltar</button>
      <div className="it-a">
      {orbita && <div className="l1">{marcas}</div>}
      {orbita && fazAta ? <TopoDaAta assunto={r.assunto} quando={[new Date(r.quando).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }), r.local].filter(Boolean).join(' · ')} /> : orbita ? <TopoDaReuniao ativa={r.status === 'ativa'} encerrada={r.status === 'encerrada'} assunto={r.assunto} sub={`${r.criador_nome}${r.local ? ' · ' + r.local : ''}`}
        hora={new Date(r.quando).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })} dia={new Date(r.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long' })} /> : <>
        <CenaDaReuniao r={r} marcas={marcas} botoes={<>
          {r.link && r.status !== 'encerrada' && <a className="orb-bt cheio" {...abreLink(r.link)}><Icone n="video" t={20} /> Entrar na reunião online</a>}
          {r.link && r.status !== 'encerrada' && <LinkDaReuniao r={r} />}
          {dono && r.status === 'agendada' && <button type="button" className={'orb-bt' + (r.link ? '' : ' cheio')} disabled={ocupado} onClick={iniciar}>Iniciar agora</button>}
          {r.status !== 'encerrada' && <NaAgendaA evento={deReuniao(r)} modo="botao" />}
          {comRodape && <button type="button" className="orb-bt" aria-haspopup="dialog" onClick={() => setOpcoes(true)}>Mais opções</button>}
        </>} /></>}
      {outroDia && <IniciarOutroDia r={r} eu={eu} ocupado={ocupado} iniciar={() => void executar(() => iniciarReuniao(r, eu)).then(() => setOutroDia(false))} outraData={() => { setOutroDia(false); setEditar(true) }} fechar={() => setOutroDia(false)} />}
      {opcoes && <OpcoesDoItem fechar={() => setOpcoes(false)} />}
      {/* sugestão 11 (14/12, desenho A): pôr na agenda do celular, ao lado do link da reunião online */}
      {(orbita ? !agendaDepois : Boolean(r.link) && r.status === 'encerrada') && agenda}
      {/* 27/12: no celular o rodapé fica guardado; sem este botão não havia como iniciar, editar nem excluir a reunião por lá */}
      {orbita && comRodape && <button type="button" className="fo-mais re-mais" aria-haspopup="dialog" onClick={() => setOpcoes(true)}>Mais opções</button>}
      {orbita && meu?.status !== 'convidado' && <DataMudou r={r} />}
      {r.pauta && <p className="descricao">{r.pauta}</p>}
      <Mensagens />
      {orbita && <PedidoDeTroca r={r} eu={eu} membros={membros} />}
      {/* dono 27/12: a pauta e a ata no mesmo cartão de quem recebeu a missão */}
      {orbita && comP && fazAta && <div className="rpa-abas" role="group" aria-label="O que fazer">{[['pauta', 'Pauta'], ['ata', 'Ata']].map(([id, t]) => <button key={id} type="button" aria-pressed={vendo === id} onClick={() => setLado(id)}>{t}</button>)}</div>}
      {orbita && comP && (!fazAta || vendo === 'pauta') && pauta}
      {orbita && fazAta && (!comP || vendo !== 'pauta') && <><FazerAta r={r} eu={eu} membros={membros} />{!comP && <div className="rpa"><PassarOuTrocar r={r} eu={eu} membros={membros} /></div>}</>}
      {agendaDepois && agenda}
      {meu?.status === 'convidado' && r.status !== 'encerrada' && <CartaoReuniao r={r} eu={eu} ir={ir} />}
      {!meu && r.criador !== eu.id && r.status !== 'encerrada' && (
        eu.tipo === 'secretario'
          ? <button className="primario" disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'participando'))}>Participar<Ajuda chave="g5-reu-participar" /></button>
          : <button disabled={ocupado} onClick={() => void executar(() => responderReuniao(r.id, eu, 'pedido'))}>Pedir para participar<Ajuda chave="g5-reu-pedir" /></button>
      )}
      {meu?.status === 'pedido' && <p className="dica">Seu pedido está com {r.criador_nome}.</p>}

      {dono && pedidos.length > 0 && (
        <section className="bloco destaque"><h2>Pedidos para participar</h2>
          {pedidos.map(([id, p]) => (
            <div key={id} className="pessoa-linha"><span>{p.nome}</span>
              <button className="mini" disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { [`participantes/${id}`]: { nome: p.nome, status: 'aceito', em: Date.now() } }))}>Aprovar</button>
              <button className="mini" disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { [`participantes/${id}`]: null }))}>Negar</button>
            </div>
          ))}
        </section>
      )}

      </div>
      <div className="it-b">
      {!orbita && <PedidoDeTroca r={r} eu={eu} membros={membros} />}
      {!orbita && <div className="it-lados" role="group" aria-label="O que ver">{lados.map(([id, t, n]) => <button key={id} type="button" aria-pressed={vendo === id} onClick={() => setLado(id)}>{t}{n > 0 && <i>{n}</i>}</button>)}</div>}
      {!orbita && comP && <div data-lado="pauta">{pauta}</div>}
      {!orbita && fazAta && <div data-lado="ata"><FazerAta r={r} eu={eu} membros={membros} />{!comP && <div className="rpa"><PassarOuTrocar r={r} eu={eu} membros={membros} /></div>}</div>}
      <section className="bloco" data-lado="gente"><h2>Participantes</h2>
        {ps.map(([id, p]) => <div key={id} className="pessoa-linha"><Avatar nome={p.nome} uid={id} /><span>{p.nome}<small data-status={p.status}>{STATUS[p.status]}{p.justificativa ? ` · "${p.justificativa}"` : ''}</small></span></div>)}
        {dono && r.status !== 'encerrada' && (convidar ? (
          <>
            <EscolherPessoas membros={membros.filter((m) => m.ativo && m.id !== r.criador && !r.participantes?.[m.id] && podeMarcar(eu, m))} acima={acimaDe(membros, eu, (m) => podeMarcar(eu, m)).filter((m) => !r.participantes?.[m.id])} escolhidos={mais} mudar={setMais} online={online} />
            <button className="primario" disabled={ocupado || !mais.length} onClick={() => void executar(async () => {
              await mudarReuniao(r.id, Object.fromEntries(membros.filter((m) => mais.includes(m.id)).map((m) => [`participantes/${m.id}`, { nome: m.nome, status: 'convidado' }]))); setMais([]); setConvidar(false)
            })}>Convidar</button>
          </>
        ) : <button className="mini" onClick={() => setConvidar(true)}>+ Convidar mais</button>)}
      </section>

      <section className="bloco" data-lado="anexos"><h2>Fotos e anexos</h2>
        <p className="dica">Foto ou PDF. Aparece para quem está na reunião.</p>
        {(r.anexos ?? []).map((a) => /^image\//.test(a.tipo) ? <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" title="Ver em tela cheia" onClick={noToque(() => abrirNaFoto('Fotos da reunião', [filmeDosAnexos(r.anexos ?? [], { nome: r.assunto })], a.url))}><img src={a.url} alt={a.nome} style={{ maxWidth: '100%' }} /></a> : <div key={a.url}><a className="nta-doc" href={a.url} target="_blank" rel="noopener noreferrer"><i><Icone n="documento" t={22} /></i><span>{a.nome}</span></a>{!orbita && <iframe src={a.url} title={a.nome} style={{ width: '100%', height: 420, border: 0 }} />}</div>)}
        {/* dono 25/12: só vê o botão quem consegue gravar (quem chamou, o ADM e quem faz a ata); erro aparece, não some calado */}
        {erroDoAnexo && <p className="erro" role="alert">{erroDoAnexo}</p>}
        {dono && <label className="btn re-anexar"><Icone n="clipe" t={17} /> Anexar foto ou PDF<input type="file" multiple accept="image/*,application/pdf" onChange={(e) => { const arqs = Array.from(e.target.files ?? []); if (!arqs.length) return; void enviarVarios('reunioes', arqs).then((novos) => dbSet(no('reunioes', r.id, 'anexos'), [...(r.anexos ?? []), ...novos])).then(() => setErroDoAnexo(''), (x: Error) => setErroDoAnexo(/foto ou PDF/i.test(x.message) ? x.message : 'Não deu para guardar o arquivo agora. Tente de novo.')) }} /></label>}
      </section>
      {(dono || r.ata) && (
        <section className="bloco" data-lado="ata"><h2>Ata {r.ata ? `· ${quando(r.ata.em)}` : '(obrigatória para encerrar)'}</h2>
          {r.criador === eu.id && r.status !== 'encerrada' && <TrocarQuemFazAta r={r} eu={eu} membros={membros} />}
          {dono && r.status !== 'encerrada' ? (
            <>
              <textarea rows={6} value={ata} onChange={(e) => setAta(e.target.value)} placeholder="O que foi decidido, responsáveis e prazos" />
              <input value={ataLink} onChange={(e) => setAtaLink(e.target.value)} placeholder="Link da ata ou da gravação (opcional)" />
              <div className="linha-botoes">
                <button disabled={ocupado} onClick={() => void executar(() => mudarReuniao(r.id, { ata: { texto: ata.trim(), link: ataLink.trim() || undefined, em: Date.now(), por: eu.nome } }))}>Salvar ata</button>
                <button className="primario" disabled={ocupado} onClick={() => void executar(async () => {
                  if (!ata.trim()) throw new Error('A ata é obrigatória para encerrar.')
                  await mudarReuniao(r.id, { ata: { texto: ata.trim(), link: ataLink.trim() || undefined, em: Date.now(), por: eu.nome }, status: 'encerrada' })
                })}>Encerrar reunião</button>
              </div>
            </>
          ) : <><p className="descricao">{r.ata?.texto}</p>{r.ata?.link && <a href={r.ata.link} target="_blank" rel="noopener noreferrer">Link da ata</a>}<DecisoesDaAta r={r} eu={eu} membros={membros} ir={ir} /></>}
        </section>
      )}

      {comRodape && (
        <div className="linha-botoes rodape">
          {dono && r.status !== 'encerrada' && r.status === 'agendada' && <button disabled={ocupado} onClick={iniciar}><Icone n="play" t={17} /> Iniciar agora</button>}
          {dono && r.status !== 'encerrada' && <button onClick={() => setEditar(true)}><Icone n="lapis" t={17} /> Editar</button>}
          {dono && r.status !== 'encerrada' && <button className="perigo quieto" onClick={() => void pedirSenha('Excluir esta reunião. Ela vai para a lixeira e o ADM pode restaurar em até 30 dias.').then((ok) => { if (ok) void executar(async () => { await excluirReuniao(r.id); ir('#reunioes') }) })}>Excluir</button>}
          {temCentral(eu) && <BotaoCentral onde="reuniao" quem={nomeQuem(eu.nome)} ler={() => lerReuniao(r)} base={{ tipo: 'reuniao', ref: r.id, nome: r.assunto, origem: `Reunião de ${new Date(r.quando).toLocaleDateString('pt-BR')}` }} />}
        </div>
      )}
      </div>
    </article>
  )
}
