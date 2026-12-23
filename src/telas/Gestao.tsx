/*
 * Central da gestão (#painel/central, tela grande). Dono 23/12 escolheu o Modelo A "Árvore da gestão": "igual a esse site
 * [Plataforma Target], sendo que melhorado, inteligente e moderno". Abas:
 *  - Gestão: abre no Caminho, do projeto até o resultado (src/telas/CentralCaminho.tsx); na Lista, a árvore de objetivos, programas e projetos de um lado, tudo do projeto do outro (src/telas/CentralArvore.tsx);
 *  - Metas: todas as metas e o mês a mês (src/telas/CentralMetas.tsx);
 *  - Acompanho: o que a pessoa mandou "Colocar na central" (src/telas/CentralAcompanho.tsx);
 *  - Reunião: pauta pronta, apresentação e decisões cobradas (src/telas/CentralReuniao.tsx);
 *  - Relatórios: PDF e Excel (aqui).
 * Criar, aprovar e simular um objetivo continua na tela do Plano, em #painel/central/plano.
 * Os projetos são os Monitoramentos do Plano (src/lib/plano.ts); o dado público é o das Metas; as reuniões são as do app.
 * Sem gravação de voz (dono 22/12: "a central e o plano são de tela grande, tem que escrever").
 * Funciona sem internet: a última leitura fica guardada no aparelho e a tela avisa de quando é.
 * Os textos não falam em "IA": quem analisa é o Nosso Time. Contas em src/lib/gestao.ts e src/lib/arvore.ts (travas).
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { onValue, ref, update, push } from 'firebase/database'
import { Icone } from '../icones'
import { rotaItem, useItensFora } from '../lib/foraDoPlano'
import { db, INST, ORG, limpo } from '../lib/firebase'
import { escutarPlanos, tirarDadoDoPlano, type Plano as TPlano } from '../lib/plano'
import { dadosExemplo, exemploAtivo } from '../lib/exemploGestao'
import type { Item, Membro, Reuniao } from '../lib/modelo'
import {
  DIA, chaveAcao, corDaNota, csv, decisoesDeHoje, fraseSituacao, indiceGestao, lerObjetivo, lerPromessa,
  projetosDe, riscosDe, sugerirConvenio, verbaParada,
  type Estado, type LigacaoConvenio, type LigacaoLei, type ProjetoG, type Promessa, type RespostaRisco,
} from '../lib/gestao'
import { fraseTopo, montarArvore, semObjetivo, SEM_OBJETIVO } from '../lib/arvore'
import { fraseCaminho, resultadosDe } from '../lib/caminho'
import { useResumo } from '../lib/leituraDado'
import { mudouDesdeVisto } from '../lib/central'
import { fechado, monitorado } from '../lib/modelo'
import { useMeuPainel } from '../lib/meuPainel'
import { CentralArvore, ehVista, type Vista } from './CentralArvore'
import { CentralAcompanho, projetoNaCentral } from './CentralAcompanho'
import { CentralMetas } from './CentralMetas'
import { JanelaCentral, type Foco } from './CentralCaminho'
import { CentralReuniao } from './CentralReuniao'
import { useIndicadoresCentral } from './Central'
import { fmt, contaMeta, useMetas, type Indicador } from './Metas'
import { useIndicador } from './banco/dados'
import { PlanoTela } from './Plano'
import { entregarArquivo } from '../lib/entregarArquivo'
import { pdfDaFolha, nomeDoPdf } from '../lib/pdfDaFolha'
import { CentralAgenda, fraseAgenda } from './CentralAgenda'
import { Paginas, PorCima, TelaFixa } from './TelaFixa'
import './gestao.css'
import './tela-fixa.css'

export type AbaGestao = 'gestao' | 'metas' | 'acompanho' | 'reuniao' | 'relatorios' | 'plano'
const ABAS: { k: AbaGestao; nome: string }[] = [
  { k: 'gestao', nome: 'Gestão' }, { k: 'metas', nome: 'Metas' }, { k: 'acompanho', nome: 'Acompanho' }, { k: 'reuniao', nome: 'Reuniões' }, { k: 'relatorios', nome: 'Relatórios' },
]
const ehAba = (x: string | undefined): x is AbaGestao => x === 'plano' || ABAS.some((a) => a.k === x)
// endereços da Central de antes (avisos e links guardados): caem na parte nova que ficou no lugar
const ANTIGOS: Record<string, Vista> = { situacao: 'caminho', dinheiro: 'dinheiro', riscos: 'riscos', territorio: 'mapa' }
const NOME_E: Record<Estado, string> = { bom: 'No ritmo', reg: 'Atrasando', pes: 'Atrasado' }
const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const reais = (v: number) => (Math.abs(v) >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi` : Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0)
const base = (org = ORG) => `instituicoes/${INST}/orgaos/${org}`
const quem = (eu: Membro) => (eu.nome || '').trim().split(/\s+/)[0] || 'Você'

/* ------------------------------------------------------------------ endereço: #painel/central/{aba}/{vista ou cartão} */
function lerEndereco(): { aba: AbaGestao; vista: Vista; cartao?: string; /** aba Reuniões: a pauta dos projetos; sem ela, a agenda */ pauta?: boolean } {
  const p = location.hash.slice(1).split('/')
  if (p[0] !== 'painel' || p[1] !== 'central') return { aba: 'gestao', vista: 'caminho' }
  if (p[2] === 'gestao' && p[3] === 'metas') return { aba: 'metas', vista: 'caminho' } // endereço de antes do Mês a mês
  const aba = ehAba(p[2]) ? p[2] : 'gestao'
  return { aba, pauta: aba === 'reuniao' && p[3] === 'pauta', vista: aba !== 'gestao' ? 'caminho' : p[3] === 'arvore' || p[3] === 'quadro' ? 'lista' : p[2] && p[2] in ANTIGOS ? ANTIGOS[p[2]] : ehVista(p[3]) ? p[3] : 'caminho', cartao: aba === 'acompanho' && p[3] ? decodeURIComponent(p[3]) : undefined }
}
const irAba = (a: AbaGestao) => { location.hash = '#painel/central/' + a }

/* ------------------------------------------------------------------ sem internet: guarda a última leitura no aparelho */
const CHAVE = () => `nt-gestao-${INST}-${ORG}`
type Guardado = { em: number; planos: TPlano[]; itens: Item[] }
function useSemInternet(planos: TPlano[] | null, itens: Item[]) {
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  useEffect(() => { const a = () => setOnline(true), b = () => setOnline(false); addEventListener('online', a); addEventListener('offline', b); return () => { removeEventListener('online', a); removeEventListener('offline', b) } }, [])
  const guardado = useMemo<Guardado | null>(() => { try { return JSON.parse(localStorage.getItem(CHAVE()) || 'null') } catch { return null } }, [])
  useEffect(() => {
    if (!online || !planos || !planos.length) return
    const ids = new Set(planos.flatMap((p) => Object.values(p.programas ?? {}).flatMap((pr) => Object.keys(pr.itens ?? {}))))
    const t = setTimeout(() => { try { localStorage.setItem(CHAVE(), JSON.stringify({ em: Date.now(), planos, itens: itens.filter((i) => ids.has(i.id) || (monitorado(i) && !fechado(i))) })) } catch { /* aparelho sem espaço */ } }, 1500)
    return () => clearTimeout(t)
  }, [online, planos, itens])
  const usarGuardado = !online && Boolean(guardado) && (!planos || !planos.length || !itens.length)
  return { online, usarGuardado, guardado }
}

/* ------------------------------------------------------------------ dados gravados da gestão (riscos, promessas, índice) */
function useNo<T>(caminho: string) {
  const [v, setV] = useState<T | null | undefined>(undefined)
  useEffect(() => onValue(ref(db, caminho), (s) => setV((s.val() as T | null) ?? null), () => setV(null)), [caminho])
  return v
}

type Convenio = { numero: string; objeto: string; situacao: string; orgao: string; convenente: string; ministerio: string; valor: number; liberado: number; fim?: string; dias?: number }
type Siconfi = { periodo_rotulo?: string; areas?: Record<string, { nome: string; dotacao?: number; empenhado?: number; liquidado?: number; pago?: number; subfuncoes?: { nome: string; dotacao?: number; empenhado?: number; liquidado?: number }[] }> }
type ProgramaAberto = { nome?: string; programa?: string; orgao?: string; fim?: string; data_fim?: string; valor?: number; objeto?: string }

