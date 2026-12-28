/*
 * Central, dentro de uma meta (dono 23/12 23h44, "Central viva", sobre o formato do target-modelo-B que ele escolheu).
 * Da esquerda para a direita: projetos, grupos, a meta e o número grande. A fita mais grossa mostra por onde o atraso passa. O começo é sempre o objetivo (dono 23/12: "por resultado não tem nada a ver com o objetivo, tem que ser tirado").
 * Número do mesmo assunto que piorou entra como pista: quem diz se tem ligação é a pessoa. Contas em src/lib/caminho.ts.
 */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { diasSemNovidade, SEM_OBJETIVO, situacaoGrupo, situacaoProjeto, type Objetivo } from '../lib/arvore'
import { chaveLigada, resultadosDoObjetivo, type Resultado, type Unidade, acharUnidade } from '../lib/caminho'
import { decisoesDeHoje, lerObjetivo, type Estado, type ProjetoG } from '../lib/gestao'
import { useLeituras } from '../lib/leituraDado'
import { chaveDoNumero, porDadoNoPlano, semLigacao, type Plano } from '../lib/plano'
import { ehChefe, euTopo, type Membro } from '../lib/modelo'
import { contaMeta, fmt, fraseMeta } from './Metas'
import { useIndicador } from './banco/dados'
import type { ExtrasPlano } from './Gestao'
import { noMes, simularMeta, type LeituraMeta } from '../lib/metaCentral'
import { Barra, Cobranca, OutroPrazo } from './CentralArvore'
import { deQuemCobrar, temQuemCuide } from '../lib/responsaveis'
import { ProjetoAoLado } from './CentralLado'
import { EtapaDoTime } from './EtapaDoTime'
import { EscolherResponsavel } from './Responsaveis'
import { PorCima, useTelaFixa } from './TelaFixa'
import { caminho, CenaDaCentral, itemDoProjeto, piorPrimeiro, tomDoEstado, useCenaDaAba } from './inicio/CenaMetas'
import './caminho.css'

type No = { id: string; no: ReactNode }
type Coluna = { nome: string; nos: No[]; /** o que fazer com os que não couberem */ resto?: () => void }
type Linha = { de: string; para: string; e: Estado; pista?: boolean; /** grossura da fita: quanto atrasa mais, mais grossa */ g?: number }

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)

/* ------------------------------------------------------------------ unidades com número próprio (escolas do INEP e hospitais do DATASUS) */
type Inep = { cidade?: { ideb?: { iniciais?: number; finais?: number; medio?: number } }; escolas?: Record<string, { nome: string; ideb?: { iniciais?: number; finais?: number; medio?: number } }> }
type Hosp = { internacoes?: { unidades?: { nome: string; internacoes: number; obitos: number; mortalidade: number | null }[] } }
const n1 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
/** Os nomes das fontes oficiais vêm em maiúsculas: "ESCOLA MUNICIPAL PONTAL DA BARRA" vira "Escola Municipal Pontal da Barra". */
const nomeProprio = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/\p{L}+/gu, (p) => (/^(de|da|do|das|dos|e|em)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))) : t)
function useUnidades(area: string | null): Unidade[] {
  const ed = useIndicador<Inep>('educacao_inep'), ho = useIndicador<Hosp>('rx_hospitais')
  return useMemo(() => {
    const l: Unidade[] = []
    if (area == null || area === 'educacao') for (const e of Object.values(ed?.escolas ?? {})) for (const [k, nome] of [['iniciais', 'anos iniciais'], ['finais', 'anos finais'], ['medio', 'ensino médio']] as const) {
      const v = e.ideb?.[k], c = ed?.cidade?.ideb?.[k]
      if (v == null || c == null) continue
      l.push({ nome: e.nome, tipo: 'escola', num: `IDEB, ${nome}`, valor: n1(v), compara: `A rede tem ${n1(c)}.`, ruim: v < c - 0.05 }); break
    }
    const us = (area == null || area === 'saude' ? ho?.internacoes?.unidades : undefined) ?? [], tot = us.reduce((s, u) => s + u.internacoes, 0), ob = us.reduce((s, u) => s + u.obitos, 0)
    if (tot) for (const u of us) if (u.mortalidade != null && u.internacoes >= 100) l.push({ nome: u.nome, tipo: 'hospital', num: 'Mortes nas internações', valor: `${n1(u.mortalidade)}%`, compara: `A média dos hospitais é ${n1((ob / tot) * 100)}%.`, ruim: u.mortalidade > (ob / tot) * 100 + 0.5 })
    return l
  }, [area, ed, ho])
}

