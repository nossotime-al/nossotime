import { useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { useMeuPainel } from '../lib/meuPainel'
import { fechado, quando, type Item, type Membro, type Reuniao } from '../lib/modelo'
import {
  alternarFixado, anotarNaCentral, colocarNaCentral, csvHistorico, darCiente, diasPorEstado, faixaPadrao, jaNaCentral, lerDado, lerItem, lerReuniao,
  lerTela, mudarFaixa, mudouDesdeVisto, NOME_ESTADO, NOME_TIPO, ordemCentral, registrarLeituras, textoValor, tirarDaCentral,
  type CartaoCentral, type Estado, type Leitura, type TipoCentral,
} from '../lib/central'
import { useIndicador } from './banco/dados'
import { contaMeta, fraseMeta, indicadoresDeMeta, useMetas, type DadosMetas, type Indicador } from './Metas'
import { pedirSenha } from './PedirSenha'
import { entregarArquivo } from '../lib/entregarArquivo'
import { BancoPeca } from './banco/Banco'
import { CARTAO } from './banco/cartoes'
import { CARTAO_CAMPO, CartaoFormulario } from './banco/campo'
import { ehFormCampo } from '../lib/banco'
import './central.css'

/*
 * Central de monitoramento do chefe (dono 21/12, Modelo B escolhido 14h12 de Maceió):
 * três colunas (Péssimo, Regular e Bom); o cartão que muda pisca e passa de coluna; tocar abre o histórico completo
 * (gráfico desde que entrou, melhor e pior marca, tempo em cada estado, tudo o que aconteceu e a meta da gestão).
 * Lógica e gravação em src/lib/central.ts. Fica no botão "Central" do topo, logo depois da página 3.
 */

/** Os números dos dados públicos que podem entrar na central (os mesmos das Metas), já recortados pela área. */
export function useIndicadoresCentral(area: string | null): Indicador[] {
  const alfa = useIndicador<DadosMetas['alfa']>('alfabetizacao'), sc = useIndicador<DadosMetas['sc']>('siconfi')
  const ed = useIndicador<DadosMetas['ed']>('educacao_inep'), pn = useIndicador<DadosMetas['pn']>('pni')
  return useMemo(() => indicadoresDeMeta({ alfa, sc, ed, pn }).filter((i) => area == null || i.area === area), [alfa, sc, ed, pn, area])
}

/** Leitura de agora de cada cartão. */
function leituras(central: Record<string, CartaoCentral>, ind: Indicador[], itens: Item[], reunioes: Reuniao[]): Record<string, Leitura> {
  const r: Record<string, Leitura> = {}
  for (const c of Object.values(central)) {
    if (c.tipo === 'dado') { const i = ind.find((x) => x.id === c.ref); if (i && i.atual != null) r[c.id] = lerDado(c, i) }
    else if (c.tipo === 'item') { const i = itens.find((x) => x.id === c.ref); if (i) r[c.id] = lerItem(i) }
    else if (c.tipo === 'reuniao') { const x = reunioes.find((y) => y.id === c.ref); if (x) r[c.id] = lerReuniao(x) }
    // pente (exclusivo, fica a leitura do dia em que entrou) e tela (lida pelo LeitorTela) não passam por aqui
  }
  return r
}

/** Vigia (fica ligado no painel do chefe): grava cada mudança no histórico do cartão, mesmo com a central fechada. */
export function useVigiaCentral(liga: boolean, area: string | null, itens: Item[], reunioes: Reuniao[]) {
  const cfg = useMeuPainel()
  const ind = useIndicadoresCentral(area)
  const central = cfg.central
  useEffect(() => {
    if (!liga || !central || !Object.keys(central).length) return
    const t = setTimeout(() => registrarLeituras(central, leituras(central, ind, itens, reunioes)), 800)
    return () => clearTimeout(t)
  }, [liga, central, ind, itens, reunioes])
}

const COLUNAS: Estado[] = ['pes', 'reg', 'bom']
/** Cartão do painel na central: lê o próprio cartão (valor e alerta) e grava a mudança no histórico. */
function LeitorTela({ c }: { c: CartaoCentral }) {
  const fn = CARTAO[c.ref] ?? CARTAO_CAMPO[c.ref] ?? (ehFormCampo(c.ref) ? () => CartaoFormulario({ form: c.ref.slice(4) }) : undefined)
  const s = fn ? fn() : null
  const l = lerTela(s)
  useEffect(() => { if (s) registrarLeituras({ [c.id]: c }, { [c.id]: l }) }, [c, l.txt, l.e]) // eslint-disable-line react-hooks/exhaustive-deps
  return null
}
const cartaoDoEndereco = () => { const p = location.hash.slice(1).split('/'); return p[0] === 'painel' && p[1] === 'central' && p[2] ? decodeURIComponent(p[2]) : null }
const ICONE: Record<TipoCentral, string> = { dado: 'grafico', item: 'demandas', reuniao: 'reunioes', pente: 'busca', tela: 'painel' }
const nomeCurto = (eu: Membro) => (eu.nome || '').trim().split(/\s+/)[0] || 'Você'
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })
const dataHora = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function Central({ eu, itens, reunioes, ir, area, podeMetas }: { eu: Membro; itens: Item[]; reunioes: Reuniao[]; ir: (h: string) => void; area: string | null; podeMetas: boolean }) {
  const cfg = useMeuPainel()
  const central = cfg.central ?? {}
  const ind = useIndicadoresCentral(area)
  const [filtro, setFiltro] = useState<TipoCentral | 'todos'>('todos')
  // o cartão aberto fica no endereço (#painel/central/{id}): virar a tela ou voltar no navegador não perde o lugar
  const [aberto, setAbertoEstado] = useState<string | null>(() => cartaoDoEndereco())
  useEffect(() => { const f = () => setAbertoEstado(cartaoDoEndereco()); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const setAberto = (id: string | null) => { location.hash = id ? '#painel/central/' + id : '#painel/central' }
  const [add, setAdd] = useState(false)
  const todos = Object.values(central)
  const lista = todos.filter((c) => filtro === 'todos' || c.tipo === filtro)
  const estadoDe = (c: CartaoCentral): Estado => c.ultimo?.e ?? 'reg'
  const contar = (t: TipoCentral) => todos.filter((c) => c.tipo === t).length
  const mudaram = todos.filter(mudouDesdeVisto).length
  const quem = nomeCurto(eu)
  const cartao = aberto ? central[aberto] : null
  if (cartao) return <Historico c={cartao} ind={ind.find((i) => i.id === cartao.ref)} item={itens.find((i) => i.id === cartao.ref)} reuniao={reunioes.find((r) => r.id === cartao.ref)} quem={quem} voltar={() => setAberto(null)} ir={ir} podeMetas={podeMetas} />
  return (
    <div className="ct">
      <div className="ct-cab">
        <div className="ct-tit">
          <h1>Central de monitoramento</h1>
          <p>Tudo o que você acompanha na gestão: dados públicos, atas e monitoramentos. Quando algo muda, o cartão pisca e muda de coluna até você dar ciente.</p>
        </div>
        <div className="ct-acoes">
          {mudaram > 0 && <span className="ct-mudaram"><i />{mudaram} {mudaram === 1 ? 'mudou' : 'mudaram'} desde a sua última visita</span>}
          <button className="primario" onClick={() => setAdd(true)}><Icone n="mais" t={18} />Colocar na central</button>
        </div>
      </div>
      <div className="ct-filtros" role="tablist" aria-label="Filtrar">
        {(['todos', 'dado', 'reuniao', 'item', ...(contar('pente') ? ['pente'] as const : []), ...(contar('tela') ? ['tela'] as const : [])] as const).map((f) => <button key={f} role="tab" aria-selected={filtro === f} className={filtro === f ? 'on' : ''} onClick={() => setFiltro(f)}>
          {f === 'todos' ? 'Todos' : f === 'dado' ? 'Dados públicos' : f === 'reuniao' ? 'Atas e reuniões' : f === 'pente' ? 'Pente-fino' : f === 'tela' ? 'Cartões do painel' : 'Monitoramentos e comandos'} · {f === 'todos' ? todos.length : contar(f)}</button>)}
      </div>
      {!todos.length ? <div className="ct-vazio"><Icone n="olho" t={34} /><b>A sua central ainda está vazia</b><p>Toque em “Colocar na central” e escolha um dado público, um monitoramento ou uma reunião. Daí em diante tudo o que acontecer com ele fica guardado aqui.</p><button className="primario" onClick={() => setAdd(true)}><Icone n="mais" t={18} />Colocar na central</button></div>
        : <div className="ct-cols">
          {COLUNAS.map((e) => { const l = lista.filter((c) => estadoDe(c) === e).sort(ordemCentral); return (
            <section key={e} className={'ct-col ct-' + e} aria-label={NOME_ESTADO[e]}>
              <h2><span>{NOME_ESTADO[e].toUpperCase()}</span><b>{l.length}</b></h2>
              {!l.length && <p className="ct-col-vazia">Nada {e === 'bom' ? 'bom' : e === 'reg' ? 'regular' : 'péssimo'} agora.</p>}
              {l.map((c) => <Cartao key={c.id} c={c} abrir={() => setAberto(c.id)} quem={quem} />)}
            </section>) })}
        </div>}
      {todos.filter((c) => c.tipo === 'tela').map((c) => <LeitorTela key={c.id} c={c} />)}
      {add && <Colocar fechar={() => setAdd(false)} central={central} ind={ind} itens={itens} reunioes={reunioes} quem={quem} />}
    </div>
  )
}

function Cartao({ c, abrir, quem }: { c: CartaoCentral; abrir: () => void; quem: string }) {
  const mudou = mudouDesdeVisto(c)
  const de = c.visto && c.ultimo && c.visto.e !== c.ultimo.e ? c.visto.e : null
  const ref = c.tipo === 'dado' && c.faixa ? `Bom ${c.sentido === 'descer' ? 'até' : 'a partir de'} ${textoValor(c, c.faixa.bom)} · Péssimo ${c.sentido === 'descer' ? 'acima de' : 'abaixo de'} ${textoValor(c, c.faixa.pes)}` : c.origem
  return (
    <div className={'ct-c' + (mudou ? ' pisca pisca-' + (c.ultimo?.e ?? 'reg') : '') + (c.fixado ? ' fixo' : '')} role="button" tabIndex={0} onClick={abrir} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrir() } }} aria-label={`${c.nome}: ${c.ultimo?.txt ?? ''}. Abrir o histórico`}>
      <div className="ct-c-top">
        {c.fixado ? <span className="ct-fix"><Icone n="fixar" t={14} />Fixado</span> : <span className="ct-tag"><Icone n={ICONE[c.tipo]} t={14} />{NOME_TIPO[c.tipo]}</span>}
        <button className={'ct-pino' + (c.fixado ? ' on' : '')} title={c.fixado ? 'Tirar do topo' : 'Fixar no topo'} aria-label={c.fixado ? 'Tirar do topo' : 'Fixar no topo'} onClick={(e) => { e.stopPropagation(); alternarFixado(c.id, quem) }}><Icone n="fixar" t={16} /></button>
      </div>
      <div className="ct-c-meio">
        <b className="ct-nome">{c.nome}</b>
        <strong className="ct-valor">{c.ultimo?.txt ?? '—'}</strong>
      </div>
      <small className="ct-ref">{ref}</small>
      {mudou && <div className="ct-mudou" onClick={(e) => e.stopPropagation()}>
        <span>{de ? `${de === 'pes' || (de === 'reg' && c.ultimo?.e === 'bom') ? 'Subiu' : 'Desceu'} de ${NOME_ESTADO[de]}` : `Era ${c.visto?.txt}`} · {dataHora(c.ultimo!.em)}</span>
        <button className="mini" onClick={() => darCiente(c.id, quem)}>Ciente</button>
      </div>}
    </div>
  )
}

