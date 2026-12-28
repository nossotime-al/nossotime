/*
 * Central, aba Gestão, Modelo A "Árvore da gestão" (dono 23/12, inspirado na Plataforma Target, "sendo que melhorado").
 * O caminho de cada meta fica em src/telas/CentralCaminho.tsx. Aqui, na Lista, de um lado metas, programas e projetos com o que foi feito e onde devia estar hoje; do outro, tudo do projeto tocado:
 * por que está assim, o que acontece se nada mudar, fases, dinheiro, resultado, risco e fotos, com a cobrança já escrita.
 * As mesmas informações também aparecem em cronograma, mapa e por secretaria. Nada aqui é digitado de novo:
 * tudo vem do Plano, dos monitoramentos e dos dados públicos. Contas em src/lib/arvore.ts e src/lib/gestao.ts.
 */
import { abrirNaFoto, filmeDoComando, fotoClicavel } from '../lib/filmeFotos'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { get, ref, update } from 'firebase/database'
import { Icone } from '../icones'
import { db, INST, ORG } from '../lib/firebase'
import { cancelarItem, cobradosPor, cobrar, escutarSecretarias, editarResposta, excluirItem, perguntarCentral, registrar, type RespostaPainel } from '../lib/dados'
import { TextoEditavel } from './EditarIA'
import { rotaItem } from '../lib/foraDoPlano'
import { resumoPergunta } from '../lib/pergunta'
import { apagaProjeto, fechado as encerrado, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { pedirSenha } from './PedirSenha'
import { listaCartoes } from '../lib/etapas'
import { apagarMeta, destinosNoPlano, ligarAoPlano, resumoPlano, simular, type Plano } from '../lib/plano'
import { DIA, chaveAcao, lerObjetivo, projetosDe, riscosDe, type Estado, type ProjetoG, type RespostaRisco } from '../lib/gestao'
import {
  agrupar, cobrancaPronta, contar, diasSemNovidade, ehPergunta, fasesNoTempo, grupoDe, mesAMes, porQue, SEM_OBJETIVO, situacaoGrupo, situacaoProjeto,
  type FiltroArvore, type Grupo, type Objetivo,
} from '../lib/arvore'
import { type Indicador } from './Metas'
import { Dinheiro, Escolher, NumerosDoObjetivo, PainelProjeto, Riscos, Territorio, type ExtrasPlano } from './Gestao'
import { deQuemCobrar, listaNomes, quemCobrar, temQuemCuide } from '../lib/responsaveis'
import { emReais } from '../lib/financeiro'
import { ReunioesDaMeta } from './ApresDaReuniao'
import { IndiceDaMeta } from './IndiceDaMeta'
import { daMeta } from '../lib/apresReuniao'
import { JanelaCentral } from './CentralCaminho'
import { EscolherResponsavel } from './Responsaveis'
import { Paginas, useTelaFixa } from './TelaFixa'
import { CenaDaCentral, itemDoProjeto, piorPrimeiro, useCenaDaAba } from './inicio/CenaMetas'
import './central-arvore.css'
import { Ajuda } from './Ajuda'

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const curta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const longa = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })
const reais = (v: number) => (Math.abs(v) >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} bi` : Math.abs(v) >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`)
const caminhoItem = (i: Item) => `instituicoes/${INST}/orgaos/${i.org || ORG}/itens/${i.id}`

/** Barra do feito com o risco de onde devia estar hoje. */
export function Barra({ feito, devia, e }: { feito: number; devia: number; e: Estado }) {
  return <span className={'ca-barra e-' + e} role="img" aria-label={`${feito}% feito, devia estar em ${devia}%`}><i style={{ width: `${Math.max(2, feito)}%` }} /><u style={{ left: `${devia}%` }} /></span>
}

/* A Central abre em Metas; dentro da meta fica o caminho (dono 23/12 23h44). Aqui ficam os outros jeitos de ver todos os projetos. */
export type Vista = 'lista' | 'cronograma' | 'mapa' | 'meses' | 'secretarias' | 'dinheiro' | 'riscos'
const VISTAS: { k: Vista; nome: string }[] = [{ k: 'lista', nome: 'Lista' }, { k: 'cronograma', nome: 'Cronograma' }, { k: 'meses', nome: 'Mês a mês' }, { k: 'mapa', nome: 'Mapa' }]
export const ehVista = (x: string | undefined): x is Vista => ['lista', 'cronograma', 'mapa', 'meses', 'secretarias', 'dinheiro', 'riscos'].includes(x ?? '')
const irVista = (v: Vista) => { location.hash = '#painel/central/gestao' + (v === 'lista' ? '' : '/' + v) }