export function SalaGestao({ eu, itens, reunioes, ir, area, podeMetas, nomeOrg, membros, topo = false }: { eu: Membro; itens: Item[]; reunioes: Reuniao[]; ir: (h: string) => void; area: string | null; podeMetas: boolean; nomeOrg: string; membros?: Membro[]; /** vê todas as secretarias (Governador, Prefeito e o gabinete deles) */ topo?: boolean }) {
  const [end, setEnd] = useState(lerEndereco)
  useEffect(() => { const f = () => setEnd(lerEndereco()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const [planosVivos, setPlanos] = useState<TPlano[] | null>(null)
  useEffect(() => escutarPlanos(setPlanos), [])
  const sem = useSemInternet(planosVivos, itens)
  const planos = sem.usarGuardado ? sem.guardado!.planos : planosVivos
  // projetos que moram na secretaria de quem cuida (o topo escolheu um secretário) entram na conta da Central
  const deFora = useItensFora(topo ? planosVivos : null)
  const itensUsados = useMemo(() => (sem.usarGuardado ? sem.guardado!.itens : deFora.length ? [...itens, ...deFora] : itens), [sem.usarGuardado, sem.guardado, itens, deFora])
  const agora = Date.now()
  // dono 22/12: Central vazia mostra um exemplo com dados fictícios (só em memória, nunca gravado nem somado), até o 1º objetivo
  // dono 23/12 16h49: tudo que é monitorado vem sozinho para cá; o que não tem objetivo entra no grupo "Sem objetivo"
  const soltos = useMemo(() => (planos ? semObjetivo(planos, itensUsados) : null), [planos, itensUsados])
  const exemplo = !sem.usarGuardado && exemploAtivo(planos) && !soltos
  const ex = useMemo(() => (exemplo ? dadosExemplo() : null), [exemplo])
  const planosVivosCom = useMemo(() => [...(planos ?? []), ...(soltos ? [soltos] : [])], [planos, soltos])
  const projs = useMemo(() => (ex ? projetosDe(ex.planos, ex.itens, agora) : projetosDe(planosVivosCom, itensUsados, agora)), [ex, planosVivosCom, itensUsados]) // eslint-disable-line react-hooks/exhaustive-deps
  const ind = useIndicadoresCentral(area)
  const metas = useMetas()
  const respostas = useNo<Record<string, RespostaRisco>>(`${base()}/riscos`) ?? {}
  const promessasNo = useNo<Record<string, Omit<Promessa, 'id'>>>(`${base()}/promessas`)
  const promessas = useMemo(() => Object.entries(promessasNo ?? {}).filter(([, p]) => p && !p.tirada_em).map(([id, p]) => ({ ...p, id })), [promessasNo])
  // resultado: o caminho da meta (Metas) de cada dado público ligado a um objetivo
  const resultados = useMemo(() => (planos ?? []).filter((p) => p.estado === 'valendo').flatMap((p) => {
    const id = (p as TPlano & { indicador?: string }).indicador; const i = ind.find((x) => x.id === id); const m = id ? metas?.[id] : undefined
    return i && m ? [contaMeta(m, i.atual, i.sentido).p] : []
  }), [planos, ind, metas])
  const indice = indiceGestao(projs, resultados)
  // o índice de cada dia fica guardado para comparar com a semana passada (gravado por quem abre a central)
  const historico = useNo<Record<string, number>>(`${base()}/gestao_indice`)
  useEffect(() => {
    if (!indice || sem.usarGuardado || exemplo) return
    const dia = new Date().toISOString().slice(0, 10)
    if (historico && historico[dia] === indice.valor) return
    void update(ref(db, `${base()}/gestao_indice`), { [dia]: indice.valor }).catch(() => undefined)
  }, [indice?.valor, historico, sem.usarGuardado, exemplo]) // eslint-disable-line react-hooks/exhaustive-deps
  const semana = useMemo(() => {
    if (!historico || !indice || exemplo) return null
    const alvo = new Date(Date.now() - 7 * DIA).toISOString().slice(0, 10)
    const dias = Object.keys(historico).filter((d) => d <= alvo).sort()
    return dias.length ? indice.valor - historico[dias[dias.length - 1]] : null
  }, [historico, indice, exemplo])

  const aba = end.aba
  const mudaram = Object.values(useMeuPainel().central ?? {}).filter((c) => mudouDesdeVisto(c) && !projetoNaCentral(c, itensUsados)).length
  const planosTela = ex ? ex.planos : planosVivosCom
  const arv = useMemo(() => montarArvore(planosTela, projs), [planosTela, projs])
  const frase = useMemo(() => fraseTopo(arv, projs), [arv, projs])
  // o Caminho: por onde começa (um objetivo ou um número público que piorou) e a frase do alto dele
  const [foco, setFoco] = useState<Foco>(null)
  const resumo = useResumo()
  const rs = useMemo(() => (exemplo ? [] : resultadosDe(resumo ?? [], area)), [exemplo, resumo, area])
  const noCaminho = end.aba === 'gestao' && end.vista === 'caminho'
  const doNumero = foco?.t === 'num' ? rs.find((r) => r.k === foco.id) : undefined
  const doObjetivo = arv.find((o) => foco?.t === 'obj' && o.p.id === foco.id) ?? arv[0]
  const caminho = !noCaminho ? null : doNumero ? { titulo: `${doNumero.nome}: ${doNumero.mostra}.`, apoio: 'Veja o que está acontecendo e pode pesar neste número. É pista, não é prova.' } : doObjetivo ? fraseCaminho(doObjetivo) : null
  const [pedido, setPedido] = useState<string | null>(null)
  // dono 23/12: criar outro objetivo e escolher mais coisas para acompanhar ficam à vista em todas as abas, a qualquer momento
  const [escolhendo, setEscolhendo] = useState(false)
  const [criando, setCriando] = useState(false)
  const [novaMeta, setNovaMeta] = useState(false)
  const [marcando, setMarcando] = useState(false)
  const partesReuniao = <div className="cc-modo" role="tablist" aria-label="Partes das reuniões">{([['Agenda', false], ['Pauta dos projetos', true]] as const).map(([t, p]) => <button key={t} type="button" role="tab" aria-selected={Boolean(end.pauta) === p} className={Boolean(end.pauta) === p ? 'on' : ''} onClick={() => { location.hash = '#painel/central/reuniao' + (p ? '/pauta' : '') }}>{t}</button>)}</div>
  const podeMeta = topo || podeMetas ? 'todas' as const : eu.tipo === 'secretario' && area ? 'pasta' as const : null
  const abrirNoCaminho = (id: string) => { setFoco({ t: 'obj', id }); irAba('gestao') }
  const metasAtras = ind.filter((i) => metas?.[i.id] && contaMeta(metas[i.id], i.atual, i.sentido).sit === 'atras').length
  const novoObjetivo = () => { irAba('plano'); setTimeout(() => document.querySelector<HTMLInputElement>('.pl-comp input')?.focus(), 80) }
  const extras: ExtrasPlano = { projs, ind, metas, promessas, podeMetas, quem: quem(eu) }
  const lendo = planos === null && !sem.usarGuardado
  return (
    <TelaFixa className="gs ca" data-tela="central-gestao">
      <header className="ca-topo">
        <div>
          <h1>{aba === 'acompanho' ? 'O que eu acompanho' : aba === 'reuniao' ? (end.pauta ? 'Reunião de monitoramento' : fraseAgenda(reunioes)) : aba === 'relatorios' ? 'Relatórios' : aba === 'plano' ? 'Plano do objetivo' : aba === 'metas' ? (metasAtras === 1 ? 'Uma meta está atrasada.' : metasAtras ? `${metasAtras} metas estão atrasadas.` : 'Metas da gestão') : lendo ? 'Lendo a gestão…' : caminho?.titulo ?? frase.titulo}</h1>
          <p>{aba === 'acompanho' ? 'O que mudou aparece primeiro e pisca até você dar ciente.' : aba === 'reuniao' && !end.pauta ? 'Marque, convide, faça a ata e guarde tudo num lugar só.' : aba === 'reuniao' ? 'A pauta já vem pronta e cada decisão é cobrada na reunião seguinte.' : aba === 'relatorios' ? 'Prontos para baixar, ou montados com o que você escolher.' : aba === 'plano' ? 'Escreva o objetivo, aprove os projetos e teste prazos.' : aba === 'metas' ? 'Aonde a gestão quer chegar, medido com os números oficiais.' : lendo ? '' : caminho ? caminho.apoio : <>{frase.apoio}{frase.alvo && <> <button type="button" onClick={() => { setPedido(frase.alvo!.i.id); irAba('gestao') }}>Comece por {frase.alvo.i.titulo}.</button></>}{semana != null && semana !== 0 && ` ${semana > 0 ? 'Melhorou' : 'Piorou'} na última semana.`}</>}</p>
          {!sem.online && <span className="gs-chip gs-chip-off" role="status" title="A última leitura fica guardada no aparelho">{sem.guardado ? `sem internet · dados de ${hora(sem.guardado.em)}` : 'sem internet'}</span>}
        </div>
        <nav className="gs-abas" role="tablist" aria-label="Partes da central">
          {ABAS.map((a) => { const on = aba === a.k || (aba === 'plano' && a.k === 'gestao'); return <button key={a.k} type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => irAba(a.k)}>{a.nome}{a.k === 'acompanho' && mudaram > 0 && <i aria-label={`${mudaram} ${mudaram === 1 ? 'mudou' : 'mudaram'}`}>{mudaram}</i>}</button> })}
        </nav>
        <div className="ca-criar" role="group" aria-label="Criar na central">
          <button type="button" aria-haspopup="dialog" onClick={() => setCriando(true)}><Icone n="mais" t={18} />Novo</button>
        </div>
      </header>
      {exemplo && aba !== 'plano' && aba !== 'acompanho' && aba !== 'metas' && (aba !== 'reuniao' || end.pauta) && <div className="gs-exemplo-aviso" role="note"><b>EXEMPLO COM DADOS FICTÍCIOS</b><span>Toque nos projetos para ver como funciona. Nada disto é real nem fica guardado. Some quando você criar o primeiro objetivo.</span><button type="button" className="gs-prim" onClick={() => irAba('plano')}>Criar o primeiro objetivo</button></div>}
      <div className="ca-corpo">
      {aba === 'acompanho' ? <CentralAcompanho eu={eu} aberto={end.cartao} itens={itensUsados} reunioes={reunioes} ind={ind} ir={ir} podeMetas={podeMetas} quem={quem(eu)} escolhendo={escolhendo} setEscolhendo={setEscolhendo} />
        : aba === 'reuniao' && !end.pauta ? <CentralAgenda eu={eu} reunioes={reunioes} membros={membros ?? []} ir={ir} marcando={marcando} setMarcando={setMarcando} partes={partesReuniao} />
        : lendo ? <p className="gs-mut gs-vazio">Carregando…</p>
        : aba === 'metas' ? <CentralMetas arv={arv} extras={extras} pode={podeMeta} exemplo={exemplo} ir={ir} criando={novaMeta} setCriando={setNovaMeta} abrirObjetivo={abrirNoCaminho} />
        : aba === 'plano' ? <Paginas niveis={2} nome="Páginas do plano"><PlanoTela eu={eu} itens={itensUsados} nomeOrg={nomeOrg} ir={ir} embutido extras={extras} membros={membros} topo={topo} /></Paginas>
        : aba === 'gestao' ? <CentralArvore eu={eu} planos={planosTela} projs={projs} reunioes={reunioes} membros={exemplo ? [] : membros ?? []} ir={ir} extras={extras} respostas={exemplo ? {} : respostas} vista={end.vista} exemplo={exemplo} topo={topo} alvo={frase.alvo?.i.id} pedido={pedido} atendido={() => setPedido(null)} arv={arv} numeros={rs} area={area} foco={foco} setFoco={setFoco} />
        : aba === 'reuniao' ? <CentralReuniao eu={eu} projs={projs} itens={exemplo ? ex!.itens : itensUsados} reunioes={exemplo ? [] : reunioes} membros={exemplo ? [] : membros ?? []} ir={ir} topo={topo} exemplo={exemplo} partes={partesReuniao} />
        : <Paginas niveis={0} nome="Páginas dos relatórios"><div inert={exemplo}><Relatorios projs={projs} planos={planosTela.filter((p) => p.id !== SEM_OBJETIVO)} promessas={exemplo ? [] : promessas} nomeOrg={nomeOrg} /></div></Paginas>}
      </div>
      {criando && <JanelaCentral titulo="O que você quer criar?" fechar={() => setCriando(false)}><div className="cc-novo">
        {([['alvo', 'Objetivo', 'Aonde a gestão quer chegar. O Nosso Time propõe os projetos.', novoObjetivo],
          ['demandas', 'Projeto ou obra', 'Algo com prazo, etapas e responsável, para acompanhar até o fim.', () => ir('#novo/projeto')],
          ['grafico', 'Meta', 'Um número público e o valor que você quer alcançar.', () => { irAba('metas'); setNovaMeta(true) }],
          ['reunioes', 'Reunião', 'Marcar o dia, a hora e quem participa.', () => { irAba('reuniao'); setMarcando(true) }],
          ['olho', 'Acompanhar algo', 'Um dado, um comando ou uma reunião que você quer ver mudar.', () => { if (aba !== 'acompanho' || end.cartao) irAba('acompanho'); setEscolhendo(true) }],
        ] as const).map(([n, t, s, f]) => <button key={t} type="button" onClick={() => { setCriando(false); f() }}><Icone n={n} t={22} /><span><b>{t}</b><small>{s}</small></span></button>)}
      </div></JanelaCentral>}
    </TelaFixa>
  )
}

/* ------------------------------------------------------------------ painel do projeto no Plano (lei, dinheiro de fora, promessa, indicador) */
export type ExtrasPlano = { projs: ProjetoG[]; ind: Indicador[]; metas: ReturnType<typeof useMetas>; promessas: Promessa[]; podeMetas: boolean; quem: string }

/** Ligações do projeto selecionado (cada uma sugerida pelo Nosso Time e confirmada por quem decide). */
export function PainelProjeto({ x, extras, ir, soLigacoes }: { x: ProjetoG; extras: ExtrasPlano; ir: (h: string) => void; /** só as ligações, sem o título (já está na Central) */ soLigacoes?: boolean }) {
  const sc = useIndicador<Siconfi>('siconfi')
  const cv = useIndicador<{ lista?: Convenio[] }>('convenios_federais')
  const [ligando, setLigando] = useState<'lei' | 'conv' | 'prom' | null>(null)
  const caminho = `${base(x.i.org)}/itens/${x.i.id}/plano`
  const opcoesLei = useMemo(() => Object.entries(sc?.areas ?? {}).flatMap(([k, a]) => [
    { k, nome: a.nome, dotacao: a.dotacao, empenhado: a.empenhado },
    ...(a.subfuncoes ?? []).map((s) => ({ k, nome: `${a.nome} · ${s.nome}`, dotacao: s.dotacao, empenhado: s.empenhado })),
  ]), [sc])
  const lerLei = (l: LigacaoLei) => opcoesLei.find((o) => chaveAcao(o.nome) === chaveAcao(l.acao))
  const ligarLei = (o: (typeof opcoesLei)[number] | null) => { void update(ref(db, caminho), { lei: o ? limpo({ acao: o.nome, previsto: o.dotacao, confirmado_por: extras.quem, em: Date.now() }) : null }); setLigando(null) }
  const lista = cv?.lista ?? []
  const sug = !x.conv ? sugerirConvenio(x.i.titulo + ' ' + x.plano.objetivo, lista) : null
  const ligarConv = (c: Convenio | null) => { void update(ref(db, caminho), { convenio: c ? limpo({ numero: c.numero, objeto: c.objeto.slice(0, 200), valor: c.valor, liberado: c.liberado, fim: c.fim, confirmado_por: extras.quem, em: Date.now() }) as LigacaoConvenio : null }); setLigando(null) }
  const convVivo = x.conv ? lista.find((c) => c.numero === x.conv!.numero) : undefined
  const prom = extras.promessas.filter((p) => p.itens?.[x.i.id])
  const lei = x.lei ? lerLei(x.lei) : undefined
  return (
    <div className="gs-pp">
      {!soLigacoes && <>
      <p className="gs-rot">PROJETO SELECIONADO</p>
      <h3>{x.i.titulo}</h3>
      <p className="gs-mut">{x.programa} · {x.i.responsavel_nome ? `responsável: ${x.i.responsavel_nome}` : 'sem responsável'} · {x.l.feito}% feito, previsto {x.l.previsto}%</p>
      </>}

      <div className={'gs-lig ' + (x.lei ? (lei && lei.dotacao && (lei.empenhado ?? 0) / lei.dotacao < 0.1 ? 'pes' : 'bom') : 'neutro')}>
        <p className="gs-rot2">NA LEI DO ORÇAMENTO (LOA)</p>
        {x.lei ? <>
          <b>{x.lei.acao}</b>
          {lei ? <span>Previsto na lei: {lei.dotacao ? reais(lei.dotacao) : '—'} · já reservado (empenhado): {lei.empenhado != null ? reais(lei.empenhado) : '—'}{lei.dotacao && lei.empenhado != null ? ` (${pct(lei.empenhado, lei.dotacao)}%)` : ''}</span> : <span>O valor aparece na próxima leitura das contas (Siconfi).</span>}
          <small>{sc?.periodo_rotulo ? `Contas até ${sc.periodo_rotulo}. ` : ''}Ligado por {x.lei.confirmado_por}.</small>
          <button type="button" className="gs-link" onClick={() => setLigando('lei')}>Trocar</button>
        </> : <>
          <span>Ligue o projeto à área do orçamento para ver o previsto na lei e o gasto.</span>
          <button type="button" className="gs-sec" onClick={() => setLigando('lei')}>Ligar à lei</button>
        </>}
        {ligando === 'lei' && <Escolher titulo="Área e subárea do orçamento" opcoes={opcoesLei.map((o) => ({ id: o.nome, t: o.nome, s: o.dotacao ? `previsto ${reais(o.dotacao)}` : '' }))} vazio="As contas do orçamento aparecem depois da coleta do Siconfi." escolher={(id) => ligarLei(opcoesLei.find((o) => o.nome === id) ?? null)} tirar={x.lei ? () => ligarLei(null) : undefined} fechar={() => setLigando(null)} />}
      </div>

      <div className={'gs-lig ' + (x.conv ? (verbaParada({ valor: convVivo?.valor ?? x.conv.valor ?? 0, liberado: convVivo?.liberado ?? x.conv.liberado ?? 0, dias: convVivo?.dias }) ? 'reg' : 'bom') : 'neutro')}>
        <p className="gs-rot2">DINHEIRO DE FORA</p>
        {x.conv ? <>
          <b>Convênio {x.conv.numero}</b>
          <span>{reais(convVivo?.valor ?? x.conv.valor ?? 0)} aprovados · {reais(convVivo?.liberado ?? x.conv.liberado ?? 0)} liberados</span>
          {(convVivo?.fim ?? x.conv.fim) && <small>Prazo para usar: {convVivo?.fim ?? x.conv.fim}{convVivo?.dias != null ? ` (${convVivo.dias} dias)` : ''}.</small>}
          <button type="button" className="gs-link" onClick={() => setLigando('conv')}>Trocar</button>
        </> : <>
          {sug ? <span>O Nosso Time achou um convênio que parece deste projeto: <b>{sug.numero}</b>, {sug.objeto.slice(0, 90)}{sug.objeto.length > 90 ? '…' : ''}</span> : <span>Nenhum convênio ligado.</span>}
          <div className="gs-acoes">{sug && <button type="button" className="gs-prim" onClick={() => ligarConv(sug)}>Confirmar</button>}<button type="button" className="gs-sec" onClick={() => setLigando('conv')}>Escolher convênio</button></div>
        </>}
        {ligando === 'conv' && <Escolher titulo="Convênios do cliente" opcoes={lista.map((c) => ({ id: c.numero, t: `${c.numero} · ${c.ministerio || c.orgao}`, s: `${reais(c.valor)} · ${c.objeto.slice(0, 80)}` }))} vazio="Os convênios aparecem depois da coleta dos Recursos federais." escolher={(id) => ligarConv(lista.find((c) => c.numero === id) ?? null)} tirar={x.conv ? () => ligarConv(null) : undefined} fechar={() => setLigando(null)} />}
      </div>

      <div className={'gs-lig ' + (prom.length ? 'bom' : 'neutro')}>
        <p className="gs-rot2">PROMESSA DA GESTÃO</p>
        {prom.length ? prom.map((p) => { const l = lerPromessa(p, extras.projs); return <div key={p.id} className="gs-prom-l"><b>“{p.texto}”</b><span>{l.pct != null ? `${l.pct}% entregue em ${l.n} ${l.n === 1 ? 'projeto' : 'projetos'}` : ''} · {p.fonte}</span></div> }) : <span>Nenhuma promessa ligada.</span>}
        <button type="button" className="gs-sec" onClick={() => setLigando('prom')}>{prom.length ? 'Mudar' : 'Ligar a uma promessa'}</button>
        {ligando === 'prom' && <Escolher titulo="Promessas da gestão" opcoes={extras.promessas.map((p) => ({ id: p.id, t: p.texto, s: p.fonte, marcado: Boolean(p.itens?.[x.i.id]) }))} vazio="Ainda não há promessas. Cadastre no plano do objetivo, em Promessas da gestão." escolher={(id) => { const p = extras.promessas.find((y) => y.id === id); if (p) void update(ref(db, `${base()}/promessas/${id}/itens`), { [x.i.id]: p.itens?.[x.i.id] ? null : true }) }} fechar={() => setLigando(null)} multiplo />}
      </div>
      {!soLigacoes && <button type="button" className="gs-prim gs-larga" onClick={() => ir(rotaItem(x.i))}>Abrir o projeto</button>}
    </div>
  )
}

export function Escolher({ titulo, opcoes, vazio, escolher, tirar, fechar, multiplo, criar }: { titulo: string; opcoes: { id: string; t: string; s?: string; marcado?: boolean }[]; vazio: string; escolher: (id: string) => void; tirar?: () => void; fechar: () => void; multiplo?: boolean ; /** "Pôr no Plano" (dono 22/12): o que se escreve na busca vira um objetivo novo na hora */ criar?: { rotulo: string; fazer: (texto: string) => void }}) {
  const [q, setQ] = useState('')
  const t = chaveAcao(q)
  const l = opcoes.filter((o) => !t || chaveAcao(o.t + ' ' + (o.s ?? '')).includes(t)).slice(0, 40)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { caixa.current?.querySelector('input')?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [fechar])
  return (
    <PorCima><div className="gs-fundo" onClick={fechar}>
      <div className="gs-janela" role="dialog" aria-modal="true" aria-label={titulo} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <div className="gs-cab"><h2>{titulo}</h2><button type="button" className="gs-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <input className="gs-campo" placeholder="Procurar" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar" />
        <div className="gs-lista">
          {!opcoes.length && <p className="gs-mut">{vazio}</p>}
          {criar && q.trim().length >= 8 && <button type="button" className="gs-criar" onClick={() => { criar.fazer(q.trim()); fechar() }}><b>{criar.rotulo}: “{q.trim()}”</b></button>}
          {l.map((o) => <button key={o.id} type="button" className={o.marcado ? 'on' : ''} aria-pressed={multiplo ? Boolean(o.marcado) : undefined} onClick={() => { escolher(o.id); if (!multiplo) fechar() }}><b>{o.t}</b>{o.s && <small>{o.s}</small>}</button>)}
        </div>
        <div className="gs-acoes">{tirar && <button type="button" className="gs-sec" onClick={() => { tirar(); fechar() }}>Desligar</button>}<button type="button" className="gs-prim" onClick={fechar}>{multiplo ? 'Pronto' : 'Fechar'}</button></div>
      </div>
    </div></PorCima>
  )
}

/** Indicador público do objetivo (o mesmo de Metas): meta, valor de hoje vindo sozinho da coleta, projetos que mexem nele. */
export function IndicadorObjetivo({ p, extras, ir }: { p: TPlano; extras: ExtrasPlano; ir: (h: string) => void }) {
  const id = (p as TPlano & { indicador?: string }).indicador
  const i = extras.ind.find((x) => x.id === id)
  const m = id ? extras.metas?.[id] : undefined
  const [escolher, setEscolher] = useState(false)
  const ligar = (nid: string | null) => void update(ref(db, `${base()}/planos/${p.id}`), { indicador: nid })
  const conta = i && m ? contaMeta(m, i.atual, i.sentido) : null
  const ps = extras.projs.filter((x) => x.plano.id === p.id)
  return (
    <section className="gs-card gs-ind" aria-label="Resultado na vida das pessoas">
      <div className="gs-cab"><p className="gs-rot">RESULTADO NA VIDA DAS PESSOAS · DADO PÚBLICO</p><button type="button" className="gs-link" onClick={() => setEscolher(true)}>{i ? 'Trocar o dado' : 'Escolher o dado'}</button></div>
      {!i ? <p className="gs-mut">Ligue este objetivo a um dado público (vacinação, IDEB, fila da saúde…). O número de hoje chega sozinho a cada coleta, e a meta é a mesma de Metas.</p> : <div className="gs-ind-l">
        <div><small>hoje</small><b className={conta?.sit === 'atras' ? 'gs-ruim' : 'gs-ouro'}>{i.atual != null ? fmt(i, i.atual) : '—'}</b></div>
        <div><small>meta</small><b>{m ? `${fmt(i, m.meta)} até ${m.ate}` : '—'}</b></div>
        <div className="gs-ind-t"><b>{i.nome}</b><small>{i.fonte} · vem sozinho da coleta{conta ? ` · ${conta.sit === 'ok' ? 'meta alcançada' : conta.sit === 'rumo' ? 'no rumo' : conta.sit === 'atras' ? 'atrasada' : 'sem dado'}` : ''}</small>
          {!m && <span className="gs-mut">{extras.podeMetas ? <button type="button" className="gs-link" onClick={() => { location.hash = '#painel/central/metas' }}>Pôr a meta em Metas</button> : 'Quem põe a meta é o Gabinete.'}</span>}
          {conta && <span className="gs-trilha"><i style={{ width: `${Math.max(3, conta.p * 100)}%` }} className={'t-' + conta.sit} /><s style={{ left: `${conta.tempo * 100}%` }} title="Onde a meta devia estar hoje" /></span>}
          <small>{ps.length} {ps.length === 1 ? 'projeto mexe' : 'projetos mexem'} neste número.</small>
        </div>
      </div>}
      {Object.entries(p.dados ?? {}).length > 0 && <div className="gs-dados" aria-label="Dados públicos ligados">
        {Object.entries(p.dados ?? {}).sort((x, y) => y[1].em - x[1].em).map(([k, d]) => (
          <div key={k} className="gs-dado"><span><b>{d.nome}</b><small>{d.resumo ? `${d.resumo} · ` : ''}ligado em {new Date(d.em).toLocaleDateString('pt-BR')}</small></span>
            <button type="button" className="gs-link" onClick={() => ir('#dados/' + k.split('__')[0])}>Abrir</button>
            <button type="button" className="gs-link" onClick={() => void tirarDadoDoPlano(p.id, k)}>Tirar</button></div>
        ))}
      </div>}
      {escolher && <Escolher titulo="Dado público do objetivo" opcoes={extras.ind.map((x) => ({ id: x.id, t: x.nome, s: `${x.grupo} · ${x.fonte}${x.atual != null ? ' · hoje ' + fmt(x, x.atual) : ''}` }))} vazio="Os números aparecem depois da primeira coleta dos dados públicos." escolher={(nid) => ligar(nid)} tirar={i ? () => ligar(null) : undefined} fechar={() => setEscolher(false)} />}
    </section>
  )
}

/** Lista: uma linha por projeto, ordenável, com exportar. */
export function ListaProjetos({ projs, sel, escolher }: { projs: ProjetoG[]; sel: string | null; escolher: (id: string) => void }) {
  const [ord, setOrd] = useState<'atraso' | 'prazo' | 'feito' | 'nome'>('atraso')
  const l = [...projs].sort((a, b) => ord === 'nome' ? a.i.titulo.localeCompare(b.i.titulo) : ord === 'prazo' ? a.i.prazo - b.i.prazo : ord === 'feito' ? a.l.feito - b.l.feito : (b.l.atraso ?? -1) - (a.l.atraso ?? -1))
  const exportar = () => void entregarArquivo(new Blob([csv([['Projeto', 'Programa', 'Objetivo', 'Responsável', 'Feito %', 'Previsto %', 'Situação', 'Atraso previsto (dias)', 'Prazo', 'Prazo combinado no começo', 'Orçamento previsto'],
    ...l.map((x) => [x.i.titulo, x.programa, x.plano.objetivo, x.i.responsavel_nome ?? '', x.l.feito, x.l.previsto, NOME_E[x.l.e], x.l.atraso ?? '', data(x.i.prazo), data(x.base), x.orc ?? ''])])], { type: 'text/csv;charset=utf-8' }), 'projetos-do-plano.csv', 'text/csv', { baixar: true })
  return (
    <div className="gs-tab-w">
      <div className="gs-acoes"><span className="gs-mut">Ordenar por</span>{(['atraso', 'prazo', 'feito', 'nome'] as const).map((k) => <button key={k} type="button" className={'gs-pill' + (ord === k ? ' on' : '')} onClick={() => setOrd(k)}>{{ atraso: 'atraso', prazo: 'prazo', feito: 'feito', nome: 'nome' }[k]}</button>)}<button type="button" className="gs-sec" onClick={exportar}><Icone n="baixar" t={15} />Excel (CSV)</button></div>
      <table className="gs-tab">
        <thead><tr><th>Projeto</th><th>Programa</th><th>Feito</th><th>Previsto</th><th>Situação</th><th>Prazo</th><th>Combinado no começo</th></tr></thead>
        <tbody>{l.map((x) => <tr key={x.i.id} className={sel === x.i.id ? 'on' : ''} onClick={() => escolher(x.i.id)} tabIndex={0} onKeyDown={(e) => { if (e.key === 'Enter') escolher(x.i.id) }}>
          <td><b>{x.i.titulo}</b></td><td>{x.programa}</td><td>{x.l.feito}%</td><td>{x.l.previsto}%</td><td><span className={'gs-est e-' + x.l.e}>{NOME_E[x.l.e]}{x.l.atraso ? ` · +${x.l.atraso}d` : ''}</span></td><td>{dataCurta(x.i.prazo)}</td><td>{dataCurta(x.base)}{x.i.prazo > x.base + DIA ? ` (+${Math.round((x.i.prazo - x.base) / DIA)}d)` : ''}</td>
        </tr>)}</tbody>
      </table>
    </div>
  )
}

/** Promessas da gestão (dono 21/12 "faça 1, 2, 3, 5"): cada uma ligada aos projetos que a cumprem, com o % entregue. */
export function PromessasGestao({ extras }: { extras: ExtrasPlano }) {
  const [texto, setTexto] = useState('')
  const [fonte, setFonte] = useState('')
  const [aberto, setAberto] = useState(false)
  const salvar = () => { const t = texto.trim(); if (t.length < 6) return; void push(ref(db, `${base()}/promessas`), limpo({ texto: t.slice(0, 240), fonte: fonte.trim().slice(0, 120) || 'plano de governo', por: extras.quem, em: Date.now() })); setTexto(''); setFonte('') }
  const l = extras.promessas.map((p) => ({ p, r: lerPromessa(p, extras.projs) })).sort((a, b) => (a.r.pct ?? -1) - (b.r.pct ?? -1))
  return (
    <section className="gs-card gs-prom" aria-label="Promessas da gestão">
      <div className="gs-cab"><p className="gs-rot">PROMESSAS DA GESTÃO</p><button type="button" className="gs-link" onClick={() => setAberto((v) => !v)}>{aberto ? 'Fechar' : 'Cadastrar promessa'}</button></div>
      {aberto && <form className="gs-prom-f" onSubmit={(e) => { e.preventDefault(); salvar() }}>
        <input className="gs-campo" placeholder="A promessa, como foi dita" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={240} aria-label="Promessa" />
        <input className="gs-campo" placeholder="Onde foi dita (plano de governo, discurso de posse…)" value={fonte} onChange={(e) => setFonte(e.target.value)} maxLength={120} aria-label="Onde foi dita" />
        <button type="submit" className="gs-prim" disabled={texto.trim().length < 6}>Guardar</button>
      </form>}
      {!l.length && !aberto && <p className="gs-mut">Cadastre as promessas do plano de governo registrado na eleição. Cada projeto pode cumprir uma ou mais, e o % entregue vem sozinho dos projetos.</p>}
      <div className="gs-prom-l">
        {l.map(({ p, r }) => <div key={p.id} className="gs-prom-i">
          <b>“{p.texto}”</b><small>{p.fonte} · {r.n ? `${r.n} ${r.n === 1 ? 'projeto' : 'projetos'}` : 'nenhum projeto ligado ainda'}</small>
          <span className="gs-trilha"><i className={r.pct == null ? '' : r.pct >= 70 ? 't-rumo' : r.pct >= 35 ? 't-sem' : 't-atras'} style={{ width: `${Math.max(2, r.pct ?? 0)}%` }} /></span>
          <em>{r.pct != null ? `${r.pct}% entregue` : '—'}</em>
          <button type="button" className="gs-x" aria-label={`Tirar a promessa ${p.texto}`} onClick={() => void update(ref(db, `${base()}/promessas/${p.id}`), { tirada_em: Date.now() })}><Icone n="fechar" t={14} /></button>
        </div>)}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ Dinheiro */
export function Dinheiro({ projs, planos, eu, ir }: { projs: ProjetoG[]; planos: TPlano[]; eu: Membro; ir: (h: string) => void }) {
  const sc = useIndicador<Siconfi>('siconfi')
  const cv = useIndicador<{ lista?: Convenio[]; coletado_em?: number }>('convenios_federais')
  const pa = useIndicador<{ lista?: ProgramaAberto[]; programas?: ProgramaAberto[] }>('programas_abertos')
  const objs = planos.filter((p) => p.estado === 'valendo').map((p) => {
    const ps = projs.filter((x) => x.plano.id === p.id)
    const leis = [...new Map(ps.filter((x) => x.lei).map((x) => [chaveAcao(x.lei!.acao), x.lei!])).values()]
    const areas = leis.map((l) => {
      const [a, s] = l.acao.split(' · ')
      const ar = Object.values(sc?.areas ?? {}).find((y) => chaveAcao(y.nome) === chaveAcao(a))
      const sub = s ? ar?.subfuncoes?.find((y) => chaveAcao(y.nome) === chaveAcao(s)) : undefined
      return sub ?? ar
    }).filter(Boolean) as { dotacao?: number; empenhado?: number; liquidado?: number }[]
    return { p, ps, orc: ps.reduce((s, x) => s + (x.orc ?? 0), 0), feito: lerObjetivo(ps).feito, lei: areas.reduce((s, a) => s + (a.dotacao ?? 0), 0), emp: areas.reduce((s, a) => s + (a.empenhado ?? 0), 0), liq: areas.reduce((s, a) => s + (a.liquidado ?? 0), 0), ligados: ps.filter((x) => x.lei).length }
  })
  const tot = { orc: objs.reduce((s, o) => s + o.orc, 0), lei: objs.reduce((s, o) => s + o.lei, 0), emp: objs.reduce((s, o) => s + o.emp, 0), liq: objs.reduce((s, o) => s + o.liq, 0) }
  const ligados = projs.filter((x) => x.conv)
  const lista = cv?.lista ?? []
  const fora = ligados.map((x) => ({ x, c: lista.find((c) => c.numero === x.conv!.numero) ?? ({ numero: x.conv!.numero, objeto: x.conv!.objeto ?? '', valor: x.conv!.valor ?? 0, liberado: x.conv!.liberado ?? 0, fim: x.conv!.fim } as Convenio) }))
  const somaFora = fora.reduce((s, y) => s + Math.max(0, y.c.valor - y.c.liberado), 0)
  const sugestoes = projs.filter((x) => !x.conv).map((x) => ({ x, c: sugerirConvenio(x.i.titulo + ' ' + x.plano.objetivo, lista) })).filter((y) => y.c).slice(0, 3)
  const parados = lista.filter((c) => verbaParada(c)).sort((a, b) => (a.dias ?? 999) - (b.dias ?? 999)).slice(0, 3)
  const abertos = (pa?.lista ?? pa?.programas ?? []).slice(0, 3)
  const mx = Math.max(1, ...objs.map((o) => Math.max(o.lei, o.orc)))
  return (
    <div className="gs-din">
      <section className="gs-card" aria-label="Orçamento da lei e gasto por objetivo">
        <p className="gs-rot">ORÇAMENTO DA LEI X GASTO, POR OBJETIVO</p>
        <div className="gs-tres">
          <div><small>previsto na lei (áreas ligadas)</small><b>{tot.lei ? reais(tot.lei) : '—'}</b></div>
          <div><small>já reservado (empenhado)</small><b className="gs-acento">{tot.emp ? reais(tot.emp) : '—'}</b></div>
          <div><small>orçamento previsto dos projetos</small><b className="gs-ouro">{tot.orc ? reais(tot.orc) : '—'}</b></div>
        </div>
        <span className="gs-leg"><i className="gs-l-lei" />previsto na lei <i className="gs-l-emp" />já reservado <i className="gs-l-orc" />previsto nos projetos</span>
        {objs.map((o) => (
          <button key={o.p.id} type="button" className="gs-din-l" onClick={() => { sessionStorage.setItem('nt-plano-sel', o.p.id); irAba('plano') }}>
            <span><b>{o.p.objetivo}</b><small>{o.ligados ? `${o.ligados} de ${o.ps.length} projetos ligados à lei` : 'nenhum projeto ligado à lei ainda'} · {o.feito}% feito</small></span>
            <span className="gs-barras">
              {o.lei > 0 && <span className="gs-b-lei" style={{ width: `${(o.lei / mx) * 100}%` }}><i className="gs-b-emp" style={{ width: `${pct(o.emp, o.lei)}%` }} /></span>}
              {o.orc > 0 && <span className="gs-b-orc" style={{ width: `${(o.orc / mx) * 100}%` }} />}
            </span>
            <em className={o.lei && pct(o.emp, o.lei) - o.feito > 20 ? 'gs-ruim' : ''}>{o.lei ? `${pct(o.emp, o.lei)}% da lei já reservado` : o.orc ? reais(o.orc) : '—'}</em>
          </button>
        ))}
        <p className="gs-mut gs-nota">A lei e o gasto vêm das contas públicas do cliente (Siconfi{sc?.periodo_rotulo ? `, até ${sc.periodo_rotulo}` : ''}). Cada projeto é ligado à sua área do orçamento no próprio projeto, em Dinheiro.</p>
      </section>
      <section className="gs-card" aria-label="Dinheiro de fora">
        <p className="gs-rot">DINHEIRO DE FORA QUE PODE PAGAR O PLANO</p>
        <p className="gs-grande gs-bom">{somaFora ? reais(somaFora) : '—'}</p>
        <p className="gs-mut">{ligados.length ? `ainda a liberar nos ${ligados.length} convênios ligados aos projetos` : 'Ligue os convênios aos projetos no próprio projeto, em Dinheiro.'}</p>
        {fora.map(({ x, c }) => { const parado = verbaParada(c); return (
          <button key={x.i.id} type="button" className={'gs-conv' + (parado ? ' reg' : '')} onClick={() => ir(rotaItem(x.i))}>
            <span><b>Convênio {c.numero}{c.ministerio ? ` · ${c.ministerio}` : ''}</b><small>paga: {x.i.titulo}</small>{parado && <small className="gs-ouro">Quase nada liberado{c.fim ? `; prazo para usar: ${c.fim}` : ''}.</small>}</span>
            <span className="gs-dir"><b>{reais(c.valor)}</b><i className={'gs-tag ' + (parado ? 'gs-tag-reg' : 'gs-tag-ok')}>{parado ? 'verba parada' : `liberado ${pct(c.liberado, c.valor)}%`}</i></span>
          </button>) })}
        {sugestoes.length > 0 && <div className="gs-sug"><p className="gs-rot2">O NOSSO TIME ACHOU CONVÊNIOS QUE PARECEM DOS PROJETOS</p>
          {sugestoes.map(({ x, c }) => <div key={x.i.id} className="gs-sug-l"><span><b>{c!.numero}</b> para <b>{x.i.titulo}</b><small>{c!.objeto.slice(0, 110)}</small></span>
            <button type="button" className="gs-prim" onClick={() => void update(ref(db, `${base(x.i.org)}/itens/${x.i.id}/plano`), { convenio: limpo({ numero: c!.numero, objeto: c!.objeto.slice(0, 200), valor: c!.valor, liberado: c!.liberado, fim: c!.fim, confirmado_por: quem(eu), em: Date.now() }) })}>Confirmar</button></div>)}
        </div>}
        {parados.length > 0 && <div className="gs-sug"><p className="gs-rot2">VERBA PARADA NO CLIENTE</p>
          {parados.map((c) => <p key={c.numero} className="gs-mut">{c.numero} · {reais(c.valor - c.liberado)} sem liberar{c.dias != null ? ` · termina em ${c.dias} dias` : ''}</p>)}
        </div>}
        {abertos.length > 0 && <div className="gs-sug gs-novo"><p className="gs-rot2">DINHEIRO NOVO: PROGRAMAS FEDERAIS ABERTOS</p>
          {abertos.map((a, k) => <p key={k}>{a.nome ?? a.programa}{a.orgao ? ` · ${a.orgao}` : ''}{a.fim ?? a.data_fim ? ` · até ${a.fim ?? a.data_fim}` : ''}</p>)}
          <button type="button" className="gs-link" onClick={() => ir('#dados/programas')}>Ver todos</button>
        </div>}
        <button type="button" className="gs-prim gs-larga" onClick={() => ir('#dados/convenios')}>Ver todos os convênios</button>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Riscos */
export function Riscos({ projs, respostas, eu, membros, ir }: { projs: ProjetoG[]; respostas: Record<string, RespostaRisco>; eu: Membro; membros: Membro[]; ir: (h: string) => void }) {
  const rs = riscosDe(projs)
  const [editando, setEditando] = useState<string | null>(null)
  const [txt, setTxt] = useState('')
  const [resp, setResp] = useState('')
  const [ate, setAte] = useState('')
  const abrir = (id: string) => { const r = respostas[id]; setEditando(id); setTxt(r?.resposta ?? ''); setResp(r?.responsavel ?? ''); setAte(r?.ate ? new Date(r.ate).toISOString().slice(0, 10) : '') }
  const guardar = () => { if (!editando || txt.trim().length < 3) return; void update(ref(db, `${base()}/riscos/${editando}`), limpo({ resposta: txt.trim().slice(0, 240), responsavel: resp.trim().slice(0, 80) || undefined, ate: ate ? new Date(ate + 'T12:00:00').getTime() : undefined, por: quem(eu), em: Date.now() })); setEditando(null) }
  if (!rs.length) return <section className="gs-card gs-vazio-c"><Icone n="alvo" t={30} /><b>Nenhum risco aberto</b><span className="gs-mut">Todos os projetos do plano estão no ritmo. Quando um sair do ritmo, ele aparece aqui sozinho, com a chance e o estrago.</span></section>
  return (
    <div className="gs-ris">
      <section className="gs-card" aria-label="Riscos abertos">
        <p className="gs-rot">RISCOS ABERTOS, DO MAIOR PARA O MENOR</p>
        {rs.map((r, k) => { const a = respostas[r.x.i.id]; return (
          <div key={r.x.i.id} id={'gs-r-' + r.x.i.id} className="gs-risco">
            <span className={'gs-num c-' + corDaNota(r.nota)}>{k + 1}</span>
            <div>
              <b>{r.x.i.titulo}</b>
              <small>se acontecer: {r.motivo}</small>
              {a ? <p className="gs-resp">resposta: {a.resposta}{a.responsavel ? ` · ${a.responsavel}` : ''}{a.ate ? ` · até ${dataCurta(a.ate)}` : ''}</p> : <p className="gs-resp gs-ouro">sem resposta definida</p>}
              <div className="gs-acoes"><button type="button" className="gs-link" onClick={() => abrir(r.x.i.id)}>{a ? 'Mudar a resposta' : 'Definir a resposta'}</button><button type="button" className="gs-link" onClick={() => ir(rotaItem(r.x.i))}>Abrir o projeto</button></div>
              {editando === r.x.i.id && <form className="gs-resp-f" onSubmit={(e) => { e.preventDefault(); guardar() }}>
                <input className="gs-campo" placeholder="O que vai ser feito" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={240} aria-label="Resposta ao risco" />
                <input className="gs-campo" placeholder="Responsável" list="gs-membros" value={resp} onChange={(e) => setResp(e.target.value)} maxLength={80} aria-label="Responsável" />
                <datalist id="gs-membros">{membros.slice(0, 200).map((m) => <option key={m.id} value={m.nome} />)}</datalist>
                <input className="gs-campo" type="date" value={ate} onChange={(e) => setAte(e.target.value)} aria-label="Até quando" />
                <button type="submit" className="gs-prim" disabled={txt.trim().length < 3}>Guardar</button><button type="button" className="gs-sec" onClick={() => setEditando(null)}>Cancelar</button>
              </form>}
            </div>
          </div>) })}
      </section>
      <section className="gs-card" aria-label="Matriz de riscos">
        <div className="gs-cab"><p className="gs-rot">CHANCE E ESTRAGO DE CADA RISCO</p><span className="gs-mut">montada pelo Nosso Time a partir do ritmo</span></div>
        <div className="gs-mat" role="grid" aria-label="Chance de acontecer por estrago no plano">
          <span className="gs-mat-y">chance de acontecer ↑</span>
          {[5, 4, 3, 2, 1].map((ch) => [1, 2, 3, 4, 5].map((im) => {
            const aqui = rs.map((r, k) => ({ r, k })).filter(({ r }) => r.chance === ch && r.impacto === im)
            return <div key={ch + '-' + im} role="gridcell" className={'gs-cel c-' + corDaNota(ch * im)}>{aqui.map(({ r, k }) => <button key={r.x.i.id} type="button" className={'gs-ponto c-' + corDaNota(r.nota)} onClick={() => { const el = document.getElementById('gs-r-' + r.x.i.id); el?.scrollIntoView({ behavior: 'smooth', block: 'center' }); el?.querySelector('button')?.focus({ preventScroll: true }) }} aria-label={`Risco ${k + 1}: ${r.x.i.titulo}`}>{k + 1}</button>)}</div>
          }))}
          <span className="gs-mat-x">estrago no plano →</span>
        </div>
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Território: mapa do estado (malha do IBGE) com as obras e as fotos com localização */
type Geo = { features: { properties: { codarea: string }; geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: number[][][] | number[][][][] } }[] }
const malhas: Record<string, Promise<Geo | null>> = {}
const CHAVE_MALHA = (uf: string) => `nt-malha-${uf}`
const malha = (uf: string) => (malhas[uf] ||= (async () => {
  try { const g = localStorage.getItem(CHAVE_MALHA(uf)); if (g) return JSON.parse(g) as Geo } catch { /* sem guardado */ }
  try {
    const r = await fetch(`https://servicodados.ibge.gov.br/api/v3/malhas/estados/${uf}?formato=application/vnd.geo%2Bjson&intrarregiao=municipio&qualidade=minima`)
    if (!r.ok) return null
    const g = (await r.json()) as Geo
    try { localStorage.setItem(CHAVE_MALHA(uf), JSON.stringify(g)) } catch { /* aparelho sem espaço */ }
    return g
  } catch { return null }
})())
type Ponto = { x: ProjetoG; lat: number; lng: number; em: number; foto?: string; quem: string }
export function Territorio({ projs, ir, escolher }: { projs: ProjetoG[]; ir: (h: string) => void; /** na Central, tocar no mapa abre o projeto do lado */ escolher?: (id: string) => void }) {
  const abrir = (id: string) => { setSel(id); escolher?.(id) }
  const [geo, setGeo] = useState<Geo | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  useEffect(() => { let vivo = true; void malha('27').then((g) => { if (vivo) setGeo(g) }); return () => { vivo = false } }, [])
  const agora = Date.now()
  const pontos: Ponto[] = projs.flatMap((x) => {
    const rs = Object.values(x.i.registros ?? {}).filter((r) => r.local && Number.isFinite(r.local.lat)).sort((a, b) => b.em - a.em)
    if (!rs.length) return []
    const r = rs[0]
    const foto = rs.flatMap((g) => (g.anexos ?? []).filter((a) => a.tipo?.startsWith('image/'))).at(0)?.url
    return [{ x, lat: r.local!.lat, lng: r.local!.lng, em: r.em, foto, quem: r.nome }]
  })
  const semFoto = (p: Ponto) => agora - p.em > 15 * DIA
  const des = useMemo(() => {
    if (!geo?.features?.length) return null
    const aneis = (g: Geo['features'][number]['geometry']) => (g.type === 'Polygon' ? (g.coordinates as number[][][]) : (g.coordinates as number[][][][]).flat())
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
    for (const f of geo.features) for (const a of aneis(f.geometry)) for (const [x, y] of a) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
    const k = Math.cos(((y0 + y1) / 2) * Math.PI / 180)
    const L = 900, esc = L / Math.max((x1 - x0) * k, y1 - y0)
    const P = (lng: number, lat: number) => [(lng - x0) * k * esc, (y1 - lat) * esc] as const
    return { w: (x1 - x0) * k * esc, h: (y1 - y0) * esc, P, partes: geo.features.map((f) => ({ cod: String(f.properties.codarea), d: aneis(f.geometry).map((a) => 'M' + a.map(([x, y]) => { const [px, py] = P(x, y); return `${px.toFixed(1)},${py.toFixed(1)}` }).join('L') + 'Z').join('') })) }
  }, [geo])
  const fotos = pontos.filter((p) => p.foto || semFoto(p)).sort((a, b) => Number(semFoto(b)) - Number(semFoto(a)) || b.em - a.em).slice(0, 4)
  const s = pontos.find((p) => p.x.i.id === sel)
  return (
    <div className="gs-ter">
      <section className="gs-card" aria-label="Obras e projetos no estado">
        <div className="gs-cab"><p className="gs-rot">OBRAS E PROJETOS NO MAPA</p><span className="gs-mut">{pontos.length} com localização · onde o técnico mandou a última atualização</span></div>
        {!des ? <p className="gs-mut gs-vazio">O mapa do estado aparece quando o IBGE responder. As fotos continuam na lista.</p> : (
          <svg className="gs-mapa" viewBox={`-6 -6 ${des.w + 12} ${des.h + 12}`} role="img" aria-label={`Mapa com ${pontos.length} obras`}>
            {des.partes.map((p) => <path key={p.cod} d={p.d} className="gs-mun" />)}
            {pontos.map((p) => { const [x, y] = des.P(p.lng, p.lat); const c = semFoto(p) ? 'pes' : p.x.l.e; return (
              <g key={p.x.i.id} className={'gs-pin c-' + c + (sel === p.x.i.id ? ' on' : '')} transform={`translate(${x.toFixed(1)},${y.toFixed(1)})`} tabIndex={0} role="button" aria-label={`${p.x.i.titulo}: ${NOME_E[p.x.l.e]}${semFoto(p) ? ', sem foto há mais de 15 dias' : ''}`}
                onClick={() => abrir(p.x.i.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir(p.x.i.id) } }}>
                {c === 'pes' && <circle r={16} className="gs-pin-halo" />}<circle r={8} /><circle r={3} className="gs-pin-c" />
              </g>) })}
          </svg>
        )}
        {s && <div className="gs-sel"><b>{s.x.i.titulo}</b><span>{s.x.programa} · {s.x.l.feito}% feito · última atualização {dataCurta(s.em)} por {s.quem}</span><button type="button" className="gs-link" onClick={() => ir(rotaItem(s.x.i))}>Abrir o projeto</button></div>}
        <span className="gs-leg"><i className="gs-c-bom" />no ritmo <i className="gs-c-reg" />atrasando <i className="gs-c-pes" />atrasado ou sem foto há 15 dias</span>
      </section>
      <section className="gs-card" aria-label="Últimas fotos com localização">
        <p className="gs-rot">ÚLTIMAS FOTOS DOS TÉCNICOS, COM LOCAL E HORA</p>
        {!fotos.length && <p className="gs-mut">As fotos aparecem aqui quando os técnicos atualizarem as obras pelo celular. Cada atualização leva a localização do aparelho.</p>}
        {fotos.map((p) => <button key={p.x.i.id} type="button" className="gs-foto" onClick={() => (escolher ? abrir(p.x.i.id) : ir(rotaItem(p.x.i)))}>
          {p.foto ? <img src={p.foto} alt={`Foto de ${p.x.i.titulo}`} loading="lazy" /> : <span className="gs-foto-v">sem foto nova</span>}
          <span><b>{p.x.i.titulo}</b><small>{p.quem} · {dataCurta(p.em)} {hora(p.em)}</small><i className={'gs-tag ' + (semFoto(p) ? 'gs-tag-pes' : p.x.l.e === 'bom' ? 'gs-tag-ok' : 'gs-tag-reg')}>{semFoto(p) ? `sem foto há ${Math.floor((agora - p.em) / DIA)} dias` : p.x.l.atraso ? `atrasa ${p.x.l.atraso} dias` : 'em dia'}</i></span>
        </button>)}
      </section>
    </div>
  )
}

/* ------------------------------------------------------------------ Relatórios: PDF e Excel */
type Secao = 'objetivos' | 'riscos' | 'dinheiro' | 'promessas' | 'decisoes'
const NOME_SECAO: Record<Secao, string> = { objetivos: 'Objetivos', riscos: 'Riscos', dinheiro: 'Dinheiro', promessas: 'Promessas', decisoes: 'Decisões' }
function Relatorios({ projs, planos, promessas, nomeOrg }: { projs: ProjetoG[]; planos: TPlano[]; promessas: Promessa[]; nomeOrg: string }) {
  const agora = Date.now()
  const rs = riscosDe(projs, agora)
  const [secoes, setSecoes] = useState<Secao[]>(['objetivos', 'riscos', 'promessas'])
  const [gerando, setGerando] = useState(false)
  const [erro, setErro] = useState('')
  const folha = useRef<HTMLDivElement>(null)
  const objs = planos.filter((p) => p.estado === 'valendo').map((p) => ({ p, o: lerObjetivo(projs.filter((x) => x.plano.id === p.id)) }))
  const linhasCsv = (s: Secao): (string | number)[][] => s === 'objetivos' ? [['Objetivo', 'Feito %', 'Previsto %', 'Situação', 'Prazo'], ...objs.map(({ p, o }) => [p.objetivo, o.feito, o.previsto, NOME_E[o.e], data(p.prazo)])]
    : s === 'riscos' ? [['Risco', 'Chance (1-5)', 'Estrago (1-5)', 'Motivo'], ...rs.map((r) => [r.x.i.titulo, r.chance, r.impacto, r.motivo])]
    : s === 'promessas' ? [['Promessa', 'Onde foi dita', '% entregue'], ...promessas.map((p) => [p.texto, p.fonte, lerPromessa(p, projs).pct ?? ''])]
    : s === 'dinheiro' ? [['Projeto', 'Orçamento previsto', 'Lei ligada', 'Convênio'], ...projs.map((x) => [x.i.titulo, x.orc ?? '', x.lei?.acao ?? '', x.conv?.numero ?? ''])]
    : [['Decisão', 'Por quê', 'Atraso previsto (dias)'], ...decisoesDeHoje(projs, agora).map((d) => [d.titulo, d.porque, d.atraso])]
  const baixarCsv = (lista: Secao[], nome: string) => void entregarArquivo(new Blob([csv(lista.flatMap((s) => [[NOME_SECAO[s].toUpperCase()], ...linhasCsv(s), []]))], { type: 'text/csv;charset=utf-8' }), `${nome}.csv`, 'text/csv', { baixar: true })
  const gerarPdf = async (lista: Secao[], titulo: string) => {
    setSecoes(lista); setGerando(true); setErro('')
    try {
      await new Promise((r) => setTimeout(r, 60))
      if (!folha.current) throw new Error('A folha do relatório não abriu.')
      const blob = await pdfDaFolha(folha.current, titulo)
      await entregarArquivo(blob, nomeDoPdf(titulo), 'application/pdf')
    } catch (x) { setErro((x as Error).message || 'Não deu para gerar o PDF agora.') } finally { setGerando(false) }
  }
  const prontos: { t: string; s: string; sec: Secao[] }[] = [
    { t: 'Relatório da semana do plano', s: `objetivos, riscos e decisões · hoje ${dataCurta(agora)}`, sec: ['objetivos', 'riscos', 'decisoes'] },
    { t: 'Dinheiro dos projetos', s: 'orçamento previsto, lei ligada e convênios', sec: ['dinheiro'] },
    { t: 'Promessas da gestão: o que já foi entregue', s: `${promessas.length} ${promessas.length === 1 ? 'promessa' : 'promessas'}`, sec: ['promessas'] },
  ]
  return (
    <div className="gs-rel">
      <section className="gs-card" aria-label="Relatórios">
        <p className="gs-rot">RELATÓRIOS PRONTOS</p>
        {erro && <p className="erro" role="alert">{erro}</p>}
        {prontos.map((r) => <div key={r.t} className="gs-relat"><span><b>{r.t}</b><small>{r.s}</small></span>
          <span className="gs-acoes"><button type="button" className="gs-mini" onClick={() => void gerarPdf(r.sec, r.t)} disabled={gerando}>PDF</button><button type="button" className="gs-mini" onClick={() => baixarCsv(r.sec, r.t.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-'))}>Excel</button></span></div>)}
      </section>
      <section className="gs-card" aria-label="Montar um relatório">
        <div className="gs-montar">
          <p className="gs-rot2 gs-acento">MONTAR UM RELATÓRIO</p>
          <p>Escolha o que entra e o Nosso Time escreve o texto.</p>
          <div className="gs-acoes">{(Object.keys(NOME_SECAO) as Secao[]).map((s) => <button key={s} type="button" className={'gs-pill' + (secoes.includes(s) ? ' on' : '')} aria-pressed={secoes.includes(s)} onClick={() => setSecoes((l) => (l.includes(s) ? l.filter((y) => y !== s) : [...l, s]))}>{NOME_SECAO[s]}</button>)}</div>
          <div className="gs-acoes"><button type="button" className="gs-prim" onClick={() => void gerarPdf(secoes, 'Relatório da gestão')} disabled={!secoes.length || gerando} aria-busy={gerando}>{gerando ? 'Gerando…' : 'Gerar PDF'}</button><button type="button" className="gs-sec" onClick={() => baixarCsv(secoes, 'relatorio-da-gestao')} disabled={!secoes.length}>Excel (CSV)</button></div>
        </div>
      </section>
      {/* a folha que vira PDF: texto do Nosso Time, sem cores do tema (papel branco) */}
      {createPortal(<div className="gs-folha-fora" aria-hidden="true">
        <div className="gs-folha" ref={folha}>
          <header><small>NOSSO TIME · {nomeOrg.toUpperCase()}</small><h1>Relatório da gestão</h1><p>{data(agora)}</p></header>
          <section><p>{fraseSituacao(projs, decisoesDeHoje(projs, agora))}</p></section>
          {secoes.includes('objetivos') && <section><h2>Objetivos</h2>{objs.map(({ p, o }) => <p key={p.id}><b>{p.objetivo}</b>: {o.feito}% feito, previsto {o.previsto}% para hoje ({NOME_E[o.e]}), prazo {data(p.prazo)}.</p>)}</section>}
          {secoes.includes('decisoes') && <section><h2>Decisões</h2>{decisoesDeHoje(projs, agora).map((d) => <p key={d.x.i.id}><b>{d.titulo}</b>: {d.porque}. Atraso previsto: {d.atraso} dias.</p>)}</section>}
          {secoes.includes('riscos') && <section><h2>Riscos</h2>{rs.length ? rs.map((r, k) => <p key={r.x.i.id}>{k + 1}. <b>{r.x.i.titulo}</b>: {r.motivo}.</p>) : <p>Nenhum risco aberto.</p>}</section>}
          {secoes.includes('dinheiro') && <section><h2>Dinheiro</h2>{projs.filter((x) => x.orc || x.lei || x.conv).map((x) => <p key={x.i.id}><b>{x.i.titulo}</b>: {x.orc ? `orçamento previsto ${reais(x.orc)}` : 'sem orçamento previsto'}{x.lei ? `; lei: ${x.lei.acao}` : ''}{x.conv ? `; convênio ${x.conv.numero}` : ''}.</p>)}</section>}
          {secoes.includes('promessas') && <section><h2>Promessas da gestão</h2>{promessas.length ? promessas.map((p) => { const l = lerPromessa(p, projs); return <p key={p.id}>“{p.texto}” ({p.fonte}): {l.pct != null ? `${l.pct}% entregue` : 'nenhum projeto ligado'}.</p> }) : <p>Nenhuma promessa cadastrada.</p>}</section>}
        </div>
      </div>, document.body)}
    </div>
  )
}
