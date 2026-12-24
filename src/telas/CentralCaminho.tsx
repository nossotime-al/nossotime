/*
 * Central, "Caminho" (dono 23/12 18h49, Modelo A na tela toda: "eu quero que essa tela exista").
 * Da esquerda para a direita: projetos, programas, objetivo e o resultado na vida das pessoas. A linha vermelha mostra por onde
 * o atraso passa. O começo é sempre o objetivo (dono 23/12: "por resultado não tem nada a ver com o objetivo, tem que ser tirado").
 * Número do mesmo assunto que piorou entra como pista: quem diz se tem ligação é a pessoa. Contas em src/lib/caminho.ts.
 */
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Icone } from '../icones'
import { diasSemNovidade, SEM_OBJETIVO, situacaoGrupo, situacaoProjeto, type Objetivo } from '../lib/arvore'
import { chaveLigada, resultadosDoObjetivo, type Resultado, type Unidade, acharUnidade } from '../lib/caminho'
import { decisoesDeHoje, lerObjetivo, type Estado, type ProjetoG } from '../lib/gestao'
import { RESULTADO_EXEMPLO } from '../lib/exemploGestao'
import { useLeituras } from '../lib/leituraDado'
import { chaveDoNumero, porDadoNoPlano, semLigacao, souEu, type Plano } from '../lib/plano'
import type { Membro } from '../lib/modelo'
import { contaMeta, fmt, fraseMeta } from './Metas'
import { useIndicador } from './banco/dados'
import { Escolher, type ExtrasPlano } from './Gestao'
import { Barra, Cobranca, OutroPrazo } from './CentralArvore'
import { EscolherResponsavel } from './Responsaveis'
import { PorCima, useTelaFixa } from './TelaFixa'
import './caminho.css'

type No = { id: string; no: ReactNode }
type Coluna = { nome: string; nos: No[]; /** o que fazer com os que não couberem */ resto?: () => void }
type Linha = { de: string; para: string; e: Estado; pista?: boolean }

const MAX_CHIPS = 4
const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1)
const curto = (t: string, n = 34) => (t.length <= n ? t : t.slice(0, t.lastIndexOf(' ', n) > 12 ? t.lastIndexOf(' ', n) : n) + '…')

/* ------------------------------------------------------------------ unidades com número próprio (escolas do INEP e hospitais do DATASUS) */
type Inep = { cidade?: { ideb?: { iniciais?: number; finais?: number; medio?: number } }; escolas?: Record<string, { nome: string; ideb?: { iniciais?: number; finais?: number; medio?: number } }> }
type Hosp = { internacoes?: { unidades: { nome: string; internacoes: number; obitos: number; mortalidade: number | null }[] } }
const n1 = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
/** Os nomes das fontes oficiais vêm em maiúsculas: "ESCOLA MUNICIPAL PONTAL DA BARRA" vira "Escola Municipal Pontal da Barra". */
const nomeProprio = (t: string) => (t === t.toUpperCase() ? t.toLowerCase().replace(/\p{L}+/gu, (p) => (/^(de|da|do|das|dos|e|em)$/.test(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))) : t)
function useUnidades(liga: boolean, area: string | null): Unidade[] {
  const ed = useIndicador<Inep>('educacao_inep'), ho = useIndicador<Hosp>('rx_hospitais')
  return useMemo(() => {
    if (!liga) return []
    const l: Unidade[] = []
    if (area == null || area === 'educacao') for (const e of Object.values(ed?.escolas ?? {})) for (const [k, nome] of [['iniciais', 'anos iniciais'], ['finais', 'anos finais'], ['medio', 'ensino médio']] as const) {
      const v = e.ideb?.[k], c = ed?.cidade?.ideb?.[k]
      if (v == null || c == null) continue
      l.push({ nome: e.nome, tipo: 'escola', num: `IDEB, ${nome}`, valor: n1(v), compara: `A rede tem ${n1(c)}.`, ruim: v < c - 0.05 }); break
    }
    const us = (area == null || area === 'saude' ? ho?.internacoes?.unidades : undefined) ?? [], tot = us.reduce((s, u) => s + u.internacoes, 0), ob = us.reduce((s, u) => s + u.obitos, 0)
    if (tot) for (const u of us) if (u.mortalidade != null && u.internacoes >= 100) l.push({ nome: u.nome, tipo: 'hospital', num: 'Mortes nas internações', valor: `${n1(u.mortalidade)}%`, compara: `A média dos hospitais é ${n1((ob / tot) * 100)}%.`, ruim: u.mortalidade > (ob / tot) * 100 + 0.5 })
    return l
  }, [liga, area, ed, ho])
}