export function CentralArvore({ eu, planos, projs, reunioes, membros, ir, extras, respostas, vista, topo, alvo, pedido, atendido, arv, abrirMeta, abrirProjeto }: {
  eu: Membro; planos: Plano[]; projs: ProjetoG[]; reunioes: Reuniao[]; membros: Membro[]; ir: (h: string) => void; extras: ExtrasPlano
  respostas: Record<string, RespostaRisco>; vista: Vista; topo: boolean
  /** projeto que a frase do alto aponta: é ele que abre do lado */
  alvo?: string
  /** a pessoa tocou no projeto na frase do alto */
  pedido?: string | null; atendido?: () => void
  arv: Objetivo[]; /** entra na meta, no caminho dela */ abrirMeta: (id: string) => void; abrirProjeto: (id: string) => void
}) {
  const agora = Date.now()
  const [filtro, setFiltro] = useState<FiltroArvore>('todos')
  const [selP, setSelP] = useState<string | null>(null)
  const [selO, setSelO] = useState<string | null>(null)
  const lado = useRef<HTMLDivElement>(null)
  const n = contar(projs, agora)
  const vistos = filtro === 'todos' ? projs : projs.filter((x) => grupoDe(x, agora) === filtro)
  const obj = selO ? arv.find((o) => o.p.id === selO) : undefined
  const x = obj ? undefined : projs.find((y) => y.i.id === selP) ?? projs.find((y) => y.i.id === alvo) ?? projs[0]
  const mostrar = () => { const el = lado.current; if (el && el.getBoundingClientRect().top > innerHeight - 160) el.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  const escolher = (id: string) => { setSelO(null); setSelP(id); mostrar() }
  const escolherObj = (id: string) => { setSelO(id); mostrar() }
  useEffect(() => { if (pedido) { setFiltro('todos'); setSelO(null); setSelP(pedido); atendido?.() } }, [pedido]) // eslint-disable-line react-hooks/exhaustive-deps
  const dinheiro = projs.reduce((s, y) => s + (y.orc ?? 0), 0), gasto = projs.reduce((s, y) => s + y.gasto, 0)
  const rs = riscosDe(projs, agora), semResposta = rs.filter((r) => !respostas[r.x.i.id]).length
  const filtrar = (f: FiltroArvore) => { setFiltro(filtro === f ? 'todos' : f); if (!['lista', 'cronograma'].includes(vista)) irVista('lista') }
  const objs = arv.filter((o) => o.p.id !== SEM_OBJETIVO).length
  const soltos = arv.find((o) => o.p.id === SEM_OBJETIVO)?.ps.length ?? 0
  const alternar = (v: Vista) => irVista(vista === v ? 'lista' : v)
  const { vista: vistaCena, cena, verTudo, volta } = useCenaDaAba()
  if (cena && vista === 'lista') {
    const meta = (id: string) => projs.find((y) => y.i.id === id)?.plano.id
    return <CenaDaCentral vista={cena} itens={vistos.map((y) => itemDoProjeto(y)).sort(piorPrimeiro)} chave={'gestao|' + filtro} focarEm={selP ?? undefined} agir={(i) => abrirProjeto(i.k)}
      extra={(i) => <>{meta(i.k) && meta(i.k) !== SEM_OBJETIVO && <button type="button" className="ini-bt" onClick={() => abrirMeta(meta(i.k)!)}>{projs.find((y) => y.i.id === i.k)?.i.formato === 'obra' ? 'Ver a obra inteira' : 'Ver a meta dele'}</button>}<button type="button" className="ini-bt" onClick={() => { escolher(i.k); verTudo() }}>Cobrar, prazo e mais</button></>}
      vazio={filtro === 'todos' ? 'Nenhum projeto ainda. Crie uma meta e aprove os projetos dela.' : 'Nenhum projeto aqui agora.'}>
      {([['todos', 'Todos', n.todos], ['atrasado', 'Atrasados', n.atrasado], ['atrasando', 'Atrasando', n.atrasando], ['ritmo', 'No ritmo', n.ritmo]] as const).filter(([k, , q]) => k === 'todos' || q > 0).map(([k, t, q]) => <button key={k} type="button" className={filtro === k ? 'on' : ''} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t} ({q})</button>)}
      <button type="button" onClick={() => irVista('dinheiro')}>Dinheiro{gasto ? `: ${emReais(gasto)}` : ''}</button>
      <button type="button" onClick={() => irVista('riscos')}>{semResposta ? `Riscos sem resposta (${semResposta})` : 'Riscos'}</button>
      {VISTAS.filter((v) => !['lista', 'dinheiro', 'riscos'].includes(v.k)).map((v) => <button key={v.k} type="button" onClick={() => irVista(v.k)}>{v.nome}</button>)}
      <button type="button" onClick={verTudo}>Ver tudo em lista</button>
    </CenaDaCentral>
  }
  return (
    <>
      {volta ?? (vistaCena && vista !== 'lista' ? <button type="button" className="gs-sec gv-volta-cena" onClick={() => irVista('lista')}><Icone n="voltar" t={16} />Voltar ao resumo</button> : null)}
      <div className="ca-resumo" role="group" aria-label="Resumo da gestão">
        <button type="button" className={filtro === 'todos' && vista !== 'dinheiro' && vista !== 'riscos' ? 'on' : ''} onClick={() => { setFiltro('todos'); irVista('lista') }}><b>{n.todos}</b><span>{n.todos === 1 ? 'projeto' : 'projetos'}{objs ? ` em ${objs} ${objs === 1 ? 'meta' : 'metas'}` : ''}{soltos && objs ? `, ${soltos} sem` : soltos ? ' sem meta' : ''}</span><Ajuda chave="g6-arvore-resumo" /></button>
        <button type="button" className={'e-bom' + (filtro === 'ritmo' ? ' on' : '')} aria-pressed={filtro === 'ritmo'} onClick={() => filtrar('ritmo')}><b>{n.ritmo}</b><span>no ritmo</span></button>
        <button type="button" className={'e-reg' + (filtro === 'atrasando' ? ' on' : '')} aria-pressed={filtro === 'atrasando'} onClick={() => filtrar('atrasando')}><b>{n.atrasando}</b><span>atrasando</span></button>
        <button type="button" className={'e-pes' + (filtro === 'atrasado' ? ' on' : '')} aria-pressed={filtro === 'atrasado'} onClick={() => filtrar('atrasado')}><b>{n.atrasado}</b><span>{n.atrasado === 1 ? 'atrasado' : 'atrasados'}</span></button>
        <button type="button" className={vista === 'dinheiro' ? 'on' : ''} aria-pressed={vista === 'dinheiro'} onClick={() => alternar('dinheiro')}><b>{gasto ? emReais(gasto) : dinheiro ? reais(dinheiro) : 'Ver'}</b><span>{gasto ? 'gastos nos projetos' : dinheiro ? 'previstos nos projetos' : 'dinheiro dos projetos'}</span></button>
        <button type="button" className={vista === 'riscos' ? 'on' : ''} aria-pressed={vista === 'riscos'} onClick={() => alternar('riscos')}><b>{semResposta}</b><span>{semResposta === 1 ? 'risco sem resposta' : 'riscos sem resposta'}</span></button>
      </div>
      <div className="ca-duas">
        <section className="gs-card ca-esq" aria-label="Metas, grupos e projetos">
          <div className="ca-esq-cab">
            <h2>{vista === 'dinheiro' ? 'Dinheiro dos projetos' : vista === 'riscos' ? 'Riscos dos projetos' : vista === 'meses' ? 'O que foi feito em cada mês' : vista === 'secretarias' ? (topo ? 'Situação por secretaria' : 'Situação por responsável') : 'Metas, grupos e projetos'}</h2>
            {(vista === 'lista' || vista === 'secretarias') && <div className="cc-modo" role="group" aria-label="Juntar por">
              <button type="button" aria-pressed={vista === 'lista'} className={vista === 'lista' ? 'on' : ''} onClick={() => irVista('lista')}>Por meta</button>
              <button type="button" aria-pressed={vista === 'secretarias'} className={vista === 'secretarias' ? 'on' : ''} onClick={() => irVista('secretarias')}>{topo ? 'Por secretaria' : 'Por responsável'}</button></div>}
          </div>
          <div className="ca-vistas" role="tablist" aria-label="Jeito de ver">
            {VISTAS.map((v) => { const on = vista === v.k || (v.k === 'lista' && vista === 'secretarias'); return <button key={v.k} type="button" role="tab" aria-selected={on} className={on ? 'on' : ''} onClick={() => irVista(v.k)}>{v.nome}</button> })}
          </div>
          {filtro !== 'todos' && <p className="ca-filtro">Mostrando só os projetos {filtro === 'ritmo' ? 'no ritmo' : filtro === 'atrasando' ? 'atrasando' : 'atrasados'}.<button type="button" className="gs-link" onClick={() => setFiltro('todos')}>Ver todos</button></p>}
          <div className="ca-vista"><Paginas key={vista} niveis={2} ver={obj?.p.id ?? x?.i.id} nome="Páginas da lista">
            {vista === 'lista' ? <Arvore arv={arv} vistos={vistos} filtrando={filtro !== 'todos'} selP={x?.i.id} selO={obj?.p.id} escolher={escolher} escolherObj={escolherObj} />
              : vista === 'cronograma' ? <Cronograma arv={arv} vistos={vistos} sel={x?.i.id} escolher={escolher} />
              : vista === 'meses' ? <MesAMes arv={arv} escolherObj={escolherObj} />
              : vista === 'mapa' ? <Territorio projs={projs} ir={ir} escolher={escolher} />
              : vista === 'secretarias' ? <PorSecretaria projs={projs} topo={topo} escolher={escolher} ir={ir} />
              : vista === 'dinheiro' ? <div><Dinheiro projs={projs} planos={planos} ir={ir} abrirObjetivo={abrirMeta} /></div>
              : <div><Riscos projs={projs} respostas={respostas} eu={eu} membros={membros} ir={ir} /></div>}
          </Paginas></div>
        </section>
        <div className="ca-dir" ref={lado}>
          <Paginas key={obj?.p.id ?? x?.i.id} niveis={3} nome="Páginas do projeto">{obj ? <PainelObjetivo key={obj.p.id} o={obj} eu={eu} extras={extras} ir={ir} escolher={escolher} entrar={() => abrirMeta(obj.p.id)} />
            : x ? <PainelDoProjeto key={x.i.id} x={x} planos={planos} irmaos={projs.filter((z) => z.plano.id === x.plano.id)} eu={eu} membros={membros} extras={extras} resposta={respostas[x.i.id]} ir={ir} />
            : <section className="gs-card"><p className="gs-mut">Toque num projeto para ver tudo dele aqui.</p></section>}</Paginas>
          <Pergunte projs={projs} reunioes={reunioes} ind={extras.ind} ir={ir} escolher={escolher} escolherObj={escolherObj} />
        </div>
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ árvore */
function Arvore({ arv, vistos, filtrando, selP, selO, escolher, escolherObj }: { arv: Objetivo[]; vistos: ProjetoG[]; filtrando: boolean; selP?: string; selO?: string; escolher: (id: string) => void; escolherObj: (id: string) => void }) {
  const ids = new Set(vistos.map((x) => x.i.id))
  // abre sozinho só o objetivo que mais precisa de atenção (e o do projeto escolhido); os outros ficam a um toque
  const [abertos, setAbertos] = useState<Record<string, boolean>>({})
  const fixa = useTelaFixa() // na tela fixa a lista vira páginas: tudo aberto, para ver sem tocar
  const comSel = arv.find((o) => o.ps.some((x) => x.i.id === selP))?.p.id
  const aberto = (o: Objetivo, k: number) => abertos[o.p.id] ?? (filtrando || arv.length <= 2 || (fixa && vistos.length <= 40) || k === 0 || o.p.id === comSel)
  const lista = arv.filter((o) => !filtrando || o.ps.some((x) => ids.has(x.i.id)))
  if (!lista.length) return <p className="gs-mut gs-vazio">Nenhum projeto aqui agora.</p>
  return (
    <div className="ca-arv">
      {lista.map((o, k) => { const s = situacaoGrupo(o.ps), l = lerObjetivo(o.ps), ab = aberto(o, k); return (
        <div key={o.p.id}>
          <div className={'ca-no n1' + (selO === o.p.id ? ' on' : '')}>
            <button type="button" className="ca-abre" aria-expanded={ab} aria-label={`${ab ? 'Fechar' : 'Abrir'} ${o.p.objetivo}`} onClick={() => setAbertos((v) => ({ ...v, [o.p.id]: !ab }))}><Icone n="seta" t={16} /></button>
            <button type="button" className="ca-no-b" onClick={() => { escolherObj(o.p.id); setAbertos((v) => ({ ...v, [o.p.id]: true })) }}>
              <span className="ca-t">{o.p.objetivo}</span>{o.ps.length > 0 && <Barra feito={l.feito} devia={l.previsto} e={s.e} />}<em className={'e-' + s.e}>{s.t}</em>
            </button>
          </div>
          {ab && o.programas.map((g) => { const ps = g.ps.filter((x) => ids.has(x.i.id)); if (!ps.length) return null; const sg = situacaoGrupo(g.ps), lg = lerObjetivo(g.ps); return (
            <div key={g.nome}>
              <div className="ca-no n2"><div className="ca-no-b"><span className="ca-t">{g.nome}</span><Barra feito={lg.feito} devia={lg.previsto} e={sg.e} /><em className={'e-' + sg.e}>{sg.t}</em></div></div>
              {ps.map((x) => { const sp = situacaoProjeto(x); return (
                <div key={x.i.id} className={'ca-no n3' + (selP === x.i.id ? ' on' : '')}>
                  <button type="button" className="ca-no-b" aria-pressed={selP === x.i.id} onClick={() => escolher(x.i.id)}><span className="ca-t">{x.i.titulo}</span><Barra feito={x.l.feito} devia={x.l.previsto} e={sp.e} /><em className={'e-' + sp.e}>{sp.t}</em></button>
                </div>) })}
            </div>) })}
        </div>) })}
      <p className="ca-leg">A barra é o que foi feito. O risco é onde devia estar hoje.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ cronograma da gestão inteira */
function Cronograma({ arv, vistos, sel, escolher }: { arv: Objetivo[]; vistos: ProjetoG[]; sel?: string; escolher: (id: string) => void }) {
  if (!vistos.length) return <p className="gs-mut gs-vazio">Nenhum projeto aqui agora.</p>
  const agora = Date.now(), ids = new Set(vistos.map((x) => x.i.id))
  const ini = Math.min(agora, ...vistos.map((x) => x.ini)), fim = Math.max(agora, ...vistos.map((x) => Math.max(x.i.prazo, x.base)))
  const pos = (t: number) => Math.max(0, Math.min(100, ((t - ini) / Math.max(DIA, fim - ini)) * 100))
  const meses: number[] = []
  for (let d = new Date(new Date(ini).getFullYear(), new Date(ini).getMonth() + 1, 1); d.getTime() <= fim; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) meses.push(d.getTime())
  const passo = Math.ceil(meses.length / 7)
  return (
    <div className="ca-cron">
      <div className="ca-cron-l ca-cron-m"><span /><span className="ca-trilho">{meses.filter((_, k) => k % passo === 0).map((m) => pos(m) < 95 && <small key={m} style={{ left: `${pos(m)}%` }}>{MESES[new Date(m).getMonth()]}</small>)}</span></div>
      {arv.filter((o) => o.ps.some((x) => ids.has(x.i.id))).map((o) => (
        <div key={o.p.id}>
          <p className="ca-cron-o">{o.p.objetivo}</p>
          {o.ps.filter((x) => ids.has(x.i.id)).map((x) => { const s = situacaoProjeto(x, agora); return (
            <button key={x.i.id} type="button" className={'ca-cron-l' + (sel === x.i.id ? ' on' : '')} onClick={() => escolher(x.i.id)} aria-label={`${x.i.titulo}: de ${curta(x.ini)} a ${curta(x.i.prazo)}, ${x.l.feito}% feito, ${s.t}`}>
              <span className="ca-cron-n"><b>{x.i.titulo}</b><small className={'e-' + s.e}>{s.t}</small></span>
              <span className="ca-trilho">
                {Math.abs(x.base - x.i.prazo) > DIA && <s style={{ left: `${pos(x.ini)}%`, width: `${pos(x.base) - pos(x.ini)}%` }} title={`Prazo combinado no começo: ${curta(x.base)}`} />}
                <i className={'e-' + s.e} style={{ left: `${pos(x.ini)}%`, width: `${Math.max(1.5, pos(x.i.prazo) - pos(x.ini))}%` }}><u style={{ width: `${x.l.feito}%` }} /></i>
                <span className="ca-hoje" style={{ left: `${pos(agora)}%` }} />
              </span>
            </button>) })}
        </div>))}
      <p className="ca-leg">A linha em pé é hoje. A parte cheia da barra é o que foi feito. A barra fina embaixo é o prazo combinado no começo, quando mudou.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ situação por secretaria */
type DeFora = { org: string; nome: string; projs: ProjetoG[] }
/** Só o topo lê as outras secretarias: primeiro os objetivos, depois só os projetos deles (nunca a secretaria inteira). */
function usePlanosDasSecretarias(liga: boolean): DeFora[] | null {
  const [secs, setSecs] = useState<{ org: string; nome: string }[] | null>(null)
  const [l, setL] = useState<DeFora[] | null>(null)
  useEffect(() => (liga ? escutarSecretarias(setSecs) : undefined), [liga])
  useEffect(() => {
    if (!liga || !secs) return
    let vivo = true
    void Promise.all(secs.filter((s) => s.org !== ORG).map(async (s): Promise<DeFora> => {
      try {
        const b = `instituicoes/${INST}/orgaos/${s.org}`
        const v = ((await get(ref(db, `${b}/planos`))).val() ?? {}) as Record<string, Omit<Plano, 'id'>>
        const ps = Object.entries(v).filter(([, p]) => p?.estado === 'valendo').map(([id, p]) => ({ ...p, id }))
        const ids = ps.flatMap((p) => Object.values(p.programas ?? {}).flatMap((g) => Object.keys(g.itens ?? {})))
        const itens = await Promise.all(ids.map(async (id) => { const i = (await get(ref(db, `${b}/itens/${id}`))).val() as Item | null; return i ? { ...i, id } : null }))
        return { ...s, projs: projetosDe(ps, itens.filter((i): i is Item => Boolean(i))) }
      } catch { return { ...s, projs: [] } }
    })).then((r) => { if (vivo) setL(r) })
    return () => { vivo = false }
  }, [liga, secs])
  return l
}
function PorSecretaria({ projs, topo, escolher, ir }: { projs: ProjetoG[]; topo: boolean; escolher: (id: string) => void; ir: (h: string) => void }) {
  const fora = usePlanosDasSecretarias(topo)
  const [aberto, setAberto] = useState<string | null>(null)
  const orgDe = useMemo(() => new Map((fora ?? []).flatMap((s) => s.projs.map((x) => [x.i.id, s] as const))), [fora])
  if (topo && !fora) return <p className="gs-mut gs-vazio">Lendo as metas de cada secretaria…</p>
  const todos = topo ? [...projs, ...(fora ?? []).flatMap((s) => s.projs)] : projs
  const gs: Grupo[] = agrupar(todos, (x) => (topo ? orgDe.get(x.i.id)?.nome ?? fora?.find((s) => s.org === x.i.org)?.nome ?? 'Gabinete' : x.i.responsavel_nome || 'Sem responsável'))
  const sem = topo ? (fora ?? []).filter((s) => !s.projs.length) : []
  return (
    <div className="ca-arv">
      {!gs.length && <p className="gs-mut gs-vazio">Nenhum projeto valendo ainda.</p>}
      {gs.map((g) => { const ab = aberto === g.k; return (
        <div key={g.k}>
          <div className="ca-no n1">
            <button type="button" className="ca-no-b ca-com-seta" aria-expanded={ab} onClick={() => setAberto(ab ? null : g.k)}><Icone n="seta" t={16} /><span className="ca-t">{g.nome}<small>{g.ps.length} {g.ps.length === 1 ? 'projeto' : 'projetos'}{g.atrasados ? `, ${g.atrasados} fora do ritmo` : ''}</small></span><Barra feito={g.feito} devia={g.previsto} e={g.s.e} /><em className={'e-' + g.s.e}>{g.s.t}</em></button>
          </div>
          {ab && g.ps.map((x) => { const s = situacaoProjeto(x), o = orgDe.get(x.i.id); return (
            <div key={x.i.id} className="ca-no n3"><button type="button" className="ca-no-b" onClick={() => (o ? ir(`#fora/${o.org}/${x.i.id}`) : escolher(x.i.id))}><span className="ca-t">{x.i.titulo}</span><Barra feito={x.l.feito} devia={x.l.previsto} e={s.e} /><em className={'e-' + s.e}>{s.t}</em></button></div>) })}
        </div>) })}
      {sem.length > 0 && <p className="ca-leg">Ainda sem meta valendo: {sem.map((s) => s.nome).join(', ')}.</p>}
      <p className="ca-leg">Quem está mais longe do previsto aparece primeiro.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ metas mês a mês */
export function MesAMes({ arv, escolherObj }: { arv: Objetivo[]; escolherObj: (id: string) => void }) {
  const [ano, setAno] = useState(() => new Date().getFullYear())
  const mesHoje = new Date().getFullYear() === ano ? new Date().getMonth() : -1
  const linhas = arv.filter((o) => o.ps.length)
  return (
    <div className="ca-mes">
      <div className="ca-ano"><button type="button" className="gs-mini" onClick={() => setAno(ano - 1)} aria-label="Ano anterior">‹</button><b>{ano}</b><button type="button" className="gs-mini" onClick={() => setAno(ano + 1)} aria-label="Próximo ano">›</button></div>
      {!linhas.length ? <p className="gs-mut">Nenhuma meta com projetos ainda.</p> : linhas.map((o) => (
        <button key={o.p.id} type="button" className="ca-mes-o" onClick={() => escolherObj(o.p.id)}>
          <b>{o.p.objetivo}</b>
          <span className="ca-mes-g">{mesAMes(o.ps, ano).map((c) => (
            <span key={c.m} className={'ca-mes-c c-' + c.e + (c.m === mesHoje ? ' hoje' : '')} title={c.devia == null ? undefined : `${MESES[c.m]}: devia ${c.devia}%${c.feito != null ? `, feito ${c.feito}%` : ''}`}>
              <small>{MESES[c.m]}</small><strong>{c.feito != null ? `${c.feito}%` : c.e === 'futuro' ? `${c.devia}%` : '–'}</strong><em>{c.feito != null ? `de ${c.devia}%` : c.e === 'futuro' ? 'previsto' : ''}</em>
            </span>))}</span>
        </button>))}
      <p className="ca-leg">Em cada mês: o que estava feito e, embaixo, quanto devia estar. Os meses que vêm mostram só o previsto. O traço é mês fora do prazo ou sem registro para saber.</p>
    </div>
  )
}

/* ------------------------------------------------------------------ do lado: tudo do projeto */
type Caixa = 'dinheiro' | 'resultado' | 'risco' | 'reunioes' | 'indice' | null
export function PainelDoProjeto({ x, planos, irmaos, eu, membros, extras, resposta, ir }: { x: ProjetoG; planos: Plano[]; irmaos: ProjetoG[]; eu: Membro; membros: Membro[]; extras: ExtrasPlano; resposta?: RespostaRisco; ir: (h: string) => void }) {
  const agora = Date.now()
  const s = situacaoProjeto(x, agora), pq = porQue(x, agora), fases = fasesNoTempo(x, agora)
  // projeto que ainda não tem objetivo: um toque põe num deles
  const solto = x.plano.id === SEM_OBJETIVO, destinos = destinosNoPlano(planos.filter((p) => p.id !== SEM_OBJETIVO))
  const [pondo, setPondo] = useState(false)
  const porEm = async (k: string) => { const [pid, pr] = k.split('|'); setErro(''); try { await ligarAoPlano(x.i, pid, pr); setAviso('Entrou na meta.') } catch { setErro('Não deu para ligar agora. Tente de novo.') } }
  const [caixa, setCaixa] = useState<Caixa>(null)
  const [fazendo, setFazendo] = useState<'cobrar' | 'prazo' | 'resp' | null>(null)
  const [aviso, setAviso] = useState('')
  const [erro, setErro] = useState('')
  const fechado = s.t === 'Entregue'
  const outros = deQuemCobrar(x.i, eu.id), temGente = temQuemCuide(x.i)
  const risco = riscosDe(irmaos, agora).find((r) => r.x.i.id === x.i.id)
  const nivel = !risco ? 'Baixo' : risco.nota >= 15 ? 'Alto' : risco.nota >= 8 ? 'Médio' : 'Baixo'
  const fotos = Object.values(x.i.registros ?? {}).filter((r) => r.local || (r.anexos ?? []).some((a) => a.tipo?.startsWith('image/'))).sort((a, b) => b.em - a.em)
  const foto = fotos.flatMap((r) => r.anexos ?? []).find((a) => a.tipo?.startsWith('image/'))
  const dFoto = fotos.length ? Math.floor((agora - fotos[0].em) / DIA) : null
  const apagar = async () => {
    if (!(await pedirSenha(vaiParaLixeira(x.i, eu) ? `Apagar “${x.i.titulo}”. Ele vai para a lixeira e o ADM pode restaurar em até 30 dias.` : `Apagar “${x.i.titulo}” da Central. O projeto é cancelado e quem está nele recebe o aviso.`))) return
    setErro('')
    try { await apagarProjeto(x.i, eu) } catch { setErro('Não deu para apagar agora. Tente de novo.') }
  }
  const comMeta = x.plano.id !== SEM_OBJETIVO, doPlano = comMeta ? daMeta(extras.reunioes ?? [], x.plano.id) : [], serie = x.i.indice
  const alternar = (c: Caixa) => setCaixa(caixa === c ? null : c)
  return (
    <section className={'gs-card ca-proj' + (caixa === 'risco' || fazendo ? ' ca-abriu' : '') + (fazendo ? ' ca-fazendo' : '')} aria-label="Projeto escolhido">
      <div className="ca-proj-cab">
        <div><h2>{x.i.titulo}</h2><p className="gs-mut">{x.l.feito}% feito, devia estar em {x.l.previsto}% · {temGente ? x.i.responsavel_nome || outros.join(', ') : 'sem responsável'}</p></div>
      </div>
      <p className="ca-pq">{pq.causa} {pq.seNada && <b className={'e-' + pq.e}>{pq.seNada}</b>}</p>
      {!fechado && x.i.pergunta && <p className={'ca-resp' + (x.i.pergunta.resposta?.tipo === 'problema' ? ' ruim' : '')}><Icone n="conversa" t={16} /><span>{resumoPergunta(x.i.pergunta)}</span></p>}
      {fases.length > 0 && <Fases x={x} fases={fases} agora={agora} atraso={x.l.atraso ?? 0} />}
      <div className="ca-quatro">
        <button type="button" aria-expanded={caixa === 'dinheiro'} onClick={() => alternar('dinheiro')}><small>Dinheiro</small><b>{x.gasto ? `${emReais(x.gasto)}${x.orc ? ` de ${emReais(x.orc)}` : ' gastos'}` : x.orc ? `${emReais(x.orc)} previstos` : 'Nada lançado ainda'}</b></button>
        <button type="button" aria-expanded={caixa === 'risco'} onClick={() => alternar('risco')}><small>Risco</small><b className={risco ? (nivel === 'Alto' ? 'e-pes' : nivel === 'Médio' ? 'e-reg' : '') : 'e-bom'}>{!risco ? 'Baixo' : `${nivel}, ${resposta ? 'com resposta' : 'sem resposta'}`}</b></button>
        {comMeta && <button type="button" aria-expanded={caixa === 'reunioes'} onClick={() => alternar('reunioes')}><small>Reuniões e apresentações</small><b>{doPlano.length ? `${doPlano.length} ${doPlano.length === 1 ? 'reunião' : 'reuniões'}` : 'Nenhuma marcada'}</b></button>}
        {serie && <button type="button" aria-expanded={caixa === 'indice'} onClick={() => alternar('indice')}><small>Número da meta</small><b>Ver a linha do tempo</b></button>}
        <button type="button" onClick={() => irVista('mapa')}><small>Fotos e local</small><b>{dFoto == null ? 'Nenhuma ainda' : dFoto === 0 ? 'Última hoje' : `Última há ${dFoto} ${dFoto === 1 ? 'dia' : 'dias'}`}</b></button>
      </div>
      {foto && !caixa && <img className="ca-foto" src={foto.url} alt={`Última foto de ${x.i.titulo}`} loading="lazy" {...fotoClicavel('Ver as fotos do projeto', () => abrirNaFoto('Fotos do projeto', [filmeDoComando(x.i)], foto.url))} />}
      {caixa === 'risco' && <div className="ca-caixa"><p>{risco ? `Se acontecer: ${risco.motivo}.` : 'O projeto segue no ritmo, sem risco aberto.'}</p>{resposta && <p><b>Resposta:</b> {resposta.resposta}{resposta.responsavel ? `, ${resposta.responsavel}` : ''}{resposta.ate ? `, até ${curta(resposta.ate)}` : ''}</p>}{risco && <button type="button" className="gs-sec" onClick={() => irVista('riscos')}>{resposta ? 'Mudar a resposta' : 'Definir a resposta'}</button>}</div>}
      {caixa && caixa !== 'risco' && <JanelaCentral larga titulo={x.i.titulo} fechar={() => setCaixa(null)}>
        {caixa === 'dinheiro' ? <PainelProjeto x={x} extras={extras} eu={eu} /> : caixa === 'reunioes' ? <ReunioesDaMeta reunioes={extras.reunioes ?? []} pid={x.plano.id} eu={eu} ir={ir} /> : <IndiceDaMeta item={x.i} eu={eu} />}
      </JanelaCentral>}
      {fazendo === 'cobrar' && <Cobranca x={x} eu={eu} fechar={(t) => { setFazendo(null); if (t) setAviso(t) }} />}
      {fazendo === 'resp' && <EscolherResponsavel item={x.i} eu={eu} membros={membros} fechar={(t) => { setFazendo(null); if (t) setAviso(t) }} />}
      {fazendo === 'prazo' && <OutroPrazo x={x} irmaos={irmaos} eu={eu} fechar={(t) => { setFazendo(null); if (t) setAviso(t) }} />}
      {aviso && <p className="ca-aviso" role="status">{aviso}</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {!fazendo && <div className="ca-acoes">
        {!fechado && (temGente && outros.length
          ? <button type="button" className="gs-prim" onClick={() => { setAviso(''); setFazendo('cobrar') }}><Icone n="enviar" t={16} />Cobrar {quemCobrar(outros)}</button>
          : <button type="button" className="gs-prim" onClick={() => { setAviso(''); setFazendo('resp') }}><Icone n="pessoa" t={16} />Escolher os responsáveis</button>)}
        {!fechado && temGente && <button type="button" className="gs-sec" onClick={() => { setAviso(''); setFazendo('resp') }}>Mudar os responsáveis</button>}
        {!fechado && <button type="button" className="gs-sec" onClick={() => { setAviso(''); setFazendo('prazo') }}>Testar outro prazo</button>}
        {solto && !fechado && destinos.length > 0 && <button type="button" className="gs-sec" onClick={() => setPondo(true)}>Pôr numa meta</button>}
        <button type="button" className="gs-link" onClick={() => ir(rotaItem(x.i))}>Abrir o projeto</button>
        {podeApagar(x.i, eu) && <button type="button" className="gs-link ca-apagar" onClick={() => void apagar()}><Icone n="lixo" t={15} />Apagar projeto</button>}
      </div>}
      {pondo && <Escolher titulo="Que meta este projeto ajuda?" vazio="Ainda não há metas valendo." opcoes={destinos.map((d) => ({ id: `${d.pid}|${d.programa}`, t: d.rotulo }))} escolher={(k) => void porEm(k)} fechar={() => setPondo(false)} />}
    </section>
  )
}

export function Fases({ x, fases, agora, atraso }: { x: ProjetoG; fases: ReturnType<typeof fasesNoTempo>; agora: number; atraso: number }) {
  const fim = x.i.prazo + (atraso > 0 && atraso < 400 ? atraso * DIA : 0)
  const ate = Math.max(fim, agora) + (Math.max(fim, agora) - x.ini) * 0.12
  const pos = (t: number) => Math.max(0, Math.min(100, ((t - x.ini) / Math.max(DIA, ate - x.ini)) * 100))
  const entregue = x.l.feito >= 100
  return (
    <div className="ca-fases" role="img" aria-label={`Fases: ${fases.map((f) => `${f.titulo} ${{ pronta: 'pronta', andando: 'andando', atrasada: 'atrasada', depois: 'depois' }[f.e]}`).join(', ')}`}>
      {fases.map((f, k) => <div key={k} className="ca-fase"><span>{f.titulo}</span><div><i className={'f-' + f.e} style={{ left: `${pos(f.de)}%`, width: `${Math.max(2, pos(f.ate) - pos(f.de))}%` }} /></div></div>)}
      {!entregue && <div className="ca-fase"><span>Entrega</span><div><i className={'ca-fim ' + (atraso > 0 ? 'f-atrasada' : 'f-pronta')} style={{ left: `${pos(fim)}%` }} /><b className={(atraso > 0 ? 'e-pes' : 'e-bom') + (pos(fim) > 60 ? ' esq' : '')} style={pos(fim) > 60 ? { right: `${100 - pos(fim) + 3}%` } : { left: `calc(${pos(fim)}% + 16px)` }}>{curta(fim)}</b></div></div>}
      <div className="ca-fase ca-fase-h"><span /><div><u style={{ left: `${pos(agora)}%` }} /><small style={{ left: `${Math.max(8, Math.min(92, pos(agora)))}%` }}>hoje</small></div></div>
    </div>
  )
}

/** A mensagem vem escrita; só sai quando a pessoa confirma. Dono 28/12: vai para todos os que cuidam, e dá para tirar alguém com um toque. */
export function Cobranca({ x, eu, fechar }: { x: ProjetoG; eu: Membro; fechar: (aviso?: string) => void }) {
  const [texto, setTexto] = useState(() => cobrancaPronta(x)), [gente] = useState(() => cobradosPor(x.i, eu.id)), [fora, setFora] = useState<string[]>([])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const vao = gente.filter(([id]) => !fora.includes(id)), nomes = listaNomes(vao.map(([, n]) => n))
  const enviar = async () => { setOcupado(true); setErro(''); try { await cobrar(x.i, eu, texto, undefined, vao.map(([id]) => id)); fechar(`Cobrança enviada para ${nomes}.`) } catch (e) { setErro((e as Error).message || 'Não deu para enviar agora.'); setOcupado(false) } }
  return (
    <div className="ca-fazer">
      <b>{gente.length > 1 ? 'Quem recebe a cobrança' : `Cobrança para ${nomes}`}</b>
      {gente.length > 1 && <div className="gp-quem ca-quem" role="group" aria-label="Quem recebe a cobrança">{gente.map(([id, n]) => { const on = !fora.includes(id); return <button key={id} type="button" aria-pressed={on} className={on ? 'on' : ''} disabled={ocupado} onClick={() => setFora(on ? [...fora, id] : fora.filter((y) => y !== id))}><Icone n={on ? 'ok' : 'mais'} t={15} />{n}</button> })}</div>}
      <textarea rows={4} aria-label="Texto da cobrança" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={500} disabled={ocupado} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void enviar()} disabled={!texto.trim() || !vao.length || ocupado} aria-busy={ocupado}>{ocupado ? 'Enviando…' : 'Enviar cobrança'}<Ajuda chave="cobrar" /></button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}
/** Muda a data só na tela e mostra o efeito no projeto e no objetivo; grava quando a pessoa confirma. */
export function OutroPrazo({ x, irmaos, eu, fechar }: { x: ProjetoG; irmaos: ProjetoG[]; eu: Membro; fechar: (aviso?: string) => void }) {
  const iso = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)
  const [dia, setDia] = useState(iso(x.i.prazo))
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const novo = dia ? new Date(dia + 'T18:00:00').getTime() : x.i.prazo
  const mudou = dia !== '' && dia !== iso(x.i.prazo), valido = novo > Date.now()
  const sim = simular(irmaos.map((y) => ({ id: y.i.id, titulo: y.i.titulo, inicio: y.ini, prazo: y.i.prazo, feito: y.l.feito })), x.plano.prazo, mudou ? { [x.i.id]: novo } : {})
  const eu2 = sim.projetos.find((y) => y.id === x.i.id)
  const mais = (d: number) => setDia(iso(Math.max(x.i.prazo, Date.now()) + d * DIA))
  const gravar = async () => { setOcupado(true); setErro(''); try { await registrar(x.i, eu, { tipo: 'comentario', texto: `Prazo mudado na Central: de ${longa(x.i.prazo)} para ${longa(novo)}.`, de: x.i.prazo, para: novo }, { prazo: novo }); fechar(`Prazo novo: ${longa(novo)}.`) } catch (e) { setErro((e as Error).message || 'Não deu para gravar agora.'); setOcupado(false) } }
  return (
    <div className="ca-fazer">
      <b>E se o prazo fosse outro?</b>
      <div className="ca-acoes"><input className="gs-campo" type="date" aria-label="Prazo para testar" value={dia} onChange={(e) => setDia(e.target.value)} disabled={ocupado} />{[15, 30, 60].map((d) => <button key={d} type="button" className="gs-mini" onClick={() => mais(d)} disabled={ocupado}>+{d} dias</button>)}</div>
      <p role="status">{!valido && mudou ? 'Escolha uma data que ainda não passou.' : <>{eu2?.atraso ? `No ritmo de hoje, ainda atrasaria ${eu2.atraso} ${eu2.atraso === 1 ? 'dia' : 'dias'}.` : eu2?.fim ? 'No ritmo de hoje, terminaria dentro deste prazo.' : 'Ainda não há avanço para prever o fim.'} {x.plano.id === SEM_OBJETIVO ? '' : sim.folga >= 0 ? `A meta continua dentro do prazo, com ${sim.folga} ${sim.folga === 1 ? 'dia' : 'dias'} de folga.` : `A meta passaria ${-sim.folga} ${sim.folga === -1 ? 'dia' : 'dias'} do prazo.`}</>}</p>
      <p className="gs-mut">É só um teste: nada muda até você confirmar.</p>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void gravar()} disabled={!mudou || !valido || ocupado} aria-busy={ocupado}>{ocupado ? 'Gravando…' : 'Confirmar o prazo novo'}<Ajuda chave="g6-arvore-prazo" /></button><button type="button" className="gs-sec" onClick={() => fechar()} disabled={ocupado}>Cancelar</button></div>
    </div>
  )
}

/* ------------------------------------------------------------------ apagar (dono 23/12 19h35: "se eu não quiser mais ter isso, não tem como apagar mais") */
/** Só quem criou apaga. O daqui vai para a lixeira; o que mora em outra secretaria é cancelado e o histórico fica lá. */
const vaiParaLixeira = (i: Item, eu: Membro) => i.criador === eu.id && (!i.org || i.org === ORG)
/** Dono 25/12: "só ele exclui". Projeto de outra pessoa não se apaga nem se cancela daqui. */
const podeApagar = (i: Item, eu: Membro) => apagaProjeto(i, eu.id) && (vaiParaLixeira(i, eu) || !encerrado(i))
const apagarProjeto = (i: Item, eu: Membro) => (vaiParaLixeira(i, eu) ? excluirItem(i) : cancelarItem(i, eu, 'Apagado da Central da gestão.'))
function ApagarObjetivo({ o, eu, fechar }: { o: Objetivo; eu: Membro; fechar: () => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const l = o.ps.filter((x) => podeApagar(x.i, eu)), n = l.length
  const nome = n === 1 ? 'o projeto dela' : `os ${n} projetos dela`
  // os projetos primeiro: se algum falhar, o objetivo continua ali para tentar de novo
  const apagar = async (tudo: boolean) => {
    setErro('')
    if (!(await pedirSenha(`Apagar a meta “${o.p.objetivo}”${tudo ? `, ${nome}` : ''} e as reuniões marcadas para ela.`))) return
    setOcupado(true)
    try { if (tudo) for (const x of l) await apagarProjeto(x.i, eu); await apagarMeta(o.p) } catch { setErro('Não deu para apagar tudo agora. Tente de novo.'); setOcupado(false) }
  }
  return (
    <div className="ca-fazer" role="group" aria-label="Apagar meta">
      <b>Apagar “{o.p.objetivo}”?</b>
      {o.ps.length > 0 && <p className="gs-mut">Se apagar só a meta, os projetos continuam na Central, em “Sem meta”.</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="ca-acoes">
        <button type="button" className="gs-sec" onClick={() => void apagar(false)} disabled={ocupado}>{o.ps.length ? 'Só a meta' : 'Apagar'}</button>
        {n > 0 && <button type="button" className="gs-sec" onClick={() => void apagar(true)} disabled={ocupado}>A meta e {nome}</button>}
        <button type="button" className="gs-link" onClick={fechar} disabled={ocupado}>Cancelar</button>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ do lado: o objetivo */
/** A situação do objetivo em três frases, para copiar e levar à reunião (dono 21/12). */
function ResumoReuniao({ o, fechar }: { o: Objetivo; fechar: () => void }) {
  const [copiado, setCopiado] = useState(false)
  const prox = o.ps.flatMap((x) => { const e = listaCartoes(x.i.etapas).flatMap((c) => c.etapas).find((y) => !y.feito); return e ? [{ x, texto: e.texto }] : [] }).sort((a, b) => (b.x.l.atraso ?? 0) - (a.x.l.atraso ?? 0))[0]
  const frases = resumoPlano(o.p.objetivo, o.p.prazo, o.ps.map((x) => ({ titulo: x.i.titulo, ...x.l })), prox && { texto: prox.texto, projeto: prox.x.i.titulo })
  return (
    <div className="ca-fazer" role="region" aria-label="Resumo para a reunião">
      {frases.map((f) => <p key={f}>{f}</p>)}
      <div className="ca-acoes"><button type="button" className="gs-prim" onClick={() => void navigator.clipboard?.writeText(frases.join(' ')).then(() => setCopiado(true), () => undefined)}>{copiado ? 'Copiado' : 'Copiar o resumo'}<Ajuda chave="g6-arvore-copiar" /></button><button type="button" className="gs-sec" onClick={fechar}>Fechar</button></div>
    </div>
  )
}
export function PainelObjetivo({ o, eu, extras, ir, escolher, entrar, concluir }: { o: Objetivo; eu: Membro; extras: ExtrasPlano; ir: (h: string) => void; escolher: (id: string) => void; /** vai para o caminho da meta */ entrar?: () => void; /** só o chefe conclui */ concluir?: () => void }) {
  const agora = Date.now(), l = lerObjetivo(o.ps), s = situacaoGrupo(o.ps)
  const falta = Math.ceil((o.p.prazo - agora) / DIA)
  const sem = o.p.id === SEM_OBJETIVO
  const [apagando, setApagando] = useState(false)
  const [resumo, setResumo] = useState(false)
  const minha = !o.p.por || o.p.por === eu.id
  const fora = o.ps.filter((x) => situacaoProjeto(x, agora).e !== 'bom').sort((a, b) => (b.l.atraso ?? 0) - (a.l.atraso ?? 0))
  return (
    <section className="gs-card ca-proj" aria-label="Meta escolhida">
      <h2>{o.p.objetivo}</h2>
      <p className="gs-mut">{l.feito}% feito, devia estar em {l.previsto}%{!sem && <> · prazo {longa(o.p.prazo)}{falta > 0 ? `, faltam ${falta} ${falta === 1 ? 'dia' : 'dias'}` : ', já passou'}</>}</p>
      <p className="ca-pq"><b className={'e-' + s.e}>{s.t}.</b> {fora.length ? `${fora.length === 1 ? 'Um projeto segura' : `${fora.length} projetos seguram`} ${sem ? 'este grupo' : 'esta meta'}.` : o.ps.length ? 'Todos os projetos seguem no ritmo.' : 'Ainda não há projetos nesta meta.'}</p>

      {fora.slice(0, 4).map((x) => { const sp = situacaoProjeto(x, agora); return <button key={x.i.id} type="button" className="ca-linha" onClick={() => escolher(x.i.id)}><span><b>{x.i.titulo}</b><small>{diasSemNovidade(x, agora) > 7 ? `sem novidade há ${diasSemNovidade(x, agora)} dias` : x.i.responsavel_nome || 'sem responsável'}</small></span><em className={'e-' + sp.e}>{sp.t}</em></button> })}
      {entrar && <div className="ca-acoes"><button type="button" className="gs-prim" onClick={entrar}>Entrar na meta</button></div>}
      {!sem && <><NumerosDoObjetivo p={o.p} extras={extras} ir={ir} />
        <div className="ca-acoes">{o.ps.length > 0 && !resumo && <button type="button" className="gs-sec" onClick={() => setResumo(true)}><Icone n="documento" t={16} />Resumo para a reunião</button>}{concluir && !apagando && <button type="button" className="gs-sec" onClick={concluir}><Icone n="ok" t={16} />Concluir a meta<Ajuda chave="g8-concluir-meta" /></button>}{!apagando && minha && <button type="button" className="gs-link ca-apagar" onClick={() => setApagando(true)}><Icone n="lixo" t={15} />Apagar meta</button>}</div>
        <ReunioesDaMeta reunioes={extras.reunioes ?? []} pid={o.p.id} eu={eu} ir={ir} />
        {resumo && <ResumoReuniao o={o} fechar={() => setResumo(false)} />}
        {apagando && <ApagarObjetivo o={o} eu={eu} fechar={() => setApagando(false)} />}</>}
    </section>
  )
}

/* ------------------------------------------------------------------ pesquise ou pergunte */
function Pergunte({ projs, reunioes, ind, ir, escolher, escolherObj }: { projs: ProjetoG[]; reunioes: Reuniao[]; ind: Indicador[]; ir: (h: string) => void; escolher: (id: string) => void; escolherObj: (id: string) => void }) {
  const [q, setQ] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [r, setR] = useState<({ p: string } & RespostaPainel) | null>(null)
  const [erro, setErro] = useState('')
  const t = chaveAcao(q), pergunta = ehPergunta(q)
  const bate = (s?: string) => t.length >= 2 && chaveAcao(s ?? '').includes(t)
  const objs = [...new Map(projs.map((x) => [x.plano.id, x.plano])).values()]
  const res = t.length < 2 ? [] : [
    ...objs.filter((p) => bate(p.objetivo)).map((p) => ({ k: 'o' + p.id, t: p.objetivo, s: 'Meta', f: () => escolherObj(p.id) })),
    ...projs.filter((x) => bate(x.i.titulo) || bate(x.programa) || bate(x.i.responsavel_nome)).map((x) => ({ k: 'p' + x.i.id, t: x.i.titulo, s: `Projeto, ${situacaoProjeto(x).t.toLowerCase()}`, f: () => escolher(x.i.id) })),
    ...reunioes.filter((y) => bate(y.assunto) || bate(y.ata?.texto)).map((y) => ({ k: 'r' + y.id, t: y.assunto, s: `Reunião de ${curta(y.quando)}`, f: () => ir('#reuniao/' + y.id) })),
    ...ind.filter((i) => bate(i.nome)).map((i) => ({ k: 'd' + i.id, t: i.nome, s: `Dado público, ${i.fonte}`, f: () => ir('#dados/' + i.painel) })),
  ].slice(0, 6)
  const perguntar = async () => {
    const p = q.trim(); if (p.length < 8 || ocupado) return
    setOcupado(true); setErro(''); setR(null)
    try { setR({ p, ...(await perguntarCentral(p)) }); setQ('') } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  const enviar = () => { if (!pergunta && res[0]) { res[0].f(); setQ('') } else void perguntar() }
  return (
    <section className="ca-perg" aria-label="Pesquise ou pergunte">
      <form onSubmit={(e) => { e.preventDefault(); enviar() }}>
        <input aria-label="Pesquisar em tudo da gestão ou fazer uma pergunta" placeholder="Pesquise ou pergunte: o que está travando?" value={q} onChange={(e) => { setQ(e.target.value); setErro('') }} maxLength={300} disabled={ocupado} />
        <button type="submit" className="gs-prim" aria-label="Enviar" disabled={q.trim().length < 2 || ocupado} aria-busy={ocupado}><Icone n="enviar" t={17} /></button>
      </form>
      {t.length >= 2 && !ocupado && <div className="ca-perg-l">
        {res.map((y) => <button key={y.k} type="button" onClick={() => { y.f(); setQ('') }}><b>{y.t}</b><small>{y.s}</small></button>)}
        {q.trim().length >= 8 ? <button type="button" className="ca-perg-nt" onClick={() => void perguntar()}><b>Perguntar ao Nosso Time</b><small>responde com os dados da sua gestão</small></button> : !res.length && <p className="gs-mut">Nada com esse nome.</p>}
      </div>}
      {ocupado && <p className="gs-mut" role="status">O Nosso Time está lendo os seus dados…</p>}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {r && <div className="ca-resp" role="status"><small>{r.p}</small>
        <TextoEditavel texto={r.texto} editado={r.editado} temOriginal={Boolean(r.editado)} salvar={async (t) => { const n = await editarResposta('salvar', { pedido: 'perguntar', pergunta: r.p }, t); setR({ p: r.p, texto: n.texto ?? t, editado: n.editado }) }}
          original={async () => { const n = await editarResposta('original', { pedido: 'perguntar', pergunta: r.p }); setR({ p: r.p, texto: n.texto ?? r.texto }) }} apagar={async () => { await editarResposta('apagar', { pedido: 'perguntar', pergunta: r.p }); setR(null) }}><div><Texto>{r.texto}</Texto></div></TextoEditavel><button type="button" className="gs-link" onClick={() => setR(null)}>Fechar</button></div>}
    </section>
  )
}
const Texto = ({ children }: { children: string }): ReactNode => children.split('\n').filter((l) => l.trim()).map((l, k) => <p key={k}>{l.replace(/\*\*/g, '')}</p>)