/* ------------------------------------------------------------------ janela simples por cima */
export function JanelaCentral({ titulo, fechar, children, larga }: { titulo: string; fechar: () => void; children: ReactNode; larga?: boolean }) {
  const caixa = useRef<HTMLDivElement>(null), f = useRef(fechar)
  f.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    // só fecha quando não há outra janela aberta por cima desta
    const k = (e: KeyboardEvent) => { const js = document.querySelectorAll('[aria-modal="true"]'); if (e.key === 'Escape' && js[js.length - 1] === caixa.current) f.current() }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); antes?.focus?.() }
  }, [])
  return (
    <PorCima><div className="gs-fundo" onClick={fechar}>
      <div className={'gs-janela cc-janela' + (larga ? ' larga' : '')} role="dialog" aria-modal="true" aria-label={titulo} tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <div className="gs-cab"><h2>{titulo}</h2><button type="button" className="gs-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        {children}
      </div>
    </div></PorCima>
  )
}

/* ------------------------------------------------------------------ o desenho vivo: colunas ligadas por fitas, sempre inteiras na tela */
type Fita = { d: string; c: string; g: number }
function Mapa({ colunas, linhas, chave, tipo }: { colunas: Coluna[]; linhas: Linha[]; chave: string; tipo: string }) {
  const fixa = useTelaFixa()
  const raiz = useRef<HTMLDivElement>(null)
  const [aj, setAj] = useState<{ nivel: number; max: number[] }>({ nivel: 0, max: [] })
  const [des, setDes] = useState<{ w: number; h: number; l: Fita[] }>({ w: 1, h: 1, l: [] })
  const [medida, setMedida] = useState(0)
  useLayoutEffect(() => setAj({ nivel: 0, max: [] }), [chave, medida, fixa])
  useEffect(() => {
    const r = raiz.current; if (!r) return
    let w = 0, h = 0
    const o = new ResizeObserver(() => { if (Math.abs(r.clientWidth - w) > 2 || Math.abs(r.clientHeight - h) > 2) { w = r.clientWidth; h = r.clientHeight; setMedida((n) => n + 1) } })
    o.observe(r); return () => o.disconnect()
  }, [])
  // o que não cabe primeiro aperta (três níveis) e só depois mostra os mais graves, com o resto a um toque
  useLayoutEffect(() => {
    const r = raiz.current; if (!r || !fixa) return
    const cols = [...r.querySelectorAll<HTMLElement>('.cc-col')]
    const passa = (c: HTMLElement) => c.scrollHeight > c.clientHeight + 2
    if (!cols.some(passa)) return
    if (aj.nivel < 3) { setAj({ ...aj, nivel: aj.nivel + 1 }); return }
    const max = cols.map((c, k) => { const n = c.querySelectorAll('.cc-nos > :not(.cc-mais)').length; return passa(c) && n > 1 ? n - 1 : aj.max[k] ?? 99 })
    if (max.some((v, k) => v !== (aj.max[k] ?? 99))) setAj({ ...aj, max })
  })
  useLayoutEffect(() => {
    const r = raiz.current; if (!r) return
    // medidas do próprio desenho (a Central inteira pode estar aumentada ou no meio do zoom de entrada)
    const R = r.getBoundingClientRect(), k = R.width / Math.max(1, r.clientWidth) || 1, cx = (v: number) => (v - R.left) / k, cy = (v: number) => (v - R.top) / k
    const achar = (id: string) => r.querySelector(`[data-no="${CSS.escape(id)}"]`)?.getBoundingClientRect()
    const l = !fixa && innerWidth < 860 ? [] : linhas.flatMap((x) => {
      const a = achar(x.de), b = achar(x.para); if (!a || !b) return []
      const x1 = cx(a.right), y1 = cy(a.top + a.height / 2), x2 = cx(b.left), y2 = cy(b.top + b.height / 2), m = (x1 + x2) / 2
      return [{ d: `M${x1.toFixed(0)} ${y1.toFixed(0)}C${m.toFixed(0)} ${y1.toFixed(0)} ${m.toFixed(0)} ${y2.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}`, c: `e-${x.e}${x.pista ? ' pista' : ''}`, g: x.g ?? 6 }]
    // as fitas do atraso por cima das outras
    }).sort((a, b) => a.g - b.g)
    const novo = { w: r.clientWidth, h: r.clientHeight, l }
    if (JSON.stringify(novo) !== JSON.stringify(des)) setDes(novo)
  })
  return (
    <div className={`cc-mapa gv-mapa ${tipo}`} data-nivel={aj.nivel} ref={raiz}>
      <svg viewBox={`0 0 ${des.w} ${des.h}`} aria-hidden="true">{des.l.map((x, n) => <g key={n} className={x.c} style={{ '--g': x.g, '--i': n } as CSSProperties}><path className="halo" d={x.d} pathLength={100} /><path className="fio" d={x.d} pathLength={100} />{!x.c.includes('pista') && <path className="pulso" d={x.d} pathLength={100} />}</g>)}</svg>
      {colunas.map((c, n) => { const vis = c.nos.slice(0, aj.max[n] ?? 99), falta = c.nos.length - vis.length; return (
        <section key={c.nome} className="cc-col" aria-label={c.nome} style={{ '--i': n } as CSSProperties}><h3>{c.nome}</h3>
          <div className="cc-nos">{vis.map((x) => <Fragment key={x.id}>{x.no}</Fragment>)}{falta > 0 && <button type="button" className="gs-link cc-mais" onClick={c.resto}>Ver mais {falta}</button>}</div>
        </section>) })}
    </div>
  )
}