/* ------------------------------------------------------------------ janela simples por cima */
/** Quantos nomes cabem na linha sem cortar nenhum: tira um por vez até caber, e o resto fica em "Ver todos". */
function useCabem(chave: string) {
  const caixa = useRef<HTMLDivElement>(null)
  const [m, setM] = useState({ chave, n: MAX_CHIPS })
  const n = m.chave === chave ? m.n : MAX_CHIPS
  useLayoutEffect(() => { const c = caixa.current; if (c && n > 1 && c.scrollWidth > c.clientWidth + 1) setM({ chave, n: n - 1 }) })
  useEffect(() => {
    const c = caixa.current
    if (!c) return
    let largura = c.clientWidth
    const de_novo = () => setM({ chave: '', n: MAX_CHIPS })
    const ro = new ResizeObserver(() => { if (Math.abs(c.clientWidth - largura) > 1) { largura = c.clientWidth; de_novo() } })
    ro.observe(c)
    void document.fonts?.ready.then(de_novo)
    return () => ro.disconnect()
  }, [])
  return { caixa, cabem: n }
}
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

/* ------------------------------------------------------------------ o desenho: colunas ligadas por linhas, sempre inteiras na tela */
function Mapa({ colunas, linhas, chave, tipo }: { colunas: Coluna[]; linhas: Linha[]; chave: string; tipo: string }) {
  const fixa = useTelaFixa()
  const raiz = useRef<HTMLDivElement>(null)
  const [aj, setAj] = useState<{ nivel: number; max: number }>({ nivel: 0, max: 99 })
  const [riscos, setRiscos] = useState<{ d: string; c: string }[]>([])
  const [medida, setMedida] = useState(0)
  useLayoutEffect(() => setAj({ nivel: 0, max: 99 }), [chave, medida, fixa])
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
    if (!cols.some((c) => c.scrollHeight > c.clientHeight + 2)) return
    if (aj.nivel < 3) { setAj({ ...aj, nivel: aj.nivel + 1 }); return }
    const maior = Math.max(...cols.map((c) => c.querySelectorAll('.cc-no').length))
    if (maior > 1) setAj({ ...aj, max: Math.min(aj.max, maior) - 1 })
  })
  useLayoutEffect(() => {
    const r = raiz.current; if (!r) return
    const R = r.getBoundingClientRect(), cx = (v: number) => ((v - R.left) / R.width) * 1000, cy = (v: number) => ((v - R.top) / R.height) * 1000
    const achar = (id: string) => r.querySelector(`[data-no="${CSS.escape(id)}"]`)?.getBoundingClientRect()
    const l = !fixa && innerWidth < 860 ? [] : linhas.flatMap((x) => {
      const a = achar(x.de), b = achar(x.para); if (!a || !b) return []
      const x1 = cx(a.right), y1 = cy(a.top + a.height / 2), x2 = cx(b.left), y2 = cy(b.top + b.height / 2), m = (x1 + x2) / 2
      return [{ d: `M${x1.toFixed(1)} ${y1.toFixed(1)}C${m.toFixed(1)} ${y1.toFixed(1)} ${m.toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, c: `l-${x.e}${x.pista ? ' pista' : ''}` }]
    // as linhas do atraso por cima das outras
    }).sort((a, b) => Number(a.c.startsWith('l-pes')) - Number(b.c.startsWith('l-pes')))
    if (JSON.stringify(l) !== JSON.stringify(riscos)) setRiscos(l)
  })
  return (
    <div className={`cc-mapa ${tipo}`} data-nivel={aj.nivel} ref={raiz}>
      <svg viewBox="0 0 1000 1000" preserveAspectRatio="none" aria-hidden="true">{riscos.map((x, k) => <path key={k} d={x.d} className={x.c} />)}</svg>
      {colunas.map((c) => { const vis = c.nos.length > aj.max ? c.nos.slice(0, aj.max) : c.nos, falta = c.nos.length - vis.length; return (
        <section key={c.nome} className="cc-col" aria-label={c.nome}><h3>{c.nome}</h3>
          <div className="cc-nos">{vis.map((n) => <Fragment key={n.id}>{n.no}</Fragment>)}{falta > 0 && <button type="button" className="gs-link cc-mais" onClick={c.resto}>Ver mais {falta}</button>}</div>
        </section>) })}
    </div>
  )
}

function Caixa({ id, titulo, e, barra, diz, tocar, destaque, etiqueta, children }: { id: string; titulo: string; e: Estado; barra?: { feito: number; previsto: number }; diz?: string; tocar?: () => void; destaque?: boolean; etiqueta?: string; children?: ReactNode }) {
  const dentro = <>{etiqueta && <span className="cc-tag">{etiqueta}</span>}<b>{titulo}</b>{children}{barra && <Barra feito={barra.feito} devia={barra.previsto} e={e} />}{diz && <small>{diz}</small>}</>
  const cl = `cc-no e-${e}${destaque ? ' raiz' : ''}`
  return tocar ? <button type="button" data-no={id} className={cl} onClick={tocar}>{dentro}</button> : <div data-no={id} className={cl}>{dentro}</div>
}

const linhaDoProjeto = (x: ProjetoG) => { const s = situacaoProjeto(x), d = diasSemNovidade(x); return `${s.e !== 'bom' && d > 7 ? `Parado há ${d} dias` : s.t} · ${x.i.responsavel_nome || 'sem responsável'}` }

export function CentralCaminho({ eu, arv, projs, rs, extras, area, foco, setFoco, membros, ir, exemplo, abrirProjeto, abrirObjetivo, irLista, vistas, pergunte }: {
  eu: Membro; arv: Objetivo[]; projs: ProjetoG[]; /** números que pioraram, da área de quem vê */ rs: Resultado[]; extras: ExtrasPlano; area: string | null
  /** o objetivo aberto */ foco: string | null; setFoco: (id: string) => void; membros: Membro[]; ir: (h: string) => void; exemplo: boolean
  abrirProjeto: (id: string) => void; abrirObjetivo: (id: string) => void; irLista: () => void; vistas: ReactNode; pergunte: ReactNode
}) {
  const unidades = useUnidades(!exemplo, area)
  const [todos, setTodos] = useState(false)
  const [fazendo, setFazendo] = useState<ProjetoG[] | null>(null)
  const [ligacao, setLigacao] = useState<{ p: Plano; r: Resultado } | null>(null)
  const [aviso, setAviso] = useState('')
  useEffect(() => { if (!aviso) return; const t = setTimeout(() => setAviso(''), 5000); return () => clearTimeout(t) }, [aviso])
  const o = arv.find((a) => a.p.id === foco) ?? arv[0]
  const chips = arv.map((a) => ({ id: a.p.id, nome: a.p.id === SEM_OBJETIVO ? `Sem objetivo ${a.ps.length}` : a.p.objetivo, e: situacaoGrupo(a.ps).e }))
  const sel = o?.p.id
  const { caixa: caixaChips, cabem } = useCabem(chips.map((c) => c.id + c.nome).join('|') + sel)
  const visiveis = chips.slice(0, cabem)
  if (sel && !visiveis.some((c) => c.id === sel)) { const c = chips.find((y) => y.id === sel); if (c) visiveis[cabem - 1] = c }
  const agir = (ps: ProjetoG[]) => { setAviso(''); setFazendo(ps) }
  return (
    <div className="cc">
      <div className="cc-escolha">
        <div className="cc-chips" ref={caixaChips} role="group" aria-label="Objetivos">
          {visiveis.map((c) => <button key={c.id} type="button" title={c.nome} aria-pressed={c.id === sel} className={`e-${c.e}${c.id === sel ? ' on' : ''}`} onClick={() => setFoco(c.id)}><i />{curto(c.nome)}</button>)}
          {chips.length > cabem && <button type="button" onClick={() => setTodos(true)}>Ver todos ({chips.length})</button>}
        </div>
        {vistas}
      </div>
      {o ? <PeloObjetivo key={o.p.id} o={o} rs={rs} unidades={unidades} extras={extras} exemplo={exemplo} ir={ir} abrirLigacao={setLigacao} abrirProjeto={abrirProjeto} abrirObjetivo={abrirObjetivo} irLista={irLista} agir={agir} aviso={aviso} pergunte={pergunte} />
        : <p className="gs-mut gs-vazio">Nada para mostrar ainda.</p>}
      {todos && <Escolher titulo="Todos os objetivos" vazio="Nada por aqui." opcoes={arv.map((a) => ({ id: a.p.id, t: a.p.objetivo, s: `${a.ps.length} ${a.ps.length === 1 ? 'projeto' : 'projetos'} · ${situacaoGrupo(a.ps).t}` }))} escolher={setFoco} fechar={() => setTodos(false)} />}
      {ligacao && <TemLigacao {...ligacao} ir={ir} fechar={(t) => { setLigacao(null); if (t) setAviso(t) }} />}
      {fazendo && <Fazer ps={fazendo} projs={projs} eu={eu} membros={membros} fechar={(t) => { setFazendo(null); if (t) setAviso(t) }} />}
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
      <p>{r.nome} está em {r.mostra} e é do mesmo assunto de “{p.objetivo}”. É pista, não é prova: você confirma se este objetivo mexe com o número.</p>
      <div className="ca-acoes"><button type="button" className="gs-prim" disabled={ocupado} onClick={() => void dizer(true)}>Sim, ligar</button><button type="button" className="gs-sec" disabled={ocupado} onClick={() => void dizer(false)}>Não tem</button><button type="button" className="gs-link" onClick={() => ir('#dados/' + r.pagina)}>Abrir o dado</button></div>
    </JanelaCentral>
  )
}

/* ------------------------------------------------------------------ do projeto até o resultado */
function PeloObjetivo({ o, rs, unidades, extras, exemplo, ir, abrirLigacao, abrirProjeto, abrirObjetivo, irLista, agir, aviso, pergunte }: { o: Objetivo; rs: Resultado[]; unidades: Unidade[]; extras: ExtrasPlano; exemplo: boolean; ir: (h: string) => void; /** pista: a pessoa diz se tem ligação */ abrirLigacao: (l: { p: Plano; r: Resultado }) => void; abrirProjeto: (id: string) => void; abrirObjetivo: (id: string) => void; irLista: () => void; agir: (ps: ProjetoG[]) => void; aviso: string; pergunte: ReactNode }) {
  const sem = o.p.id === SEM_OBJETIVO, s = situacaoGrupo(o.ps), l = lerObjetivo(o.ps)
  const grave = (x: ProjetoG) => ({ pes: 0, reg: 1, bom: 2 })[situacaoProjeto(x).e]
  const linhas: Linha[] = []
  const ligados = exemplo ? [] : Object.entries(o.p.dados ?? {}).sort((a, b) => b[1].em - a[1].em), lidas = useLeituras(ligados.flatMap(([, d]) => d.quadro ?? []))
  const prog = o.programas.map((g, k) => ({ g, id: 'g' + k, s: situacaoGrupo(g.ps), l: lerObjetivo(g.ps) }))
  // dentro de cada programa o mais atrasado vem primeiro; a ordem dos programas se mantém, para as linhas não se cruzarem
  const ps = prog.flatMap(({ g, id }) => [...g.ps].sort((a, b) => grave(a) - grave(b)).map((x) => ({ x, g: id })))
  for (const { x, g } of ps) linhas.push({ de: x.i.id, para: g, e: situacaoProjeto(x).e })
  for (const p of prog) if (!sem) linhas.push({ de: p.id, para: 'obj', e: p.s.e })
  const res: No[] = []
  const por = (id: string, e: Estado, no: ReactNode, pista = false) => { res.push({ id, no }); linhas.push({ de: 'obj', para: id, e, pista }) }
  const rx = exemplo ? RESULTADO_EXEMPLO[o.p.id] : undefined
  if (rx) por('rx', rx.ruim ? 'pes' : 'bom', <Caixa id="rx" titulo={rx.nome} e={rx.ruim ? 'pes' : 'bom'} diz={rx.diz}><strong>{rx.mostra}</strong></Caixa>)
  const idInd = (o.p as Plano & { indicador?: string }).indicador, i = idInd ? extras.ind.find((y) => y.id === idInd) : undefined, m = idInd ? extras.metas?.[idInd] : undefined
  if (i) { const c = m ? contaMeta(m, i.atual, i.sentido) : null, e: Estado = c?.sit === 'atras' ? 'pes' : c?.sit === 'ok' || c?.sit === 'rumo' ? 'bom' : 'reg'
    por('ind', e, <Caixa id="ind" titulo={i.nome} e={e} diz={m ? `Meta: ${fmt(i, m.meta)} até ${m.ate}. ${fraseMeta(i, m).replace(/^./, (y) => y.toUpperCase())}.` : 'Ainda sem meta.'} tocar={() => abrirObjetivo(o.p.id)}><strong>{i.atual != null ? fmt(i, i.atual) : 'sem dado'}</strong></Caixa>) }
  const vistas = new Set<string>()
  for (const { x } of ps) { const u = acharUnidade(x, unidades); if (!u || vistas.has(u.nome)) continue; vistas.add(u.nome); const e: Estado = u.ruim ? 'pes' : 'bom'
    por('u' + x.i.id, e, <Caixa id={'u' + x.i.id} titulo={nomeProprio(u.nome)} e={e} etiqueta="Nesta unidade" diz={`${u.num}. ${u.compara}`} tocar={() => abrirProjeto(x.i.id)}><strong>{u.valor}</strong></Caixa>, true) }
  for (const { r, por: tipo } of exemplo ? [] : resultadosDoObjetivo(o, rs).slice(0, 3)) { const e: Estado = r.ruim ? 'pes' : 'reg'
    por(r.k, e, <Caixa id={r.k} titulo={r.nome} e={e} etiqueta={tipo === 'confirmada' ? 'Ligado por você' : 'Pista: pode ter ligação'} diz={r.forte} tocar={() => (tipo === 'confirmada' ? ir('#dados/' + r.pagina) : abrirLigacao({ p: o.p, r }))}><strong>{r.mostra}</strong></Caixa>, tipo !== 'confirmada') }
  // dono 23/12 19h40 ("onde é que entra o plano na central?"): o dado posto no plano aparece aqui, com o valor de hoje
  for (const [k, d] of ligados) { if (rs.some((r) => chaveLigada({ [k]: 1 }, r.k) && res.some((x) => x.id === r.k))) continue
    const n = d.quadro && d.num ? lidas[d.quadro]?.numeros?.find((y) => y.id === d.num) : undefined, partes = (d.resumo ?? '').split(' · ')
    const i = extras.ind.find((y) => chaveDoNumero(y) === k), mt = i && extras.metas?.[i.id], sit = i && mt ? contaMeta(mt, i.atual, i.sentido).sit : null
    const e: Estado = sit === 'atras' ? 'pes' : sit === 'ok' || sit === 'rumo' ? 'bom' : n?.situacao === 'ruim' ? 'pes' : n?.situacao === 'bom' ? 'bom' : 'reg', valor = (i && i.atual != null ? fmt(i, i.atual) : n?.mostra) ?? (/\d/.test(partes[0]) && partes[0].length <= 22 ? partes.shift()! : '')
    por('d' + k, e, <Caixa id={'d' + k} titulo={d.nome} e={e} etiqueta="Ligado por você" diz={i ? (mt ? fraseMeta(i, mt) : i.fonte) : n ? n.curta?.forte.replace(/:$/, '') : [...partes, `Valor de ${new Date(d.em).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`].filter(Boolean).join('. ')} tocar={() => ir('#dados/' + k.split('__')[0])}>{valor && <strong>{valor}</strong>}</Caixa>) }
  if (!res.length && !sem) por('vazio', 'reg', <button type="button" data-no="vazio" className="cc-no vazia" disabled={exemplo} onClick={() => abrirObjetivo(o.p.id)}><b>Que número este objetivo quer melhorar?</b><small>Toque para ligar um número público. Ele aparece aqui, sempre em dia.</small></button>, true)
  const falta = ps.length === 0
  const colunas: Coluna[] = [
    { nome: 'Projetos', resto: irLista, nos: falta ? [{ id: 'np', no: <button type="button" className="cc-no vazia" onClick={() => ir('#novo/projeto')}><b>Criar o primeiro projeto</b><small>Ele entra neste caminho assim que for enviado.</small></button> }]
      : ps.map(({ x }) => { const e = situacaoProjeto(x).e; return { id: x.i.id, no: <Caixa id={x.i.id} titulo={x.i.titulo} e={e} barra={x.l} diz={linhaDoProjeto(x)} destaque={e === 'pes'} tocar={() => abrirProjeto(x.i.id)} /> } }) },
    { nome: sem ? 'Tipo' : 'Programas', resto: irLista, nos: prog.map(({ g, id, s: sg, l: lg }) => ({ id, no: <Caixa id={id} titulo={g.nome} e={sg.e} barra={lg} diz={`${g.ps.length} ${g.ps.length === 1 ? 'projeto' : 'projetos'}, ${minuscula(sg.t)}`} /> })) },
    ...(sem ? [] : [{ nome: 'Objetivo', nos: [{ id: 'obj', no: <Caixa id="obj" titulo={o.p.objetivo} e={o.ps.length ? s.e : 'reg'} barra={o.ps.length ? l : undefined} diz={s.t} tocar={() => abrirObjetivo(o.p.id)} /> }] },
      { nome: 'Resultado para as pessoas', nos: res, resto: () => abrirObjetivo(o.p.id) }]),
  ]
  const ds = decisoesDeHoje(o.ps).slice(0, 2)
  const fazer = (d: (typeof ds)[number]) => (semGente(d.x) ? `escolher quem cuida de ${d.x.i.titulo}` : d.acao === 'simular' ? `rever o prazo de ${d.x.i.titulo}` : `cobrar ${d.x.i.titulo}`)
  const frase = ds.map(fazer).join(' e ')
  return (
    <>
      <Mapa colunas={colunas} linhas={linhas} chave={o.p.id + ps.length + res.length} tipo={sem ? 'c2' : 'c4'} />
      <div className="cc-pe">
        <section className="gs-card cc-sug" aria-label="O que o Nosso Time sugere">
          <div><h2>O que o Nosso Time sugere</h2><p role={aviso ? 'status' : undefined}>{aviso || (ds.length ? `${frase.charAt(0).toUpperCase()}${frase.slice(1)}. ${ds.length === 1 ? 'É o projeto que mais segura' : 'São os projetos que mais seguram'} ${sem ? 'este grupo' : 'este objetivo'}.` : o.ps.length ? 'Nada a cobrar aqui hoje. Todos os projetos seguem no ritmo.' : 'Comece criando um projeto para este objetivo.')}</p></div>
          {ds.length > 0 && <button type="button" className="gs-prim" disabled={exemplo} onClick={() => agir(ds.map((d) => d.x))}>{ds.length === 1 ? 'Fazer agora' : 'Fazer as duas'}</button>}
        </section>
        {pergunte}
      </div>
    </>
  )
}

/* ------------------------------------------------------------------ fazer o que foi sugerido: uma coisa por vez, tudo já escrito */
const semGente = (x: ProjetoG) => !Object.keys(x.i.participantes ?? {}).some((id) => id !== souEu())
function Fazer({ ps, projs, eu, membros, fechar }: { ps: ProjetoG[]; projs: ProjetoG[]; eu: Membro; membros: Membro[]; fechar: (aviso?: string) => void }) {
  const [k, setK] = useState(0), [feitos, setFeitos] = useState<string[]>([])
  const x = ps[k]
  const outros = Object.entries(x.i.participantes ?? {}).filter(([id]) => id !== eu.id).map(([, p]) => p.nome)
  // a decisão fica presa ao projeto: depois de cobrar, a lista muda e não pode trocar o formulário no meio
  const [acoes] = useState(() => new Map(decisoesDeHoje(ps).map((d) => [d.x.i.id, d.acao])))
  const seguir = (t?: string) => { const f = t ? [...feitos, t] : feitos; setFeitos(f); if (k + 1 < ps.length) setK(k + 1); else fechar(f.join(' ') || undefined) }
  return (
    <JanelaCentral titulo={x.i.titulo} fechar={() => fechar(feitos.join(' ') || undefined)}>
      <div className="cc-fazer" key={x.i.id}>
        <p className="gs-mut">{ps.length > 1 ? `${k + 1} de ${ps.length} · ` : ''}{x.l.feito}% feito, devia estar em {x.l.previsto}% · {x.i.responsavel_nome || 'sem responsável'}</p>
        {!outros.length ? <EscolherResponsavel item={x.i} eu={eu} membros={membros} fechar={seguir} />
          : acoes.get(x.i.id) === 'simular' ? <OutroPrazo x={x} irmaos={projs.filter((y) => y.plano.id === x.plano.id)} eu={eu} fechar={seguir} />
          : <Cobranca x={x} eu={eu} para={outros} fechar={seguir} />}
      </div>
    </JanelaCentral>
  )
}
