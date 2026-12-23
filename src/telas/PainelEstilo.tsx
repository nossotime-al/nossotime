import { NovoCartao } from './NovoCartao'
import { SeloCobrado } from './SeloCobrado'
import { Arrastavel } from './Arrastavel'
import { pedirSenha } from './PedirSenha'
import { EquipeOnline } from './EquipeOnline'
import { useEffect, useRef, useState } from 'react'
import { onValue, push, remove, set, update } from 'firebase/database'
import { no } from '../lib/firebase'
import { andamento, atrasado, cargoChefe, ehChefe, ehNucleo, falta, fechado, nomeFormato, numeros, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { guardarDestaque } from '../lib/visual'
import { abrirFolha, linhaDoItem, tocavel, type Folha } from './Folha'
import { iniciais, useAcao } from '../ui'

/*
 * Painel premium (29/11/2026). Três estilos, escolhidos em Configurações (modelo de layout):
 *  4 Noite (padrão), 5 Cartão premium, 6 Briefing. Vale para todos os perfis (Secretário, Gabinete, Assessoria, Setor).
 *  Embaixo do topo de cada estilo seguem os blocos de sempre (reuniões, radar, chamados, Time em Campo…)
 *  e "Meus blocos", que o ADM monta (câmeras, painéis, links).
 */

export type EstiloPainel = 'noite' | 'cartao' | 'briefing'
export const estiloDoModelo = (m: string): EstiloPainel | null => (m === '4' ? 'noite' : m === '5' ? 'cartao' : m === '6' ? 'briefing' : null)

const FUSO = 3 * 3600e3
const diaDe = (ms: number) => new Date(ms - FUSO).toISOString().slice(0, 10)
const primeiroNome = (n: string) => (n || '').trim().split(/\s+/)[0] || n

type P = { eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; reunioes: Reuniao[]; ir: (h: string) => void; veTudo: boolean; pendentes: number; titulo: string
  /** Convocações que pedem resposta: aparecem dentro de "Precisa de você", como no modelo aprovado. */
  convocacoes?: React.ReactNode
  /** chefe: "Precisa de você" só com os comandos e monitoramentos dele */
  soMeus?: (i: Item) => boolean }

/** Os itens que o topo já mostra em "Precisa de você" (a lista de baixo não repete). */
export const destaquesDoTopo = (itens: Item[], agora = Date.now()) => contas(itens, agora).prioridades.slice(0, 3).map((i) => i.id)

function contas(itens: Item[], agora: number) {
  const n = numeros(itens, agora)
  const fim = (i: Item) => i.fechamento?.em ?? 0
  const semana = itens.filter((i) => i.status === 'resolvido' && fim(i) > agora - 7 * 86400e3)
  const dias = Array.from({ length: 7 }, (_, k) => diaDe(agora - (6 - k) * 86400e3))
  const serie = dias.map((d) => semana.filter((i) => diaDe(fim(i)) === d).length)
  const ant = itens.filter((i) => i.status === 'resolvido' && fim(i) > agora - 14 * 86400e3 && fim(i) <= agora - 7 * 86400e3).length
  const prioridades = itens.filter((i) => !fechado(i) && (i.nivel === 'urgente' || atrasado(i, agora)))
    .sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || a.prazo - b.prazo)
  return { ...n, semana: semana.length, serie, ant, prioridades }
}

