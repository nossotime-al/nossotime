/*
 * Central, aba Histórico (dono 27/12 13h: "ter um histórico das metas, ter por ano um mapa disso"; modelo escolhido: "A", a estrada).
 * Cada área é uma estrada que atravessa o ano; cada meta concluída é uma parada, com o resultado; as que ainda andam aparecem vazias no
 * dia do prazo. Embaixo, os anos e o mandato inteiro. O Secretário abre no ciclo dele; o histórico da pasta segue com qualquer chefe.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Icone } from '../icones'
import { ehChefe, type Membro } from '../lib/modelo'
import type { Plano } from '../lib/plano'
import { anosDe, arrumarFaixa, cicloDeQuem, contarRes, doAno, faixasDe, fraseDoAno, noPeriodo, NOME_RES, periodoInteiro, recortar, type MetaNoMapa, type Periodo } from '../lib/conclusao'
import { useCiclos, useMetasDaGestao } from '../lib/historico'
import { FilmeGestao } from './FilmeGestao'
import { LivroGestao } from './LivroGestao'
import { Ajuda } from './Ajuda'
import { MetaConcluida } from './ConcluirMeta'
import { CenaDaCentral, useCenaDaAba } from './inicio/CenaMetas'
import { Paginas, useTelaFixa } from './TelaFixa'
import './concluir.css'

const DIA = 864e5
const nomeRes = (m: MetaNoMapa) => (m.res === 'aberta' ? 'Em andamento' : NOME_RES[m.res])
const diaMes = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }).replace(/\./g, '')
const Marca = ({ r }: { r: MetaNoMapa['res'] }) => <svg viewBox="0 0 20 20" aria-hidden="true">{r === 'cumprida' ? <path d="M5 10.500l3.500 3.500L15 6.500" /> : r === 'nao' ? <path d="M6 6l8 8M14 6l-8 8" /> : r === 'parte' ? <path className="meia" d="M10 4a6 6 0 010 12z" /> : null}</svg>

/** Marcas do tempo em cima: os meses do ano ou os anos do mandato. */
function marcas(p: Periodo): { t: number; nome: string }[] {
  const l: { t: number; nome: string }[] = [], d = new Date(p.ini), passo = p.ano ? 1 : 12
  d.setDate(1); d.setHours(0, 0, 0, 0); if (!p.ano) d.setMonth(0)
  for (; d.getTime() < p.fim && l.length < 14; d.setMonth(d.getMonth() + passo)) l.push({ t: Math.max(p.ini, d.getTime()), nome: p.ano ? d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '') : String(d.getFullYear()) })
  return l
}
function Estradas({ metas, p, abrir }: { metas: MetaNoMapa[]; p: Periodo; abrir: (m: MetaNoMapa) => void }) {
  const regua = useRef<HTMLDivElement>(null), [W, setW] = useState(0), [tocada, setTocada] = useState<string | null>(null)
  useLayoutEffect(() => { const r = regua.current; if (!r) return; const f = () => setW(r.clientWidth); f(); const o = new ResizeObserver(f); o.observe(r); return () => o.disconnect() }, [])
  const pos = (t: number) => ((t - p.ini) / (p.fim - p.ini)) * 100, ms = marcas(p), agora = Date.now()
  return (
    <div className="hq-mapa">
      <div className="hq-tempo" aria-hidden="true"><span /><div ref={regua}>{ms.map((x) => <small key={x.t} style={{ left: `${pos(x.t)}%` }}>{x.nome}</small>)}</div></div>
      <Paginas niveis={1} nome="Páginas do histórico"><div className="hq-faixas">{faixasDe(metas).map((f) => {
        const lugar = arrumarFaixa(f.metas.map((m) => ({ x: (pos(m.quando) / 100) * W, texto: m.titulo.length > m.valor.length ? m.titulo : m.valor })), W)
        let de = 0, g = 8
        return (
          <section key={f.nome} className={'hq-faixa' + (lugar.some((x) => x.lado === 'baixo') ? '' : ' alta')} aria-label={f.nome}><h3>{f.nome}</h3>
            <div className="hq-via">{ms.map((x) => <i key={x.t} className="mes" style={{ left: `${pos(x.t)}%` }} />)}{agora > p.ini && agora < p.fim && <i className="hoje" style={{ left: `${pos(agora)}%` }} />}
              {f.metas.map((m) => { const x = pos(m.quando), s = { left: `${de}%`, width: `${Math.max(0, x - de)}%`, '--g': `${g}px` } as CSSProperties; de = x; if (m.res === 'cumprida') g = Math.min(18, g + 3); return <i key={m.id} className={`trecho r-${m.res}`} style={s} /> })}
              {f.metas.map((m, k) => { const l = lugar[k], aqui = tocada === m.id; return (
                <button key={m.id} type="button" className={`hq-parada r-${m.res}${l.lado ? '' : ' so'}`} style={{ left: `${pos(m.quando)}%` }} onClick={() => abrir(m)} onPointerEnter={() => setTocada(m.id)} onPointerLeave={() => setTocada(null)} onFocus={() => setTocada(m.id)} onBlur={() => setTocada(null)}
                  aria-label={`${m.titulo}. ${nomeRes(m)}, ${m.valor}, ${diaMes(m.quando)}. Abrir`}>
                  <span className="bola"><Marca r={m.res} /></span>
                  {(l.lado || aqui) && <span className={`nome ${l.lado ?? 'cima solto'}`} style={l.lado ? { left: l.ini - l.x, width: l.larg, textAlign: l.alinha } : undefined}><b>{m.titulo}</b><small>{m.valor}</small></span>}
                </button>) })}
            </div>
          </section>)
      })}</div></Paginas>
    </div>
  )
}
/** Tela estreita: uma meta embaixo da outra. */
const Lista = ({ metas, abrir }: { metas: MetaNoMapa[]; abrir: (m: MetaNoMapa) => void }) => (
  <div className="hq-lista">{[...metas].reverse().map((m) => <button key={m.id} type="button" className={`r-${m.res}`} onClick={() => abrir(m)}><span className="bola"><Marca r={m.res} /></span><span><b>{m.titulo}</b><small>{nomeRes(m)}, {m.valor}. {diaMes(m.quando)}. {m.faixa}</small></span></button>)}</div>
)

