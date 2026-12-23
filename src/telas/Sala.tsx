import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { numBR } from '../lib/numero'
import { onValue, ref } from 'firebase/database'
import { escutarItensDe, escutarSecretarias } from '../lib/dados'
import { auth, db, no, ORG } from '../lib/firebase'
import { atrasado, cargoChefe, doChefe, fechado, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { definirNumeros } from './Atualizar'
import iconeNT from '../assets/icone-nt.svg'
import './sala.css'
import { BotaoRelatorio, relatorioItens } from './Relatorio'
import { Icone } from '../icones'
import { mudarPainel, useMeuPainel, type Fixado } from '../lib/meuPainel'
import { AdicionarAoPainel, useVista } from './Fixados'
import { JanelaSenha } from './PedirSenha'
import { senhaDoPainel, useUsoDoPainel } from '../lib/senhaPainel'
import { LINK_CHAMADOS, SITE_CAMPO } from '../lib/sites'
import { intercalar, separarReunioes, type EstadoSala } from '../lib/sala'
import { useEspelho } from '../lib/espelho'
import { escutarPlanos, type Plano } from '../lib/plano'
import { rotaItem, useItensFora } from '../lib/foraDoPlano'
import { decisoesDeHoje, indiceGestao, lerObjetivo, projetosDe } from '../lib/gestao'
import { fraseTopo, montarArvore, semObjetivo, situacaoGrupo } from '../lib/arvore'
import { mudouDesdeVisto, NOME_ESTADO, ordemCentral, temCentral } from '../lib/central'
import { useResumo } from '../lib/leituraDado'
import { useMinhasCobrancas, type EstadoCobranca } from '../lib/cobrancasDado'
import { useIndicadoresCentral, useVigiaCentral } from './Central'
import { contaMeta, useMetas } from './Metas'
import { fontesDados } from './DadosTela'
import { alertaRuim, useAlertas } from './AlertasRecursos'

/**
 * Sala de Comando, refeita em 23/12 (dono: "reformular a sala de comando para o que a gente tem hoje, com as novas configurações").
 * Uma tela só, para telão, TV ou computador: nada rola, nada passa e nada pisca. Junta o que pede o chefe agora, a Central da
 * gestão, o que ele acompanha, os dados públicos, as cobranças, a agenda, os comandos, o Time em Campo e as entregas.
 * As cores são as do modelo (Aurora, Cockpit, Marca) ou as escolhidas em Configurações. Cada espaço pode ser trocado (Editar).
 * Modo Prefeitura = por secretaria; Modo Secretaria = por setor e unidade (sem ranking de servidores).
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
type Lin = { t: string; s?: string; cor?: string; ir?: string; fora?: string; fotos?: string[]; quem?: string; urg?: boolean }
type Det = { titulo: string; sub?: string; linhas: Lin[]; vazio?: string; atalhos?: { t: string; ir: string }[] }
const OP = SITE_CAMPO

const FUSO = 3 * 3600e3 // Maceió: UTC−3, sem horário de verão
const diaDe = (ms: number) => new Date(ms - FUSO).toISOString().slice(0, 10)
const resolvidoNoPrazo = (c: Ch) => (c.resolvido_em ?? 0) <= (c.prazo ?? Infinity)
const chAberto = (c: Ch) => c.status === 'aberto' || c.status === 'andamento'
const chAtrasado = (c: Ch, agora: number) => chAberto(c) && (c.prazo ?? Infinity) < agora
const fim = (i: Item) => i.fechamento?.em ?? i.atualizado_em ?? 0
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
  const cor = i.status === 'resolvido' ? 'var(--ok)' : atr ? 'var(--alerta)' : i.nivel === 'urgente' ? 'var(--ouro)' : fechado(i) ? 'var(--suave)' : 'var(--acento)'
  const quando = i.status === 'resolvido' ? 'entregue ' + dataC(fim(i)) : fechado(i) ? '' : 'prazo ' + dataC(i.prazo) + (atr ? ' (atrasado)' : '')
  return {
    t: i.titulo, cor, urg: i.nivel === 'urgente' && !fechado(i),
    s: [i.tipo === 'comando' ? 'Comando' : 'Tarefa', ST[i.status] ?? i.status, quando, i.responsavel_nome, extra].filter(Boolean).join(' · '),
    ir: org === ORG ? '#item/' + i.id : undefined, quem: org === ORG ? i.responsavel : undefined,
  }
}
function linCh(c: Ch, agora: number, extra = ''): Lin {
  const atr = chAtrasado(c, agora)
  const quando = c.status === 'resolvido' ? 'resolvido ' + dataC(c.resolvido_em) + (c.resolvido_por_nome ? ' por ' + c.resolvido_por_nome : '') : 'prazo ' + dataC(c.prazo) + (atr ? ' (atrasado)' : '')
  return {
    t: [c.unidade_nome, c.ambiente].filter(Boolean).join(' · ') || 'Chamado da unidade', urg: c.prioridade === 'Urgente' && chAberto(c),
    s: [c.categoria_problema, c.prioridade, ST[c.status ?? ''] ?? c.status, quando, c.status !== 'resolvido' ? c.responsavel_nome : '', extra].filter(Boolean).join(' · '),
    cor: c.status === 'resolvido' ? 'var(--ok)' : atr ? 'var(--alerta)' : c.prioridade === 'Urgente' ? 'var(--ouro)' : 'var(--acento)',
    fotos: [c.foto_antes?.url, c.foto_depois?.url].filter(Boolean) as string[], fora: LINK_CHAMADOS,
  }
}
/** Ordem do detalhe: atrasados, urgentes, depois o prazo mais perto. */
const peso = (l: Lin) => (l.cor === 'var(--alerta)' ? 0 : l.cor === 'var(--ouro)' ? 1 : l.cor === 'var(--acento)' ? 2 : 3)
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

/**
 * Modelo da Sala. Dono 23/12: a linha de botões Cockpit · Mapa de calor · Clássica saiu, com os três desenhos; os três novos foram
 * aprovados ("Aprovados"). O botão Modelo fica sempre à vista no alto (dono, 19h08: "só estou vendo uma") e abre os três nomes;
 * a escolha fica guardada no aparelho: cada TV pode ter o seu.
 */
const MODELOS = [['A', 'Decisão primeiro'], ['B', 'Cores cheias'], ['C', 'Três colunas']] as const
type ModeloSala = (typeof MODELOS)[number][0]
const GUARDA_MODELO = 'nt-sala-desenho'
const modeloGuardado = (): ModeloSala => { try { const v = localStorage.getItem(GUARDA_MODELO); return MODELOS.find(([m]) => m === v)?.[0] ?? 'A' } catch { return 'A' } }

export function Sala({ eu, itens, membros, reunioes, nomeOrg, gabinete, area, cheia = true, todas = false }: { eu: Membro; itens: Item[]; membros: Membro[]; reunioes: Reuniao[]; nomeOrg: string; gabinete: boolean; /** área dos dados de quem vê (null = o lugar inteiro) */ area: string | null; cheia?: boolean; todas?: boolean }) {
  const [modelo, setModelo] = useState<ModeloSala>(modeloGuardado)
  const [escolhendo, setEscolhendo] = useState(false)
  const usarModelo = (m: ModeloSala) => { setModelo(m); try { localStorage.setItem(GUARDA_MODELO, m) } catch { /* sem guarda no aparelho: vale até fechar */ } }
  const espelho = Boolean(useEspelho().espelho)
  const [agora, setAgora] = useState(Date.now())
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [outros, setOutros] = useState<Record<string, Item[]>>({})
  const [chs, setChs] = useState<Record<string, Ch[]>>({})
  const [vis, setVis] = useState<Record<string, Vis[]>>({})
  const [unid, setUnid] = useState<Record<string, Record<string, string>>>({})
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
  useUsoDoPainel(Boolean(trocando) || editando)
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
    const urgLin = abertosLin.filter((l) => l.urg)
    const chResLin = todosCh.filter((c) => c.status === 'resolvido').sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0)).map((c) => linCh(c, agora, secDe(c.org)))
    const nomeUnid = (v: Vis) => unid[v.org]?.[String(v.unit_id)] || 'Unidade ' + v.unit_id
    const linVis = (v: Vis): Lin => {
      const r = (v.rooms ?? []).filter((a) => a.situacao)
      const pe = r.filter((a) => a.situacao === 'Péssimo').length, rg = r.filter((a) => a.situacao === 'Regular').length
      return { t: nomeUnid(v), s: [dataC(Date.parse(v.inspected_on + 'T12:00:00Z')), `${r.length} ambientes`, pe ? `${pe} péssimo${pe > 1 ? 's' : ''}` : '', rg ? `${rg} regular${rg > 1 ? 'es' : ''}` : '', secDe(v.org)].filter(Boolean).join(' · '),
        cor: pe ? 'var(--alerta)' : rg ? 'var(--ouro)' : 'var(--ok)', fora: OP + '#painel' }
    }
    const pct = pctG(geral)
    const totalUnid = orgs.reduce((n, o) => n + Object.keys(unid[o] ?? {}).length, 0)
    const inspMes = new Set(todasVis.filter((v) => v.status === 'completed' && v.inspected_on?.startsWith(mes)).map((v) => v.org + v.unit_id)).size
    const taxaInsp = totalUnid ? inspMes / totalUnid : 0

    // entregas com hora (itens resolvidos + chamados resolvidos)
    const entregasR = [
      ...orgs.flatMap((o) => itensDe(o).filter((i) => i.status === 'resolvido' && fim(i)).map((i) => ({ em: fim(i), lin: linItem(i, o, agora, secDe(o)), dur: fim(i) - i.criado_em }))),
      ...todosCh.filter((c) => c.status === 'resolvido' && c.resolvido_em).map((c) => ({ em: c.resolvido_em!, lin: linCh(c, agora, secDe(c.org)), dur: c.aberto_em ? c.resolvido_em! - c.aberto_em : 0 })),
    ].sort((a, b) => b.em - a.em)
    const entregas = entregasR.map((e) => e.em)
    const entregasMes = entregas.filter((t) => diaDe(t).startsWith(mes)).length
    const dias = (n: number) => Array.from({ length: n }, (_, k) => diaDe(agora - (n - 1 - k) * 86400e3))
    const porDia = (lista: number[], n: number) => { const ds = dias(n); return ds.map((x) => lista.filter((t) => diaDe(t) === x).length) }
    const inspHojeV = todasVis.filter((v) => v.status === 'completed' && v.inspected_on === hoje)
    const inspHoje = inspHojeV.length
    const inspHojeLin = inspHojeV.map(linVis)
    // unidades: inspecionadas no mês primeiro, depois as que faltam
    const unidLin: Lin[] = []
    for (const o of orgs) for (const [k, nome] of Object.entries(unid[o] ?? {})) {
      const v = todasVis.filter((x) => x.org === o && String(x.unit_id) === k && x.status === 'completed').sort((a, b) => b.inspected_on.localeCompare(a.inspected_on))[0]
      unidLin.push(v && v.inspected_on.startsWith(mes) ? linVis(v) : { t: nome, s: [v ? 'última inspeção ' + dataC(Date.parse(v.inspected_on + 'T12:00:00Z')) : 'nunca inspecionada', 'falta inspecionar este mês', secDe(o)].filter(Boolean).join(' · '), cor: 'var(--suave)', fora: OP + '#inicio' })
    }
    unidLin.sort((a, b) => (a.cor === 'var(--suave)' ? 1 : 0) - (b.cor === 'var(--suave)' ? 1 : 0))

    // tempo médio de resolução (últimos 30 dias)
    const janela = agora - 30 * 86400e3
    const tempos = [
      ...todosCh.filter((c) => c.status === 'resolvido' && c.aberto_em && (c.resolvido_em ?? 0) > janela).map((c) => c.resolvido_em! - c.aberto_em!),
      ...todosItens.filter((i) => i.status === 'resolvido' && fim(i) > janela).map((i) => fim(i) - i.criado_em),
    ].filter((t) => t > 0)
    const media = tempos.length ? tempos.reduce((a, b) => a + b, 0) / tempos.length : 0

    // entregas dos últimos 7 dias
    const serie = porDia(entregas, 7), rotulos = dias(7).map((x) => x.slice(8) + '/' + x.slice(5, 7))
    const totalSerie = serie.reduce((x, y) => x + y, 0), desde = dias(7)[0]
    const serieLin = entregasR.filter((e) => diaDe(e.em) >= desde).map((e) => e.lin)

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
    const grupos_ = grupos.map((g) => ({ g, p: pctG(g) })).sort((a, b) => a.p - b.p || b.g.atrasados - a.g.atrasados)
    const travando = grupos_.filter(({ g }) => g.urgentes + g.atrasados > 0).sort((a, b) => b.g.urgentes * 2 + b.g.atrasados - (a.g.urgentes * 2 + a.g.atrasados))

    // acontecendo agora
    const evs: Ev[] = []
    const sec = (org: string) => (prefeitura ? ` · ${nomeDe(org)}` : '')
    for (const c of todosCh) {
      const lin = linCh(c, agora, secDe(c.org))
      if (c.status === 'resolvido' && c.resolvido_em) evs.push({ em: c.resolvido_em, cor: 'var(--ok)', t: `Chamado resolvido · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: c.resolvido_por_nome ?? '', lin })
      if (c.aberto_em) evs.push({ em: c.aberto_em, cor: c.prioridade === 'Urgente' ? 'var(--alerta)' : 'var(--acento)', t: `${c.prioridade === 'Urgente' ? 'Novo urgente' : 'Novo chamado'} · ${c.unidade_nome ?? ''}${c.ambiente ? ', ' + c.ambiente : ''}`, s: (c.categoria_problema ?? '') + sec(c.org), lin })
    }
    for (const o of orgs) for (const i of itensDe(o)) {
      const lin = linItem(i, o, agora, secDe(o))
      if (i.status === 'resolvido' && fim(i)) evs.push({ em: fim(i), cor: 'var(--ok)', t: `Entregue · ${i.titulo}`, s: (i.fechamento?.nome ?? i.responsavel_nome ?? '') + sec(o), lin })
      evs.push({ em: i.criado_em, cor: i.nivel === 'urgente' ? 'var(--alerta)' : 'var(--acento)', t: `${i.nivel === 'urgente' ? 'Urgente' : i.tipo === 'comando' ? 'Novo comando' : 'Nova tarefa'} · ${i.titulo}`, s: i.criador_nome + sec(o), lin })
    }
    // inspeções concluídas entram no feed: a data da visita vira o horário de referência (12h)
    for (const v of todasVis) {
      if (v.status !== 'completed' || !v.inspected_on) continue
      const em = Date.parse(`${v.inspected_on}T12:00:00-03:00`)
      if (!isFinite(em) || em < agora - 7 * 86400e3) continue
      const nome_ = unid[v.org]?.[String(v.unit_id)] ?? 'unidade ' + v.unit_id
      evs.push({ em, cor: 'var(--acento)', t: `Inspeção concluída · ${nome_}`, s: '', lin: { t: nome_, s: 'inspecionada em ' + v.inspected_on.split('-').reverse().join('/') } })
    }
    evs.sort((a, b) => b.em - a.em)

    return {
      pct, atrasados: geral.atrasados, urgentes: geral.urgentes, abertos: geral.abertos, taxaInsp, inspMes, totalUnid, inspHoje, inspHojeLin, unidLin,
      chAbertos: todosCh.filter(chAberto).length, chUrgentes: todosCh.filter((c) => chAberto(c) && c.prioridade === 'Urgente').length,
      chLin: [...ordenarLin(todosCh.filter(chAberto).map((c) => linCh(c, agora, secDe(c.org)))), ...chResLin],
      entregasMes, entregasSerie: porDia(entregas, 10), media, equipeLin, equipeAtr, abertosLin, urgLin,
      serie, rotulos, totalSerie, serieLin, gargalos, travando, grupos: grupos_, evs: evs.slice(0, 12),
    }
  }, [agora, itens, membros, outros, chs, vis, unid, prefeitura, secs, orgs.join()])

  useEffect(() => definirNumeros([
    { rotulo: 'Ritmo de execução', numero: d.pct, sufixo: '%', cor: 'var(--acento)', texto: d.atrasados ? `${d.atrasados} atrasado${d.atrasados > 1 ? 's' : ''} agora` : 'nenhum atrasado' },
    { rotulo: 'Entregas no mês', numero: d.entregasMes, cor: 'var(--ok)', texto: 'comandos e tarefas resolvidos', serie: d.entregasSerie },
    { rotulo: d.gargalos[0] ? 'Gargalo nº 1' : 'Urgentes agora', numero: d.gargalos[0] ? d.gargalos[0].urgentes + d.gargalos[0].atrasados : d.urgentes, cor: 'var(--alerta)', texto: d.gargalos[0] ? `${d.gargalos[0].nome} · ${d.gargalos[0].detalhe}` : 'nada urgente parado' },
  ]), [d.pct, d.atrasados, d.entregasMes, d.urgentes, d.gargalos[0]?.nome])

  const relogio = new Date(agora - FUSO)
  const hora = `${String(relogio.getUTCHours()).padStart(2, '0')}:${String(relogio.getUTCMinutes()).padStart(2, '0')}`
  const data = new Date(agora).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
  const fmt = (n: number) => numBR(n)
  const quem = prefeitura ? cargoChefe() : 'Secretário(a)'
  /** Tudo na Sala é tocável: abre o painel de detalhe por cima. */
  const toque = (abrir: () => Det) => ({
    role: 'button' as const, tabIndex: 0,
    onClick: (e: React.MouseEvent) => { e.stopPropagation(); setDet(abrir()) },
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setDet(abrir()) } },
  })
  const hhmm = (ms: number) => { const x = new Date(ms - FUSO); return `${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}` }
  const { agora: reuAgora, esquecidas } = separarReunioes(reus, agora)
  const [aviso, setAviso] = useState<{ t: string; k: number; tom: 'reuniao' | 'atraso' | 'urgente' | 'ritmo' | 'fim' } | null>(null)
  const abriu = useRef(Date.now())
  const antes = useRef<{ atr: number; urg: number; ids: string[]; pct: number; nomes: Record<string, string> } | null>(null)
  // roda a cada atualização da sala (sem lista de dependências), para nenhuma mudança passar despercebida
  useEffect(() => {
    const ids = reuAgora.map((x) => x.id)
    const nomes = Object.fromEntries(reuAgora.map((x) => [x.id, x.assunto]))
    const atual = { atr: d.atrasados, urg: d.urgentes, ids, pct: d.pct, nomes }
    const p = antes.current
    antes.current = atual
    // enquanto a Sala ainda está lendo o banco, o que chega não é novidade
    if (!p || Date.now() - abriu.current < 15000) return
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
    ...agendaOf.filter((c) => diaDe(c.quando) === hojeS && c.quando > agora - 3600e3).map((c) => ({ em: c.quando, lin: { t: `${hhmm(c.quando)} · ${c.titulo}`, s: [c.tipo, c.local].filter(Boolean).join(' · '), cor: 'var(--ouro)', ir: '#reunioes' } as Lin })),
    ...reus.filter((r) => r.status === 'agendada' && diaDe(r.quando) === hojeS && r.quando > agora - 3600e3).map((r) => ({ em: r.quando, lin: { t: `${hhmm(r.quando)} · ${r.assunto}`, s: ['Reunião', r.local || (r.link ? 'online' : ''), r.criador_nome].filter(Boolean).join(' · '), cor: 'var(--acento)', ir: '#reuniao/' + r.id } as Lin })),
  ].sort((a, b) => a.em - b.em)
  const linReuniao = (r: Reuniao): Lin => {
    const ps = Object.entries(r.participantes ?? {}).filter(([, p]) => p.status !== 'recusado')
    const equipes = [...new Set(ps.map(([id]) => membros.find((m) => m.id === id)?.setor_nome).filter(Boolean))]
    return { t: r.assunto, s: [`desde ${hhmm(r.quando)}`, `${ps.length} pessoa${ps.length === 1 ? '' : 's'}`, equipes.join(', '), r.criador_nome].filter(Boolean).join(' · '), cor: 'var(--alerta)', ir: '#reuniao/' + r.id }
  }
  const caixaSe = (f: string, t: string) => (prefeitura ? [] : [{ t, ir: '#caixa/' + f }])
  const detAbertos = (): Det => ({ titulo: 'Em aberto agora', sub: `${d.abertosLin.length} demandas · ${d.atrasados} atrasada${d.atrasados === 1 ? '' : 's'} · ${d.urgentes} urgente${d.urgentes === 1 ? '' : 's'}`, linhas: d.abertosLin, vazio: 'Nada em aberto agora.', atalhos: [...caixaSe('atrasados', 'Ver atrasados em Demandas'), ...caixaSe('abertos', 'Ver tudo em Demandas')] })
  const detUrg = (): Det => ({ titulo: 'Urgentes', sub: `${d.urgLin.length} urgente${d.urgLin.length === 1 ? '' : 's'} em aberto`, linhas: d.urgLin, vazio: 'Nada urgente parado.', atalhos: caixaSe('urgentes', 'Ver urgentes em Demandas') })
  const detGrupo = (g: G, p?: number): Det => ({
    titulo: g.nome, sub: [p != null ? `${p}% no prazo` : '', `${g.abertos} em aberto`, `${g.atrasados} atrasado${g.atrasados === 1 ? '' : 's'}`, `${g.urgentes} urgente${g.urgentes === 1 ? '' : 's'}`, `${g.resolvidos} entregue${g.resolvidos === 1 ? '' : 's'}`].filter(Boolean).join(' · '),
    linhas: [...(g.insp ? [{ ...g.insp, t: 'Última inspeção · ' + g.insp.t }] : []), ...ordenarLin(g.lin)], vazio: 'Sem demandas.',
  })

  const detChamados = (): Det => ({ titulo: 'Chamados das unidades', sub: `${d.chAbertos} em aberto · ${d.chUrgentes} urgente${d.chUrgentes === 1 ? '' : 's'}`, linhas: d.chLin, vazio: 'Nenhum chamado.', atalhos: [{ t: 'Abrir Chamados no Time Resolve', ir: LINK_CHAMADOS }] })
  const detCampo = (): Det => ({ titulo: 'Unidades inspecionadas no mês', sub: `${d.inspMes} de ${d.totalUnid}`, linhas: d.unidLin, vazio: 'Nenhuma unidade cadastrada.', atalhos: [{ t: 'Abrir o Time em Campo', ir: OP + '#painel' }] })

  // o que entrou no Nosso Time depois da Sala antiga: Central da gestão, Acompanho, dados públicos, avisos e cobranças
  const topo = todas || ['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(eu.tipo)
  useVigiaCentral(temCentral(eu), area, itens, reunioes)
  const g = useGestaoDaSala(topo, itens, area)
  const paginas = useMemo(() => new Set(fontesDados(area).map((f) => f.id)), [area])
  const resumo = (useResumo() ?? []).filter((i) => paginas.has(i.pagina))
  const avisosR = useAlertas(topo, nomeOrg), avisosS = useAlertas(topo, nomeOrg, 'alertas_saude')
  const novosAlertas = [...avisosR, ...avisosS].filter((a) => !a.cientes?.[eu.id])
  const cobr = (useMinhasCobrancas() ?? []).filter((c) => !c.encerrada_em)
  const contaC = (e: EstadoCobranca) => cobr.filter((c) => c.r.estado === e).length
  const PIOR = { pes: 0, reg: 1, bom: 2 }
  const acomp = Object.values(cfgP.central ?? {}).sort((a, b) => Number(mudouDesdeVisto(b)) - Number(mudouDesdeVisto(a)) || PIOR[a.ultimo?.e ?? 'reg'] - PIOR[b.ultimo?.e ?? 'reg'] || ordemCentral(a, b))
  type Pede = { t: string; s: string; de: string; e: EstadoSala; ir?: string; fora?: string }
  const pede = intercalar<Pede>([
    g.decisoes.map((x) => ({ t: x.titulo, s: x.porque, de: 'Gestão', e: x.x.l.e, ir: rotaItem(x.x.i) })),
    d.abertosLin.filter((l) => l.cor === 'var(--alerta)' || l.urg).map((l) => ({ t: l.t, s: (l.s ?? '').replace(/^(Comando|Tarefa) · /, '').replace(/^Em (aberto|andamento) · /, ''), de: l.fora ? 'Campo' : 'Comando', e: l.cor === 'var(--alerta)' ? 'pes' : 'reg', ir: l.ir, fora: l.ir ? undefined : l.fora })),
    resumo.filter((i) => i.tom === 'ruim' || i.tom === 'atencao').map((i) => ({ t: `${i.nome}: ${i.mostra}`, s: i.forte, de: 'Dado público', e: i.tom === 'ruim' ? 'pes' : 'reg', ir: '#dados/' + i.pagina })),
    novosAlertas.filter(alertaRuim).map((a) => ({ t: a.titulo, s: a.texto ?? `aviso de ${a.data}`, de: 'Aviso', e: 'pes', ir: '#dados/' + (paginas.has(a.fonte) ? a.fonte : '') })),
    acomp.filter((c) => mudouDesdeVisto(c) && c.ultimo?.e === 'pes').map((c) => ({ t: `${c.nome}: ${c.ultimo!.txt}`, s: `era ${c.visto?.txt}`, de: 'Acompanho', e: 'pes', ir: '#painel/central/acompanho/' + c.id })),
    cobr.filter((c) => c.r.estado === 'piorou').map((c) => ({ t: `${c.nome} piorou depois da cobrança`, s: c.r.frase, de: 'Cobrança', e: 'pes', ir: '#cobrancas' })),
    esquecidas.map((r) => ({ t: `Encerrar a reunião "${r.assunto}"`, s: `aberta ${ha(r.quando, agora)}`, de: 'Reunião', e: 'reg', ir: '#reuniao/' + r.id })),
  ])

  const NOMES: Record<string, string> = { dec: 'Precisa de você', ges: 'Central da gestão', age: 'Agenda', ritmo: 'Comandos e tarefas', gar: 'Onde está travando', dad: 'Dados públicos', aco: 'Acompanho', cam: 'Time em Campo', graf: 'Entregas', feed: 'Acontecendo' }
  const padraoNo = async (slot: string) => {
    if (await senhaDoPainel(`Tirar "${fxDe(slot)?.titulo ?? ''}" deste espaço da Sala e voltar ao padrão (${NOMES[slot]}).`)) mudarPainel((c) => { const x = { ...(c.sala ?? {}) }; delete x[slot]; return { ...c, sala: x, sala_max: c.sala_max === slot ? undefined : c.sala_max } })
  }
  const ctx: CtxSala = { fxDe, editando, nomes: NOMES, abrir: setDet,
    // dono 21/12: a senha é pedida ao escolher o que entra no espaço (AdicionarAoPainel), uma vez só
    // dono 21/12 (19h51): a senha é para entrar no "Adicionar ao painel" (aqui, o de cada espaço)
    // dono 22/12 (17h25): bloqueia de novo só após 2 min sem uso (lib/senhaPainel)
    trocar: async (slot) => { if (await senhaDoPainel('Abrir o Adicionar ao painel.')) setTrocando(slot) },
    padrao: (slot) => void padraoNo(slot), maximizar: (slot) => mudarPainel((c) => ({ ...c, sala_max: slot })) }
  const maxFx = cfgP.sala_max ? fxDe(cfgP.sala_max) : undefined
  return (
    <SalaCtx.Provider value={ctx}><div className={`sl sl-${modelo}${cheia ? ' cheia' : ''}${espelho ? ' com-faixa' : ''}`}>
      <header className="sl-top">
        <div className="sl-marca"><img src={iconeNT} alt="" /><span><b>Sala de Comando</b><small>{prefeitura ? `Gabinete do(a) ${quem}` : nomeOrg}</small></span></div>
        {/* dono 23/12: nada passando nem piscando na Sala. O aviso do que acabou de acontecer fica parado aqui por 2 min */}
        {escolhendo ? <div className="sl-aviso-cx"><div className="sl-modelo" role="group" aria-label="Modelo da Sala">{MODELOS.map(([m, nome]) => <button key={m} className={m === modelo ? 'on' : ''} aria-pressed={m === modelo} onClick={() => usarModelo(m)}>{nome}</button>)}</div></div>
          : <div className="sl-aviso-cx" role="status" aria-live="polite">{aviso && <span className={'sl-aviso tom-' + aviso.tom}><Icone n="alerta" t={18} />{aviso.t}</span>}</div>}
        <div className="sl-hora"><b>{hora}</b>{!escolhendo && <small>{data}</small>}</div>
        <nav className="sl-acoes" aria-label="Ações da Sala">
          <a href="#painel/central"><Icone n="alvo" t={18} /><span>Central</span></a>
          <a href="#dados"><Icone n="grafico" t={18} /><span>Dados</span></a>
          <a href="#premium"><Icone n="demandas" t={18} /><span>Detalhes</span></a>
          <BotaoRelatorio rotulo={<><Icone n="documento" t={18} /><span>Relatório</span></>} gerar={(desde) => relatorioItens([...itens, ...Object.values(outros).flat()], desde, 'Relatório da Sala de Comando', nomeOrg)} />
          <button className={'sl-bt-modelo' + (escolhendo ? ' on' : '')} aria-expanded={escolhendo} onClick={() => setEscolhendo(!escolhendo)}><Icone n={escolhendo ? 'ok' : 'trocar'} t={18} /><span>{escolhendo ? 'Pronto' : 'Modelo'}</span></button>
          <button className={editando ? 'on' : ''} aria-pressed={editando} onClick={() => setEditando(!editando)}><Icone n={editando ? 'ok' : 'lapis'} t={18} /><span>{editando ? 'Pronto' : 'Editar'}</span></button>
          {!cheia && <a href="#telao"><Icone n="tela-cheia" t={18} /><span>Tela cheia</span></a>}
          <a href={cheia ? '#sala' : '#painel'}><Icone n="fechar" t={18} /><span>Sair</span></a>
        </nav>
      </header>

      <main className="sl-grade">
        {modelo === 'C' && <><h2 className="sl-faixa f1"><Icone n="relogio" t={20} />Agora</h2><h2 className="sl-faixa f2"><Icone n="alvo" t={20} />Gestão</h2><h2 className="sl-faixa f3"><Icone n="grafico" t={20} />Dados e campo</h2></>}

        <Espaco slot="dec" ic="alvo" t="Precisa de você" n={pede.length || undefined} abrir={() => setDet({ titulo: 'Precisa de você', sub: 'gestão, comandos, dados públicos, reuniões e cobranças', linhas: pede.map((p) => ({ t: p.t, s: `${p.de} · ${p.s}`, cor: COR_E[p.e], ir: p.ir, fora: p.fora })), vazio: 'Nada pede você agora.' })}>
          {pede.length ? <div className="sl-l">{pede.map((p, k) => (
            <a key={k} className={'sl-p e-' + p.e} href={p.ir ?? p.fora} {...(p.fora ? { target: '_blank', rel: 'noopener noreferrer' } : {})}><i>{k + 1}</i><span><b>{p.t}</b><small><em>{p.de}</em>{p.s}</small></span><Icone n="seta" t={18} /></a>
          ))}</div> : <Vazio t="Nada pede você agora." s="Sem atraso, sem urgência e sem dado fora da meta." />}
        </Espaco>

        <Espaco slot="ges" ic="secretarias" t="Central da gestão" abrir={() => { location.hash = '#painel/central' }}>
          {g.projs.length ? <>
            <div className="sl-ges-t">{g.indice && <div className="sl-num"><b>{g.indice.valor}</b><small>de 100, índice da gestão</small></div>}<p><b>{g.frase.titulo}</b>{g.frase.apoio}</p></div>
            <div className="sl-l">{g.arvore.filter((o) => o.ps.length).map((o) => { const l = lerObjetivo(o.ps), s = situacaoGrupo(o.ps); return (
              <a key={o.p.id} className={'sl-o e-' + s.e} href="#painel/central"><span><b>{o.p.objetivo}</b><small>{s.t}</small></span><div className="sl-tr" role="img" aria-label={`${l.feito}% feito, devia estar em ${l.previsto}%`}><i style={{ width: l.feito + '%' }} /><u style={{ left: l.previsto + '%' }} /></div><strong>{l.feito}%</strong></a>
            ) })}</div>
          </> : <Vazio t={g.lendo ? 'Lendo a Central…' : 'A Central ainda não tem objetivo.'} s={g.lendo ? '' : 'Escreva o primeiro e os projetos aparecem aqui.'} />}
        </Espaco>

        <Espaco slot="age" ic="reunioes" t={reuAgora.length ? 'Reunião agora' : 'Agenda de hoje'} viva={reuAgora.length > 0} abrir={() => setDet({ titulo: 'Reuniões e agenda de hoje', linhas: [...reuAgora.map(linReuniao), ...agendaHoje.map((a) => a.lin), ...esquecidas.map((r) => ({ ...linReuniao(r), s: `aberta ${ha(r.quando, agora)}, falta encerrar`, cor: 'var(--ouro)' }))], vazio: 'Nada marcado para hoje.', atalhos: [{ t: 'Ver a agenda completa', ir: '#reunioes' }] })}>
          <div className="sl-l">
            {reuAgora.map((r) => <a key={r.id} className="sl-r e-pes" href={'#reuniao/' + r.id}><span><b>{r.assunto}</b><small>desde {hhmm(r.quando)}{r.local ? ' · ' + r.local : ''}</small></span></a>)}
            {agendaHoje.map((a, k) => <a key={k} className="sl-r e-and" href={a.lin.ir}><span><b>{a.lin.t}</b>{a.lin.s && <small>{a.lin.s}</small>}</span></a>)}
            {!reuAgora.length && !agendaHoje.length && <Vazio t="Nada marcado para hoje." />}
            {esquecidas.length > 0 && <button className="sl-r e-reg" {...toque(() => ({ titulo: 'Reuniões que ficaram abertas', sub: 'abra e encerre para sair da lista', linhas: esquecidas.map((r) => ({ ...linReuniao(r), s: 'aberta ' + ha(r.quando, agora) })) }))}><span><b>{esquecidas.length === 1 ? '1 reunião ficou aberta' : `${esquecidas.length} reuniões ficaram abertas`}</b><small>a mais antiga {ha(esquecidas[0].quando, agora)}</small></span></button>}
          </div>
        </Espaco>

        <Espaco slot="ritmo" ic="demandas" t="Comandos e tarefas" abrir={() => setDet(detAbertos())}>
          <div className="sl-nums">
            <Num v={d.atrasados} r={d.atrasados === 1 ? 'atrasado' : 'atrasados'} e={d.atrasados ? 'pes' : 'bom'} {...toque(detAbertos)} />
            <Num v={d.urgentes} r={d.urgentes === 1 ? 'urgente' : 'urgentes'} e={d.urgentes ? 'reg' : 'bom'} {...toque(detUrg)} />
            <Num v={d.abertos} r="em aberto" {...toque(detAbertos)} />
            <Num v={d.equipeLin.length} r="da equipe" {...toque(() => ({ titulo: 'Tarefas da equipe', sub: `${d.equipeLin.length} em aberto · ${d.equipeAtr} atrasada${d.equipeAtr === 1 ? '' : 's'}`, linhas: d.equipeLin, vazio: 'Nenhuma tarefa da equipe em aberto.', atalhos: caixaSe('abertos', 'Ver em Demandas') }))} />
          </div>
          <div className="sl-tr grosso" role="img" aria-label={`${d.pct}% no prazo`}><i style={{ width: (d.abertos ? d.pct : 0) + '%' }} /></div>
          <p className="sl-pe">{d.abertos ? <><b>{d.pct}%</b> no prazo</> : 'Nenhum comando em aberto'}</p>
        </Espaco>

        <Espaco slot="gar" ic="perigo" t="Onde está travando" n={d.travando.length || undefined} abrir={() => setDet({ titulo: 'Onde está travando', sub: prefeitura ? 'por secretaria' : 'por setor e unidade', linhas: d.grupos.map(({ g: x, p }) => ({ t: x.nome, s: `${p}% no prazo · ${x.atrasados} atrasado${x.atrasados === 1 ? '' : 's'} · ${x.urgentes} urgente${x.urgentes === 1 ? '' : 's'} · ${x.abertos} em aberto`, cor: x.atrasados ? 'var(--alerta)' : x.urgentes ? 'var(--ouro)' : 'var(--ok)' })), vazio: 'Nada em aberto por aqui.' })}>
          {d.travando.length ? <div className="sl-l">{d.travando.map(({ g: x, p }) => (
            <button key={x.nome} className={'sl-g e-' + (x.atrasados ? 'pes' : 'reg')} {...toque(() => detGrupo(x, p))}><span><b>{x.nome}</b><small>{[x.atrasados ? `${x.atrasados} atrasado${x.atrasados === 1 ? '' : 's'}` : '', x.urgentes ? `${x.urgentes} urgente${x.urgentes === 1 ? '' : 's'}` : '', `${x.abertos} em aberto`].filter(Boolean).join(' · ')}</small></span><strong>{p}%<small>no prazo</small></strong></button>
          ))}</div> : <Vazio t="Nada travando agora." s={d.atrasados ? 'Os atrasados não têm setor nem unidade marcados.' : 'Tudo no prazo.'} />}
        </Espaco>

        <Espaco slot="dad" ic="grafico" t="Dados públicos" n={resumo.length || undefined} abrir={() => { location.hash = '#dados' }}>
          {resumo.length ? <div className="sl-l">{resumo.map((i) => <a key={i.quadro + i.id} className={'sl-d e-' + TOM[i.tom]} href={'#dados/' + i.pagina}><span><b>{i.nome}</b><small>{i.forte}</small></span><strong className={i.mostra.length > 9 ? 'longo' : ''}>{i.mostra}</strong></a>)}</div>
            : <Vazio t="Nenhum dado pedindo ação hoje." />}
          <div className="sl-fim">
            {novosAlertas.length > 0 && <a href="#dados"><b>{novosAlertas.length}</b> {novosAlertas.length === 1 ? 'aviso novo' : 'avisos novos'}</a>}
            {cobr.length > 0 && <a href="#cobrancas"><b>{cobr.length}</b> {cobr.length === 1 ? 'cobrança' : 'cobranças'}{contaC('melhorou') ? `, ${contaC('melhorou')} ${contaC('melhorou') === 1 ? 'melhorou' : 'melhoraram'}` : ''}{contaC('piorou') ? `, ${contaC('piorou')} ${contaC('piorou') === 1 ? 'piorou' : 'pioraram'}` : ''}</a>}
          </div>
        </Espaco>

        <Espaco slot="aco" ic="olho" t="Acompanho" n={acomp.length || undefined} abrir={() => { location.hash = '#painel/central/acompanho' }}>
          {acomp.length ? <div className="sl-l">{acomp.map((c) => <a key={c.id} className={'sl-d e-' + (c.ultimo?.e ?? 'reg')} href={'#painel/central/acompanho/' + c.id}><span><b>{c.nome}</b><small>{mudouDesdeVisto(c) ? `mudou, era ${c.visto?.txt}` : NOME_ESTADO[c.ultimo?.e ?? 'reg']}</small></span><strong className={(c.ultimo?.txt.length ?? 0) > 9 ? 'longo' : ''}>{c.ultimo?.txt ?? '–'}</strong></a>)}</div>
            : <Vazio t="Você ainda não acompanha nada." s="Use Colocar na central em qualquer dado, comando ou reunião." />}
        </Espaco>

        <Espaco slot="cam" ic="unidades" t="Time em Campo" abrir={() => setDet(detCampo())}>
          <div className="sl-nums">
            <Num v={d.inspHoje} r={d.inspHoje === 1 ? 'inspeção hoje' : 'inspeções hoje'} {...toque(() => ({ titulo: 'Inspeções de hoje', linhas: d.inspHojeLin, vazio: 'Nenhuma inspeção concluída hoje ainda.', atalhos: [{ t: 'Abrir o Time em Campo', ir: OP + '#painel' }] }))} />
            <Num v={d.chAbertos} r={d.chAbertos === 1 ? 'chamado aberto' : 'chamados abertos'} {...toque(detChamados)} />
            <Num v={d.chUrgentes} r={d.chUrgentes === 1 ? 'urgente' : 'urgentes'} e={d.chUrgentes ? 'pes' : 'bom'} {...toque(detChamados)} />
          </div>
          <div className="sl-tr grosso" role="img" aria-label={`${d.inspMes} de ${d.totalUnid} unidades inspecionadas no mês`}><i style={{ width: Math.round(d.taxaInsp * 100) + '%' }} /></div>
          <p className="sl-pe">{d.totalUnid ? <><b>{d.inspMes} de {d.totalUnid}</b> unidades inspecionadas no mês</> : 'Nenhuma unidade cadastrada'}</p>
        </Espaco>

        <Espaco slot="graf" ic="ok" t="Entregas em 7 dias" abrir={() => setDet({ titulo: 'Entregas em 7 dias', sub: `${d.totalSerie} entrega${d.totalSerie === 1 ? '' : 's'} · tempo médio de resolução ${duracao(d.media)}`, linhas: d.serieLin, vazio: 'Nenhuma entrega nos últimos 7 dias.' })}>
          <div className="sl-graf">
            <div className="sl-num"><b>{fmt(d.totalSerie)}</b><small>{d.totalSerie === 1 ? 'entrega' : 'entregas'}</small></div>
            <div className="sl-bar" role="img" aria-label={d.serie.map((v, k) => `${d.rotulos[k]}: ${v}`).join(', ')}>{d.serie.map((v, k) => <span key={k}><u>{v || ''}</u><i style={{ height: (v / Math.max(1, ...d.serie)) * 100 + '%' }} /><small>{d.rotulos[k].slice(0, 2)}</small></span>)}</div>
          </div>
          <p className="sl-pe"><b>{d.entregasMes}</b> no mês · tempo médio <b>{duracao(d.media)}</b></p>
        </Espaco>

        <Espaco slot="feed" ic="atualizar" t="Acontecendo" abrir={() => setDet({ titulo: 'Acontecendo', linhas: d.evs.map((e) => ({ ...e.lin, t: e.t, s: [ha(e.em, agora), e.s].filter(Boolean).join(' · '), cor: e.cor })), vazio: 'Sem movimento ainda.' })}>
          {d.evs.length ? <div className="sl-l">{d.evs.map((e, k) => <button key={k} className="sl-r e-and" {...toque(() => ({ titulo: e.t.split(' · ')[0], sub: ha(e.em, agora), linhas: [e.lin] }))}><span><b>{e.t}</b><small>{ha(e.em, agora)}{e.s ? ' · ' + e.s : ''}</small></span></button>)}</div> : <Vazio t="Sem movimento ainda." />}
        </Espaco>
      </main>

      {maxFx && <div className="sl-maxi sl-b"><SlotFx f={maxFx} abrir={setDet} grande maximizar={() => mudarPainel((c) => ({ ...c, sala_max: undefined }))} /></div>}
      {det && <Detalhe det={det} fechar={() => setDet(null)} />}
      {trocando && <AdicionarAoPainel todas={todas || gabinete} nomeOrg={nomeOrg} fechar={() => setTrocando('')} aoEscolher={(id) => mudarPainel((c) => ({ ...c, sala: { ...(c.sala ?? {}), [trocando]: id } }))} />}
      <JanelaSenha />
    </div></SalaCtx.Provider>
  )
}

const COR_E: Record<EstadoSala, string> = { pes: 'var(--alerta)', reg: 'var(--ouro)', bom: 'var(--ok)' }
const TOM = { ruim: 'pes', atencao: 'reg', neutro: 'and', bom: 'bom' } as const
const Vazio = ({ t, s }: { t: string; s?: string }) => <p className="sl-vazio"><b>{t}</b>{s && <span>{s}</span>}</p>
function Num({ v, r, e, ...x }: { v: number; r: string; e?: EstadoSala } & React.HTMLAttributes<HTMLElement>) {
  return <button {...x} className={'sl-n' + (e ? ' e-' + e : '')}><b>{numBR(v)}</b><small>{r}</small></button>
}

/** Os números da Central da gestão, com a mesma conta de src/telas/Gestao.tsx (sem o exemplo fictício: aqui só entra o que é real). */
function useGestaoDaSala(topo: boolean, itens: Item[], area: string | null) {
  const [planos, setPlanos] = useState<Plano[] | null>(null)
  useEffect(() => escutarPlanos(setPlanos), [])
  const deFora = useItensFora(topo ? planos : null)
  const ind = useIndicadoresCentral(area), metas = useMetas()
  return useMemo(() => {
    // o que é monitorado e ainda não tem objetivo também conta, igual à Central (dono 23/12)
    const usados = deFora.length ? [...itens, ...deFora] : itens, soltos = planos ? semObjetivo(planos, usados) : null, todos = soltos ? [...(planos ?? []), soltos] : planos ?? []
    const projs = projetosDe(todos, usados)
    const resultados = (planos ?? []).filter((p) => p.estado === 'valendo').flatMap((p) => {
      const id = (p as Plano & { indicador?: string }).indicador, i = ind.find((x) => x.id === id), m = id ? metas?.[id] : undefined
      return i && m ? [contaMeta(m, i.atual, i.sentido).p] : []
    })
    const arvore = montarArvore(todos, projs)
    return { lendo: planos === null, projs, arvore, frase: fraseTopo(arvore, projs), indice: indiceGestao(projs, resultados), decisoes: decisoesDeHoje(projs) }
  }, [planos, itens, deFora, ind, metas])
}

/** Painel por cima da Sala (também no telão): a lista por trás do número tocado. */
function Detalhe({ det, fechar }: { det: Det; fechar: () => void }) {
  const fecharRef = useRef<HTMLButtonElement>(null)
  useEffect(() => { fecharRef.current?.focus() }, [det])
  const fora = (h: string) => (h.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})
  return (
    <div className="sl-det-fundo" onClick={fechar}>
      <div className="sl-det" role="dialog" aria-modal="true" aria-label={det.titulo} onClick={(e) => e.stopPropagation()}>
        <div className="sl-det-t">
          <div><b>{det.titulo}</b>{det.sub && <small>{det.sub}</small>}</div>
          <button ref={fecharRef} onClick={fechar} aria-label="Fechar"><Icone n="fechar" t={20} /></button>
        </div>
        {det.atalhos && det.atalhos.length > 0 && <div className="sl-det-at">{det.atalhos.map((a) => <a key={a.ir} href={a.ir} {...fora(a.ir)}>{a.t} {a.ir.startsWith('http') ? '↗' : '→'}</a>)}</div>}
        <div className="sl-det-l">
          {det.linhas.slice(0, 200).map((l, k) => {
            const corpo = <>
              <em style={{ background: l.cor ?? 'var(--acento)' }} />
              <span className="sl-det-tx"><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span>
              {l.fotos && l.fotos.length > 0 && <span className="sl-det-fotos">{l.fotos.map((u, j) => <img key={j} src={u} alt={j ? 'Depois' : 'Antes'} loading="lazy" />)}</span>}
            </>
            return (
              <div className="sl-det-r" key={k}>
                {l.ir ? <a className="sl-det-a" href={l.ir}>{corpo}<i aria-hidden="true">›</i></a>
                  : l.fora ? <a className="sl-det-a" href={l.fora} {...fora(l.fora)} title="Abrir no Time em Campo">{corpo}<i aria-hidden="true">↗</i></a>
                  : <div className="sl-det-a">{corpo}</div>}
                {l.quem && <a className="sl-det-chat" href={'#chat/' + l.quem} title="Conversar com o responsável" aria-label="Conversar com o responsável"><Icone n="chat" t={20} /></a>}
              </div>
            )
          })}
          {det.linhas.length > 200 && <p className="sl-vazio">Mostrando 200 de {det.linhas.length}.</p>}
          {!det.linhas.length && <p className="sl-vazio">{det.vazio ?? 'Nada por aqui agora.'}</p>}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ Sala editável (30/11) */
type CtxSala = { fxDe: (slot: string) => Fixado | undefined; editando: boolean; nomes: Record<string, string>; abrir: (d: Det) => void; trocar: (slot: string) => void; padrao: (slot: string) => void; maximizar: (slot: string) => void }
const SalaCtx = createContext<CtxSala | null>(null)

/**
 * Um espaço da Sala: mostra o padrão (children) ou o que o Chefe colocou ali. Quando o conteúdo muda, a borda fica marcada
 * por 8 s, parada (dono 23/12: nada piscando nem passando).
 */
function Espaco({ slot, ic, t, n, viva, abrir, children }: { slot: string; ic: string; t: string; n?: number; viva?: boolean; abrir: () => void; children: React.ReactNode }) {
  const c = useContext(SalaCtx)!
  const fx = c.fxDe(slot)
  const el = useRef<HTMLElement>(null), antes = useRef<string | null>(null), nasceu = useRef(Date.now())
  const [mudou, setMudou] = useState(0)
  useEffect(() => {
    // ignora hora e "há X min", que mudam sozinhos; e os primeiros segundos, quando a Sala ainda está lendo
    const txt = (el.current?.textContent ?? '').replace(/\d{1,2}:\d{2}/g, '').replace(/\bh[áa] \d+ \S+/g, '')
    if (antes.current !== null && antes.current !== txt && Date.now() - nasceu.current > 15000) setMudou(Date.now())
    antes.current = txt
  })
  useEffect(() => { if (!mudou) return; const x = setTimeout(() => setMudou(0), 8000); return () => clearTimeout(x) }, [mudou])
  return (
    <section ref={el} className={`sl-b b-${slot}${viva ? ' viva' : ''}${mudou ? ' mudou' : ''}`} aria-label={fx ? fx.titulo : t}>
      {fx ? <SlotFx f={fx} abrir={c.abrir} maximizar={() => c.maximizar(slot)} /> : <>
        <button className="sl-h" onClick={abrir}><Icone n={ic} t={20} /><h2>{t}</h2>{n != null && <em>{n}</em>}<Icone n="seta" t={16} /></button>
        <div className="sl-c">{children}</div>
      </>}
      {c.editando && <div className="sl-ed">
        <span>{fx ? fx.titulo : c.nomes[slot]}</span>
        <button onClick={() => c.trocar(slot)}>Trocar o que aparece aqui</button>
        {fx && <button className="q" onClick={() => c.padrao(slot)}>Voltar ao padrão</button>}
      </div>}
    </section>
  )
}

const linSala = (l: { t: string; s?: string; cor?: string; item?: Item; fora?: string }): Lin => ({ t: l.t, s: l.s, cor: l.cor, ir: l.item ? '#item/' + l.item.id : undefined, fora: l.item ? undefined : l.fora })
const ESTADO_COR: Record<string, string> = { 'var(--alerta)': 'pes', 'var(--ouro)': 'reg', 'var(--ok)': 'bom' }

/** O que foi colocado num espaço da Sala: título, números tocáveis e a lista ao vivo. */
function SlotFx({ f, abrir, maximizar, grande }: { f: Fixado; abrir: (d: Det) => void; maximizar: () => void; grande?: boolean }) {
  const v = useVista(f)
  const at = v.atalho ? [v.atalho] : []
  const tudo = () => abrir({ titulo: v.titulo, sub: v.sub, linhas: v.linhas.map(linSala), vazio: v.carregando ? 'Carregando…' : v.vazio, atalhos: at })
  const est = { verm: 'pes', azul: undefined, verde: 'bom', ouro: 'reg' } as const
  return <>
    <div className="sl-hx"><button className="sl-h" onClick={tudo}><Icone n="fixar" t={20} /><h2>{v.titulo}</h2></button><button className="sl-max" onClick={maximizar} aria-label={grande ? 'Diminuir' : 'Maximizar'} title={grande ? 'Diminuir' : 'Maximizar'}><Icone n={grande ? 'tela-normal' : 'tela-cheia'} t={18} /></button></div>
    <div className="sl-c">
      {v.numeros.length > 0 && <div className="sl-nums">{v.numeros.map((n) => (
        <button key={n.rotulo} className={'sl-n' + (est[n.cor ?? 'azul'] ? ' e-' + est[n.cor ?? 'azul'] : '')} onClick={() => abrir({ titulo: `${v.titulo} · ${n.rotulo}`, sub: v.sub, linhas: n.linhas.map(linSala), vazio: n.vazio, atalhos: at })}><b>{n.valor}</b><small>{n.rotulo}</small></button>
      ))}</div>}
      <div className="sl-l">
        {v.linhas.slice(0, grande ? 20 : 8).map((l, k) => <button key={k} className={'sl-r e-' + (ESTADO_COR[l.cor ?? ''] ?? 'and')} onClick={() => abrir({ titulo: l.t, sub: l.s, linhas: [linSala(l)], atalhos: at })}><span><b>{l.t}</b>{l.s && <small>{l.s}</small>}</span></button>)}
        {!v.linhas.length && <Vazio t={v.carregando ? 'Carregando…' : v.vazio} />}
      </div>
    </div>
  </>
}