function Anel({ pct, tam = 132, cor = ['#1F4FD1', '#4FB3F2'] }: { pct: number; tam?: number; cor?: [string, string] }) {
  const r = tam / 2 - 10, C = 2 * Math.PI * r, id = 'pe' + cor[1].slice(1)
  return (
    <svg viewBox={`0 0 ${tam} ${tam}`} width={tam} height={tam} className="pe-anel">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={cor[0]} /><stop offset="1" stopColor={cor[1]} /></linearGradient></defs>
      <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="11" />
      {pct > 0 && <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(C * Math.min(100, pct)) / 100} ${C}`} transform={`rotate(-90 ${tam / 2} ${tam / 2})`} className="pe-arco" />}
    </svg>
  )
}

function Faixa({ vals }: { vals: number[] }) {
  const max = Math.max(1, ...vals), w = 350, h = 44
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 4 - (v / max) * (h - 10)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="pe-faixa">
      <defs><linearGradient id="pef" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".35" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill="url(#pef)" /><path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Prioridade({ i, n, agora }: { i: Item; n?: number; ir?: (h: string) => void; agora: number }) {
  const atr = atrasado(i, agora)
  const quem = i.responsavel_nome || Object.values(i.participantes ?? {}).map((p) => primeiroNome(p.nome)).join(', ')
  return (
    <button className={'pe-pri ' + (atr ? 'atr' : 'urg')} onClick={() => abrirFolha({ tipo: 'item', item: i })}>
      {n != null && <span className="pe-num">{n}</span>}
      <span className="pe-pri-t">
        <small>{atr ? falta(i.prazo, agora).toUpperCase() : 'URGENTE · ' + falta(i.prazo, agora).toUpperCase()}</small>
        <b>{i.titulo}</b>
        <em>{nomeFormato(i)}{quem ? ' · ' + quem : ''}{i.formato !== 'simples' ? ` · ${andamento(i)}` : ''}</em>
        <SeloCobrado i={i} />
      </span>
      <span className="pe-pri-acao">{atr ? 'Cobrar' : 'Abrir'}</span>
    </button>
  )
}

/** Partes do topo: cada uma vira um bloco solto no painel (pedido do dono, 02/12: nada geminado). */
export type ParteTopo = 'ola' | 'ritmo' | 'numeros' | 'faixa' | 'prioridades' | 'convites' | 'prio-1' | 'prio-2' | 'prio-3' | 'pulso' | 'online'
export const PARTES_TOPO: Record<EstiloPainel, { id: ParteTopo; titulo: string }[]> = {
  briefing: [{ id: 'ola', titulo: 'Bom dia e o que precisa de você' }, { id: 'convites', titulo: 'Convites de reunião' }, { id: 'prio-1', titulo: 'Atrasado nº 1' }, { id: 'prio-2', titulo: 'Atrasado nº 2' }, { id: 'prio-3', titulo: 'Atrasado nº 3' }, { id: 'pulso', titulo: 'Pulso da secretaria' }, { id: 'online', titulo: 'Equipe online' }],
  cartao: [{ id: 'ola', titulo: 'Bom dia' }, { id: 'ritmo', titulo: 'Ritmo da secretaria' }, { id: 'numeros', titulo: 'Atrasados, andamento, online e reuniões' }, { id: 'online', titulo: 'Equipe online' }, { id: 'convites', titulo: 'Convites de reunião' }, { id: 'prio-1', titulo: 'Atrasado nº 1' }, { id: 'prio-2', titulo: 'Atrasado nº 2' }, { id: 'prio-3', titulo: 'Atrasado nº 3' }],
  noite: [{ id: 'ola', titulo: 'Bom dia' }, { id: 'ritmo', titulo: 'Ritmo e números' }, { id: 'faixa', titulo: 'Entregas nos últimos 7 dias' }, { id: 'convites', titulo: 'Convites de reunião' }, { id: 'prio-1', titulo: 'Atrasado nº 1' }, { id: 'prio-2', titulo: 'Atrasado nº 2' }, { id: 'prio-3', titulo: 'Atrasado nº 3' }, { id: 'online', titulo: 'Equipe online' }],
}

export function TopoPainel({ eu, itens, membros, online, reunioes, ir, veTudo, pendentes, titulo, estilo, convocacoes, soMeus, parte, semReunioes }: P & { estilo: EstiloPainel; parte?: ParteTopo; /** quem tem a Central vê as reuniões lá */ semReunioes?: boolean }) {
  const agora = Date.now()
  const c = contas(itens, agora)
  const hora = Number(new Date(agora - FUSO).getUTCHours())
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const nome = eu.tipo === 'setor' ? `${eu.setor_nome ?? ''} · ${primeiroNome(eu.nome)}` : primeiroNome(eu.nome)
  const dataTxt = new Date(agora).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
  if (soMeus) c.prioridades = c.prioridades.filter(soMeus)
  const precisa = pendentes + Math.min(3, c.prioridades.length)
  const on = membros.filter((m) => m.ativo && online.has(m.id) && m.id !== eu.id)
  const hoje = diaDe(agora)
  const agenda = reunioes.filter((r) => r.status !== 'encerrada' && diaDe(r.quando) >= hoje && r.quando > agora - 3 * 3600e3).sort((a, b) => a.quando - b.quando).slice(0, 3)
  const variacao = c.ant ? Math.round(((c.semana - c.ant) / c.ant) * 100) : 0
  const papel = ehNucleo(eu.tipo) ? titulo : eu.setor_nome || 'Setor'

  // guarda o destaque para a tela de Atualizar "Destaque do dia"
  useEffect(() => {
    guardarDestaque({ numero: String(c.semana), rotulo: c.semana === 1 ? 'entrega na semana' : 'entregas na semana', texto: variacao > 0 ? `Sua equipe está ${variacao}% mais rápida que na semana passada.` : c.atrasados ? `${c.atrasados} ${c.atrasados === 1 ? "atrasado espera" : "atrasados esperam"} por você.` : 'Tudo dentro do prazo. Continue assim!', nome: primeiroNome(eu.nome) })
  }, [c.semana, variacao, c.atrasados, eu.nome])

  const lista = c.prioridades.slice(0, 3)
  /** Tudo no topo é tocável: cada número abre por cima a lista por trás dele (sem sair do painel). */
  const abertos = itens.filter((i) => !fechado(i))
  const fimI = (i: Item) => i.fechamento?.em ?? 0
  const folhaDe = (h: string): Folha | null => {
    const lin = (l: Item[]) => l.map((i) => linhaDoItem(i, agora))
    if (h === '#caixa/atrasados') { const l = abertos.filter((i) => atrasado(i, agora)).sort((a, b) => a.prazo - b.prazo); return { tipo: 'lista', titulo: 'Atrasados', sub: l.length ? `${l.length} · o mais antigo primeiro` : '', linhas: lin(l), vazio: 'Nada atrasado. Tudo em dia!', atalho: { t: 'Ver em Demandas', ir: h } } }
    if (h === '#caixa/abertos') { const l = [...abertos].sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || a.prazo - b.prazo); return { tipo: 'lista', titulo: 'Em andamento', sub: `${l.length} em aberto · ${c.pct}% no prazo`, linhas: lin(l), vazio: 'Nada em aberto.', atalho: { t: 'Ver em Demandas', ir: h } } }
    if (h === '#caixa/fechados') { const l = itens.filter((i) => i.status === 'resolvido' && fimI(i) > agora - 7 * 86400e3).sort((a, b) => fimI(b) - fimI(a)); return { tipo: 'lista', titulo: 'Entregas da semana', sub: `${l.length} nos últimos 7 dias`, linhas: lin(l), vazio: 'Nenhuma entrega nos últimos 7 dias.', atalho: { t: 'Ver em Demandas', ir: h } } }
    if (h === '#reunioes') return { tipo: 'lista', titulo: 'Reuniões', linhas: agenda.map((r) => ({ t: r.assunto, s: new Date(r.quando - FUSO).toISOString().slice(11, 16) + ' · ' + r.criador_nome, reuniao: r })), vazio: 'Nenhuma reunião marcada.', atalho: { t: 'Ver todas', ir: h } }
    return null
  }
  const ir2 = (h: string) => { const f = folhaDe(h); if (f) abrirFolha(f); else ir(h) }
  const vai = (h: string) => tocavel(() => ir2(h))
  const online_ = <EquipeOnline pessoas={on} ir={ir} />
  /** com "parte", mostra só aquele pedaço; sem ela, o topo inteiro (como antes) */
  const so = (k: ParteTopo | 'agenda', no: React.ReactNode) => (!parte ? no : parte === k ? no : null)
  // cada atrasado e os convites viram blocos próprios (02/12: nada geminado); vazio = o bloco some
  const classeEstilo = estilo === 'briefing' ? 'pe pe-brief' : estilo === 'cartao' ? 'pe pe-cartao' : 'pe pe-noite'
  // até 3 atrasados: um cartão para cada. Mais de 3: vira um cartão só, com a mesma contagem dentro
  const muitos = c.prioridades.length > 3
  if (parte?.startsWith('prio-')) {
    const k = Number(parte.slice(5))
    if (muitos) return k === 1 ? <div className={classeEstilo + ' pe-solto'}><button className="pe-pri atr" onClick={() => ir2('#caixa/atrasados')}><span className="pe-pri-t"><small>Pedem sua atenção</small><b>{c.prioridades.length} atrasados · ver todos</b></span></button></div> : null
    const i = lista[k - 1]; return i ? <div className={classeEstilo + ' pe-solto'}><Prioridade i={i} n={k} ir={ir} agora={agora} /></div> : null
  }
  if (parte === 'convites') return convocacoes && (!Array.isArray(convocacoes) || convocacoes.length) ? <div className={classeEstilo + ' pe-solto'}>{convocacoes}</div> : null

  if (estilo === 'cartao') return (
    <div className="pe pe-cartao">
      {so('ola', <p className="pe-ola pe-clic" onClick={() => ir2(precisa ? '#caixa/atrasados' : '#caixa/abertos')}>{saud},<b>{papel === 'Secretário(a)' || papel === cargoChefe() ? `${papel} ${primeiroNome(eu.nome)}` : nome}</b></p>)}
      {so('ritmo', <div {...vai('#caixa/abertos')} className="pe-cx pe-clic">
        <div className="pe-cx-t"><span>{veTudo ? 'RITMO DA SECRETARIA' : 'MEU RITMO'} · SEMANA</span><i /></div>
        <b>{c.pct}<sup>%</sup></b>
        <p>das demandas dentro do prazo{variacao ? ` · ${variacao > 0 ? '▲' : '▼'} ${Math.abs(variacao)}% de entregas` : ''}</p>
        <div className="pe-chips"><span {...vai('#caixa/fechados')} onClick={(e) => { e.stopPropagation(); ir2('#caixa/fechados') }}>{c.semana} entregas</span><span onClick={(e) => { e.stopPropagation(); ir2('#caixa/abertos') }}>{c.andamento} em andamento</span></div>
      </div>)}
      {so('numeros', <div className="pe-grade">
        <button onClick={() => ir2('#caixa/atrasados')}><i className="v">⏰</i><span><b className="verm">{c.atrasados}</b>Atrasados</span></button>
        <button onClick={() => ir2('#caixa/abertos')}><i className="a">◔</i><span><b>{c.andamento - c.atrasados}</b>Em andamento</span></button>
        <button onClick={() => ir('#chat')}><i className="g">●</i><span><b>{on.length}</b>Online agora</span></button>
        {!semReunioes && <button onClick={() => ir2('#reunioes')}><i className="o">◷</i><span><b>{agenda.length}</b>Reuniões</span></button>}
      </div>)}
      {!semReunioes && so('agenda', <div className='pe-agenda-cel'><AgoraEAgenda eu={eu} membros={membros} reunioes={reunioes} titulo={`Agenda do(a) ${papel === cargoChefe() ? cargoChefe() : 'Secretário(a)'}`} cartao /></div>)}
      {so('online', <><div className="pe-sec"><h3>Equipe online</h3><a href="#chat">Chat ›</a></div>{online_}</>)}
      {so('prioridades', lista.length > 0 && <><div className="pe-sec pe-clic" onClick={() => ir2('#caixa/atrasados')}><h3>Pedem sua atenção</h3><a href="#caixa/atrasados">Demandas ›</a></div>{lista.map((i) => <Prioridade key={i.id} i={i} ir={ir} agora={agora} />)}</>)}
    </div>
  )

  if (estilo === 'briefing') return (
    <div className="pe pe-brief">
      {so('ola', <><h1 {...vai(precisa ? '#caixa/atrasados' : '#caixa/abertos')} className="pe-big pe-clic">{saud}.<br />{precisa ? <><em>{precisa === 1 ? '1 coisa' : `${precisa} coisas`}</em> {precisa === 1 ? 'precisa' : 'precisam'} de você agora.</> : <>Tudo em dia por aqui. <em>Bom trabalho.</em></>}</h1>
      <p className="pe-data pe-clic" onClick={() => (semReunioes ? ir : ir2)('#reunioes')}>{dataTxt} · {papel}</p></>)}
      {so('prioridades', <>{convocacoes}{lista.map((i, k) => <Prioridade key={i.id} i={i} n={k + 1} ir={ir} agora={agora} />)}{parte && !lista.length && !convocacoes ? <p className="pe-data">Nada atrasado agora.</p> : null}</>)}
      {!semReunioes && so('agenda', <div className='pe-agenda-cel'><AgoraEAgenda eu={eu} membros={membros} reunioes={reunioes} titulo={`Agenda do(a) ${papel === cargoChefe() ? cargoChefe() : 'Secretário(a)'}`} /></div>)}
      {so('pulso', <><div className="pe-lbl"><span>{veTudo ? 'Pulso da secretaria' : 'Meu pulso'}</span><span>semana</span></div>
      <div className="pe-pulso">
        <div {...vai('#caixa/abertos')}><Anel pct={c.pct} tam={70} /><b>{c.pct}%</b><span>no prazo</span></div>
        <div {...vai('#caixa/fechados')}><Anel pct={Math.min(100, c.semana * 5)} tam={70} cor={['#18a36a', '#4fe3a1']} /><b>{c.semana}</b><span>entregas</span></div>
        <div {...vai('#caixa/atrasados')}><Anel pct={c.andamento ? Math.min(100, (c.atrasados / c.andamento) * 100) : 0} tam={70} cor={['#b5841f', '#f3d27a']} /><b>{c.atrasados}</b><span>atrasados</span></div>
      </div></>)}
      {so('online', <><div className="pe-lbl"><span>Equipe online</span></div>{online_}</>)}
    </div>
  )

  // Noite (padrão)
  return (
    <div className="pe pe-noite">
      {so('ola', <p className="pe-ola pe-clic" onClick={() => ir2(precisa ? '#caixa/atrasados' : '#caixa/abertos')}>{saud}.<small>{dataTxt}{precisa ? ` · ${precisa} ${precisa === 1 ? 'coisa pede' : 'coisas pedem'} você` : ' · tudo em dia'} · {new Date(agora).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })}</small></p>)}
      {so('ritmo', <div className="pe-heroi">
        <div {...vai('#caixa/abertos')} className="pe-anel-c pe-clic"><Anel pct={c.pct} /><span><b>{c.pct}<sup>%</sup></b>no prazo</span></div>
        <div className="pe-st">
          <button onClick={() => ir2('#caixa/atrasados')}><span>Atrasados</span><b className="verm">{c.atrasados}</b></button>
          <button onClick={() => ir2('#caixa/abertos')}><span>Em andamento</span><b>{c.andamento}</b></button>
          <button onClick={() => ir2('#caixa/fechados')}><span>Entregas na semana</span><b className="verde">{c.semana}</b></button>
        </div>
      </div>)}
      {so('faixa', <><div {...vai('#caixa/fechados')} className="pe-lbl pe-clic"><span>Entregas nos últimos 7 dias</span>{variacao !== 0 && <span className="az">{variacao > 0 ? '+' : ''}{variacao}%</span>}</div>
      <div {...vai('#caixa/fechados')} className="pe-faixa-c pe-clic"><Faixa vals={c.serie} /></div></>)}
      {so('prioridades', (lista.length > 0 || pendentes > 0) && <><div {...vai('#caixa/atrasados')} className="pe-lbl pe-clic"><span>Precisa de você agora</span><span className="verm">{precisa}</span></div>{convocacoes}{lista.map((i) => <Prioridade key={i.id} i={i} ir={ir} agora={agora} />)}</>)}
      {!semReunioes && so('agenda', <div className='pe-agenda-cel'><AgoraEAgenda eu={eu} membros={membros} reunioes={reunioes} titulo={`Agenda do(a) ${papel === cargoChefe() ? cargoChefe() : 'Secretário(a)'}`} /></div>)}
      {so('online', <><div className="pe-lbl"><span>Equipe online</span></div>{online_}</>)}
    </div>
  )
}

/* ------------------------------------------------------------------ Meus blocos (câmeras, painéis, links) */

export type Bloco = { id: string; titulo: string; url: string; tipo: 'video' | 'pagina' | 'link' | 'cartao'; quem: 'todos' | 'nucleo'; criado_em: number; ordem?: number; pagina?: number; texto?: string; tamanho?: 'pequeno' | 'grande'; anexos?: { url: string; nome: string; tipo: string }[] }

/** Só endereços https. YouTube vira o link de incorporar. Nunca guarda senha: só links oficiais de compartilhamento. */
export function urlSegura(u: string): string {
  try {
    const x = new URL(u.trim())
    if (x.protocol !== 'https:' || x.username || x.password) return ''
    if (/(^|\.)youtube\.com$/.test(x.hostname) && x.searchParams.get('v')) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.searchParams.get('v')!)}?autoplay=1&mute=1`
    if (x.hostname === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.pathname.slice(1))}?autoplay=1&mute=1`
    return x.toString()
  } catch { return '' }
}

export function useBlocos() {
  const [bs, setBs] = useState<Bloco[]>([])
  useEffect(() => onValue(no('config', 'blocos'), (s) => setBs(Object.entries((s.val() ?? {}) as Record<string, Omit<Bloco, 'id'>>).map(([id, b]) => ({ ...b, id })).sort((a, b) => (a.ordem ?? Infinity) - (b.ordem ?? Infinity) || a.criado_em - b.criado_em)), () => setBs([])), [])
  return bs
}

export function MeusBlocos({ eu }: { eu: Membro }) {
  const bs = useBlocos().filter((b) => b.quem === 'todos' || ehNucleo(eu.tipo) || (eu.ve_telas_de?.length ?? 0) > 0)
  const [grande, setGrande] = useState('')
  const [novo, setNovo] = useState(false)
  const [editando, setEditando] = useState(false)
  const [tela] = useState(0)
  const [posicoes, setPosicoes] = useState<Record<string, { x: number; y: number }>>({})
  useEffect(() => onValue(no('config', 'posicoes'), (x) => setPosicoes((x.val() ?? {}) as Record<string, { x: number; y: number }>), () => setPosicoes({})), [])
  const [total, setTotal] = useState(1)
  useEffect(() => onValue(no('config', 'telas_total'), (x) => setTotal(Math.max(1, Number(x.val()) || 1)), () => setTotal(1)), [])
  const visiveis = bs
  const replicar = (b: Bloco) => { const { id: _i, ...resto } = b; void push(no('config', 'blocos'), { ...resto, titulo: b.titulo + ' (cópia)', pagina: Math.min(tela + 1, total), criado_em: Date.now() }).catch(() => undefined) }
  const mover = (i: number, d: -1 | 1) => {
    const j = i + d; if (j < 0 || j >= visiveis.length) return
    const l = [...visiveis]; [l[i], l[j]] = [l[j], l[i]]
    void update(no('config', 'blocos'), Object.fromEntries(l.map((b, k) => [b.id, { ...b, ordem: k }])) as Record<string, unknown>).catch(() => undefined)
  }
  const renomear = (b: Bloco, titulo: string) => { const t = titulo.trim().slice(0, 80); if (t && t !== b.titulo) void update(no('config', 'blocos', b.id), { titulo: t }).catch(() => undefined) }
  const podeCartao = eu.adm || eu.dono || ehChefe(eu.tipo)
  if (!bs.length && total <= 1 && !podeCartao) return null
  const corpo = (b: Bloco, i: number) => {
          if (editando) return <div key={b.id} className="pe-edita" draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', String(i))} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const de = Number(e.dataTransfer.getData('text/plain')); if (!Number.isNaN(de) && de !== i) { const l = [...visiveis]; const [x] = l.splice(de, 1); l.splice(i, 0, x); void update(no('config', 'blocos'), Object.fromEntries(l.map((q, k) => [q.id, { ...q, ordem: k }])) as Record<string, unknown>).catch(() => undefined) } }}><span className="pe-alca" aria-hidden>⠿</span><input defaultValue={b.titulo} maxLength={80} onBlur={(e) => renomear(b, e.target.value)} aria-label="Nome do complemento" /><button className="mini quieto" onClick={() => mover(i, -1)} aria-label="Subir">▲</button><button className="mini quieto" onClick={() => mover(i, 1)} aria-label="Descer">▼</button><button className="mini quieto" onClick={() => replicar(b)}>Replicar</button></div>
          if (b.tipo === 'cartao') return <div key={b.id} className={'pe-bvideo ' + (b.tamanho === 'grande' ? 'grande' : '')}><div className="pe-bvideo-t"><b>{b.titulo}</b></div>{b.texto && <p>{b.texto}</p>}{b.url && urlSegura(b.url) && <iframe src={urlSegura(b.url)} title={b.titulo} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />}{(b.anexos ?? []).map((a) => /^image\//.test(a.tipo) ? <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer"><img src={a.url} alt={a.nome} style={{ maxWidth: '100%' }} /></a> : <div key={a.url}><a href={a.url} target="_blank" rel="noopener noreferrer">📄 {a.nome}</a><iframe src={a.url} title={a.nome} loading="lazy" style={{ width: '100%', height: 480 }} /></div>)}</div>
          const u = urlSegura(b.url); if (!u) return null
          if (b.tipo === 'link') return <a key={b.id} className="pe-blink" href={u} target="_blank" rel="noopener noreferrer"><i>🔗</i><span><b>{b.titulo}</b><small>{new URL(u).hostname}</small></span>›</a>
          return (
            <div key={b.id} className={'pe-bvideo' + (grande === b.id ? ' grande' : '')}>
              <div className="pe-bvideo-t"><b className="pe-clic" role="button" tabIndex={0} onClick={() => setGrande(grande === b.id ? '' : b.id)} onKeyDown={(e) => { if (e.key === 'Enter') setGrande(grande === b.id ? '' : b.id) }}>{b.tipo === 'video' ? '📹' : '📊'} {b.titulo}</b>{b.tipo === 'video' && <span className="pe-vivo">● AO VIVO</span>}<button className="mini quieto" onClick={() => setGrande(grande === b.id ? '' : b.id)}>{grande === b.id ? 'menor' : 'ampliar'}</button><a className="mini" href={u} target="_blank" rel="noopener noreferrer">↗</a></div>
              <iframe src={u} title={b.titulo} loading="lazy" referrerPolicy="no-referrer" allow="autoplay; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />
            </div>
          )
}
  return (
    <section className="bloco pe-blocos">
      <h2>Meus blocos {podeCartao && bs.length >= 1 && <button className="mini quieto" onClick={() => { if (editando) setEditando(false); else void pedirSenha('Editar o painel de todos (mudar nome, ordem, cópia e lugar dos cartões).').then((ok) => { if (ok) setEditando(true) }) }}>{editando ? 'Pronto' : 'Editar painel'}</button>}{editando && <button className="mini quieto" onClick={() => void pedirSenha('Voltar os cartões do painel de todos ao lugar normal.').then((ok) => { if (ok) void remove(no('config', 'posicoes')).catch(() => undefined) })}>Restaurar posições</button>}</h2>

      <Arrastavel chave="meus-blocos"><div className="pe-blocos-g">
        {!visiveis.length && <p className="dica" style={{ gridColumn: '1 / -1' }}>Tela em branco. Use ＋ Novo cartão ou ＋ Complementos para começar.</p>}
        {visiveis.map((b, i) => (
          <PosItem key={b.id} id={b.id} pos={posicoes[b.id]} editando={editando} salvar={(x, y) => void set(no('config', 'posicoes', b.id), { x, y }).catch(() => undefined)}>
            {corpo(b, i)}
          </PosItem>
        ))}
      </div></Arrastavel>
      {podeCartao && <PosItem id="add-cartao" pos={posicoes["add-cartao"]} editando={editando} salvar={(x, y) => void set(no('config', 'posicoes', 'add-cartao'), { x, y }).catch(() => undefined)}><button className="pe-add" onClick={() => setNovo(true)}>＋ Novo cartão<small>texto, foto ou PDF, pequeno ou grande</small></button></PosItem>}
      {(eu.adm || eu.dono) && <PosItem id="add-complementos" pos={posicoes["add-complementos"]} editando={editando} salvar={(x, y) => void set(no('config', 'posicoes', 'add-complementos'), { x, y }).catch(() => undefined)}><a className="pe-add" href="#complementos">＋ Complementos do painel<small>câmeras, painéis de números e atalhos</small></a></PosItem>}
      {novo && <NovoCartao fechar={() => setNovo(false)} />}
    </section>
  )
}

export function BlocosAdm() {
  const bs = useBlocos()
  const [titulo, setTitulo] = useState('')
  const [url, setUrl] = useState('')
  const [tipo, setTipo] = useState<Bloco['tipo']>('video')
  const [quem, setQuem] = useState<Bloco['quem']>('todos')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  return (
    <section className="bloco">
      <h2>Meus blocos do painel (ADM)</h2>
      <p className="dica">Coloque no painel de todos: câmeras das unidades, painéis e links. Use só o <b>link oficial de compartilhar ou incorporar</b> (começa com https). Nunca cole login nem senha: o Nosso Time não guarda senha de outros sistemas. Se a câmera só abre com senha, fale com o suporte para montarmos um acesso seguro.</p>
      <Mensagens />
      {bs.map((b) => <div key={b.id} className="linha-botoes"><span style={{ flex: 1 }}>{b.tipo === 'video' ? '📹' : b.tipo === 'pagina' ? '📊' : '🔗'} <b>{b.titulo}</b> <small className="sub">· {b.quem === 'nucleo' ? 'só Núcleo' : 'todos'}</small></span><button className="mini perigo quieto" disabled={ocupado} onClick={() => void pedirSenha(`Tirar "${b.titulo}" do painel de todos.`).then((ok) => { if (ok) void executar(() => remove(no('config', 'blocos', b.id))) })}>Tirar</button></div>)}
      <input placeholder="Nome do bloco (ex.: Câmeras · UBS Jacintinho)" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <input placeholder="Link https de compartilhar ou incorporar" value={url} onChange={(e) => setUrl(e.target.value)} style={{ marginTop: 8 }} />
      <div className="linha-botoes">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as Bloco['tipo'])} style={{ flex: 1 }}><option value="video">📹 Câmera / vídeo ao vivo</option><option value="pagina">📊 Painel ou página</option><option value="link">🔗 Só um link (abre fora)</option></select>
        <select value={quem} onChange={(e) => setQuem(e.target.value as Bloco['quem'])} style={{ flex: 1 }}><option value="todos">Todos veem</option><option value="nucleo">Só o Núcleo (Secretário(a), Gabinete, Assessoria)</option></select>
      </div>
      <button className="primario largo" disabled={ocupado || !titulo.trim() || !url.trim() || bs.length >= 20} onClick={() => void executar(async () => {
        if (!urlSegura(url)) throw new Error('Use um link que comece com https:// e sem usuário ou senha dentro dele.')
        if (!(await pedirSenha(`Pôr "${titulo.trim()}" no painel de ${quem === 'nucleo' ? 'todo o Núcleo' : 'todos'}.`))) return
        await push(no('config', 'blocos'), { titulo: titulo.trim().slice(0, 80), url: url.trim().slice(0, 500), tipo, quem, criado_em: Date.now() })
        setTitulo(''); setUrl(''); setAviso('Bloco adicionado ao painel.')
      })}>＋ Adicionar bloco</button>
    </section>
  )
}

type Compromisso = { id: string; titulo: string; quando: number; local?: string; tipo: string; obs?: string; por_nome?: string }

/**
 * "Em reunião agora" (em destaque, AO VIVO piscando) + agenda do Chefe (Agenda oficial e reuniões de hoje e amanhã).
 * Tudo tocável: abre o detalhe por cima.
 */
export function AgoraEAgenda({ eu, membros, reunioes, titulo, cartao }: { eu: Membro; membros: Membro[]; reunioes: Reuniao[]; titulo: string; cartao?: boolean }) {
  const [oficial, setOficial] = useState<Compromisso[]>([])
  useEffect(() => onValue(no('agenda'), (s) => setOficial(Object.entries((s.val() ?? {}) as Record<string, Omit<Compromisso, 'id'>>).map(([id, x]) => ({ ...x, id }))), () => setOficial([])), [])
  const agora = Date.now()
  const hoje = diaDe(agora), amanha = diaDe(agora + 86400e3)
  const agoraR = reunioes.filter((r) => r.status === 'ativa')
  const hora = (ms: number) => new Date(ms - FUSO).toISOString().slice(11, 16)
  const quandoTxt = (ms: number) => (diaDe(ms) === hoje ? 'hoje' : diaDe(ms) === amanha ? 'amanhã' : new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'short', day: 'numeric' }))
  type Ag = { em: number; t: string; s: string; abrir: () => void; pend?: boolean }
  const ag: Ag[] = ([
    ...oficial.filter((c) => c.quando >= agora - 3600e3 && diaDe(c.quando) <= amanha).map((c) => ({ em: c.quando, t: c.titulo, s: [c.tipo, c.local ? '📍 ' + c.local : ''].filter(Boolean).join(' · '),
      abrir: () => abrirFolha({ tipo: 'texto', titulo: c.titulo, sub: 'Agenda oficial', campos: [['Quando', `${quandoTxt(c.quando)} às ${hora(c.quando)}`], ['Tipo', c.tipo], ...(c.local ? [['Local', c.local] as [string, string]] : []), ...(c.obs ? [['Observação', c.obs] as [string, string]] : []), ...(c.por_nome ? [['Marcado por', c.por_nome] as [string, string]] : [])], atalho: { t: 'Ver a agenda completa', ir: '#reunioes' } }) })),
    ...reunioes.filter((r) => r.status === 'agendada' && r.quando >= agora - 3600e3 && diaDe(r.quando) <= amanha && (r.participantes?.[eu.id] || r.criador === eu.id)).map((r) => ({ em: r.quando, t: r.assunto, s: ['Reunião', r.local ? '📍 ' + r.local : r.link ? 'online' : '', r.criador_nome].filter(Boolean).join(' · '), pend: r.participantes?.[eu.id]?.status === 'convidado', abrir: () => abrirFolha({ tipo: 'reuniao', r }) })),
  ] as Ag[]).filter((a) => cartao || !a.pend).sort((a, b) => a.em - b.em).slice(0, 4)
  return (
    <>
      {agoraR.length > 0 && (
        <div className="pe-agora">
          <div className="pe-agora-t"><span className="pe-vivo-p" />EM REUNIÃO AGORA<b>{agoraR.length}</b></div>
          {agoraR.map((r) => {
            const ps = Object.entries(r.participantes ?? {}).filter(([, p]) => p.status !== 'recusado')
            const equipes = [...new Set(ps.map(([id]) => membros.find((m) => m.id === id)?.setor_nome).filter(Boolean))] as string[]
            return (
              <div key={r.id} {...tocavel(() => abrirFolha({ tipo: 'reuniao', r }), 'pe-agora-r pe-clic')}>
                <span className="pe-agora-tx"><b>{r.assunto}</b><small>desde {hora(r.quando)}{equipes.length ? ' · ' + equipes.slice(0, 3).join(', ') + (equipes.length > 3 ? ` e mais ${equipes.length - 3}` : '') : ''}</small></span>
                <span className="pe-agora-av">{ps.slice(0, 4).map(([id, p]) => <i key={id} title={p.nome}>{iniciais(p.nome)}</i>)}{ps.length > 4 && <i>+{ps.length - 4}</i>}</span>
              </div>
            )
          })}
        </div>
      )}
      <div className={cartao ? 'pe-sec' : 'pe-lbl'}>{cartao ? <h3>{titulo}</h3> : <span>{titulo}</span>}<a href="#reunioes">{cartao ? 'Ver tudo ›' : 'VER TUDO ›'}</a></div>
      <div className="pe-agenda">
        {ag.map((a, k) => <button key={k} onClick={a.abrir}><time>{hora(a.em)}</time><span><b>{a.t}</b><small>{quandoTxt(a.em)}{a.s ? ' · ' + a.s : ''}</small></span>{a.pend ? <em className="pe-ciente">Responder</em> : <em>Ver</em>}</button>)}
        {!ag.length && <p className="dica pe-agenda-vazia">Nada marcado para hoje e amanhã.</p>}
      </div>
    </>
  )
}

/* Posição livre (item 'arrastável'): o bloco se move com o mouse ou com o dedo; a posição fica salva por bloco. */
export function PosItem({ id, pos, editando, salvar, children }: { id: string; pos?: { x: number; y: number }; editando: boolean; salvar: (x: number, y: number) => void; children: React.ReactNode }) {
  const [arr, setArr] = useState<{ x: number; y: number } | null>(null)
  const base = arr ?? pos ?? { x: 0, y: 0 }
  const inicio = useRef<{ px: number; py: number; x: number; y: number } | null>(null)
  const ini = (e: React.PointerEvent) => { if (!editando) return; const alvo = e.target as Element; if (alvo.closest('button, input, select, textarea, a') && !alvo.classList.contains('pe-alca-pos')) return; (e.currentTarget as Element).setPointerCapture(e.pointerId); inicio.current = { px: e.clientX, py: e.clientY, x: base.x, y: base.y } }
  const mov = (e: React.PointerEvent) => { const i = inicio.current; if (!i) return; setArr({ x: i.x + e.clientX - i.px, y: i.y + e.clientY - i.py }) }
  const fim = () => { const i = inicio.current; inicio.current = null; if (i && arr) salvar(arr.x, arr.y); setArr(null) }
  return (
    <div className={'pe-pos' + (editando ? ' pe-pos-edita' : '')} data-id={id} onPointerDown={ini} onPointerMove={mov} onPointerUp={fim} onPointerCancel={fim} style={{ transform: editando ? `translate(${base.x}px, ${base.y}px)` : undefined, touchAction: editando ? 'none' : undefined, cursor: editando ? 'move' : undefined }}>
      {editando && <span className="pe-alca-pos" role="img" aria-label="Arrastar">⠿ arrastar</span>}
      {children}
    </div>
  )
}



/* Cada cartão de "Meus blocos" vira um bloco solto do painel (pedido do dono, 01/12: nada geminado). */
export function useBlocosVisiveis(eu: Membro) {
  return useBlocos().filter((b) => b.quem === 'todos' || ehNucleo(eu.tipo) || (eu.ve_telas_de?.length ?? 0) > 0)
}
function CorpoBloco({ b }: { b: Bloco }) {
  const [grande, setGrande] = useState(false)
          if (b.tipo === 'cartao') return <div key={b.id} className={'pe-bvideo ' + (b.tamanho === 'grande' ? 'grande' : '')}><div className="pe-bvideo-t"><b>{b.titulo}</b></div>{b.texto && <p>{b.texto}</p>}{b.url && urlSegura(b.url) && <iframe src={urlSegura(b.url)} title={b.titulo} loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />}{(b.anexos ?? []).map((a) => /^image\//.test(a.tipo) ? <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer"><img src={a.url} alt={a.nome} style={{ maxWidth: '100%' }} /></a> : <div key={a.url}><a href={a.url} target="_blank" rel="noopener noreferrer">📄 {a.nome}</a><iframe src={a.url} title={a.nome} loading="lazy" style={{ width: '100%', height: 480 }} /></div>)}</div>
          const u = urlSegura(b.url); if (!u) return null
          if (b.tipo === 'link') return <a key={b.id} className="pe-blink" href={u} target="_blank" rel="noopener noreferrer"><i>🔗</i><span><b>{b.titulo}</b><small>{new URL(u).hostname}</small></span>›</a>
          return (
            <div key={b.id} className={'pe-bvideo' + (grande ? ' grande' : '')}>
              <div className="pe-bvideo-t"><b className="pe-clic" role="button" tabIndex={0} onClick={() => setGrande(!grande)} onKeyDown={(e) => { if (e.key === 'Enter') setGrande(!grande) }}>{b.tipo === 'video' ? '📹' : '📊'} {b.titulo}</b>{b.tipo === 'video' && <span className="pe-vivo">● AO VIVO</span>}<button className="mini quieto" onClick={() => setGrande(!grande)}>{grande ? 'menor' : 'ampliar'}</button><a className="mini" href={u} target="_blank" rel="noopener noreferrer">↗</a></div>
              <iframe src={u} title={b.titulo} loading="lazy" referrerPolicy="no-referrer" allow="autoplay; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />
            </div>
          )
}
export function BlocoSolto({ b }: { b: Bloco }) {
  return <section className="bloco pe-blocos pe-solto"><CorpoBloco b={b} /></section>
}
export function AddCartao() {
  const [novo, setNovo] = useState(false)
  return <section className="bloco pe-blocos pe-solto"><button className="pe-add" onClick={() => setNovo(true)}>＋ Novo cartão<small>texto, foto ou PDF, pequeno ou grande</small></button>{novo && <NovoCartao fechar={() => setNovo(false)} />}</section>
}
export function AddComplementos() {
  return <section className="bloco pe-blocos pe-solto"><a className="pe-add" href="#complementos">＋ Complementos do painel<small>câmeras, painéis de números e atalhos</small></a></section>
}
