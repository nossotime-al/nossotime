import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { numBR } from '../lib/numero'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { auth, db, no, ORG } from '../lib/firebase'
import { atrasado, cargoChefe, doChefe, fechado, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { definirNumeros } from './Atualizar'
import logoEscuro from '../assets/nosso-time-escuro.svg'
import './sala.css'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { Icone } from '../icones'
import { mudarPainel, useMeuPainel, type Fixado } from '../lib/meuPainel'
import { AdicionarAoPainel, useVista } from './Fixados'
import { JanelaSenha, pedirSenha } from './PedirSenha'
import { LINK_CHAMADOS, SITE_CAMPO } from '../lib/sites'

/**
 * Sala de Comando · "Cockpit" (Modelo 1, escolhido pelo dono em 29/11/2026).
 * Palco fixo 1920×1080 que se ajusta à tela (telão, TV ou computador), letras grandes e tudo ao vivo.
 * Junta o Nosso Time (comandos e chamados internos) com o Time em Campo (chamados e inspeções das unidades).
 * Ranking: Modo Prefeitura = secretarias; Modo Secretaria = unidades/escolas e setores (sem ranking de servidores).
 * #sala abre na janela; #telao abre em tela cheia. Esc ou "Sair" fecham.
 */

type Ch = {
  id: string; org: string; unidade_nome?: string; ambiente?: string; categoria_problema?: string
  prioridade?: string; status?: string; prazo?: number; aberto_em?: number; resolvido_em?: number
  resolvido_por_nome?: string; responsavel_nome?: string
  foto_antes?: { url?: string }; foto_depois?: { url?: string }
}
type Vis = { org: string; unit_id: number; status: string; inspected_on: string; rooms?: { situacao?: string }[]; summary?: { pontos?: number } }
type Ev = { em: number; cor: string; t: string; s: string; lin: Lin }
/** Uma linha do painel de detalhe: toque abre o item (ir), o Time em Campo (fora) ou a conversa (quem). */
type Lin = { t: string; s?: string; cor?: string; ir?: string; fora?: string; fotos?: string[]; quem?: string }
type Det = { titulo: string; sub?: string; linhas: Lin[]; vazio?: string; atalhos?: { t: string; ir: string }[] }
const OP = SITE_CAMPO

const FUSO = 3 * 3600e3 // Maceió: UTC−3, sem horário de verão
const diaDe = (ms: number) => new Date(ms - FUSO).toISOString().slice(0, 10)
const horaDe = (ms: number) => new Date(ms - FUSO).getUTCHours()
const resolvidoNoPrazo = (c: Ch) => (c.resolvido_em ?? 0) <= (c.prazo ?? Infinity)
const chAberto = (c: Ch) => c.status === 'aberto' || c.status === 'andamento'
const chAtrasado = (c: Ch, agora: number) => chAberto(c) && (c.prazo ?? Infinity) < agora
const fim = (i: Item) => i.fechamento?.em ?? i.atualizado_em ?? 0
const siglas = (n: string) => n.replace(/^(secretaria|sec\.?|escola|em|cmei|ubs)\s+(de\s+|municipal\s+)?/i, '').split(/\s+/).filter((p) => p.length > 2 || /^[A-Z]{2,}$/.test(p)).slice(0, 2).map((p) => p[0]).join('').toUpperCase().replace(/^(.)$/, (_, a: string) => a + (n.replace(/[^a-zA-Z]/g, '')[1] ?? '').toUpperCase()) || n.slice(0, 2).toUpperCase()
function duracao(ms: number) {
  if (!ms) return '—'
  const h = Math.floor(ms / 3600e3), m = Math.round((ms % 3600e3) / 60e3)
  if (h >= 48) return `${Math.round(h / 24)}d`
  return h ? `${h}h${String(m).padStart(2, '0')}` : `${m}min`
}
const dataC = (ms?: number) => (ms ? new Date(ms).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' }) : '')
const ST: Record<string, string> = { aberto: 'Em aberto', andamento: 'Em andamento', resolvido: 'Resolvido', rejeitado: 'Recusado', cancelado: 'Cancelado' }
function linItem(i: Item, org: string, agora: number, extra = ''): Lin {
  const atr = !fechado(i) && atrasado(i, agora)
  const cor = i.status === 'resolvido' ? '#4fe3a1' : atr ? '#ff5a5a' : i.nivel === 'urgente' ? '#ff9b4d' : fechado(i) ? '#8FA6CC' : '#4FB3F2'
  const quando = i.status === 'resolvido' ? 'entregue ' + dataC(fim(i)) : fechado(i) ? '' : 'prazo ' + dataC(i.prazo) + (atr ? ' (atrasado)' : '')
  return {
    t: (i.nivel === 'urgente' && !fechado(i) ? '🔴 ' : '') + i.titulo, cor,
    s: [i.tipo === 'comando' ? 'Comando' : 'Tarefa', ST[i.status] ?? i.status, quando, i.responsavel_nome, extra].filter(Boolean).join(' · '),
    ir: org === ORG ? '#item/' + i.id : undefined, quem: org === ORG ? i.responsavel : undefined,
  }
}
function linCh(c: Ch, agora: number, extra = ''): Lin {
  const atr = chAtrasado(c, agora)
  const quando = c.status === 'resolvido' ? 'resolvido ' + dataC(c.resolvido_em) + (c.resolvido_por_nome ? ' por ' + c.resolvido_por_nome : '') : 'prazo ' + dataC(c.prazo) + (atr ? ' (atrasado)' : '')
  return {
    t: (c.prioridade === 'Urgente' && chAberto(c) ? '🔴 ' : '') + ([c.unidade_nome, c.ambiente].filter(Boolean).join(' · ') || 'Chamado da unidade'),
    s: [c.categoria_problema, c.prioridade, ST[c.status ?? ''] ?? c.status, quando, c.status !== 'resolvido' ? c.responsavel_nome : '', extra].filter(Boolean).join(' · '),
    cor: c.status === 'resolvido' ? '#4fe3a1' : atr ? '#ff5a5a' : c.prioridade === 'Urgente' ? '#ff9b4d' : '#4FB3F2',
    fotos: [c.foto_antes?.url, c.foto_depois?.url].filter(Boolean) as string[], fora: LINK_CHAMADOS,
  }
}
/** Ordem do detalhe: atrasados, urgentes, depois o prazo mais perto. */
const peso = (l: Lin) => (l.cor === '#ff5a5a' ? 0 : l.cor === '#ff9b4d' ? 1 : l.cor === '#4FB3F2' ? 2 : 3)
const ordenarLin = (ls: Lin[]) => [...ls].sort((a, b) => peso(a) - peso(b))
function ha(ms: number, agora: number) {
  const m = Math.max(1, Math.round((agora - ms) / 60e3))
  return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dias`
}

/** Grupo do ranking e dos gargalos: secretaria, unidade/escola ou setor. */
type G = { nome: string; abertos: number; atrasados: number; urgentes: number; resolvidos: number; noPrazo: number; detalhe: string; indiceInsp?: number; lin: Lin[]; insp?: Lin }
const novoG = (nome: string): G => ({ nome, abertos: 0, atrasados: 0, urgentes: 0, resolvidos: 0, noPrazo: 0, detalhe: '', lin: [] })
function somaItem(g: G, i: Item, agora: number, org = ORG) {
  if (i.status === 'cancelado') return
  if (i.status === 'resolvido' || !fechado(i)) g.lin.push(linItem(i, org, agora))
  if (i.status === 'resolvido') { g.resolvidos++; if (fim(i) <= i.prazo) g.noPrazo++; return }
  if (fechado(i)) return
  g.abertos++
  if (i.nivel === 'urgente') { g.urgentes++; if (!g.detalhe) g.detalhe = i.titulo }
  if (atrasado(i, agora)) { g.atrasados++; if (!g.detalhe) g.detalhe = i.titulo } else g.noPrazo++
}
function somaCh(g: G, c: Ch, agora: number) {
  if (c.status === 'resolvido' || chAberto(c)) g.lin.push(linCh(c, agora))
  if (c.status === 'resolvido') { g.resolvidos++; if (resolvidoNoPrazo(c)) g.noPrazo++; return }
  if (!chAberto(c)) return
  g.abertos++
  const d = [c.unidade_nome, c.ambiente, c.categoria_problema].filter(Boolean).join(' · ')
  if (c.prioridade === 'Urgente') { g.urgentes++; g.detalhe = g.detalhe || d }
  if (chAtrasado(c, agora)) { g.atrasados++; g.detalhe = g.detalhe || d } else g.noPrazo++
}
const pctG = (g: G) => {
  const base = g.abertos + g.resolvidos
  const p = base ? Math.round((g.noPrazo / base) * 100) : null
  if (g.indiceInsp == null) return p ?? 100
  const insp = 100 - g.indiceInsp
  return p == null ? insp : Math.round((p + insp) / 2)
}

function Anel({ arcos, centro }: { arcos: { v: number; c: [string, string] }[]; centro: React.ReactNode }) {
  const R = [170, 146, 122]
  return (
    <div className="ck-anel">
      <svg viewBox="0 0 380 380">
        <defs>{arcos.map((a, i) => <linearGradient key={i} id={'ckg' + i} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={a.c[0]} /><stop offset="1" stopColor={a.c[1]} /></linearGradient>)}</defs>
        {Array.from({ length: 60 }, (_, i) => { const t = (i / 60) * 2 * Math.PI, r2 = i % 5 ? 182 : 178; return <line key={i} x1={190 + 186 * Math.sin(t)} y1={190 - 186 * Math.cos(t)} x2={190 + r2 * Math.sin(t)} y2={190 - r2 * Math.cos(t)} stroke="rgba(168,184,208,.35)" strokeWidth="1.5" /> })}
        {arcos.map((a, i) => {
          if (a.v <= 0) return <circle key={i} cx="190" cy="190" r={R[i]} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="16" />
          const C = 2 * Math.PI * R[i]
          return (
            <g key={i}>
              <circle cx="190" cy="190" r={R[i]} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="16" />
              <circle className="ck-arco" cx="190" cy="190" r={R[i]} fill="none" stroke={`url(#ckg${i})`} strokeWidth="16" strokeLinecap="round"
                strokeDasharray={`${C * Math.max(0.005, Math.min(1, a.v))} ${C}`} transform="rotate(-90 190 190)" style={{ filter: `drop-shadow(0 0 10px ${a.c[1]})` }} />
            </g>
          )
        })}
      </svg>
      <div className="ck-anel-c">{centro}</div>
    </div>
  )
}