function Caixa({ id, titulo, e, barra, diz, tocar, destaque, etiqueta, on, children }: { id: string; /** aberto ao lado */ on?: boolean; titulo: string; e: Estado; barra?: { feito: number; previsto: number }; diz?: string; tocar?: () => void; destaque?: boolean; etiqueta?: string; children?: ReactNode }) {
  const dentro = <>{etiqueta && <span className="cc-tag">{etiqueta}</span>}<b>{titulo}</b>{children}{barra && <Barra feito={barra.feito} devia={barra.previsto} e={e} />}{diz && <small>{diz}</small>}</>
  const cl = `cc-no e-${e}${destaque ? ' raiz' : ''}${on ? ' on' : ''}`
  return tocar ? <button type="button" data-no={id} className={cl} onClick={tocar} aria-expanded={on}>{dentro}</button> : <div data-no={id} className={cl}>{dentro}</div>
}

const linhaDoProjeto = (x: ProjetoG) => { const s = situacaoProjeto(x), d = diasSemNovidade(x); return `${s.e !== 'bom' && d > 7 ? `Parado há ${d} dias` : s.t} · ${temQuemCuide(x.i) ? x.i.responsavel_nome || 'com a equipe' : 'escolha os responsáveis'}` }

/** O caminho de uma meta: projetos, grupos, a meta e o número grande, com a régua do tempo embaixo (dono 23/12 23h44, "Central viva"). */
export function CentralCaminho({ eu, o, m, projs, rs, extras, area, membros, ir, abrirProjeto, abrirObjetivo, irLista, montar, mudar, aoSimular, concluir, analisar, fases = 0, verFases }: {
  eu: Membro; /** a meta aberta */ o: Objetivo; m: LeituraMeta; projs: ProjetoG[]; /** números que pioraram, da área de quem vê */ rs: Resultado[]; extras: ExtrasPlano; area: string | null
  membros: Membro[]; ir: (h: string) => void
  abrirProjeto: (id: string) => void; abrirObjetivo: () => void; irLista: () => void; /** acrescenta projetos e reuniões */ montar: () => void; /** mudar o número ou o prazo */ mudar: () => void
  /** a frase do alto acompanha a simulação */ aoSimular: (t: string | null) => void; /** a meta já pode ser concluída (só o chefe) */ concluir?: () => void; /** a análise do time (dono 27/12) */ analisar?: () => void; /** quantas fases já passaram */ fases?: number; verFases?: () => void
}) {
  const unidades = useUnidades(area)
  const [fazendo, setFazendo] = useState<ProjetoG[] | null>(null)
  // Modelo C (dono 25/12): o projeto tocado abre ao lado do caminho; a tela inteira dele fica a um toque
  const [lado, setLado] = useState<string | null>(null), noLado = o.ps.find((x) => x.i.id === lado), [naEtapa, setNaEtapa] = useState(false)
  const painel = noLado && <ProjetoAoLado key={noLado.i.id} x={noLado} eu={eu} membros={membros} abrir={() => abrirProjeto(noLado.i.id)} verEtapa={() => setNaEtapa(true)} fechar={() => setLado(null)} />
  const [ligacao, setLigacao] = useState<{ p: Plano; r: Resultado } | null>(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t) }, [aviso])
  const { cena, verTudo, volta } = useCenaDaAba(), sem = o.p.id === SEM_OBJETIVO, ds = decisoesDeHoje(o.ps).slice(0, 2)
  const janelas = <>
      {ligacao && <TemLigacao {...ligacao} ir={ir} fechar={(t) => { setLigacao(null); if (t) setAviso(t) }} />}
      {fazendo && <Fazer ps={fazendo} projs={projs} eu={eu} membros={membros} fechar={(t) => { setFazendo(null); if (t) setAviso(t) }} />}
  </>
  // a etapa ocupa a cena inteira (dono 27/12, modelo A); o Voltar devolve à meta com o projeto ao lado
  if (naEtapa && noLado) return <EtapaDoTime item={noLado.i} eu={eu} membros={membros} manda={noLado.i.criador === eu.id || ehChefe(eu.tipo) || euTopo(eu) || Boolean(eu.adm || eu.dono)} voltar={() => setNaEtapa(false)} rotuloVoltar="Voltar à meta" />
  if (cena) return <>
    <CenaDaCentral vista={cena} chave={'meta|' + o.p.id} agir={(i) => (i.k === o.p.id ? mudar() : setLado(i.k))} vazio="Nenhum projeto aqui."
      itens={[...(sem ? [] : [{ k: o.p.id, nome: m.de === 'projetos' || m.de === 'obra' ? 'Feito até hoje' : `${m.curto}, hoje`, valor: m.hoje, detalhe: `${m.alvo}, ${m.quando}`, tom: tomDoEstado(m.e), seta: '' as const, acao: m.de === 'obra' ? 'Mudar a obra' : 'Mudar a meta', lido: caminho({ o, m }) }]), ...o.ps.map((x) => itemDoProjeto(x, false)).sort(piorPrimeiro)]}
      extra={(i) => { const x = o.ps.find((y) => y.i.id === i.k); return x ? <button type="button" className="ini-bt" onClick={() => { setAviso(''); setFazendo([x]) }}>{temQuemCuide(x.i) ? 'Cobrar' : 'Escolher o responsável'}</button> : null }}>
      {aviso && <span role="status">{aviso}</span>}
      {concluir && <button type="button" onClick={concluir}>Concluir a meta<Ajuda chave="g8-concluir-meta" /></button>}
      {analisar && <button type="button" onClick={analisar}>Análise do time<Ajuda chave="g8-analise-abrir" /></button>}
      {ds.length > 0 && <button type="button" onClick={() => { setAviso(''); setFazendo(ds.map((d) => d.x)) }}>Fazer andar agora</button>}
      <button type="button" onClick={montar}>{o.ps.length ? 'Mais projetos e reuniões' : 'O que vamos fazer?'}</button>
      {!sem && <button type="button" onClick={abrirObjetivo}>Sobre a meta</button>}
      {fases > 0 && <button type="button" onClick={verFases}>Ver a fase {fases}</button>}
      <button type="button" onClick={verTudo}>Ver o caminho e simular</button>
    </CenaDaCentral>
    {painel && <PorCima><div className="cl-veu gs" onClick={(e) => { if (e.target === e.currentTarget) setLado(null) }}>{painel}</div></PorCima>}
    {janelas}
  </>
  return (
    <div className="cc gv-dentro">
      {volta}
      {noLado ? <div className="cc-junto"><div className="cc-esq">
        <PeloObjetivo o={o} m={m} rs={rs} unidades={unidades} extras={extras} ir={ir} abrirLigacao={setLigacao} abrirProjeto={(id) => setLado(id === lado ? null : id)} lado={noLado?.i.id} abrirObjetivo={abrirObjetivo} irLista={irLista} montar={montar} mudar={mudar} aoSimular={aoSimular} concluir={concluir} analisar={analisar} fases={fases} verFases={verFases} agir={(ps) => { setAviso(''); setFazendo(ps) }} aviso={aviso} />
      </div>{painel}</div> :
      <PeloObjetivo o={o} m={m} rs={rs} unidades={unidades} extras={extras} ir={ir} abrirLigacao={setLigacao} abrirProjeto={(id) => setLado(id === lado ? null : id)} abrirObjetivo={abrirObjetivo} irLista={irLista} montar={montar} mudar={mudar} aoSimular={aoSimular} concluir={concluir} analisar={analisar} fases={fases} verFases={verFases} agir={(ps) => { setAviso(''); setFazendo(ps) }} aviso={aviso} />}
      {janelas}
    </div>
  )
}

