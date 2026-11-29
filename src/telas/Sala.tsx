import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { db, ORG } from '../lib/firebase'
import { atrasado, fechado, type Item, type Membro } from '../lib/modelo'
import { definirNumeros } from './Atualizar'
import logoEscuro from '../assets/nosso-time-escuro.svg'
import './sala.css'

/**
 * Sala de Comando · "Cockpit" (Modelo 1, escolhido pelo dono em 29/11/2026).
 * Palco fixo 1920×1080 que se ajusta à tela (telão, TV ou computador), letras grandes e tudo ao vivo.
 * Junta o Nosso Time (comandos e chamados internos) com o Time Operação (chamados e inspeções das unidades).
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
type Ev = { em: number; cor: string; t: string; s: string }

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
function ha(ms: number, agora: number) {
  const m = Math.max(1, Math.round((agora - ms) / 60e3))
  return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dias`
}

/** Grupo do ranking e dos gargalos: secretaria, unidade/escola ou setor. */
type G = { nome: string; abertos: number; atrasados: number; urgentes: number; resolvidos: number; noPrazo: number; detalhe: string; indiceInsp?: number }
const novoG = (nome: string): G => ({ nome, abertos: 0, atrasados: 0, urgentes: 0, resolvidos: 0, noPrazo: 0, detalhe: '' })
function somaItem(g: G, i: Item, agora: number) {
  if (i.status === 'cancelado') return
  if (i.status === 'resolvido') { g.resolvidos++; if (fim(i) <= i.prazo) g.noPrazo++; return }
  if (fechado(i)) return
  g.abertos++
  if (i.nivel === 'urgente') { g.urgentes++; if (!g.detalhe) g.detalhe = i.titulo }
  if (atrasado(i, agora)) { g.atrasados++; if (!g.detalhe) g.detalhe = i.titulo } else g.noPrazo++
}
function somaCh(g: G, c: Ch, agora: number) {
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

export function Sala({ itens, membros, marca, nomeOrg, gabinete, cheia = true }: { itens: Item[]; membros: Membro[]; marca: string; nomeOrg: string; gabinete: boolean; cheia?: boolean }) {
  const [agora, setAgora] = useState(Date.now())
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [outros, setOutros] = useState<Record<string, Item[]>>({})
  const [chs, setChs] = useState<Record<string, Ch[]>>({})
  const [vis, setVis] = useState<Record<string, Vis[]>>({})
  const [unid, setUnid] = useState<Record<string, Record<string, string>>>({})
  const [periodo, setPeriodo] = useState<'hoje' | '7' | '30'>('hoje')
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 30000); return () => clearInterval(t) }, [])
  useEffect(() => { if (gabinete) return escutarSecretarias(setSecs) }, [gabinete])
  const prefeitura = gabinete && secs.length > 1
  const orgs = prefeitura ? secs.map((s) => s.org) : [ORG]
  const nomeDe = (org: string) => secs.find((s) => s.org === org)?.nome ?? nomeOrg

  // Nosso Time das outras secretarias (Modo Prefeitura)
  useEffect(() => {
    const fins = secs.filter((s) => s.org !== ORG).map((s) => escutarItensDe(s.org, (l) => setOutros((d) => ({ ...d, [s.org]: l ?? [] }))))
    return () => fins.forEach((f) => f())
  }, [secs.map((s) => s.org).join()])
  // Time Operação: chamados, inspeções e unidades de cada órgão (só leitura; sem permissão, fica vazio)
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
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.fullscreenElement) location.hash = cheia ? '#sala' : '#painel' }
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
  useLayoutEffect(() => {
    const el = caixa.current; if (!el) return
    const medir = () => setEsc(Math.min(el.clientWidth / 1920, el.clientHeight / 1080))
    medir(); const ro = new ResizeObserver(medir); ro.observe(el); return () => ro.disconnect()
  }, [])

  const d = useMemo(() => {
    const itensDe = (org: string) => (org === ORG ? itens : outros[org] ?? [])
    const todosItens = orgs.flatMap(itensDe)
    const todosCh = orgs.flatMap((o) => chs[o] ?? [])
    const todasVis = orgs.flatMap((o) => vis[o] ?? [])
    const hoje = diaDe(agora)
    const mes = hoje.slice(0, 7)

    // números gerais
    const geral = novoG('geral')
    todosItens.forEach((i) => somaItem(geral, i, agora)); todosCh.forEach((c) => somaCh(geral, c, agora))
    const pct = pctG(geral)
    const chRes = todosCh.filter((c) => c.status === 'resolvido').length
    const taxaCh = todosCh.length ? chRes / todosCh.length : 0
    const totalUnid = orgs.reduce((n, o) => n + Object.keys(unid[o] ?? {}).length, 0)
    const inspMes = new Set(todasVis.filter((v) => v.status === 'completed' && v.inspected_on?.startsWith(mes)).map((v) => v.org + v.unit_id)).size
    const taxaInsp = totalUnid ? inspMes / totalUnid : 0

    // entregas com hora (itens resolvidos + chamados resolvidos)
    const entregas = [
      ...todosItens.filter((i) => i.status === 'resolvido').map(fim),
      ...todosCh.filter((c) => c.status === 'resolvido' && c.resolvido_em).map((c) => c.resolvido_em!),
    ].filter(Boolean)
    const entregasMes = entregas.filter((t) => diaDe(t).startsWith(mes)).length
    const dias = (n: number) => Array.from({ length: n }, (_, k) => diaDe(agora - (n - 1 - k) * 86400e3))
    const porDia = (lista: number[], n: number) => { const ds = dias(n); return ds.map((x) => lista.filter((t) => diaDe(t) === x).length) }
    const inspDias = (n: number) => dias(n).map((x) => todasVis.filter((v) => v.status === 'completed' && v.inspected_on === x).length)
    const inspHoje = todasVis.filter((v) => v.status === 'completed' && v.inspected_on === hoje).length

    // tempo médio de resolução (últimos 30 dias)
    const janela = agora - 30 * 86400e3
    const tempos = [
      ...todosCh.filter((c) => c.status === 'resolvido' && c.aberto_em && (c.resolvido_em ?? 0) > janela).map((c) => c.resolvido_em! - c.aberto_em!),
      ...todosItens.filter((i) => i.status === 'resolvido' && fim(i) > janela).map((i) => fim(i) - i.criado_em),
    ].filter((t) => t > 0)
    const media = tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : 0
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
    const mediaSerie = serie.length ? totalSerie / serie.length : 0
    const colunasGrafico = periodo === 'hoje' ? 13 : serie.length

    // grupos: secretarias (Prefeitura) ou setores + unidades (Secretaria)
    const grupos: G[] = []
    if (prefeitura) {
      for (const s of secs) {
        const g = novoG(s.nome)
        itensDe(s.org).forEach((i) => somaItem(g, i, agora)); (chs[s.org] ?? []).forEach((c) => somaCh(g, c, agora))
        if (g.abertos + g.resolvidos) grupos.push(g)
      }
    } else {
      const m = new Map<string, G>()
      const pega = (k: string) => { let g = m.get(k); if (!g) { g = novoG(k); m.set(k, g) } return g }
      for (const i of itens) {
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
        if (ind != null) pega(nome).indiceInsp = ind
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
      if (c.status === 'resolvido' && c.resolvido_em) evs.push({ em: c.resolvido_em, cor: '#4fe3a1', t: `Chamado resolvido · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: c.resolvido_por_nome ?? '' })
      if (c.aberto_em) evs.push({ em: c.aberto_em, cor: c.prioridade === 'Urgente' ? '#ff5a5a' : '#4FB3F2', t: `${c.prioridade === 'Urgente' ? 'Novo urgente' : 'Novo chamado'} · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: (c.categoria_problema ?? '') + sec(c.org) })
    }
    for (const o of orgs) for (const i of itensDe(o)) {
      if (i.status === 'resolvido' && fim(i)) evs.push({ em: fim(i), cor: '#4fe3a1', t: `Entregue · ${i.titulo}`, s: (i.fechamento?.nome ?? i.responsavel_nome ?? '') + sec(o) })
      evs.push({ em: i.criado_em, cor: i.nivel === 'urgente' ? '#ff5a5a' : '#4FB3F2', t: `${i.nivel === 'urgente' ? 'Urgente' : i.tipo === 'comando' ? 'Novo comando' : 'Novo chamado'} · ${i.titulo}`, s: i.criador_nome + sec(o) })
    }
    evs.sort((a, b) => b.em - a.em)

    // galeria: chamados resolvidos com foto antes e depois
    const fotos = todosCh.filter((c) => c.status === 'resolvido' && c.foto_antes?.url && c.foto_depois?.url).sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).slice(0, 3)

    return {
      pct, atrasados: geral.atrasados, urgentes: geral.urgentes, taxaCh, taxaInsp, inspMes, totalUnid,
      inspHoje, inspSerie: inspDias(10), entregasMes, entregasSerie: porDia(entregas, 10), media, mediaDias,
      serie, rotulos, totalSerie, mediaSerie, colunasGrafico, gargalos, maxGar, melhores, piores, evs: evs.slice(0, 4), fotos,
    }
  }, [agora, itens, membros, outros, chs, vis, unid, periodo, prefeitura, secs, orgs.join()])

  useEffect(() => definirNumeros([
    { rotulo: 'Ritmo de execução', numero: d.pct, sufixo: '%', cor: '#4FB3F2', texto: d.atrasados ? `${d.atrasados} atrasado${d.atrasados > 1 ? 's' : ''} agora` : 'nenhum atrasado' },
    { rotulo: 'Entregas no mês', numero: d.entregasMes, cor: '#4fe3a1', texto: 'comandos e chamados resolvidos', serie: d.entregasSerie },
    { rotulo: d.gargalos[0] ? 'Gargalo nº 1' : 'Urgentes agora', numero: d.gargalos[0] ? d.gargalos[0].urgentes + d.gargalos[0].atrasados : d.urgentes, cor: '#ff7b7b', texto: d.gargalos[0] ? `${d.gargalos[0].nome} · ${d.gargalos[0].detalhe}` : 'nada urgente parado' },
  ]), [d.pct, d.atrasados, d.entregasMes, d.urgentes, d.gargalos[0]?.nome])

  const relogio = new Date(agora - FUSO)
  const hora = `${String(relogio.getUTCHours()).padStart(2, '0')}:${String(relogio.getUTCMinutes()).padStart(2, '0')}`
  const data = new Date(agora).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
  const fmt = (n: number) => n.toLocaleString('pt-BR')
  const corGar = (k: number) => (['#ff5a5a', '#ff9b4d', '#D9A637', '#D9A637'] as const)[k]
  const quem = prefeitura ? 'Prefeito' : 'Secretário'

  return (
    <div className={'ck-caixa' + (cheia ? ' cheia' : '')} ref={caixa}>
      <div className="ck" style={{ transform: `translate(-50%,-50%) scale(${esc})` }}>
        <div className="ck-top">
          <div className="ck-marca"><img src={logoEscuro} alt="Nosso Time" /><div className="ck-sep" /><div className="ck-org">Nosso Time {marca}<small>{prefeitura ? 'Gabinete' : nomeOrg} · Sala de Comando · {quem}</small></div></div>
          <div className="ck-vivo"><span className="ck-ponto" />AO VIVO</div>
          <div className="ck-hora"><b>{hora}</b><span>{data}</span></div>
        </div>

        <div className="ck-vidro ck-ritmo">
          <div className="ck-lbl">Ritmo de execução</div>
          <Anel
            arcos={[{ v: d.pct / 100, c: ['#1F4FD1', '#4FB3F2'] }, { v: d.taxaCh, c: ['#18a36a', '#4fe3a1'] }, { v: d.taxaInsp, c: ['#b5841f', '#f3d27a'] }]}
            centro={<><b>{d.pct}<sup>%</sup></b><span>no prazo</span>{d.atrasados ? <i className="mal">{d.atrasados} atrasado{d.atrasados > 1 ? 's' : ''}</i> : <i>nenhum atrasado</i>}</>}
          />
          <div className="ck-leg"><span><em style={{ background: '#4FB3F2' }} />No prazo</span><span><em style={{ background: '#4fe3a1' }} />Chamados resolvidos {Math.round(d.taxaCh * 100)}%</span><span><em style={{ background: '#D9A637' }} />Unidades inspecionadas {d.inspMes}/{d.totalUnid}</span></div>
        </div>

        <div className="ck-kpis">
          <div className="ck-vidro ck-kpi"><small>Inspeções hoje</small><b>{fmt(d.inspHoje)}</b><div className="ck-sp"><Linha vals={d.inspSerie} cor="#4FB3F2" /></div></div>
          <div className="ck-vidro ck-kpi"><small>Entregas no mês</small><b className="verde">{fmt(d.entregasMes)}</b><div className="ck-sp"><Linha vals={d.entregasSerie} cor="#4fe3a1" /></div></div>
          <div className="ck-vidro ck-kpi"><small>Tempo médio de resolução</small><b className="ouro">{duracao(d.media)}</b><div className="ck-sp"><Linha vals={d.mediaDias} cor="#D9A637" /></div></div>
        </div>

        <div className="ck-vidro ck-graf">
          <div className="ck-linha-t">
            <div><div className="ck-lbl">Entregas {periodo === 'hoje' ? 'por hora' : 'por dia'}</div><h3><b>{fmt(d.totalSerie)}</b> {periodo === 'hoje' ? 'entregas hoje' : `entregas em ${periodo} dias`}</h3></div>
            <div className="ck-abas">{(['hoje', '7', '30'] as const).map((p) => <button key={p} className={periodo === p ? 'on' : ''} onClick={() => setPeriodo(p)}>{p === 'hoje' ? 'Hoje' : p + ' dias'}</button>)}</div>
          </div>
          <div className="ck-area" style={{ right: `calc(32px + 676px * ${1 - Math.max(1, d.serie.length - 1) / Math.max(1, d.colunasGrafico - 1)})` }}>
            {d.serie.length > 1 ? <Linha vals={d.serie} cor="#4FB3F2" area w={600} h={170} meta={d.mediaSerie} /> : <p className="ck-vazio">O dia está começando.</p>}
          </div>
          <div className="ck-eixo">{d.rotulos.map((r, k) => <span key={k}>{r}</span>)}</div>
        </div>

        <div className="ck-vidro ck-gar">
          <div className="ck-linha-t"><div className="ck-lbl">Gargalos críticos {prefeitura ? 'por secretaria' : 'por unidade e setor'}</div><div className="ck-lbl" style={{ color: '#ff7b7b' }}>{d.urgentes} urgente{d.urgentes === 1 ? '' : 's'}</div></div>
          <div className="ck-gl">
            {d.gargalos.map((g, k) => (
              <div className="ck-g" key={g.nome}>
                <div className="ck-ic" style={{ background: corGar(k) + '26', color: corGar(k) }}>{siglas(g.nome)}</div>
                <div><div className="ck-nm">{g.nome}<small>{g.detalhe}</small></div><div className="ck-bar"><i style={{ width: ((g.urgentes * 2 + g.atrasados) / d.maxGar) * 100 + '%', background: `linear-gradient(90deg,${corGar(k)},${corGar(k)}99)` }} /></div></div>
                <div className="ck-v" style={{ color: corGar(k) }}>{g.urgentes || g.atrasados}<small>{g.urgentes ? `urgente${g.urgentes > 1 ? 's' : ''}${g.atrasados ? ` · ${g.atrasados} atras.` : ''}` : `atrasado${g.atrasados > 1 ? 's' : ''}`}</small></div>
              </div>
            ))}
            {!d.gargalos.length && <div className="ck-ok"><b>Nenhum gargalo agora</b><span>Nada urgente parado nem atrasado.</span></div>}
          </div>
        </div>

        <div className="ck-vidro ck-rank">
          <div className="ck-linha-t"><div className="ck-lbl">Ranking · {prefeitura ? 'secretarias' : 'unidades e setores'}</div><div className="ck-lbl" style={{ color: '#D9A637' }}>% prazo</div></div>
          {d.melhores.length ? <>
            <p className="ck-sub verde">Melhores</p>
            {d.melhores.map(({ g, p }, k) => <div className={'ck-r' + (k === 0 ? ' um' : '')} key={g.nome}><span className="ck-p">{k + 1}</span><span className="ck-av">{siglas(g.nome)}</span><div className="ck-n">{g.nome}<small>{g.resolvidos} entrega{g.resolvidos === 1 ? '' : 's'} · {g.abertos} em aberto</small></div><div className="ck-s verde">{p}%</div></div>)}
            {d.piores.length > 0 && <><p className="ck-sub verm">Precisam de atenção</p>
              {d.piores.map(({ g, p }) => <div className="ck-r" key={g.nome}><span className="ck-p">!</span><span className="ck-av mal">{siglas(g.nome)}</span><div className="ck-n">{g.nome}<small>{g.atrasados} atrasado{g.atrasados === 1 ? '' : 's'} · {g.urgentes} urgente{g.urgentes === 1 ? '' : 's'}</small></div><div className="ck-s verm">{p}%</div></div>)}</>}
          </> : <p className="ck-vazio">O ranking aparece quando houver demandas.</p>}
        </div>

        <div className="ck-vidro ck-feed">
          <div className="ck-lbl">Acontecendo agora</div>
          {d.evs.map((e, k) => <div className="ck-f" key={k}><em style={{ background: e.cor, boxShadow: `0 0 10px ${e.cor}` }} /><p><span>{e.t}</span><small>{ha(e.em, agora)}{e.s ? ' · ' + e.s : ''}</small></p></div>)}
          {!d.evs.length && <p className="ck-vazio">Sem movimento ainda.</p>}
        </div>

        <div className="ck-gal">
          <div className="ck-gal-t"><div className="ck-lbl">Galeria ao vivo</div><h4>Antes e depois<br />dos chamados</h4></div>
          {d.fotos.map((c) => (
            <div className="ck-par" key={c.id}>
              <div style={{ backgroundImage: `url("${c.foto_antes!.url}")` }} /><div style={{ backgroundImage: `url("${c.foto_depois!.url}")` }} />
              <span className="ck-tag">ANTES</span><span className="ck-tag dep">DEPOIS</span>
              <div className="ck-cap">{c.unidade_nome}<small>{c.ambiente ?? ''}{c.resolvido_em ? ' · ' + ha(c.resolvido_em, agora) : ''}</small></div>
            </div>
          ))}
          {Array.from({ length: 3 - d.fotos.length }, (_, k) => <div className="ck-par vazio" key={'v' + k}><span>{k === 0 && !d.fotos.length ? 'As fotos de antes e depois aparecem aqui quando os chamados forem resolvidos.' : 'Próxima entrega com foto'}</span></div>)}
        </div>
      </div>

      <div className="ck-botoes">
        {!cheia && <a href="#telao">⛶ Tela cheia</a>}
        <a href="#premium">Detalhes e ações</a>
        <a href={cheia ? '#sala' : '#painel'}>Sair ✕</a>
      </div>
    </div>
  )
}