function Linha({ vals, cor, area = false, w = 160, h = 26, meta }: { vals: number[]; cor: string; area?: boolean; w?: number; h?: number; meta?: number }) {
  const max = Math.max(1, ...vals, meta ?? 0)
  const pts = vals.map((v, i) => [vals.length > 1 ? (i / (vals.length - 1)) * w : w / 2, h - 4 - (v / max) * (h - 8)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  const id = 'ckl' + cor.slice(1)
  const ult = pts[pts.length - 1]
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="ck-linha">
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor} stopOpacity=".45" /><stop offset="1" stopColor={cor} stopOpacity="0" /></linearGradient></defs>
      {area && <path d={`${d} L${ult[0]} ${h} L${pts[0][0]} ${h}Z`} fill={`url(#${id})`} />}
      {meta != null && <line x1="0" x2={w} y1={h - 4 - (meta / max) * (h - 8)} y2={h - 4 - (meta / max) * (h - 8)} stroke="rgba(217,166,55,.55)" strokeDasharray="5 6" vectorEffect="non-scaling-stroke" />}
      <path d={d} fill="none" stroke={cor} strokeWidth={area ? 3 : 2} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ filter: `drop-shadow(0 0 6px ${cor})` }} />
    </svg>
  )
}

export function Sala({ itens, membros, marca, nomeOrg, gabinete, cheia = true, todas = false }: { itens: Item[]; membros: Membro[]; marca: string; nomeOrg: string; gabinete: boolean; cheia?: boolean; todas?: boolean }) {
  const [agora, setAgora] = useState(Date.now())
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [outros, setOutros] = useState<Record<string, Item[]>>({})
  const [chs, setChs] = useState<Record<string, Ch[]>>({})
  const [vis, setVis] = useState<Record<string, Vis[]>>({})
  const [unid, setUnid] = useState<Record<string, Record<string, string>>>({})
  const [periodo, setPeriodo] = useState<'hoje' | '7' | '30'>('hoje')
  const [det, setDet] = useState<Det | null>(null)
  // reuniões acontecendo agora e agenda oficial do Chefe (topo da Sala)
  const [reus, setReus] = useState<Reuniao[]>([])
  const [agendaOf, setAgendaOf] = useState<{ id: string; titulo: string; quando: number; local?: string; tipo?: string }[]>([])
  useEffect(() => onValue(no('reunioes'), (x) => setReus(Object.entries((x.val() ?? {}) as Record<string, Omit<Reuniao, 'id'>>).map(([id, r]) => ({ ...r, id }))), () => undefined), [])
  useEffect(() => onValue(no('agenda'), (x) => setAgendaOf(Object.entries((x.val() ?? {}) as Record<string, { titulo: string; quando: number; local?: string; tipo?: string }>).map(([id, c]) => ({ ...c, id }))), () => undefined), [])
  // Sala editável (30/11): cada espaço mostra o padrão ou o que o Chefe colocar ali (qualquer secretaria, unidade, chamado…)
  const cfgP = useMeuPainel()
  const [editando, setEditando] = useState(false)
  const [trocando, setTrocando] = useState('')
  const fxDe = (slot: string): Fixado | undefined => { const id = cfgP.sala?.[slot]; const f = id ? cfgP.fixados?.[id] : undefined; return f && (todas || !f.org || f.org === ORG) ? f : undefined }
  const detAberto = useRef(false)
  detAberto.current = Boolean(det)
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 10000); return () => clearInterval(t) }, [])
  useEffect(() => { if (gabinete) return escutarSecretarias(setSecs) }, [gabinete])
  const prefeitura = gabinete && secs.length > 1
  const orgs = prefeitura ? secs.map((s) => s.org) : [ORG]
  const nomeDe = (org: string) => secs.find((s) => s.org === org)?.nome ?? nomeOrg

  // Nosso Time das outras secretarias (Modo Prefeitura)
  useEffect(() => {
    const fins = secs.filter((s) => s.org !== ORG).map((s) => escutarItensDe(s.org, (l) => setOutros((d) => ({ ...d, [s.org]: l ?? [] }))))
    return () => fins.forEach((f) => f())
  }, [secs.map((s) => s.org).join()])
  // Time em Campo: chamados, inspeções e unidades de cada órgão (só leitura; sem permissão, fica vazio)
  useEffect(() => {
    const fins = orgs.flatMap((org) => [
      onValue(ref(db, `orgaos/${org}/chamados`), (x) => setChs((d) => ({ ...d, [org]: Object.entries((x.val() ?? {}) as Record<string, Omit<Ch, 'id' | 'org'>>).map(([id, c]) => ({ ...c, id, org })) })), () => undefined),
      onValue(ref(db, `orgaos/${org}/inspecoes`), (x) => setVis((d) => ({ ...d, [org]: Object.values((x.val() ?? {}) as Record<string, Omit<Vis, 'org'>>).map((v) => ({ ...v, org })) })), () => undefined),
      onValue(ref(db, `orgaos/${org}/unidades`), (x) => {
        const m: Record<string, string> = {}
        for (const [k, u] of Object.entries((x.val() ?? {}) as Record<string, { name?: string }>)) m[k] = u?.name ?? ''
        setUnid((d) => ({ ...d, [org]: m }))
      }, () => undefined),
    ])
    return () => fins.forEach((f) => f())
  }, [orgs.join()])

  // tela cheia só no #telao; Esc volta
  useEffect(() => {
    if (cheia) document.documentElement.requestFullscreen?.().catch(() => undefined)
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (detAberto.current) { setDet(null); return }
      if (!document.fullscreenElement) location.hash = cheia ? '#sala' : '#painel'
    }
    addEventListener('keydown', esc)
    return () => { removeEventListener('keydown', esc); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined) }
  }, [cheia])
  useEffect(() => {
    if (document.getElementById('ck-fontes')) return
    const l = document.createElement('link'); l.id = 'ck-fontes'; l.rel = 'stylesheet'
    l.href = 'https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&family=Inter:wght@400;500;600;700&display=swap'
    document.head.appendChild(l)
  }, [])

  // palco 1920×1080 que cabe em qualquer tela
  const caixa = useRef<HTMLDivElement>(null)
  const [esc, setEsc] = useState(0.5)
  // 2 experiências novas da Sala (aprovadas em 01/12) + a clássica; cada aparelho guarda a sua
  const [modelo, setModeloSala] = useState<'cockpit' | 'calor' | 'classica'>(() => { try { const v = localStorage.getItem('nt-sala-modelo'); return v === 'calor' || v === 'classica' ? v : 'cockpit' } catch { return 'cockpit' } })
  const trocarModelo = (m: 'cockpit' | 'calor' | 'classica') => { setModeloSala(m); try { localStorage.setItem('nt-sala-modelo', m) } catch { /* */ } }
  // celular e tablet em pé: em vez de encolher o palco de 1920×1080, os blocos descem um embaixo do outro
  const [movel, setMovel] = useState(false)
  useLayoutEffect(() => {
    const el = caixa.current; if (!el) return
    const medir = () => { setEsc(Math.min(el.clientWidth / 1920, el.clientHeight / 1080)); setMovel(el.clientWidth < 900) }
    medir(); const ro = new ResizeObserver(medir); ro.observe(el); return () => ro.disconnect()
  }, [])

  const d = useMemo(() => {
    // o que é do Chefe (comandos, monitoramentos e o que ele acompanha) fica separado dos chamados da equipe
    const uid = auth.currentUser?.uid
    const brutos = (org: string) => (org === ORG ? itens : outros[org] ?? [])
    const itensDe = (org: string) => brutos(org).filter((i) => doChefe(i, uid))
    const equipeAbertos = orgs.flatMap((o) => brutos(o).filter((i) => !doChefe(i, uid) && !fechado(i)).map((i) => ({ i, o })))
    const equipeAtr = equipeAbertos.filter(({ i }) => atrasado(i, agora)).length
    const equipeLin = ordenarLin(equipeAbertos.map(({ i, o }) => linItem(i, o, agora, prefeitura ? nomeDe(o) : '')))
    const todosItens = orgs.flatMap(itensDe)
    const todosCh = orgs.flatMap((o) => chs[o] ?? [])
    const todasVis = orgs.flatMap((o) => vis[o] ?? [])
    const hoje = diaDe(agora)
    const mes = hoje.slice(0, 7)

    // números gerais
    const geral = novoG('geral')
    for (const o of orgs) itensDe(o).forEach((i) => somaItem(geral, i, agora, o))
    todosCh.forEach((c) => somaCh(geral, c, agora))
    const secDe = (org: string) => (prefeitura ? nomeDe(org) : '')
    const abertosLin = ordenarLin([
      ...orgs.flatMap((o) => itensDe(o).filter((i) => !fechado(i)).map((i) => linItem(i, o, agora, secDe(o)))),
      ...todosCh.filter(chAberto).map((c) => linCh(c, agora, secDe(c.org))),
    ])
    const urgLin = abertosLin.filter((l) => l.t.startsWith('🔴'))
    const chResLin = todosCh.filter((c) => c.status === 'resolvido').sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).map((c) => linCh(c, agora, secDe(c.org)))
    const nomeUnid = (v: Vis) => unid[v.org]?.[String(v.unit_id)] || 'Unidade ' + v.unit_id
    const linVis = (v: Vis): Lin => {
      const r = (v.rooms ?? []).filter((a) => a.situacao)
      const pe = r.filter((a) => a.situacao === 'Péssimo').length, rg = r.filter((a) => a.situacao === 'Regular').length
      return { t: nomeUnid(v), s: [dataC(Date.parse(v.inspected_on + 'T12:00:00Z')), `${r.length} ambientes`, pe ? `${pe} péssimo${pe > 1 ? 's' : ''}` : '', rg ? `${rg} regular${rg > 1 ? 'es' : ''}` : '', secDe(v.org)].filter(Boolean).join(' · '),
        cor: pe ? '#ff5a5a' : rg ? '#D9A637' : '#4fe3a1', fora: OP + '#painel' }
    }
    const pct = pctG(geral)
    const chRes = todosCh.filter((c) => c.status === 'resolvido').length
    const taxaCh = todosCh.length ? chRes / todosCh.length : 0
    const totalUnid = orgs.reduce((n, o) => n + Object.keys(unid[o] ?? {}).length, 0)
    const inspMes = new Set(todasVis.filter((v) => v.status === 'completed' && v.inspected_on?.startsWith(mes)).map((v) => v.org + v.unit_id)).size
    const taxaInsp = totalUnid ? inspMes / totalUnid : 0

    // entregas com hora (itens resolvidos + chamados resolvidos)
    const entregasR = [
      ...orgs.flatMap((o) => itensDe(o).filter((i) => i.status === 'resolvido' && fim(i)).map((i) => ({ em: fim(i), lin: linItem(i, o, agora, secDe(o)), dur: fim(i) - i.criado_em }))),
      ...todosCh.filter((c) => c.status === 'resolvido' && c.resolvido_em).map((c) => ({ em: c.resolvido_em!, lin: linCh(c, agora, secDe(c.org)), dur: c.aberto_em ? c.resolvido_em! - c.aberto_em : 0 })),
    ].sort((a, b) => b.em - a.em)
    const entregas = entregasR.map((e) => e.em)
    const entregasMesLin = entregasR.filter((e) => diaDe(e.em).startsWith(mes)).map((e) => e.lin)
    const entregasMes = entregas.filter((t) => diaDe(t).startsWith(mes)).length
    const dias = (n: number) => Array.from({ length: n }, (_, k) => diaDe(agora - (n - 1 - k) * 86400e3))
    const porDia = (lista: number[], n: number) => { const ds = dias(n); return ds.map((x) => lista.filter((t) => diaDe(t) === x).length) }
    const inspDias = (n: number) => dias(n).map((x) => todasVis.filter((v) => v.status === 'completed' && v.inspected_on === x).length)
    const inspHojeV = todasVis.filter((v) => v.status === 'completed' && v.inspected_on === hoje)
    const inspHoje = inspHojeV.length
    const inspHojeLin = inspHojeV.map(linVis)
    // unidades: inspecionadas no mês primeiro, depois as que faltam
    const unidLin: Lin[] = []
    for (const o of orgs) for (const [k, nome] of Object.entries(unid[o] ?? {})) {
      const v = todasVis.filter((x) => x.org === o && String(x.unit_id) === k && x.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))[0]
      unidLin.push(v && v.inspected_on.startsWith(mes) ? linVis(v) : { t: nome, s: [v ? 'última inspeção ' + dataC(Date.parse(v.inspected_on + 'T12:00:00Z')) : 'nunca inspecionada', 'falta inspecionar este mês', secDe(o)].filter(Boolean).join(' · '), cor: '#8FA6CC', fora: OP + '#inicio' })
    }
    unidLin.sort((a, b) => (a.cor === '#8FA6CC' ? 1 : 0) - (b.cor === '#8FA6CC' ? 1 : 0))

    // tempo médio de resolução (últimos 30 dias)
    const janela = agora - 30 * 86400e3
    const tempos = [
      ...todosCh.filter((c) => c.status === 'resolvido' && c.aberto_em && (c.resolvido_em ?? 0) > janela).map((c) => c.resolvido_em! - c.aberto_em!),
      ...todosItens.filter((i) => i.status === 'resolvido' && fim(i) > janela).map((i) => fim(i) - i.criado_em),
    ].filter((t) => t > 0)
    const media = tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : 0
    const tempoLin = entregasR.filter((e) => e.em > janela && e.dur > 0).sort((a, b) => b.dur - a.dur).map((e) => ({ ...e.lin, s: 'levou ' + duracao(e.dur) + ' · ' + e.lin.s }))
    const mediaDias = dias(7).map((x) => {
      const ts = todosCh.filter((c) => c.status === 'resolvido' && c.aberto_em && c.resolvido_em && diaDe(c.resolvido_em) === x).map((c) => c.resolvido_em! - c.aberto_em!)
      return ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : 0
    })

    // gráfico
    let serie: number[], rotulos: string[]
    if (periodo === 'hoje') {
      const hs = Array.from({ length: 13 }, (_, k) => k + 7)
      const deHoje = entregas.filter((t) => diaDe(t) === hoje)
      const hAgora = horaDe(agora)
      serie = hs.filter((h) => h <= Math.max(7, hAgora)).map((h) => deHoje.filter((t) => (h === 7 ? horaDe(t) <= 7 : h === 19 ? horaDe(t) >= 19 : horaDe(t) === h)).length)
      rotulos = hs.filter((_, k) => k % 2 === 0).map((h) => h + 'h')
    } else {
      const n = periodo === '7' ? 7 : 30
      serie = porDia(entregas, n)
      rotulos = dias(n).filter((_, k) => n === 7 || k % 5 === 0 || k === n - 1).map((x) => x.slice(8) + '/' + x.slice(5, 7))
    }
    const totalSerie = serie.reduce((a, b) => a + b, 0)
    const desde = periodo === 'hoje' ? hoje : dias(periodo === '7' ? 7 : 30)[0]
    const serieLin = entregasR.filter((e) => diaDe(e.em) >= desde).map((e) => ({ ...e.lin, s: (periodo === 'hoje' ? `${String(horaDe(e.em)).padStart(2, '0')}h · ` : '') + e.lin.s }))
    const mediaSerie = serie.length ? totalSerie / serie.length : 0
    const colunasGrafico = periodo === 'hoje' ? 13 : serie.length

    // grupos: secretarias (Prefeitura) ou setores + unidades (Secretaria)
    const grupos: G[] = []
    if (prefeitura) {
      for (const s of secs) {
        const g = novoG(s.nome)
        itensDe(s.org).forEach((i) => somaItem(g, i, agora, s.org)); (chs[s.org] ?? []).forEach((c) => somaCh(g, c, agora))
        if (g.abertos + g.resolvidos) grupos.push(g)
      }
    } else {
      const m = new Map<string, G>()
      const pega = (k: string) => { let g = m.get(k); if (!g) { g = novoG(k); m.set(k, g) } return g }
      for (const i of itensDe(ORG)) {
        const vistos = new Set<string>()
        for (const pid of Object.keys(i.participantes ?? {})) {
          const p = membros.find((x) => x.id === pid); const k = p ? (p.tipo === 'setor' ? p.setor_nome || 'Setor' : 'Núcleo') : ''
          if (k && k !== 'Núcleo' && !vistos.has(k)) { vistos.add(k); somaItem(pega(k), i, agora) }
        }
      }
      for (const c of chs[ORG] ?? []) if (c.unidade_nome) somaCh(pega(c.unidade_nome), c, agora)
      // índice da última inspeção de cada unidade (0 = tudo bom, 100 = tudo péssimo)
      const ult = new Map<number, Vis>()
      for (const v of vis[ORG] ?? []) if (v.status === 'completed') { const u = ult.get(v.unit_id); if (!u || v.inspected_on > u.inspected_on) ult.set(v.unit_id, v) }
      for (const v of ult.values()) {
        const nome = unid[ORG]?.[String(v.unit_id)]; if (!nome) continue
        const r = (v.rooms ?? []).filter((a) => a.situacao)
        const ind = r.length ? Math.round(((r.filter((a) => a.situacao === 'Regular').length + 2 * r.filter((a) => a.situacao === 'Péssimo').length) / (2 * r.length)) * 100) : v.summary?.pontos
        if (ind != null) { const g = pega(nome); g.indiceInsp = ind; g.insp = linVis(v) }
      }
      grupos.push(...m.values())
    }
    const gargalos = grupos.filter((g) => g.urgentes + g.atrasados > 0).sort((a, b) => b.urgentes * 2 + b.atrasados - (a.urgentes * 2 + a.atrasados)).slice(0, 4)
    const maxGar = Math.max(1, ...gargalos.map((g) => g.urgentes * 2 + g.atrasados))
    const ordenado = [...grupos].map((g) => ({ g, p: pctG(g) })).sort((a, b) => b.p - a.p || b.g.resolvidos - a.g.resolvidos)
    const melhores = ordenado.slice(0, 3)
    const piores = ordenado.length > 3 ? [...ordenado].reverse().slice(0, Math.min(3, ordenado.length - 3)) : []

    // acontecendo agora
    const evs: Ev[] = []
    const sec = (org: string) => (prefeitura ? ` · ${nomeDe(org)}` : '')
    for (const c of todosCh) {
      const lin = linCh(c, agora, secDe(c.org))
      if (c.status === 'resolvido' && c.resolvido_em) evs.push({ em: c.resolvido_em, cor: '#4fe3a1', t: `Chamado resolvido · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: c.resolvido_por_nome ?? '', lin })
      if (c.aberto_em) evs.push({ em: c.aberto_em, cor: c.prioridade === 'Urgente' ? '#ff5a5a' : '#4FB3F2', t: `${c.prioridade === 'Urgente' ? 'Novo urgente' : 'Novo chamado'} · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: (c.categoria_problema ?? '') + sec(c.org), lin })
    }
    for (const o of orgs) for (const i of itensDe(o)) {
      const lin = linItem(i, o, agora, secDe(o))
      if (i.status === 'resolvido' && fim(i)) evs.push({ em: fim(i), cor: '#4fe3a1', t: `Entregue · ${i.titulo}`, s: (i.fechamento?.nome ?? i.responsavel_nome ?? '') + sec(o), lin })
      evs.push({ em: i.criado_em, cor: i.nivel === 'urgente' ? '#ff5a5a' : '#4FB3F2', t: `${i.nivel === 'urgente' ? 'Urgente' : i.tipo === 'comando' ? 'Novo comando' : 'Nova tarefa'} · ${i.titulo}`, s: i.criador_nome + sec(o), lin })
    }
    // inspeções concluídas entram no feed: a data da visita vira o horário de referência (12h)
    for (const v of todasVis) {
      if (v.status !== 'completed' || !v.inspected_on) continue
      const em = Date.parse(`${v.inspected_on}T12:00:00-03:00`)
      if (!isFinite(em) || em < agora - 7 * 86400e3) continue
      const nome_ = unid[v.org]?.[String(v.unit_id)] ?? 'unidade ' + v.unit_id
      evs.push({ em, cor: '#B98BFF', t: `Inspeção concluída · ${nome_}`, s: '', lin: { t: nome_, s: 'inspecionada em ' + v.inspected_on.split('-').reverse().join('/') } })
    }
    evs.sort((a, b) => b.em - a.em)

    // galeria: chamados resolvidos com foto antes e depois
    const fotos = todosCh.filter((c) => c.status === 'resolvido' && c.foto_antes?.url && c.foto_depois?.url).sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 3)

    return {
      pct, atrasados: geral.atrasados, urgentes: geral.urgentes, taxaCh, taxaInsp, inspMes, totalUnid,
      inspHoje, inspSerie: inspDias(10), entregasMes, entregasSerie: porDia(entregas, 10), media, mediaDias,
      equipeLin, equipeAtr, abertosLin, urgLin, chResLin, inspHojeLin, unidLin, entregasMesLin, tempoLin, serieLin, abertos: geral.abertos,
      serie, rotulos, totalSerie, mediaSerie, colunasGrafico, gargalos, maxGar, melhores, piores, evs: evs.slice(0, 4), evs8: evs.slice(0, 8), fotos, grupos: ordenado,
    }
  }, [agora, itens, membros, outros, chs, vis, unid, periodo, prefeitura, secs, orgs.join()])

  useEffect(() => definirNumeros([
    { rotulo: 'Ritmo de execução', numero: d.pct, sufixo: '%', cor: '#4FB3F2', texto: d.atrasados ? `${d.atrasados} atrasado${d.atrasados > 1 ? 's' : ''} agora` : 'nenhum atrasado' },
    { rotulo: 'Entregas no mês', numero: d.entregasMes, cor: '#4fe3a1', texto: 'comandos e tarefas resolvidos', serie: d.entregasSerie },
    { rotulo: d.gargalos[0] ? 'Gargalo nº 1' : 'Urgentes agora', numero: d.gargalos[0] ? d.gargalos[0].urgentes + d.gargalos[0].atrasados : d.urgentes, cor: '#ff7b7b', texto: d.gargalos[0] ? `${d.gargalos[0].nome} · ${d.gargalos[0].detalhe}` : 'nada urgente parado' },
  ]), [d.pct, d.atrasados, d.entregasMes, d.urgentes, d.gargalos[0]?.nome])

  const relogio = new Date(agora - FUSO)
  const hora = `${String(relogio.getUTCHours()).padStart(2, '0')}:${String(relogio.getUTCMinutes()).padStart(2, '0')}`
  const data = new Date(agora).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
  const fmt = (n: number) => numBR(n)
  const corGar = (k: number) => (['#ff5a5a', '#ff9b4d', '#D9A637', '#D9A637'] as const)[k]
  const quem = prefeitura ? cargoChefe() : 'Secretário(a)'
  /** Tudo na Sala é tocável: abre o painel de detalhe por cima. */
  const toque = (abrir: () => Det) => ({
    role: 'button' as const, tabIndex: 0,
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); setDet(abrir()) },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setDet(abrir()) } },
  })
  const hhmm = (ms: number) => { const x = new Date(ms - FUSO); return `${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}` }
  const emReuniao = reus.filter((r) => r.status === 'ativa')
  const [aviso, setAviso] = useState<{ t: string; k: number; tom: 'reuniao' | 'atraso' | 'urgente' | 'ritmo' | 'fim' } | null>(null)
  const antes = useRef<{ atr: number; urg: number; ids: string[]; pct: number; nomes: Record<string, string> } | null>(null)
  // roda a cada atualização da sala (sem lista de dependências), para nenhuma mudança passar despercebida
  useEffect(() => {
    const ids = emReuniao.map((x) => x.id)
    const nomes = Object.fromEntries(emReuniao.map((x) => [x.id, x.assunto]))
    const atual = { atr: d.atrasados, urg: d.urgentes, ids, pct: d.pct, nomes }
    const p = antes.current
    antes.current = atual
    if (!p) return
    const novas = ids.filter((i) => !p.ids.includes(i))
    const saiu = p.ids.filter((i) => !ids.includes(i))
    let msg = '', tom: 'reuniao' | 'atraso' | 'urgente' | 'ritmo' | 'fim' | null = null
    if (novas.length) { msg = `REUNIÃO COMEÇOU AGORA: ${nomes[novas[0]]}`; tom = 'reuniao' }
    else if (saiu.length) { msg = `Reunião encerrada: ${p.nomes[saiu[0]] ?? ''}`; tom = 'fim' }
    else if (atual.atr > p.atr) { msg = `PRAZO ESTOUROU: ${atual.atr - p.atr} ${atual.atr - p.atr === 1 ? 'demanda passou' : 'demandas passaram'} do prazo`; tom = 'atraso' }
    else if (atual.atr < p.atr) { msg = `Atrasado resolvido: agora são ${atual.atr}`; tom = 'ritmo' }
    else if (atual.urg > p.urg) { msg = `NOVA URGÊNCIA: ${atual.urg} no total`; tom = 'urgente' }
    else if (atual.pct !== p.pct) { msg = `Ritmo da secretaria agora em ${atual.pct}%`; tom = 'ritmo' }
    if (msg && tom) setAviso({ t: msg, k: Date.now(), tom })
  })
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(null), 120000); return () => clearTimeout(t) }, [aviso?.k])
  const hojeS = diaDe(agora)
  const agendaHoje = [
    ...agendaOf.filter((c) => diaDe(c.quando) === hojeS && c.quando > agora - 3600e3).map((c) => ({ em: c.quando, lin: { t: `${hhmm(c.quando)} · ${c.titulo}`, s: [c.tipo, c.local].filter(Boolean).join(' · '), cor: '#D9A637', ir: '#reunioes' } as Lin })),
    ...reus.filter((r) => r.status === 'agendada' && diaDe(r.quando) === hojeS && r.quando > agora - 3600e3).map((r) => ({ em: r.quando, lin: { t: `${hhmm(r.quando)} · ${r.assunto}`, s: ['Reunião', r.local || (r.link ? 'online' : ''), r.criador_nome].filter(Boolean).join(' · '), cor: '#4FB3F2', ir: '#reuniao/' + r.id } as Lin })),
  ].sort((a, b) => a.em - b.em)
  const linReuniao = (r: Reuniao): Lin => {
    const ps = Object.entries(r.participantes ?? {}).filter(([, p]) => p.status !== 'recusado')
    const equipes = [...new Set(ps.map(([id]) => membros.find((m) => m.id === id)?.setor_nome).filter(Boolean))]
    return { t: r.assunto, s: [`desde ${hhmm(r.quando)}`, `${ps.length} pessoa${ps.length === 1 ? '' : 's'}`, equipes.join(', '), r.criador_nome].filter(Boolean).join(' · '), cor: '#ff5a5a', ir: '#reuniao/' + r.id }
  }
  const caixaSe = (f: string, t: string) => (prefeitura ? [] : [{ t, ir: '#caixa/' + f }])
  const detAbertos = (): Det => ({ titulo: 'Em aberto agora', sub: `${d.abertosLin.length} demandas · ${d.atrasados} atrasada${d.atrasados === 1 ? '' : 's'} · ${d.urgentes} urgente${d.urgentes === 1 ? '' : 's'}`, linhas: d.abertosLin, vazio: 'Nada em aberto agora.', atalhos: [...caixaSe('atrasados', 'Ver atrasados em Demandas'), ...caixaSe('abertos', 'Ver tudo em Demandas')] })
  const detUrg = (): Det => ({ titulo: 'Urgentes', sub: `${d.urgLin.length} urgente${d.urgLin.length === 1 ? '' : 's'} em aberto`, linhas: d.urgLin, vazio: 'Nada urgente parado.', atalhos: caixaSe('urgentes', 'Ver urgentes em Demandas') })
  const detGrupo = (g: G, p?: number): Det => ({
    titulo: g.nome, sub: [p != null ? `${p}% no prazo` : '', `${g.abertos} em aberto`, `${g.atrasados} atrasado${g.atrasados === 1 ? '' : 's'}`, `${g.urgentes} urgente${g.urgentes === 1 ? '' : 's'}`, `${g.resolvidos} entregue${g.resolvidos === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
    linhas: [...(g.insp ? [{ ...g.insp, t: 'Última inspeção · ' + g.insp.t }] : []), ...ordenarLin(g.lin)], vazio: 'Sem demandas.',
  })

  const NOMES: Record<string, string> = { ritmo: 'Ritmo de execução', kpi1: 'Inspeções hoje', kpi2: 'Entregas no mês', kpi3: 'Tempo de resolução', graf: 'Entregas', gar: 'Gargalos', rank: 'Ranking', feed: 'Acontecendo agora', gal: 'Galeria' }
  const padraoNo = async (slot: string) => {
    if (await pedirSenha(`Tirar "${fxDe(slot)?.titulo ?? ''}" deste espaço da Sala e voltar ao padrão (${NOMES[slot]}).`)) mudarPainel((c) => { const x = { ...(c.sala ?? {}) }; delete x[slot]; return { ...c, sala: x, sala_max: c.sala_max === slot ? undefined : c.sala_max } })
  }
  const ctx: CtxSala = { fxDe, editando, nomes: NOMES, abrir: setDet,
    // dono 21/12: a senha é pedida ao escolher o que entra no espaço (AdicionarAoPainel), uma vez só
    trocar: async (slot) => { setTrocando(slot) },
    padrao: (slot) => void padraoNo(slot), maximizar: (slot) => mudarPainel((c) => ({ ...c, sala_max: slot })) }
  const maxFx = cfgP.sala_max ? fxDe(cfgP.sala_max) : undefined
  return (
    <SalaCtx.Provider value={ctx}><div className={'ck-caixa' + (cheia ? ' cheia' : '') + (movel ? ' movel' : '') + (modelo !== 'classica' ? ' sx-on' : '')} ref={caixa}>
      {/* B2-19: relatório da Sala de Comando (todos os comandos e chamados que a Sala mostra) */}
      <div className="sx-rel"><BotaoRelatorio rotulo={<><Icone n="documento" t={15} /> Relatório</>} gerar={(desde) => relatorioItens([...itens, ...Object.values(outros).flat()], desde, 'Relatório da Sala de Comando', nomeOrg)} /></div>
      {/* No Cockpit o aviso passa dentro do cartão "Agora"; a faixa de cima fica só na Clássica e no Mapa de calor */}
      {aviso && modelo !== 'cockpit' && <div key={aviso.k} className={'sx-aviso sx-aviso-topo tom-' + aviso.tom} role="status" aria-live="polite"><span className="sx-vivo"><i />AGORA</span><div className="sx-letreiro"><b>{aviso.t}</b></div></div>}
      {modelo !== 'classica' ? <SalaNova modelo={modelo} d={d} agora={agora} hora={hora} data={data} quem={quem} marca={logoEscuro} nomeOrg={prefeitura ? 'Gabinete' : nomeOrg} prefeitura={prefeitura} aviso={modelo === 'cockpit' ? aviso : null} emReuniao={emReuniao} agendaHoje={agendaHoje} toque={toque} detAbertos={detAbertos} detUrg={detUrg} detGrupo={detGrupo} /> :
      <div className="ck" style={movel ? undefined : { transform: `translate(-50%,-50%) scale(${esc})` }}>
        <div className="ck-top">
          <div className="ck-marca"><img src={logoEscuro} alt="Nosso Time" /><div className="ck-sep" /><div className="ck-org">Nosso Time{!prefeitura && nomeOrg.toLocaleLowerCase('pt-BR').includes(marca.toLocaleLowerCase('pt-BR')) ? '' : ' ' + marca}<small>{prefeitura ? 'Gabinete' : nomeOrg} · Sala de Comando · {quem}</small></div></div>
          <div className="ck-meio">
            <div className="ck-vivo"><span className="ck-ponto" /><span className="ck-vivo-t">AO VIVO</span></div>
            <div className={'ck-pilula ck-clic' + (emReuniao.length ? ' quente' : '')} {...toque(() => ({ titulo: 'Em reunião agora', sub: emReuniao.length ? `${emReuniao.length} reunião${emReuniao.length > 1 ? 'ões' : ''} acontecendo` : '', linhas: emReuniao.map(linReuniao), vazio: 'Nenhuma reunião acontecendo agora.', atalhos: [{ t: 'Ver reuniões', ir: '#reunioes' }] }))}>
              {emReuniao.length ? <><span className="ck-ponto p" />{emReuniao.length} em reunião agora</> : 'Nenhuma reunião agora'}
            </div>
            <div className={'ck-pilula ck-clic' + (d.equipeAtr ? ' morna' : '')} {...toque(() => ({ titulo: 'Tarefas da equipe', sub: `${d.equipeLin.length} em aberto · ${d.equipeAtr} atrasado${d.equipeAtr === 1 ? '' : 's'} · separados das prioridades do ${quem}`, linhas: d.equipeLin, vazio: 'Nenhuma tarefa da equipe em aberto.', atalhos: caixaSe('abertos', 'Ver em Demandas') }))}>
              🛠 Equipe: <b className="n">{d.equipeLin.length}</b>{d.equipeAtr ? <> · {d.equipeAtr} atras.</> : null}
            </div>
            <div className="ck-pilula ck-clic" {...toque(() => ({ titulo: `Agenda do(a) ${quem} · hoje`, sub: agendaHoje.length ? `${agendaHoje.length} compromisso${agendaHoje.length > 1 ? 's' : ''}` : '', linhas: agendaHoje.map((a) => a.lin), vazio: 'Nada mais marcado para hoje.', atalhos: [{ t: 'Ver a agenda completa', ir: '#reunioes' }] }))}>
              🗓️ {agendaHoje[0] ? <>Próximo: <b>{agendaHoje[0].lin.t}</b></> : 'Agenda livre hoje'}
            </div>
          </div>
          <div className="ck-hora"><b>{hora}</b><span>{data}</span></div>
        </div>

        <Espaco slot="ritmo" className="ck-vidro ck-ritmo ck-clic" extra={toque(detAbertos)}>
          <div className="ck-lbl">Ritmo de execução</div>
          <Anel
            arcos={[{ v: d.pct / 100, c: ['#1F4FD1', '#4FB3F2'] }, { v: d.taxaCh, c: ['#18a36a', '#4fe3a1'] }, { v: d.taxaInsp, c: ['#b5841f', '#f3d27a'] }]}
            centro={<><b>{d.pct}<sup>%</sup></b><span>no prazo</span>{d.atrasados ? <i className="mal">{d.atrasados} atrasado{d.atrasados > 1 ? 's' : ''}</i> : <i>nenhum atrasado</i>}</>}
          />
          <div className="ck-leg"><span className="ck-clic" {...toque(detAbertos)}><em style={{ background: '#4FB3F2' }} />No prazo</span><span className="ck-clic" {...toque(() => ({ titulo: 'Chamados resolvidos', sub: `${Math.round(d.taxaCh * 100)}% dos chamados das unidades`, linhas: d.chResLin, vazio: 'Nenhum chamado resolvido ainda.', atalhos: [{ t: 'Abrir Chamados no Time Resolve', ir: LINK_CHAMADOS }] }))}><em style={{ background: '#4fe3a1' }} />Chamados resolvidos {Math.round(d.taxaCh * 100)}%</span><span className="ck-clic" {...toque(() => ({ titulo: 'Unidades inspecionadas no mês', sub: `${d.inspMes} de ${d.totalUnid}`, linhas: d.unidLin, vazio: 'Nenhuma unidade cadastrada.', atalhos: [{ t: 'Abrir o Time em Campo', ir: OP + '#painel' }] }))}><em style={{ background: '#D9A637' }} />Unidades inspecionadas {d.inspMes}/{d.totalUnid}</span></div>
        </Espaco>

        <div className="ck-kpis">
          <Espaco slot="kpi1" className="ck-vidro ck-kpi ck-clic" extra={toque(() => ({ titulo: 'Inspeções de hoje', sub: `${d.inspHoje} concluída${d.inspHoje === 1 ? '' : 's'}`, linhas: d.inspHojeLin, vazio: 'Nenhuma inspeção concluída hoje ainda.', atalhos: [{ t: 'Abrir o Time em Campo', ir: OP + '#painel' }] }))}><small>Inspeções hoje</small><b>{fmt(d.inspHoje)}</b><div className="ck-sp"><Linha vals={d.inspSerie} cor="#4FB3F2" /></div></Espaco>
          <Espaco slot="kpi2" className="ck-vidro ck-kpi ck-clic" extra={toque(() => ({ titulo: 'Entregas no mês', sub: `${d.entregasMes} comandos e tarefas resolvidos`, linhas: d.entregasMesLin, vazio: 'Nenhuma entrega este mês ainda.', atalhos: caixaSe('fechados', 'Ver fechados em Demandas') }))}><small>Entregas no mês</small><b className="verde">{fmt(d.entregasMes)}</b><div className="ck-sp"><Linha vals={d.entregasSerie} cor="#4fe3a1" /></div></Espaco>
          <Espaco slot="kpi3" className="ck-vidro ck-kpi ck-clic" extra={toque(() => ({ titulo: 'Tempo de resolução (30 dias)', sub: `média ${duracao(d.media)} · os mais demorados primeiro`, linhas: d.tempoLin, vazio: 'Nada resolvido nos últimos 30 dias.' }))}><small>Tempo médio de resolução</small><b className="ouro">{duracao(d.media)}</b><div className="ck-sp"><Linha vals={d.mediaDias} cor="#D9A637" /></div></Espaco>
        </div>

        <Espaco slot="graf" className="ck-vidro ck-graf ck-clic" extra={toque(() => ({ titulo: periodo === 'hoje' ? 'Entregas de hoje' : `Entregas em ${periodo} dias`, sub: `${d.totalSerie} entrega${d.totalSerie === 1 ? '' : 's'}`, linhas: d.serieLin, vazio: 'Nenhuma entrega neste período.' }))}>
          <div className="ck-linha-t">
            <div><div className="ck-lbl">Entregas {periodo === 'hoje' ? 'por hora' : 'por dia'}</div><h3><b>{fmt(d.totalSerie)}</b> {periodo === 'hoje' ? 'entregas hoje' : `entregas em ${periodo} dias`}</h3></div>
            <div className="ck-abas">{(['hoje', '7', '30'] as const).map((p) => <button key={p} className={periodo === p ? 'on' : ''} onClick={(e) => { e.stopPropagation(); setPeriodo(p) }}>{p === 'hoje' ? 'Hoje' : p + ' dias'}</button>)}</div>
          </div>
          <div className="ck-area" style={{ right: `calc(32px + 676px * ${1 - Math.max(1, d.serie.length - 1) / Math.max(1, d.colunasGrafico - 1)})` }}>
            {d.serie.length > 1 ? <Linha vals={d.serie} cor="#4FB3F2" area w={600} h={170} meta={d.mediaSerie} /> : <p className="ck-vazio">O dia está começando.</p>}
          </div>
          <div className="ck-eixo">{d.rotulos.map((r, k) => <span key={k}>{r}</span>)}</div>
        </Espaco>

        <Espaco slot="gar" className="ck-vidro ck-gar">
          <div className="ck-linha-t"><div className="ck-lbl">Gargalos críticos {prefeitura ? 'por secretaria' : 'por unidade e setor'}</div><div className="ck-lbl ck-clic" style={{ color: 'var(--tx-perigo, #ff7b7b)' }} {...toque(detUrg)}>{d.urgentes} urgente{d.urgentes === 1 ? '' : 's'}</div></div>
          <div className="ck-gl">
            {d.gargalos.map((g, k) => (
              <div className="ck-g ck-clic" key={g.nome} {...toque(() => detGrupo(g))}>
                <div className="ck-ic" style={{ background: corGar(k) + '26', color: corGar(k) }}>{siglas(g.nome)}</div>
                <div><div className="ck-nm">{g.nome}<small>{g.detalhe}</small></div><div className="ck-bar"><i style={{ width: ((g.urgentes * 2 + g.atrasados) / d.maxGar) * 100 + '%', background: `linear-gradient(90deg,${corGar(k)},${corGar(k)}99)` }} /></div></div>
                <div className="ck-v" style={{ color: corGar(k) }}>{g.urgentes || g.atrasados}<small>{g.urgentes ? `urgente${g.urgentes > 1 ? 's' : ''}${g.atrasados ? ` · ${g.atrasados} atras.` : ''}` : `atrasado${g.atrasados > 1 ? 's' : ''}`}</small></div>
              </div>
            ))}
            {!d.gargalos.length && <div className="ck-ok ck-clic" {...toque(detUrg)}><b>Nenhum gargalo agora</b><span>Nada urgente parado nem atrasado.</span></div>}
          </div>
        </Espaco>

        <Espaco slot="rank" className="ck-vidro ck-rank">
          <div className="ck-linha-t"><div className="ck-lbl">Ranking · {prefeitura ? 'secretarias' : 'unidades e setores'}</div><div className="ck-lbl" style={{ color: 'var(--tx-ouro, #D9A637)' }}>% prazo</div></div>
          {d.melhores.length ? <>
            <p className="ck-sub verde">Melhores</p>
            {d.melhores.map(({ g, p }, k) => <div className={'ck-r ck-clic' + (k === 0 ? ' um' : '')} key={g.nome} {...toque(() => detGrupo(g, p))}><span className="ck-p">{k + 1}</span><span className="ck-av">{siglas(g.nome)}</span><div className="ck-n">{g.nome}<small>{g.resolvidos} entrega{g.resolvidos === 1 ? '' : 's'} · {g.abertos} em aberto</small></div><div className="ck-s verde">{p}%</div></div>)}
            {d.piores.length > 0 && <><p className="ck-sub verm">Precisam de atenção</p>
              {d.piores.map(({ g, p }) => <div className="ck-r ck-clic" key={g.nome} {...toque(() => detGrupo(g, p))}><span className="ck-p">!</span><span className="ck-av mal">{siglas(g.nome)}</span><div className="ck-n">{g.nome}<small>{g.atrasados} atrasado{g.atrasados === 1 ? '' : 's'} · {g.urgentes} urgente{g.urgentes === 1 ? '' : 's'}</small></div><div className="ck-s verm">{p}%</div></div>)}</>}
          </> : <p className="ck-vazio ck-clic" {...toque(detAbertos)}>O ranking aparece quando houver demandas.</p>}
        </Espaco>

        <Espaco slot="feed" className="ck-vidro ck-feed">
          <div className="ck-lbl">Acontecendo agora</div>
          {d.evs.map((e, k) => <div className="ck-f ck-clic" key={k} {...toque(() => ({ titulo: e.t.split(' · ')[0], sub: ha(e.em, agora), linhas: [e.lin] }))}><em style={{ background: e.cor, boxShadow: `0 0 10px ${e.cor}` }} /><p><span>{e.t}</span><small>{ha(e.em, agora)}{e.s ? ' · ' + e.s : ''}</small></p></div>)}
          {!d.evs.length && <p className="ck-vazio ck-clic" {...toque(detAbertos)}>Sem movimento ainda.</p>}
        </Espaco>

        {maxFx && <div className="ck-vidro ck-maxi"><SlotFx f={maxFx} abrir={setDet} grande maximizar={() => mudarPainel((c) => ({ ...c, sala_max: undefined }))} /></div>}
      </div>}

      {det && <Detalhe det={det} fechar={() => setDet(null)} />}
      {trocando && <AdicionarAoPainel todas={todas || gabinete} nomeOrg={nomeOrg} fechar={() => setTrocando('')} aoEscolher={(id) => mudarPainel((c) => ({ ...c, sala: { ...(c.sala ?? {}), [trocando]: id } }))} />}
      <JanelaSenha />
      <div className="ck-botoes">
        <span className="ck-modelos" role="tablist" aria-label="Modelo da Sala">{([['cockpit', '◉ Cockpit'], ['calor', '▦ Mapa de calor'], ['classica', 'Clássica']] as const).map(([m, t]) => <button key={m} role="tab" aria-selected={modelo === m} className={modelo === m ? 'on' : ''} onClick={() => trocarModelo(m)}>{t}</button>)}</span>
        {modelo === 'classica' && (editando ? <>
          <button className="on" onClick={() => setEditando(false)}>Pronto</button>
        </> : <button onClick={() => setEditando(true)}>Editar a Sala</button>)}
        {!cheia && <a href="#telao">⛶ Tela cheia</a>}
        <a href="#premium">Detalhes e ações</a>
        <a href={cheia ? '#sala' : '#painel'}>Sair ✕</a>
      </div>
    </div></SalaCtx.Provider>
  )
}

/** Painel por cima da Sala (também no telão): a lista por trás do número tocado. */
function Detalhe({ det, fechar }: { det: Det; fechar: () => void }) {
  const fecharRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { fecharRef.current?.focus() }, [det])
  const fora = (h: string) => (h.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})
  return (
    <div className="ck-det-fundo" onClick={fechar}>
      <div className="ck-det" role="dialog" aria-modal="true" aria-label={det.titulo} onClick={(e) => e.stopPropagation()}>
        <div className="ck-det-t">
          <div><b>{det.titulo}</b>{det.sub && <small>{det.sub}</small>}</div>
          <button ref={fecharRef} onClick={fechar} aria-label="Fechar">✕</button>
        </div>
        {det.atalhos && det.atalhos.length > 0 && <div className="ck-det-at">{det.atalhos.map((a) => <a key={a.ir} href={a.ir} {...fora(a.ir)}>{a.t} {a.ir.startsWith('http') ? '↗' : '→'}</a>)}</div>}
        <div className="ck-det-l">
          {det.linhas.slice(0, 200).map((l, k) => {
            const corpo = <>
              <em style={{ background: l.cor ?? '#4FB3F2', boxShadow: `0 0 8px ${l.cor ?? '#4FB3F2'}` }} />
              <span className="ck-det-tx"><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span>
              {l.fotos && l.fotos.length > 0 && <span className="ck-det-fotos">{l.fotos.map((u, j) => <img key={j} src={u} alt={j ? 'Depois' : 'Antes'} loading="lazy" />)}</span>}
            </>
            return (
              <div className="ck-det-r" key={k}>
                {l.ir ? <a className="ck-det-a" href={l.ir}>{corpo}<i aria-hidden="true">›</i></a>
                  : l.fora ? <a className="ck-det-a" href={l.fora} {...fora(l.fora)} title="Abrir no Time em Campo">{corpo}<i aria-hidden="true">↗</i></a>
                  : <div className="ck-det-a">{corpo}</div>}
                {l.quem && <a className="ck-det-chat" href={'#chat/' + l.quem} title="Conversar com o responsável" aria-label="Conversar com o responsável">💬</a>}
              </div>
            )
          })}
          {det.linhas.length > 200 && <p className="ck-vazio">Mostrando 200 de {det.linhas.length}.</p>}
          {!det.linhas.length && <p className="ck-vazio">{det.vazio ?? 'Nada por aqui agora.'}</p>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Sala editável (30/11) */
type CtxSala = { fxDe: (slot: string) => Fixado | undefined; editando: boolean; nomes: Record<string, string>; abrir: (d: Det) => void; trocar: (slot: string) => void; padrao: (slot: string) => void; maximizar: (slot: string) => void }
const SalaCtx = createContext<CtxSala | null>(null)

/** Um espaço da Sala: mostra o padrão (children) ou o que o Chefe colocou ali. */
function Espaco({ slot, className, extra, children }: { slot: string; className: string; extra?: object; children: React.ReactNode }) {
  const c = useContext(SalaCtx)!
  const fx = c.fxDe(slot)
  return (
    <div className={className + (fx ? ' ck-fx-on' : '') + (c.editando ? ' ck-ed' : '')} {...(fx || c.editando ? {} : extra)}>
      {fx ? <SlotFx f={fx} abrir={c.abrir} maximizar={() => c.maximizar(slot)} tirar={() => c.padrao(slot)} /> : children}
      {c.editando && <div className="ck-ed-cam" onClick={(e) => e.stopPropagation()}>
        <span>{fx ? fx.titulo : c.nomes[slot]}</span>
        <button onClick={() => c.trocar(slot)}>Trocar o que aparece aqui</button>
        {fx && <button className="q" onClick={() => c.padrao(slot)}>Voltar ao padrão</button>}
      </div>}
    </div>
  )
}

const corSala = (c?: string) => (c ?? '').replace('var(--alerta)', '#ff5a5a').replace('var(--ok)', '#4fe3a1').replace('var(--ouro)', '#D9A637').replace('var(--acento)', '#4FB3F2').replace('var(--suave)', '#8fa0b8') || '#4FB3F2'
const linSala = (l: { t: string; s?: string; cor?: string; item?: Item; fora?: string }): Lin => ({ t: l.t, s: l.s, cor: corSala(l.cor), ir: l.item ? '#item/' + l.item.id : undefined, fora: l.item ? undefined : l.fora })

/** O que foi colocado num espaço da Sala: título, números tocáveis e a lista ao vivo. */
function SlotFx({ f, abrir, maximizar, grande, tirar }: { f: Fixado; abrir: (d: Det) => void; maximizar: () => void; grande?: boolean; tirar?: () => void }) {
  const v = useVista(f)
  const at = v.atalho ? [v.atalho] : []
  const tudo = () => abrir({ titulo: v.titulo, sub: v.sub, linhas: v.linhas.map(linSala), vazio: v.carregando ? 'Carregando…' : v.vazio, atalhos: at })
  const cores = { verm: '#ff7b7b', azul: '#4FB3F2', verde: '#4fe3a1', ouro: '#D9A637' }
  return (
    <div className={'ck-fx' + (grande ? ' grande' : '')} role="button" tabIndex={0} onClick={(e) => { e.stopPropagation(); tudo() }}>
      <div className="ck-linha-t"><div className="ck-lbl">{v.titulo}{v.sub && <small> · {v.sub}</small>}</div>
        <span className="ck-fx-bts">
          {/* dono 21/12: o que foi adicionado num espaço da Sala sai quando quiser (em qualquer modelo) e o espaço volta ao padrão */}
          {tirar && <button className="ck-fx-max ck-fx-tira" onClick={(e) => { e.stopPropagation(); tirar() }}>Tirar</button>}
          <button className="ck-fx-max" onClick={(e) => { e.stopPropagation(); maximizar() }}>{grande ? 'Diminuir' : 'Maximizar'}</button>
        </span></div>
      {v.numeros.length > 0 && <div className="ck-fx-n">{v.numeros.map((n) => (
        <div key={n.rotulo} className="ck-clic" onClick={(e) => { e.stopPropagation(); abrir({ titulo: `${v.titulo} · ${n.rotulo}`, sub: v.sub, linhas: n.linhas.map(linSala), vazio: n.vazio, atalhos: at }) }}>
          <b style={{ color: cores[n.cor ?? 'azul'] }}>{n.valor}</b><small>{n.rotulo}</small></div>
      ))}</div>}
      <div className="ck-fx-l">
        {v.linhas.slice(0, grande ? 14 : 4).map((l, k) => <div key={k} className="ck-f ck-clic" onClick={(e) => { e.stopPropagation(); abrir({ titulo: l.t, sub: l.s, linhas: [linSala(l)], atalhos: at }) }}><em style={{ background: corSala(l.cor) }} /><p><span>{l.t}</span>{l.s && <small>{l.s}</small>}</p></div>)}
        {!v.linhas.length && <p className="ck-vazio">{v.carregando ? 'Carregando…' : v.vazio}</p>}
      </div>
    </div>
  )
}

/* ===== Duas experiências novas da Sala de Comando (aprovadas em 01/12) =====
   Layout que flui com a tela (telão, computador, tablet e celular), sem palco fixo e sem galeria.
   A · Cockpit vivo: resumo em uma frase, ritmo, gargalos, reunião agora, prazos, escolas e o que acontece.
   B · Mapa de calor: cada quadrado é um setor, unidade ou escola, da cor da situação. */
type DadosSala = {
  pct: number; atrasados: number; urgentes: number; abertos: number; taxaInsp: number; inspMes: number; totalUnid: number
  gargalos: G[]; melhores: { g: G; p: number }[]; piores: { g: G; p: number }[]; grupos: { g: G; p: number }[]
  evs8: Ev[]; abertosLin: Lin[]; entregasMes: number
}
type Toque = (abrir: () => Det) => object
function corDoGrupo(g: G) { return g.atrasados ? '#ff5a5a' : g.urgentes ? '#ff9b4d' : g.abertos ? '#4FB3F2' : g.resolvidos ? '#4fe3a1' : 'rgba(160,190,255,.18)' }
function rotuloDoGrupo(g: G) { return g.atrasados ? `${g.atrasados} atrasado${g.atrasados > 1 ? 's' : ''}` : g.urgentes ? `${g.urgentes} urgente${g.urgentes > 1 ? 's' : ''}` : g.abertos ? `${g.abertos} em dia` : g.resolvidos ? 'tudo entregue' : 'sem demanda' }
const hhmmS = (ms: number) => new Date(ms).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' })

export function SalaNova({ modelo, d: d0, agora, hora, data, quem, marca, nomeOrg, prefeitura, aviso, emReuniao, agendaHoje, toque: t0, detAbertos, detUrg, detGrupo }: {
  modelo: 'cockpit' | 'calor'; d: object; agora: number; hora: string; data: string; quem: string; marca: string; nomeOrg: string; prefeitura: boolean
  aviso?: { t: string; k: number; tom: string } | null
  emReuniao: Reuniao[]; agendaHoje: { em: number; lin: Lin }[]; toque: Toque; detAbertos: () => Det; detUrg: () => Det; detGrupo: (g: G, p?: number) => Det
}) {
  const d = d0 as DadosSala
  const toque = t0 as (abrir: () => Det) => React.HTMLAttributes<HTMLElement>
  const frase = [
    d.atrasados ? `${d.atrasados} ${d.atrasados === 1 ? 'demanda atrasada' : 'demandas atrasadas'}${d.gargalos[0] ? `, a maior parte em ${d.gargalos[0].nome}` : ''}` : 'nada atrasado',
    emReuniao.length ? `${emReuniao.length === 1 ? 'reunião' : emReuniao.length + ' reuniões'} ao vivo${emReuniao[0] ? ` (${emReuniao[0].assunto})` : ''}` : '',
    d.urgentes ? `${d.urgentes} urgente${d.urgentes > 1 ? 's' : ''}` : 'sem urgentes',
  ].filter(Boolean).join(' · ')
  // Cartão "Agora" que vira letreiro: quando chega um aviso, ele passa no lugar do cartão (aviso + a frase do Agora),
  // para, o cartão volta por 8 s e o aviso passa de novo, enquanto o aviso durar (2 min). Sem aviso, fica só o cartão.
  const [passe, setPasse] = useState(0)
  useEffect(() => { setPasse(aviso ? Date.now() : 0) }, [aviso?.k])
  useEffect(() => { if (!aviso || passe) return; const t = setTimeout(() => setPasse(Date.now()), 8000); return () => clearTimeout(t) }, [passe, aviso?.k])
  const textoPasse = aviso ? `${aviso.t}   ◆   Agora: ${frase}` : ''
  const cartaoAgora = aviso && passe
    ? <div key={passe} className={'sx-frase sx-frase-aviso sx-aviso tom-' + aviso.tom} role="status" aria-live="polite"><span className="sx-vivo"><i />AGORA</span><div className="sx-letreiro"><b style={{ animationDuration: Math.max(10, textoPasse.length * 0.12) + 's' }} onAnimationEnd={(e) => { if (e.animationName === 'sx-passa-1') setPasse(0) }}>{textoPasse}</b></div></div>
    : <button className="sx-frase" {...toque(detAbertos)}><span aria-hidden="true">✦</span><b>Agora:</b> {frase}.</button>
  // Piscar onde mudou: cada bloco da sala que muda de conteúdo acende por 8 s, e os números andam até o novo valor
  const textoAntes = useRef<Map<number, string>>(new Map())
  const numAntes = useRef<Map<number, string[]>>(new Map())
  const timers = useRef<WeakMap<Element, number>>(new WeakMap())
  useLayoutEffect(() => {
    const box = document.querySelector<HTMLElement>('.ck-caixa')
    if (!box) return
    const secoes = Array.from(box.querySelectorAll<HTMLElement>('section.sx-c, .sx-pil, .sx-frase'))
    secoes.forEach((el, i) => {
      if (el.classList.contains('sx-frase-aviso')) return // o letreiro passando não conta como mudança
      // ignora hora e "há X min", que mudam sozinhos
      const txt = (el.textContent ?? '').replace(/\d{1,2}:\d{2}/g, '').replace(/\bh[áa][^·\n]*/gi, '').replace(/\bdesde [^·\n]*/gi, '').trim()
      const antes = textoAntes.current.get(i)
      textoAntes.current.set(i, txt)
      if (antes !== undefined && antes !== txt) {
        el.classList.add('ck-acende')
        const t0 = timers.current.get(el); if (t0) clearTimeout(t0)
        timers.current.set(el, window.setTimeout(() => el.classList.remove('ck-acende'), 8000))
      }
      // números que andam: da contagem anterior até a nova
      const nums = Array.from(el.querySelectorAll('b')).filter((b) => /^[\d.,%]+$/.test((b.textContent ?? '').trim()))
      const agoraNums = nums.map((b) => (b.textContent ?? '').trim())
      const prevNums = numAntes.current.get(i) ?? []
      numAntes.current.set(i, agoraNums)
      nums.forEach((b, k) => {
        const de = parseFloat((prevNums[k] ?? '').replace(/\./g, '').replace(',', '.'))
        const para = parseFloat(agoraNums[k].replace(/\./g, '').replace(',', '.'))
        const node = b.firstChild as Text | null
        if (!node || !isFinite(de) || !isFinite(para) || de === para) return
        const ini = performance.now(), dur = 700
        const passo = (now: number) => {
          const f = Math.min(1, (now - ini) / dur)
          node.nodeValue = Math.round(de + (para - de) * f).toLocaleString('pt-BR')
          if (f < 1) requestAnimationFrame(passo)
          else node.nodeValue = agoraNums[k]
        }
        requestAnimationFrame(passo)
      })
    })
  })
  // Faixa "Agora": uma frase que diz o que acabou de acontecer (reunião, atrasado, urgente, ritmo)
  const topo = (
    <>
    <header className="sx-top">
      <div className="sx-marca"><img src={marca} alt="Nosso Time" /><span><b>Sala de Comando</b><small>{nomeOrg}</small></span></div>
      <div className="sx-pilulas">
        <span className="sx-vivo"><i />AO VIVO</span>
        <button className={'sx-pil' + (emReuniao.length ? ' quente' : '')} {...toque(() => ({ titulo: 'Em reunião agora', linhas: emReuniao.map((r) => ({ t: r.assunto, s: 'desde ' + hhmmS(r.quando) + (r.local ? ' · ' + r.local : ''), ir: '#reuniao/' + r.id })), vazio: 'Nenhuma reunião agora.' }))}>{emReuniao.length ? `${emReuniao.length} em reunião · ${ha(Math.min(...emReuniao.map((x) => x.quando)), agora).replace('há ', 'há ')}` : 'Nenhuma reunião agora'}</button>
        <button className={'sx-pil' + (d.atrasados ? ' morna' : '')} {...toque(detAbertos)}>{d.atrasados} atrasado{d.atrasados === 1 ? '' : 's'}</button>
      </div>
      <div className="sx-hora"><b>{hora}</b><small>{data}</small>{d.evs8[0] && <small className="sx-ultimo">Última movimentação {ha(d.evs8[0].em, agora)}</small>}</div>
    </header>
    </>
  )
  const ritmo = (
    <section className="sx-c sx-ritmo" {...toque(detAbertos)}>
      <h3>Ritmo de execução</h3>
      <div className="sx-anel" style={{ background: `conic-gradient(#4FB3F2 0 ${d.pct}%, #ff5a5a ${d.pct}% ${Math.min(100, d.pct + (d.abertos ? (d.atrasados / d.abertos) * 100 : 0))}%, rgba(255,255,255,.08) 0)` }}><div><b>{d.pct}%</b><small>no prazo</small></div></div>
      <p><b className="verm">{d.atrasados}</b> atrasados · <b>{d.abertos}</b> em aberto · <b className="verde">{d.entregasMes}</b> entregas no mês</p>
    </section>
  )
  const acontecendo = (
    <section className="sx-c sx-feed">
      <h3>Acontecendo agora</h3>
      {d.evs8.length ? d.evs8.slice(0, modelo === 'cockpit' ? 6 : 5).map((e, k) => (
        <button key={k} className="sx-ev" {...toque(() => ({ titulo: e.t.split(' · ')[0], sub: ha(e.em, agora), linhas: [e.lin] }))}><i style={{ background: e.cor }} /><span><b>{e.t}</b><small>{ha(e.em, agora)}{e.s ? ' · ' + e.s : ''}</small></span></button>
      )) : <p className="sx-vazio">Sem movimento ainda.</p>}
    </section>
  )
  const ranking = (
    <section className="sx-c sx-rank">
      <h3>Ranking · {prefeitura ? 'secretarias' : 'unidades e setores'}</h3>
      {[...d.melhores, ...d.piores].length ? <>
        {d.melhores.map(({ g, p }, k) => <button key={g.nome} className="sx-r" {...toque(() => detGrupo(g, p))}><span className="sx-pos">{k + 1}</span><span className="sx-nm">{g.nome}</span><b className="verde">{p}%</b></button>)}
        {d.piores.map(({ g, p }) => <button key={g.nome} className="sx-r mal" {...toque(() => detGrupo(g, p))}><span className="sx-pos">!</span><span className="sx-nm">{g.nome}</span><b className="verm">{p}%</b></button>)}
      </> : <p className="sx-vazio">O ranking aparece quando houver demandas.</p>}
    </section>
  )
  const reuniao = (
    <section className={'sx-c sx-reu' + (emReuniao.length ? ' viva' : '')}>
      <h3>{emReuniao.length ? '● Reunião agora' : 'Agenda de hoje'}</h3>
      {emReuniao.map((r) => <a key={r.id} className="sx-reu-a" href={'#reuniao/' + r.id}><b>{r.assunto}</b><small>desde {hhmmS(r.quando)}{r.local ? ' · ' + r.local : ''}</small></a>)}
      {agendaHoje.slice(0, 3).map((a, k) => <button key={k} className="sx-ag" {...toque(() => ({ titulo: `Agenda do(a) ${quem}`, linhas: agendaHoje.map((x) => x.lin) }))}><b>{a.lin.t}</b>{a.lin.s && <small>{a.lin.s}</small>}</button>)}
      {!emReuniao.length && !agendaHoje.length && <p className="sx-vazio">Nada marcado para hoje.</p>}
    </section>
  )
  const escolas = (
    <section className="sx-c sx-esc" {...toque(detUrg)}>
      <h3>Escolas · Time em Campo</h3>
      <div className="sx-esc-n"><span><b className={d.urgentes ? 'verm' : 'verde'}>{d.urgentes}</b>urgentes</span><span><b>{d.inspMes}/{d.totalUnid || '—'}</b>inspecionadas no mês</span></div>
      <div className="sx-barra"><i style={{ width: Math.round(d.taxaInsp * 100) + '%' }} /></div>
    </section>
  )

  if (modelo === 'calor') return (
    <div className="sx sx-b">
      {topo}
      <div className="sx-grade-b">
        <section className="sx-c sx-mapa">
          <h3>Mapa de calor · {prefeitura ? 'secretarias' : 'setores, unidades e escolas'}</h3>
          <div className="sx-quadros">
            {d.grupos.length ? d.grupos.map(({ g, p }) => (
              <button key={g.nome} className="sx-q" style={{ '--q': corDoGrupo(g) } as React.CSSProperties} {...toque(() => detGrupo(g, p))}>
                <b>{g.nome}</b><small>{rotuloDoGrupo(g)}</small>
              </button>
            )) : <p className="sx-vazio">Os quadrados aparecem quando houver demandas por setor ou escola.</p>}
          </div>
          <p className="sx-leg"><span style={{ color: 'var(--tx-perigo, #ff5a5a)' }}>■ atrasado</span><span style={{ color: 'var(--tx-alerta, #ff9b4d)' }}>■ urgente</span><span style={{ color: 'var(--tx-acento, #4FB3F2)' }}>■ em dia</span><span style={{ color: 'var(--tx-ok, #4fe3a1)' }}>■ tudo entregue</span></p>
        </section>
        <div className="sx-pilha">{ritmo}{reuniao}{ranking}{acontecendo}</div>
      </div>
    </div>
  )

  return (
    <div className="sx sx-a">
      {topo}
      {cartaoAgora}
      <div className="sx-grade-a">
        <div className="sx-pilha">{ritmo}
          <section className="sx-c sx-gar">
            <h3>Gargalos {prefeitura ? 'por secretaria' : 'por setor'}</h3>
            {d.gargalos.length ? d.gargalos.map((g) => <button key={g.nome} className="sx-gl" {...toque(() => detGrupo(g))}><span>{g.nome}<small>{g.detalhe}</small></span><b className="verm">{g.urgentes + g.atrasados}</b></button>) : <p className="sx-vazio">Nenhum gargalo agora.</p>}
          </section>
        </div>
        <div className="sx-pilha">{reuniao}
          <section className="sx-c sx-prazos">
            <h3>Próximos prazos</h3>
            {d.abertosLin.length ? d.abertosLin.slice(0, 6).map((l, k) => <button key={k} className="sx-pz" {...toque(() => ({ titulo: 'Em aberto agora', linhas: d.abertosLin }))}><i style={{ background: l.cor }} /><span><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span></button>) : <p className="sx-vazio">Nada em aberto.</p>}
          </section>
        </div>
        <div className="sx-pilha">{escolas}{acontecendo}{ranking}</div>
      </div>
    </div>
  )
}