/* ------------------------------------------------------------------ colocar */
function Colocar({ fechar, central, ind, itens, reunioes, quem }: { fechar: () => void; central: Record<string, CartaoCentral>; ind: Indicador[]; itens: Item[]; reunioes: Reuniao[]; quem: string }) {
  const [aba, setAba] = useState<TipoCentral>('dado')
  const [busca, setBusca] = useState('')
  const [feito, setFeito] = useState('')
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => { caixa.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [fechar])
  const b = busca.trim().toLowerCase()
  const ok = (t: string) => !b || t.toLowerCase().includes(b)
  const linhas: { ref: string; t: string; s: string; pronto: boolean; por: () => void }[] =
    aba === 'dado' ? ind.filter((i) => ok(i.nome)).map((i) => ({ ref: i.id, t: i.nome, s: `${i.grupo} · ${i.fonte}${i.atual != null ? ' · hoje ' + i.atual.toLocaleString('pt-BR', { maximumFractionDigits: i.casas }) + i.u : ' · aguardando coleta'}`, pronto: i.atual != null,
      por: () => { const f = faixaPadrao(i); const base = { tipo: 'dado' as const, ref: i.id, nome: i.nome, origem: `${i.grupo} · ${i.fonte}`, u: i.u, casas: i.casas, sentido: i.sentido, faixa: f }; colocarNaCentral(base, lerDado(base as CartaoCentral, i), quem) } }))
    : aba === 'item' ? itens.filter((i) => !fechado(i) && ok(i.titulo)).sort((a, b2) => b2.criado_em - a.criado_em).slice(0, 60).map((i) => ({ ref: i.id, t: i.titulo, s: `${i.formato === 'simples' ? (i.tipo === 'comando' ? 'Comando' : 'Tarefa') : i.formato === 'obra' ? 'Obra' : 'Monitoramento'} · prazo ${data(i.prazo)}${i.responsavel_nome ? ' · ' + i.responsavel_nome : ''}`, pronto: true,
      por: () => { colocarNaCentral({ tipo: 'item', ref: i.id, nome: i.titulo, origem: `Prazo ${data(i.prazo)}${i.responsavel_nome ? ' · ' + i.responsavel_nome : ''}` }, lerItem(i), quem) } }))
    : [...reunioes].filter((r) => ok(r.assunto)).sort((a, b2) => b2.quando - a.quando).slice(0, 60).map((r) => ({ ref: r.id, t: r.assunto, s: `${quando(r.quando)} · ${r.status === 'encerrada' ? (r.ata?.texto ? 'com ata' : 'sem ata') : r.status === 'ativa' ? 'acontecendo' : 'marcada'}`, pronto: true,
      por: () => { colocarNaCentral({ tipo: 'reuniao', ref: r.id, nome: r.assunto, origem: `Reunião de ${data(r.quando)}` }, lerReuniao(r), quem) } }))
  return (
    <div className="ct-fundo" onClick={fechar}>
      <div className="ct-janela" role="dialog" aria-modal="true" aria-labelledby="ct-add-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <div className="ct-janela-cab"><h2 id="ct-add-t">Colocar na central</h2><button className="quieto" onClick={fechar} aria-label="Fechar"><Icone n="fechar" t={20} /></button></div>
        <div className="ct-filtros">
          {(['dado', 'reuniao', 'item'] as const).map((t) => <button key={t} className={aba === t ? 'on' : ''} onClick={() => { setAba(t); setBusca('') }}>{t === 'dado' ? 'Dados públicos' : t === 'reuniao' ? 'Atas e reuniões' : 'Monitoramentos e comandos'}</button>)}
        </div>
        <input className="ct-busca" placeholder="Procurar pelo nome" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Procurar" />
        {feito && <p className="ct-feito" role="status">{feito}</p>}
        <div className="ct-lista">
          {!linhas.length && <p className="ct-col-vazia">{aba === 'dado' ? 'Os números aparecem depois da primeira coleta dos dados públicos.' : 'Nada para mostrar aqui.'}</p>}
          {linhas.map((l) => { const ja = Boolean(jaNaCentral(central, aba, l.ref)); return (
            <div key={l.ref} className="ct-li"><span><b>{l.t}</b><small>{l.s}</small></span>
              <button className={ja ? 'mini quieto' : 'mini primario'} disabled={ja || !l.pronto} onClick={() => { l.por(); setFeito(`“${l.t}” entrou na central.`) }}>{ja ? 'Já está' : 'Colocar'}</button></div>) })}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ histórico */
function Grafico({ c, meta }: { c: CartaoCentral; meta?: number }) {
  const ps = c.pontos ?? []
  if (ps.length < 2) return <p className="ct-col-vazia">O gráfico aparece quando o número mudar pela primeira vez. Cada mudança vira um ponto aqui.</p>
  const W = 860, x0 = 52, y0 = 12, yh = 210, H = y0 + yh + 8
  const vs = ps.map((p) => p.v)
  const extras = [...(c.faixa ? [c.faixa.bom, c.faixa.pes] : []), ...(meta != null ? [meta] : [])]
  let mn = Math.min(...vs, ...extras), mx = Math.max(...vs, ...extras)
  const folga = (mx - mn) * 0.15 || Math.abs(mx) * 0.1 || 1; mn -= folga; mx += folga
  const t0 = ps[0].em, t1 = ps[ps.length - 1].em
  const X = (t: number) => x0 + ((t - t0) / Math.max(1, t1 - t0)) * (W - x0 - 12)
  const Y = (v: number) => y0 + ((mx - v) / (mx - mn)) * yh
  const cor: Record<Estado, string> = { bom: 'var(--ct-bom)', reg: 'var(--ct-reg)', pes: 'var(--ct-pes)' }
  const fx = c.faixa, sub = c.sentido !== 'descer'
  const faixas = fx ? (sub ? [[mx, fx.bom, 'bom'], [fx.bom, fx.pes, 'reg'], [fx.pes, mn, 'pes']] : [[mx, fx.pes, 'pes'], [fx.pes, fx.bom, 'reg'], [fx.bom, mn, 'bom']]) as [number, number, Estado][] : []
  // as marcas do eixo são as próprias faixas (bom e péssimo); sem faixa, três alturas
  const marcas = fx ? [fx.bom, fx.pes] : [mn + (mx - mn) * 0.1, (mn + mx) / 2, mx - (mx - mn) * 0.1]
  return (
    <svg className="ct-graf" viewBox={`0 0 ${W} ${H + 26}`} role="img" aria-label={`Gráfico de ${c.nome}, de ${data(t0)} até ${data(t1)}`}>
      {faixas.map(([a, b2, e]) => { const ya = Y(Math.min(mx, Math.max(mn, a))), yb = Y(Math.min(mx, Math.max(mn, b2))); return yb > ya ? <rect key={e} x={x0} y={ya} width={W - x0 - 12} height={yb - ya} fill={cor[e]} opacity={0.12} /> : null })}
      {marcas.map((m) => <text key={m} x={x0 - 8} y={Y(m) + 4} textAnchor="end" className="ct-graf-t">{textoValor(c, m)}</text>)}
      {meta != null && <><line x1={x0} x2={W - 12} y1={Y(meta)} y2={Y(meta)} stroke="var(--ouro)" strokeDasharray="5 5" strokeWidth={1.5} /><text x={W - 14} y={Y(meta) - 6} textAnchor="end" className="ct-graf-t ct-graf-meta">Meta da gestão {textoValor(c, meta)}</text></>}
      <polyline points={ps.map((p) => `${X(p.em)},${Y(p.v)}`).join(' ')} fill="none" stroke="var(--texto)" strokeWidth={2.2} />
      {ps.map((p, k) => <circle key={k} cx={X(p.em)} cy={Y(p.v)} r={k === ps.length - 1 ? 6 : 3.5} fill={cor[p.e]} stroke={k === ps.length - 1 ? 'var(--cartao)' : 'none'} strokeWidth={2} />)}
      <text x={x0} y={H + 20} className="ct-graf-t">{data(t0)}</text>
      <text x={W - 12} y={H + 20} textAnchor="end" className="ct-graf-t">{data(t1)}</text>
    </svg>
  )
}

function Historico({ c, ind, item, reuniao, quem, voltar, ir, podeMetas }: { c: CartaoCentral; ind?: Indicador; item?: Item; reuniao?: Reuniao; quem: string; voltar: () => void; ir: (h: string) => void; podeMetas: boolean }) {
  const metas = useMetas()
  const meta = c.tipo === 'dado' && ind ? metas?.[ind.id] : undefined
  const [faixa, setFaixa] = useState(false)
  const ps = c.pontos ?? []
  const melhor = ps.length ? ps.reduce((a, p) => ((c.sentido === 'descer' ? p.v < a.v : p.v > a.v) ? p : a)) : null
  const pior = ps.length ? ps.reduce((a, p) => ((c.sentido === 'descer' ? p.v > a.v : p.v < a.v) ? p : a)) : null
  const dias = diasPorEstado(c)
  const mudou = mudouDesdeVisto(c)
  const est = c.ultimo?.e ?? 'reg'
  // baixar passa por entregarArquivo (no iPhone o download por link não fazia nada; trava em scripts/travas.mjs)
  const baixar = () => void entregarArquivo(new Blob([csvHistorico(c)], { type: 'text/csv;charset=utf-8' }), `historico-${c.nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.csv`, 'text/csv', { baixar: true })
  const comando = () => {
    const desc = `${c.nome}: hoje ${c.ultimo?.txt ?? ''} (${NOME_ESTADO[est]}). Pedido a partir da Central de monitoramento.`
    try { sessionStorage.setItem('pre_item', JSON.stringify({ titulo: `Melhorar: ${c.nome}`.slice(0, 80), descricao: desc })) } catch { /* modo anônimo */ }
    anotarNaCentral(c.id, 'comando', `${quem} abriu um comando a partir deste cartão`)
    ir('#novo')
  }
  const tirar = async () => { if (await pedirSenha(`Tirar “${c.nome}” da central. O histórico dele é apagado.`)) { tirarDaCentral(c.id); voltar() } }
  const abrirOrigem = () => ir(c.tipo === 'item' ? '#item/' + c.ref : c.tipo === 'reuniao' ? '#reuniao/' + c.ref : c.tipo === 'pente' ? '#pentefino' : c.tipo === 'tela' ? '#painel' : '#dados/' + (ind?.painel ?? 'ibge'))
  return (
    <div className="ct ct-hist">
      <button className="link ct-voltar" onClick={voltar}><Icone n="voltar" t={16} />Voltar à central</button>
      <div className="ct-cab">
        <div className="ct-tit">
          {c.fixado && <span className="ct-fix"><Icone n="fixar" t={14} />Fixado na central</span>}
          <h1>{c.nome}</h1>
          <p>{NOME_TIPO[c.tipo]} · {c.origem} · acompanhado desde {data(c.em)}</p>
        </div>
        <div className="ct-acoes">
          <button className={c.fixado ? 'ct-on' : ''} onClick={() => alternarFixado(c.id, quem)}><Icone n="fixar" t={16} />{c.fixado ? 'Fixado' : 'Fixar'}</button>
          {c.tipo === 'dado' && podeMetas && <button onClick={() => { anotarNaCentral(c.id, 'meta', `${quem} abriu as metas da gestão para este dado`); ir('#dados/metas') }}><Icone n="alvo" t={16} />{meta ? 'Mudar meta da gestão' : 'Virar meta da gestão'}</button>}
          <button onClick={comando}><Icone n="enviar" t={16} />Gerar comando</button>
          <button onClick={baixar}><Icone n="baixar" t={16} />Baixar histórico</button>
          {mudou && <button className="primario" onClick={() => darCiente(c.id, quem)}>Ciente</button>}
        </div>
      </div>
      <div className="ct-hcorpo">
        <div>
          <div className="ct-box">
            <div className="ct-box-cab"><div><h2>Histórico completo</h2>{c.faixa && <p>Fundo verde = Bom, amarelo = Regular, vermelho = Péssimo.</p>}</div><span className={'ct-est ct-est-' + est}><i />{NOME_ESTADO[est]}</span></div>
            {c.tipo === 'dado' ? <Grafico c={c} meta={meta?.meta} /> : <div className="ct-agora"><strong>{c.ultimo?.txt ?? '—'}</strong><button className="link" onClick={abrirOrigem}>Abrir {c.tipo === 'item' ? 'o cartão' : c.tipo === 'pente' ? 'o pente-fino' : c.tipo === 'tela' ? 'o painel' : 'a reunião'}</button></div>}
            {c.tipo === 'tela' && <BancoPeca id={c.ref} />}
            <div className="ct-num">
              <div><small>Hoje</small><b className={'ct-t-' + est}>{c.ultimo?.txt ?? '—'}</b></div>
              <div><small>Quando entrou</small><b>{c.entrada != null && c.tipo === 'dado' ? textoValor(c, c.entrada) : (c.eventos ?? []).at(-1)?.txt.match(/partida (.*) \(/)?.[1] ?? '—'}</b></div>
              {c.tipo === 'dado' && <><div><small>Melhor marca</small><b>{melhor ? textoValor(c, melhor.v) : '—'}</b>{melhor && <small>{data(melhor.em)}</small>}</div>
                <div><small>Pior marca</small><b>{pior ? textoValor(c, pior.v) : '—'}</b>{pior && <small>{data(pior.em)}</small>}</div></>}
              <div className="ct-dias"><small>Tempo em cada estado</small><b>{(['bom', 'reg', 'pes'] as Estado[]).filter((e) => dias[e] >= 0.5 || e === est).map((e) => <span key={e} className={'ct-t-' + e}>{NOME_ESTADO[e]} {Math.max(1, Math.round(dias[e]))} {Math.max(1, Math.round(dias[e])) === 1 ? 'dia' : 'dias'}</span>)}</b></div>
            </div>
            {c.tipo === 'dado' && <div className="ct-faixa-l"><button className="link" onClick={() => setFaixa((v) => !v)}><Icone n="config" t={15} />Faixas de bom, regular e péssimo</button>
              {faixa && ind && <Faixas c={c} ind={ind} fechar={() => setFaixa(false)} />}</div>}
          </div>
          {c.tipo === 'dado' && ind && <div className="ct-box ct-meta">
            <h2>Meta da gestão</h2>
            {meta ? (() => { const m = contaMeta(meta, ind.atual, ind.sentido); return <div className="ct-meta-l"><b>{textoValor(c, meta.meta)} até {meta.ate}</b>
              <div className="ct-meta-trilha"><div className={'ct-tr ct-tr-' + m.sit}><i style={{ width: `${Math.max(3, m.p * 100)}%` }} />{m.sit !== 'ok' && m.sit !== 'sem' && <s style={{ left: `${m.tempo * 100}%` }} title="Onde a meta devia estar hoje" />}</div><small>{fraseMeta(ind, meta).replace(/^./, (l) => l.toUpperCase())}. A linha mostra onde a meta devia estar hoje.</small></div>
              <span className={'ct-est ct-est-' + (m.sit === 'ok' || m.sit === 'rumo' ? 'bom' : m.sit === 'atras' ? 'pes' : 'reg')}><i />{m.sit === 'ok' ? 'Alcançada' : m.sit === 'rumo' ? 'No rumo' : m.sit === 'atras' ? 'Atrasada' : 'Sem dado'}</span></div> })()
              : <p className="ct-col-vazia">Este dado ainda não tem meta da gestão.{podeMetas ? ' Toque em “Virar meta da gestão” para pôr uma.' : ' Quem põe as metas é o Gabinete.'}</p>}
          </div>}
          {item && c.tipo === 'item' && <p className="ct-dica">Comando: {item.titulo} · prazo {data(item.prazo)}{item.responsavel_nome ? ' · responsável ' + item.responsavel_nome : ''}</p>}
          {reuniao?.ata?.texto && <div className="ct-box"><h2>O que a ata registrou</h2><p className="ct-ata">{reuniao.ata.texto}</p></div>}
        </div>
        <div className="ct-box ct-eventos">
          <h2>Tudo o que aconteceu</h2>
          <p>Valores, mudanças de estado, ciente, fixar, comandos e metas, do mais novo para o mais antigo.</p>
          {(c.eventos ?? []).map((e, k) => <div key={k} className="ct-ev"><i className={'ct-p ct-p-' + (e.e ?? e.t)} /><div><b>{e.txt}</b><small>{dataHora(e.em)}</small></div></div>)}
          <button className="link perigo quieto ct-tirar" onClick={() => void tirar()}>Tirar da central</button>
        </div>
      </div>
    </div>
  )
}

function Faixas({ c, ind, fechar }: { c: CartaoCentral; ind: Indicador; fechar: () => void }) {
  const f = c.faixa ?? faixaPadrao(ind)
  const [sentido, setSentido] = useState<'subir' | 'descer'>(c.sentido ?? ind.sentido)
  const [bom, setBom] = useState(String(f.bom).replace('.', ','))
  const [pes, setPes] = useState(String(f.pes).replace('.', ','))
  const nb = Number(bom.replace(',', '.')), np = Number(pes.replace(',', '.'))
  const valido = Number.isFinite(nb) && Number.isFinite(np) && bom !== '' && pes !== '' && (sentido === 'subir' ? nb >= np : nb <= np)
  return (
    <div className="ct-faixas">
      <label>Melhorar é<select value={sentido} onChange={(e) => setSentido(e.target.value as 'subir' | 'descer')}><option value="subir">subir o número</option><option value="descer">baixar o número</option></select></label>
      <label>Bom {sentido === 'subir' ? 'a partir de' : 'até'}<input inputMode="decimal" value={bom} onChange={(e) => setBom(e.target.value)} />{ind.u}</label>
      <label>Péssimo {sentido === 'subir' ? 'abaixo de' : 'acima de'}<input inputMode="decimal" value={pes} onChange={(e) => setPes(e.target.value)} />{ind.u}</label>
      {!valido && <small className="ct-erro">{sentido === 'subir' ? 'O “bom” precisa ser maior ou igual ao “péssimo”.' : 'O “bom” precisa ser menor ou igual ao “péssimo”.'}</small>}
      <button className="mini primario" disabled={!valido} onClick={() => { mudarFaixa(c.id, { bom: nb, pes: np }, sentido, c); fechar() }}>Guardar</button>
    </div>
  )
}