/** Número que piorou no mesmo assunto do objetivo: é só pista, quem confirma é a pessoa. */
function TemLigacao({ p, r, ir, fechar }: { p: Plano; r: Resultado; ir: (h: string) => void; fechar: (aviso?: string) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const dizer = async (sim: boolean) => {
    setOcupado(true)
    try { await (sim ? porDadoNoPlano(p.id, { id: r.k, nome: r.nome }, `${r.mostra}, ${minuscula(r.forte)}`) : semLigacao(p.id, r.k)); fechar(sim ? 'Ligado. O número aparece no caminho deste objetivo.' : 'Anotado. Esta pista não aparece mais.') }
    catch { fechar('Não deu para guardar agora. Tente de novo.') }
  }
  return (
    <JanelaCentral titulo="Tem ligação?" fechar={() => fechar()}>
      <p>{r.nome} está em {r.mostra} e é do mesmo assunto de “{p.objetivo}”. É pista, não é prova: você confirma se esta meta mexe com o número.</p>
      <div className="ca-acoes"><button type="button" className="gs-prim" disabled={ocupado} onClick={() => void dizer(true)}>Sim, ligar</button><button type="button" className="gs-sec" disabled={ocupado} onClick={() => void dizer(false)}>Não tem</button><button type="button" className="gs-link" onClick={() => ir('#dados/' + r.pagina)}>Abrir o dado</button></div>
    </JanelaCentral>
  )
}

/* ------------------------------------------------------------------ do projeto até o número grande */
/** Grossura da fita: a do que mais atrasa é a mais grossa, e se vê de longe onde a meta trava. */
const grossura = (e: Estado, atraso: number) => (e === 'bom' ? 5 : e === 'reg' ? 7 : Math.min(16, 9 + atraso / 12))
function PeloObjetivo({ lado, o, m, rs, unidades, extras, ir, abrirLigacao, abrirProjeto, abrirObjetivo, irLista, montar, mudar, aoSimular, concluir, analisar, fases, verFases, agir, aviso }: { o: Objetivo; concluir?: () => void; analisar?: () => void; fases: number; verFases?: () => void; m: LeituraMeta; rs: Resultado[]; unidades: Unidade[]; extras: ExtrasPlano; ir: (h: string) => void; /** pista: a pessoa diz se tem ligação */ abrirLigacao: (l: { p: Plano; r: Resultado }) => void; abrirProjeto: (id: string) => void; abrirObjetivo: () => void; irLista: () => void; montar: () => void; mudar: () => void; aoSimular: (t: string | null) => void; agir: (ps: ProjetoG[]) => void; aviso: string; /** o projeto aberto ao lado: o caminho fica só com os projetos e a meta */ lado?: string }) {
  const sem = o.p.id === SEM_OBJETIVO, l = lerObjetivo(o.ps)
  const [simula, setSimula] = useState(false)
  const ds = decisoesDeHoje(o.ps).slice(0, 2), ids = ds.map((d) => d.x.i.id)
  const sim = simularMeta(o.ps, o.p.prazo, ids), daParaSimular = !sem && ds.length > 0 && sim.ganho > 0
  const ligar = (v: boolean) => { setSimula(v); aoSimular(v ? sim.titulo : null) }
  useEffect(() => () => aoSimular(null), []) // eslint-disable-line react-hooks/exhaustive-deps
  // na simulação, o que a pessoa vai fazer fica verde e a onda corre até a meta
  const cor = (x: ProjetoG): Estado => (simula && ids.includes(x.i.id) ? 'bom' : situacaoProjeto(x).e)
  const corDe = (ps: ProjetoG[], e: Estado): Estado => (simula ? (ps.some((x) => cor(x) === 'pes') ? 'pes' : ps.some((x) => cor(x) === 'reg') ? 'reg' : 'bom') : e)
  const grave = (x: ProjetoG) => ({ pes: 0, reg: 1, bom: 2 })[situacaoProjeto(x).e]
  const linhas: Linha[] = []
  const doDado = (k: string) => extras.ind.find((y) => chaveDoNumero(y) === k), principal = o.p.indicador ?? (o.p.meta?.de === 'publico' ? o.p.meta.k : undefined)
  const ligados = Object.entries(o.p.dados ?? {}).sort((a, b) => b[1].em - a[1].em), lidas = useLeituras(ligados.flatMap(([, d]) => d.quadro ?? []))
  const prog = o.programas.map((g, k) => ({ g, id: 'g' + k, s: situacaoGrupo(g.ps), l: lerObjetivo(g.ps) }))
  // dentro de cada grupo o mais atrasado vem primeiro; a ordem dos grupos se mantém, para as fitas não se cruzarem
  const ps = prog.flatMap(({ g, id }) => [...g.ps].sort((a, b) => grave(a) - grave(b)).map((x) => ({ x, g: id })))
  for (const { x, g } of ps) linhas.push({ de: x.i.id, para: lado ? 'obj' : g, e: cor(x), g: grossura(cor(x), x.l.atraso ?? 0) })
  for (const p of prog) if (!sem && !lado) { const e = corDe(p.g.ps, p.s.e); linhas.push({ de: p.id, para: 'obj', e, g: grossura(e, Math.max(0, ...p.g.ps.map((x) => x.l.atraso ?? 0))) }) }
  const res: No[] = []
  const por = (id: string, e: Estado, no: ReactNode, pista = false) => { res.push({ id, no }); linhas.push({ de: 'obj', para: id, e, pista }) }
  const vistas = new Set<string>()
  for (const { x } of ps) { const u = acharUnidade(x, unidades); if (!u || vistas.has(u.nome)) continue; vistas.add(u.nome); const e: Estado = u.ruim ? 'pes' : 'bom'
    por('u' + x.i.id, e, <Caixa id={'u' + x.i.id} titulo={nomeProprio(u.nome)} e={e} etiqueta="Nesta unidade" diz={`${u.num}. ${u.compara}`} tocar={() => abrirProjeto(x.i.id)}><strong>{u.valor}</strong></Caixa>, true) }
  for (const { r, por: tipo } of resultadosDoObjetivo(o, rs).slice(0, 3)) { const e: Estado = r.ruim ? 'pes' : 'reg'
    por(r.k, e, <Caixa id={r.k} titulo={r.nome} e={e} etiqueta={tipo === 'confirmada' ? 'Ligado por você' : 'Pista: pode ter ligação'} diz={r.forte} tocar={() => (tipo === 'confirmada' ? ir('#dados/' + r.pagina) : abrirLigacao({ p: o.p, r }))}><strong>{r.mostra}</strong></Caixa>, tipo !== 'confirmada') }
  // dono 23/12 19h40 ("onde é que entra o plano na central?"): o dado posto no plano aparece aqui, com o valor de hoje
  for (const [k, d] of ligados) { if (doDado(k) && doDado(k)!.id === principal) continue
    if (rs.some((r) => chaveLigada({ [k]: 1 }, r.k) && res.some((x) => x.id === r.k))) continue
    const n = d.quadro && d.num ? lidas[d.quadro]?.numeros?.find((y) => y.id === d.num) : undefined, partes = (d.resumo ?? '').split(' · ')
    const i = extras.ind.find((y) => chaveDoNumero(y) === k), mt = i && extras.metas?.[i.id], sit = i && mt ? contaMeta(mt, i.atual, i.sentido).sit : null
    const e: Estado = sit === 'atras' ? 'pes' : sit === 'ok' || sit === 'rumo' ? 'bom' : n?.situacao === 'ruim' ? 'pes' : n?.situacao === 'bom' ? 'bom' : 'reg', valor = (i && i.atual != null ? fmt(i, i.atual) : n?.mostra) ?? (/\d/.test(partes[0]) && partes[0].length <= 22 ? partes.shift()! : '')
    por('d' + k, e, <Caixa id={'d' + k} titulo={d.nome} e={e} etiqueta="Ligado por você" diz={i ? (mt ? fraseMeta(i, mt) : i.fonte) : n ? n.curta?.forte.replace(/:$/, '') : [...partes, `Valor de ${new Date(d.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`].filter(Boolean).join('. ')} tocar={() => ir('#dados/' + k.split('__')[0])}>{valor && <strong>{valor}</strong>}</Caixa>) }
  const eMeta: Estado = simula ? (sim.folga >= 0 ? 'bom' : 'reg') : m.e
  const colunas: Coluna[] = [
    { nome: 'Projetos', resto: irLista, nos: !ps.length ? [{ id: 'np', no: <button type="button" className="cc-no vazia" onClick={montar}><b>O que vamos fazer?</b><small>Aprove projetos sugeridos ou monte o seu, com quem cuida e as reuniões.</small></button> }]
      : ps.map(({ x }) => { const e = cor(x); return { id: x.i.id, no: <Caixa id={x.i.id} titulo={x.i.titulo} e={e} barra={x.l} diz={simula && ids.includes(x.i.id) ? `De volta ao combinado · ${x.i.responsavel_nome || 'sem responsável'}` : linhaDoProjeto(x)} on={lado ? lado === x.i.id : undefined} tocar={() => abrirProjeto(x.i.id)} /> } }) },
    ...(ps.length && !lado ? [{ nome: sem ? 'Tipo' : 'Grupos', resto: irLista, nos: prog.map(({ g, id, s: sg, l: lg }) => ({ id, no: <Caixa id={id} titulo={g.nome} etiqueta="Grupo de projetos" e={corDe(g.ps, sg.e)} barra={lg} diz={`${g.ps.length} ${g.ps.length === 1 ? 'projeto' : 'projetos'}`} /> })) }] : []),
    ...(sem ? [] : [{ nome: 'Meta', nos: [{ id: 'obj', no: <Caixa id="obj" titulo={o.p.objetivo} etiqueta="A meta" e={eMeta} barra={o.ps.length ? l : undefined} diz={!o.ps.length ? 'Ainda sem projetos' : simula ? sim.diz : `${o.ps.length} ${o.ps.length === 1 ? 'projeto' : 'projetos'}, ${m.quando}`} tocar={abrirObjetivo} /> }] },
      ...(lado ? [] : [{ nome: 'O número', resto: abrirObjetivo, nos: [
        { id: 'num', no: <button type="button" data-no="num" className="gv-num" onClick={mudar} title="Ver e mudar a meta"><small>{m.de === 'projetos' || m.de === 'obra' ? 'Feito até hoje' : `${m.curto}, hoje`}</small><strong className={'t' + Math.min(9, m.hoje.length)}>{m.hoje}</strong><em>{m.alvo.charAt(0).toUpperCase() + m.alvo.slice(1)}</em></button> }, ...res.slice(0, 2)] }])]),
  ]
  if (!sem && !lado) linhas.push({ de: 'obj', para: 'num', e: eMeta, g: grossura(eMeta, m.chega ? (m.chega - m.prazo) / 864e5 : 0) + 2 })
  const fazer = (d: (typeof ds)[number]) => (semGente(d.x) ? `escolher quem cuida de ${d.x.i.titulo}` : d.acao === 'simular' ? `rever o prazo de ${d.x.i.titulo}` : `cobrar ${d.x.i.titulo}`)
  const frase = ds.map(fazer).join(' e ')
  const tit = simula ? sim.diz : aviso || (concluir ? 'Esta meta já pode ser concluída' : !o.ps.length ? 'Primeiro a meta. Agora, quem faz ela acontecer.' : !ds.length ? 'Nada a cobrar aqui hoje' : daParaSimular ? (sim.folga >= 0 && m.e !== 'bom' ? (ds.length === 1 ? 'Uma ação traz a meta de volta para o prazo' : 'Duas ações trazem a meta de volta para o prazo') : (ds.length === 1 ? 'Uma ação adianta a meta' : 'Duas ações adiantam a meta')) : 'O que mais segura hoje')
  const diz = simula ? 'É uma simulação: vale se eles voltarem ao ritmo combinado. Nada muda antes de você confirmar.' : concluir ? 'Confira o resultado e as fotos. Ela vai para o histórico da gestão.' : !o.ps.length ? 'Escolha os projetos, os responsáveis e os dias das reuniões.' : !ds.length ? 'Todos os projetos seguem no ritmo.' : `${frase.charAt(0).toUpperCase()}${frase.slice(1)}.`
  return (
    <>
      <Mapa colunas={colunas} linhas={linhas} chave={o.p.id + ps.length + res.length} tipo={lado ? 'c2 cc-curto' : sem ? 'c2' : ps.length ? 'c4' : 'c3'} />
      {!sem && <Regua m={m} chega={simula ? sim.chega : m.chega} e={eMeta} />}
      <div className="gv-pe">
        <div className="gv-sug" role={aviso || simula ? 'status' : undefined}><b>{tit}</b><small>{diz}{fases > 0 && !simula && <> <button type="button" className="gs-link" onClick={verFases}>Esta é a fase {fases + 1}. Ver a fase {fases}</button></>}</small></div>
        {analisar && !simula && <button type="button" className="gs-sec" onClick={analisar}><Icone n="grafico" t={16} />Análise do time<Ajuda chave="g8-analise-abrir" /></button>}
        {simula ? <><button type="button" className="gs-sec" onClick={() => ligar(false)}>Desfazer</button><button type="button" className="gs-prim" onClick={() => { agir(ds.map((d) => d.x)); ligar(false) }}>{ds.length === 1 ? 'Fazer agora' : 'Fazer as duas'}</button></>
          : concluir ? <><button type="button" className="gs-sec" onClick={montar}><Icone n="mais" t={16} />Projeto</button><button type="button" className="gs-prim" onClick={concluir}><Icone n="ok" t={17} />Concluir a meta<Ajuda chave="g8-concluir-meta" /></button></>
          : !o.ps.length ? <button type="button" className="gs-prim" onClick={montar}>Montar a gestão</button>
          : <>{!sem && <button type="button" className="gs-sec" onClick={montar}><Icone n="mais" t={16} />Projeto</button>}{daParaSimular ? <button type="button" className="gs-prim" onClick={() => ligar(true)}>Ver o que muda</button> : ds.length > 0 && <button type="button" className="gs-prim" onClick={() => agir(ds.map((d) => d.x))}>{ds.length === 1 ? 'Fazer agora' : 'Fazer as duas'}</button>}</>}
      </div>
    </>
  )
}
/** A régua do tempo: hoje, a bandeira do prazo e quando a meta chega. Na simulação o ponto anda na frente da pessoa. */
function Regua({ m, chega, e }: { m: LeituraMeta; chega: number | null; e: Estado }) {
  const agora = Date.now(), longe = agora + 6 * 365 * 864e5, c = chega == null ? null : Math.min(chega, longe), fim = Math.max(m.prazo, m.chega ? Math.min(m.chega, longe) : 0, agora) + Math.max(20 * 864e5, (Math.max(m.prazo, m.chega ? Math.min(m.chega, longe) : 0) - agora) * 0.14)
  const pos = (t: number) => Math.max(0, Math.min(100, ((t - agora) / Math.max(1, fim - agora)) * 100)), pc = c == null ? null : pos(c), pp = pos(m.prazo)
  return (
    <div className={'gv-regua e-' + e} role="img" aria-label={`Prazo em ${noMes(m.prazo)}. ${chega == null ? 'Ainda não dá para dizer quando chega' : `Chega em ${noMes(chega)}`}.`}>
      <i className="todo" />{pc != null && <i className="anda" style={{ width: `${pc}%` }} />}<b className="hoje">hoje</b>
      <span className={'prazo' + (pp > 82 ? ' esq' : '')} style={{ left: `${pp}%` }}><Bandeira />{pc != null && Math.abs(pc - pp) < 13 && pc > pp ? '' : null}<em>prazo: {noMes(m.prazo)}</em></span>
      {pc != null && <span className={'chega' + (pc > 86 ? ' esq' : pc < 14 ? ' dir' : '')} style={{ left: `${pc}%` }}><s /><em>{m.alcancada ? 'chegou' : `chega em ${noMes(chega!)}`}</em></span>}
    </div>
  )
}
export const Bandeira = () => <svg className="gv-band" viewBox="0 0 30 48" aria-hidden="true"><path d="M3 47V2h25l-7 9 7 9H3" /></svg>

/* ------------------------------------------------------------------ fazer o que foi sugerido: uma coisa por vez, tudo já escrito */
const semGente = (x: ProjetoG) => !temQuemCuide(x.i)
function Fazer({ ps, projs, eu, membros, fechar }: { ps: ProjetoG[]; projs: ProjetoG[]; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const [k, setK] = useState(0), [feitos, setFeitos] = useState<string[]>([])
  const x = ps[k]
  const outros = deQuemCobrar(x.i, eu.id)
  // a decisão fica presa ao projeto: depois de cobrar, a lista muda e não pode trocar o formulário no meio
  const [acoes] = useState(() => new Map(decisoesDeHoje(ps).map((d) => [d.x.i.id, d.acao])))
  const seguir = (t?: string) => { const f = t ? [...feitos, t] : feitos; setFeitos(f); if (k + 1 < ps.length) setK(k + 1); else fechar(f.join(' ') || undefined) }
  return (
    <JanelaCentral titulo={x.i.titulo} fechar={() => fechar(feitos.join(' ') || undefined)}>
      <div className="cc-fazer" key={x.i.id}>
        <p className="gs-mut">{ps.length > 1 ? `${k + 1} de ${ps.length} · ` : ''}{x.l.feito}% feito, devia estar em {x.l.previsto}% · {x.i.responsavel_nome || 'sem responsável'}</p>
        {semGente(x) || !outros.length ? <EscolherResponsavel item={x.i} eu={eu} membros={membros} fechar={seguir} />
          : acoes.get(x.i.id) === 'simular' ? <OutroPrazo x={x} irmaos={projs.filter((y) => y.plano.id === x.plano.id)} eu={eu} fechar={seguir} />
          : <Cobranca x={x} eu={eu} para={outros} fechar={seguir} />}
      </div>
    </JanelaCentral>
  )
}