export function CentralHistorico({ eu, planos, topo, nomeOrg, aberta, abrir, sair, irMeta, aoFrase }: { eu: Membro; planos: Plano[]; topo: boolean; nomeOrg: string; /** meta concluída aberta */ aberta?: string; abrir: (id: string) => void; sair: () => void; irMeta: (id: string) => void; /** a frase do ano vai no alto da Central */ aoFrase: (f: [string, string] | null) => void }) {
  const ciclos = useCiclos(), { metas, mapa, lendo } = useMetasDaGestao(planos, topo, nomeOrg), fixa = useTelaFixa(), { cena, verTudo, volta } = useCenaDaAba()
  const [qualCiclo, setQual] = useState<string | null>(null), [escolhido, setEscolhido] = useState<string | null>(null), [obra, setObra] = useState<'filme' | 'livro' | null>(null)
  const ciclo = qualCiclo === 'todos' ? undefined : ciclos.find((c) => c.id === qualCiclo) ?? cicloDeQuem(ciclos, eu.id)
  const quandos = useMemo(() => mapa.filter((m) => m.res !== 'aberta').map((m) => m.quando), [mapa])
  const anos = anosDe(quandos, ciclo), k = escolhido && (escolhido === 'tudo' || anos.includes(Number(escolhido))) ? escolhido : String(anos[anos.length - 1])
  const p = k === 'tudo' ? periodoInteiro(quandos, ciclo) : recortar(doAno(Number(k)), ciclo)
  const l = noPeriodo(mapa, p), n = contarRes(l), inteiro = ciclo ? (topo ? 'Todo o mandato' : 'Todo o ciclo') : 'Tudo'
  const ver = (m: MetaNoMapa) => { if (m.res !== 'aberta') abrir(m.id); else if (planos.some((x) => x.id === m.id)) irMeta(m.id) }
  // "id~f1" é a fase 1 de uma meta que continuou
  const [pidAberto, fase] = (aberta ?? '').split('~'), guardada = aberta ? metas.find((x) => x.p.id === pidAberto && (fase ? x.p.fases?.[fase] : x.p.conclusao)) : undefined
  const frase = fraseDoAno(l, k === 'tudo' ? (ciclo ? (topo ? 'No mandato' : 'No ciclo') : 'Até hoje') : `Em ${k}`)
  const resto = [n.parte && `${n.parte} em parte`, n.nao && `${n.nao} não ${n.nao === 1 ? 'cumprida' : 'cumpridas'}`, n.aberta && `${n.aberta} em andamento`].filter(Boolean).join(', ')
  const alto = lendo ? 'Lendo as metas de cada secretaria…' : frase, apoio = `${resto ? `${resto.charAt(0).toUpperCase()}${resto.slice(1)}. ` : ''}${l.length ? 'Toque numa meta para ver como foi.' : 'A meta concluída aparece aqui, com o resultado e as fotos.'}`
  useEffect(() => { aoFrase([alto, apoio]) }, [alto, apoio, aoFrase])
  useEffect(() => () => aoFrase(null), [aoFrase])
  const escolher = <>
    {anos.map((a) => <button key={a} type="button" aria-pressed={k === String(a)} onClick={() => setEscolhido(String(a))}>{a}</button>)}
    {(anos.length > 1 || ciclo) && <button type="button" aria-pressed={k === 'tudo'} onClick={() => setEscolhido('tudo')}>{inteiro}</button>}
  </>
  const quem = ciclos.length > 0 && <label className="hq-ciclo"><span>Período de</span><select value={qualCiclo === 'todos' ? 'todos' : ciclo?.id ?? 'todos'} onChange={(e) => { setQual(e.target.value); setEscolhido(null) }}>
    {[...ciclos].reverse().map((c) => <option key={c.id} value={c.id}>{c.uid === eu.id ? 'Meu ciclo' : c.nome}, {new Date(c.inicio).getFullYear()} a {c.fim ? new Date(c.fim).getFullYear() : 'hoje'}</option>)}<option value="todos">Todos os chefes</option></select></label>
  // o filme e o livro deste período: um ano, o ciclo do chefe ou tudo
  const temLivro = !lendo && l.some((m) => m.res !== 'aberta'), abrirLivro = temLivro && <span className="hq-obras"><button type="button" className="gs-sec hq-livro" onClick={() => setObra('filme')}><Icone n="video" t={18} />Filme<Ajuda chave="g8-filme-abrir" /></button><button type="button" className="gs-sec hq-livro" onClick={() => setObra('livro')}><Icone n="livro" t={18} />Livro<Ajuda chave="g8-livro-abrir" /></button></span>
  if (obra && temLivro) { const x = { eu, metas, mapa, p, chave: `${ciclo?.id ?? 'todos'}_${k}`, periodo: k === 'tudo' ? `${new Date(p.ini).getFullYear()} a ${new Date(p.fim).getFullYear()}` : k, lugar: nomeOrg, voltar: () => setObra(null) }; return obra === 'livro' ? <LivroGestao {...x} quem={ciclo?.nome ?? ''} /> : <FilmeGestao {...x} /> }
  const janela = guardada && <MetaConcluida key={aberta} p={guardada.p} fase={fase} org={guardada.org} chefe={ehChefe(eu.tipo)} sair={sair} voltou={irMeta} />
  if (cena && l.length) return <>
    <CenaDaCentral vista={cena} chave={`historico|${k}|${ciclo?.id ?? ''}`} agir={(i) => { const m = l.find((x) => x.id === i.k); if (m) ver(m) }}
      itens={[...l].reverse().sort((a, b) => Number(a.res === 'aberta') - Number(b.res === 'aberta')).map((m) => ({ k: m.id, nome: m.titulo, valor: m.valor, detalhe: `${nomeRes(m)}, ${diaMes(m.quando)}`, tom: m.res === 'cumprida' ? 'bom' : m.res === 'nao' ? 'ruim' : m.res === 'parte' ? 'atencao' : '', seta: '', acao: m.res === 'aberta' ? 'Entrar na meta' : 'Ver como foi', lido: { u: 'n', prev: {}, frase: `${m.faixa}. ${frase}` } }))}>
      <span className="hq-anos">{escolher}</span>{quem}{abrirLivro}<button type="button" onClick={verTudo}>Ver o mapa do ano</button>
    </CenaDaCentral>{janela}
  </>
  return (
    <div className="hq">
      {volta}
      {l.length ? (fixa ? <Estradas metas={l} p={{ ...p, fim: Math.max(p.fim, p.ini + DIA) }} abrir={ver} /> : <Lista metas={l} abrir={ver} />) : <div className="hq-vazio"><Icone n="alvo" t={34} /></div>}
      <div className="hq-pe"><div className="hq-anos" role="group" aria-label="Ano">{escolher}</div>{quem}{abrirLivro}</div>
      {janela}
    </div>
  )
}
