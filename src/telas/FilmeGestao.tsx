/*
 * O filme da gestão (dono 27/12 13h e 28/12 0h00, modelo B, as fotos na tela toda). Abre pelo Histórico da Central, no período que está na
 * tela. As mesmas cenas passam sozinhas, com música, ou uma a uma, na apresentação. O chefe escolhe as metas e as fotos, muda os textos e
 * baixa em vídeo ou em PDF. Contas em src/lib/filmeDoAno.ts, desenho em src/lib/desenhoDoFilme.ts, música em src/lib/trilhaDoFilme.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import type { MetaNoMapa, Periodo } from '../lib/conclusao'
import { escreverFrases } from '../lib/dados'
import { abrirFoto, PRONTA, TAM, tipoDeVideo, type Fotos } from '../lib/desenhoDaMeta'
import { coresDoFilme, desenharCena, desenharFilme, fotografarCenas, gravarFilme } from '../lib/desenhoDoFilme'
import { entregarArquivo } from '../lib/entregarArquivo'
import { cenaEm, cenasDoFilme, chaveDaFoto, comAsFotos, comoFoi, fotoNoFilme, fotosDaCena, fotosDaMeta, metaNoFilme, relogio, tempos, type Cena, type FilmeGuardado } from '../lib/filmeDoAno'
import { guardarFilme, useFilme, type MetaGuardada } from '../lib/historico'
import { escolhaDe, metasDoLivro, quandoFoi, resultadoDe, type MetaDoLivro } from '../lib/livroDaGestao'
import { ehChefe, type Membro } from '../lib/modelo'
import { carimboDeQuem } from '../lib/quemGerou'
import { abrirTrilha, type Trilha } from '../lib/trilhaDoFilme'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { Janela } from './EtapaDoTime'
import './etapa-do-time.css'
import './analise-meta.css'

const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** O que está na tela, para quem ouve em vez de ver. */
const falado = (c: Cena) => [c.tipo === 'meta' ? c.numero : '', c.a, c.tipo === 'nomes' ? c.nomes.join(', ') : c.b].filter(Boolean).join('. ')

export function FilmeGestao({ eu, metas, mapa, p, chave, periodo, lugar, voltar }: { eu: Membro; metas: MetaGuardada[]; mapa: MetaNoMapa[]; p: Periodo; /** onde ficam guardadas as escolhas deste filme */ chave: string; periodo: string; lugar: string; voltar: () => void }) {
  const guardado = useFilme(chave), chefe = ehChefe(eu.tipo) || eu.dono === true, { ocupado, executar, Mensagens } = useAcao()
  const todas = useMemo(() => metasDoLivro(metas, mapa, p), [metas, mapa, p.ini, p.fim]), cruas = useMemo(() => cenasDoFilme({ metas: todas, lugar, periodo, guardado }), [todas, lugar, periodo, guardado])
  const [fotos, setFotos] = useState<Fotos | null>(null), abertas = useRef<Fotos>(new Map()), urls = useMemo(() => [...new Set(cruas.flatMap(fotosDaCena).map((f) => f.url))], [cruas]), quais = urls.join('|')
  // abre as fotos aos poucos, para o celular não perder o fôlego
  useEffect(() => {
    if (guardado === undefined) return
    let vivo = true; const fila = urls.filter((u) => !abertas.current.has(u))
    const um = async (): Promise<void> => { const u = fila.shift(); if (!u || !vivo) return; const im = await abrirFoto(u); if (im) abertas.current.set(u, im); return um() }
    void Promise.all(Array.from({ length: 5 }, um)).then(() => { if (vivo) setFotos(new Map(abertas.current)) }); return () => { vivo = false }
  }, [quais, guardado === undefined]) // eslint-disable-line react-hooks/exhaustive-deps
  const cenas = useMemo(() => (fotos ? comAsFotos(cruas, (u) => fotos.has(u)) : []), [cruas, fotos]), ts = useMemo(() => tempos(cenas), [cenas]), total = ts.reduce((s, x) => s + x, 0)
  const [modo, setModo] = useState<'filme' | 'apres'>('filme'), [roda, setRoda] = useState(false), [som, setSom] = useState(true), [k0, setK] = useState(0), k = Math.min(k0, Math.max(0, cenas.length - 1)), [marca, setMarca] = useState(0)
  const [janela, setJanela] = useState<'fotos' | 'texto' | null>(null), [grava, setGrava] = useState<number | null>(null), [cheia, setCheia] = useState(false)
  const T = useRef(0), palco = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), raiz = useRef<HTMLDivElement>(null), parar = useRef<AbortController | null>(null), trilha = useRef<Trilha | null>(null), camada = useRef<HTMLCanvasElement | null>(null), x0 = useRef<number | null>(null)
  const inicio = (n: number) => ts.slice(0, n).reduce((s, x) => s + x, 0)
  const calar = () => { trilha.current?.fechar(); trilha.current = null }
  const tocar = (com = som) => { calar(); if (com) { trilha.current = abrirTrilha(total, true); trilha.current?.tocar(T.current) } }
  const pausar = () => { setRoda(false); calar() }
  const rodar = () => { if (!cenas.length || janela || grava != null) return; if (T.current >= total - 0.05) T.current = 0; tocar(); setRoda(true) }
  const irPara = (t: number) => { T.current = Math.max(0, Math.min(total - 0.01, t)); setMarca(T.current); setK(cenaEm(ts, T.current).k); if (roda) tocar() }
  const andar = (n: number) => { const q = Math.max(0, Math.min(cenas.length - 1, k + n)); if (modo === 'filme') irPara(inicio(q) + (roda || !q ? 0 : 2)); else setK(q) }
  const v = useRef({ andar, voltar, trocar: () => {}, ocupada: false, modo }); v.current = { andar, voltar, trocar: () => (roda ? pausar() : rodar()), ocupada: janela != null || grava != null, modo }
  useEffect(() => {
    // o app inteiro pode já estar em tela cheia: só conta quando é esta janela
    const minha = raiz.current; minha?.focus({ preventScroll: true })
    const f = (e: KeyboardEvent) => {
      if (v.current.ocupada || document.querySelector('.ep-janela, .senha-fundo, #entrega-arquivo')) return
      const campo = (e.target as Element).closest?.('button, input')
      if (e.key === 'Escape') { e.stopPropagation(); if (document.fullscreenElement !== raiz.current) v.current.voltar() }
      else if (e.key === ' ' && !campo) { e.preventDefault(); if (v.current.modo === 'filme') v.current.trocar(); else v.current.andar(1) }
      else if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); v.current.andar(1) }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); v.current.andar(-1) }
    }
    const g = () => setCheia(Boolean(raiz.current) && document.fullscreenElement === raiz.current)
    addEventListener('keydown', f, true); document.addEventListener('fullscreenchange', g)
    return () => { removeEventListener('keydown', f, true); document.removeEventListener('fullscreenchange', g); parar.current?.abort(); calar(); if (document.fullscreenElement && document.fullscreenElement === minha) void document.exitFullscreen().catch(() => undefined) }
  }, [])
  // mudou o filme (outra foto, outro texto): para e continua de onde dava
  useEffect(() => { pausar(); T.current = Math.min(T.current, Math.max(0, total - 0.01)) }, [cenas]) // eslint-disable-line react-hooks/exhaustive-deps
  const parada = cenas[k], comecou = marca > 0
  useEffect(() => {
    const c = tela.current, pl = palco.current; if (!c || !pl || !parada || !fotos) return
    const cores = coresDoFilme(), g = c.getContext('2d')!, calmo = parado(), ini = performance.now(); let q = 0, ant = ini, ultimo = -1, conta = 0
    const folha = () => {
      const w = pl.clientWidth, h = pl.clientHeight, dpr = Math.min(2, devicePixelRatio || 1); if (!w || !h) return null
      // em pé, a folha acompanha o celular; deitada, é a mesma do vídeo
      const pe = h > w, W = pe ? 900 : TAM.W, H = pe ? Math.max(1150, Math.min(1950, Math.round((900 * h) / w))) : TAM.H, z = Math.min(w / W, h / H), cw = Math.round(W * z * dpr), ch = Math.round(H * z * dpr)
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = `${W * z}px`; c.style.height = `${H * z}px` }
      g.setTransform(z * dpr, 0, 0, z * dpr, 0, 0); return { W, H, c: cores, fotos }
    }
    const quadro = () => {
      const o = folha(); if (!o) return
      if (modo === 'filme' && (roda || T.current > 0)) { camada.current ??= document.createElement('canvas'); desenharFilme(g, cenas, ts, T.current, o, camada.current) }
      // parado no começo, a capa já aparece inteira; na apresentação a cena entra e fica
      else desenharCena(g, parada, modo === 'filme' || calmo ? PRONTA : (performance.now() - ini) / 1000, modo === 'filme' || calmo ? PRONTA * 2 : 14, k, o)
    }
    const passo = () => {
      const agora = performance.now(), d = (agora - ant) / 1000; ant = agora
      if (modo === 'filme') {
        if (!roda) return quadro()
        T.current += Math.min(d, 0.25); if (T.current >= total) { T.current = 0; setMarca(0); setK(0); pausar(); return }
        const n = cenaEm(ts, T.current).k; if (n !== ultimo) { ultimo = n; setK(n) } if (++conta % 12 === 0) setMarca(T.current)
        quadro()
      } else { quadro(); if (calmo || agora - ini > 14000) return }
      q = requestAnimationFrame(passo)
    }
    passo(); const o = new ResizeObserver(quadro); o.observe(pl)
    return () => { cancelAnimationFrame(q); o.disconnect() }
  }, [cenas, fotos, modo, roda, modo === 'apres' ? k : 0, roda ? 0 : marca]) // eslint-disable-line react-hooks/exhaustive-deps
  const mudarModo = (m: 'filme' | 'apres') => { pausar(); if (m === 'filme') { T.current = k ? inicio(k) + 2 : 0; setMarca(T.current) } setModo(m) }
  const nome = (fim: string) => `${modo === 'filme' ? 'filme' : 'apresentacao'}-${periodo.replace(/\s+/g, '-')}.${fim}`
  const video = () => {
    pausar(); const t = som ? abrirTrilha(total, false) : null // nasce no toque, senão o aparelho deixa mudo
    void executar(async () => {
      const a = new AbortController(); parar.current = a; setGrava(0)
      try { const b = await gravarFilme(cenas, fotos!, coresDoFilme(), carimboDeQuem(), t, setGrava, a.signal); await entregarArquivo(b, nome(b.type.includes('mp4') ? 'mp4' : 'webm'), b.type) }
      catch (e) { if ((e as Error).name !== 'AbortError') throw e } finally { t?.fechar(); setGrava(null); parar.current = null }
    })
  }
  const pdf = () => void executar(async () => { const { pdfDeTelas } = await import('../lib/pdfDaFolha'); const b = await pdfDeTelas(await fotografarCenas(cenas, fotos!, coresDoFilme()), `${lugar}, ${periodo}`); await entregarArquivo(b, nome('pdf'), 'application/pdf') })
  const guardar = (g: FilmeGuardado) => executar(async () => { await guardarFilme(chave, { ...(guardado ?? {}), ...g }, eu.id); setJanela(null) })
  const abrindo = !fotos, vazio = !abrindo && !cenas.length, trava = ocupado || abrindo || vazio, abrirJanela = (j: 'fotos' | 'texto') => { pausar(); if (document.fullscreenElement === raiz.current) void document.exitFullscreen().catch(() => undefined); setJanela(j) }
  return createPortal(
    <div className={'fl anm-apres' + (cheia ? ' cheia' : '')} role="dialog" aria-modal="true" aria-label={`Filme da gestão: ${lugar}, ${periodo}`} tabIndex={-1} ref={raiz}
      onTouchStart={(e) => { x0.current = (e.target as Element).closest('input') ? null : e.touches[0].clientX }} onTouchEnd={(e) => { if (x0.current == null || janela) return; const n = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(n) > 60) andar(n < 0 ? 1 : -1) }}>
      <header><button type="button" className="ep-link" onClick={voltar}>‹ Voltar ao histórico</button>
        <span className="fl-modo" role="group" aria-label="Como passar"><button type="button" aria-pressed={modo === 'filme'} onClick={() => mudarModo('filme')}>Filme</button><button type="button" aria-pressed={modo === 'apres'} onClick={() => mudarModo('apres')}>Apresentação</button></span>
        <nav aria-label="Cenas"><button type="button" aria-label="Cena anterior" disabled={!k} onClick={() => andar(-1)}><Icone n="voltar" t={18} /></button><span>{cenas.length ? `${k + 1} de ${cenas.length}` : ''}</span><button type="button" aria-label="Próxima cena" disabled={k >= cenas.length - 1} onClick={() => andar(1)}><Icone n="seta" t={18} /></button></nav></header>
      <div className="anm-palco" ref={palco}>
        {vazio ? <p className="ep-dica">Nenhuma meta escolhida. Toque em Escolher as fotos.</p> : <canvas ref={tela} role="img" aria-label={parada ? falado(parada) : 'Abrindo o filme'} onClick={(e) => { if (modo === 'filme') { if (roda) pausar(); else rodar() } else { const r = e.currentTarget.getBoundingClientRect(); andar(e.clientX - r.left > r.width / 3 ? 1 : -1) } }} />}
        {abrindo && <span role="status" className="ep-dica">Abrindo as fotos…</span>}
        {modo === 'filme' && !roda && !trava && <button type="button" className="fl-play" aria-label={comecou ? 'Continuar o filme' : 'Assistir ao filme'} onClick={rodar}><Icone n="play" t={34} /></button>}
      </div>
      <div className="fl-baixo">
        {modo === 'filme' && !trava && <div className="fl-tempo"><span>{relogio(marca)}</span><input type="range" aria-label="Ponto do filme" min={0} max={total} step={0.1} value={Math.min(marca, total)} aria-valuetext={`${relogio(marca)} de ${relogio(total)}`} onChange={(e) => irPara(Number(e.target.value))} /><span>{relogio(total)}</span></div>}
        <footer className="ep-acoes">
          {modo === 'filme' ? <button type="button" className="ep-bt cheio" disabled={trava} onClick={video}><Icone n="video" t={18} />Baixar o vídeo<Ajuda chave="g8-filme-video" /></button>
            : <button type="button" className="ep-bt cheio" disabled={trava} onClick={pdf}><Icone n="documento" t={18} />Baixar em PDF<Ajuda chave="g8-filme-pdf" /></button>}
          {document.fullscreenEnabled && <button type="button" className="ep-bt" disabled={trava} onClick={() => void raiz.current?.requestFullscreen().catch(() => undefined)}><Icone n="tela-cheia" t={18} />Tela cheia</button>}
          {modo === 'filme' && <button type="button" className="ep-bt" aria-pressed={som} onClick={() => { const s = !som; setSom(s); if (roda) tocar(s) }}>{som ? 'Com música' : 'Sem música'}</button>}<Mensagens />
          {chefe && <span className="lv-muda"><button type="button" className="ep-link" disabled={ocupado} onClick={() => abrirJanela('fotos')}>Escolher as fotos<Ajuda chave="g8-filme-fotos" /></button><button type="button" className="ep-link" disabled={trava} onClick={() => abrirJanela('texto')}>Mudar o texto<Ajuda chave="g8-filme-texto" /></button></span>}
        </footer>
      </div>
      {grava != null && <div className="anm-grava" role="status"><div><b>Gravando o filme</b><span>{Math.round(grava * 100)}%</span><i><i style={{ width: `${grava * 100}%` }} /></i><p>Leva {relogio(total)} minutos. Deixe esta tela aberta.{tipoDeVideo(som)?.includes('webm') ? ' Neste aparelho o vídeo sai em WebM, que abre no computador.' : ''}</p><button type="button" className="ep-bt" onClick={() => parar.current?.abort()}>Parar</button></div></div>}
      {janela === 'fotos' && <Janela titulo="Escolher as fotos" fechar={() => setJanela(null)}><Escolher todas={todas} g={guardado ?? null} ocupado={ocupado} guardar={(g) => void guardar(g)} /></Janela>}
      {janela === 'texto' && parada && <Janela titulo="Mudar o texto" fechar={() => setJanela(null)}><Textos c={parada} metas={todas.filter((m) => metaNoFilme(m, guardado))} periodo={periodo} g={guardado ?? null} ocupado={ocupado} guardar={(t) => void guardar({ textos: t })} /></Janela>}
    </div>, document.body)
}
function Escolher({ todas, g, ocupado, guardar }: { todas: MetaDoLivro[]; g: FilmeGuardado | null; ocupado: boolean; guardar: (g: FilmeGuardado) => void }) {
  const [ms, setMs] = useState(() => new Set(todas.filter((m) => metaNoFilme(m, g)).map((m) => m.id))), [fora, setFora] = useState(() => new Set(todas.flatMap(fotosDaMeta).filter((f) => !fotoNoFilme(f, g)).map((f) => chaveDaFoto(f.url))))
  const troca = (s: Set<string>, x: string) => new Set(s.has(x) ? [...s].filter((y) => y !== x) : [...s, x])
  return <>
    <p className="ep-dica">As metas cumpridas já entram, com todas as fotos. Toque numa foto para tirar ou pôr de volta. Documento nunca entra.</p>
    <div className="fl-metas">{todas.map((m) => { const l = fotosDaMeta(m), entra = ms.has(m.id); return <div key={m.id} role="group" aria-label={m.titulo}>
      <span className="ep-escolha"><button type="button" role="checkbox" aria-checked={entra} onClick={() => setMs((s) => troca(s, m.id))}><i aria-hidden="true" /><span>{m.titulo}<small>{resultadoDe(m.res)}, {quandoFoi(m)}</small></span></button></span>
      {entra && l.length > 0 && <span className="fl-fotos">{l.map((f, i) => { const c = chaveDaFoto(f.url); return <button key={c} type="button" role="checkbox" aria-checked={!fora.has(c)} aria-label={`Foto ${i + 1} de ${m.titulo}`} onClick={() => setFora((s) => troca(s, c))}><img src={f.url} alt="" loading="lazy" /></button> })}</span>}
    </div> })}</div>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !ms.size} onClick={() => { const daqui = new Set(todas.map((m) => m.id)), minhas = new Set(todas.flatMap(fotosDaMeta).map((f) => chaveDaFoto(f.url)))
      guardar({ metas: { ...Object.fromEntries(Object.entries(g?.metas ?? {}).filter(([id]) => !daqui.has(id))), ...escolhaDe(todas, ms) }, fotos: { ...Object.fromEntries(Object.entries(g?.fotos ?? {}).filter(([c]) => !minhas.has(c))), ...Object.fromEntries([...fora].map((c) => [c, false])) } }) }}>Guardar<Ajuda chave="g8-filme-fotos" /></button></div>
  </>
}
type Dito = Record<string, { a: string; b: string }>
function Textos({ c, metas, periodo, g, ocupado, guardar }: { c: Cena; metas: MetaDoLivro[]; periodo: string; g: FilmeGuardado | null; ocupado: boolean; guardar: (t: Dito) => void }) {
  const [a, setA] = useState(c.a), [b, setB] = useState(c.b), [frases, setFrases] = useState<Record<string, string> | null>(null), { ocupado: escrevendo, executar, Mensagens } = useAcao(), antes = g?.textos ?? {}
  // a meta que já tem frase própria do número fica como está
  const pedir = metas.filter((m) => m.frase === m.titulo && !antes[m.id]?.a), { [c.k]: _, ...outros } = antes; void _
  if (frases) return <>
    <p className="ep-dica">Leia e mude o que quiser. Só entra no filme depois que você guardar.</p>
    <div className="fl-frases">{metas.filter((m) => frases[m.id] != null).map((m) => <label key={m.id} className="ep-campo">{m.numero ? `${m.numero}, ${m.titulo}` : m.titulo}<input maxLength={120} value={frases[m.id]} onChange={(e) => setFrases({ ...frases, [m.id]: e.target.value })} /></label>)}</div>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => guardar({ ...antes, ...Object.fromEntries(metas.filter((m) => frases[m.id]?.trim()).map((m) => [m.id, { a: frases[m.id].trim(), b: antes[m.id]?.b ?? comoFoi(m) }])) })}>Guardar as frases<Ajuda chave="g8-filme-escrever" /></button><button type="button" className="ep-link" onClick={() => setFrases(null)}>Voltar</button></div>
  </>
  return <>
    <label className="ep-campo">Texto grande<textarea rows={2} maxLength={120} value={a} onChange={(e) => setA(e.target.value)} /></label>
    {c.tipo !== 'nomes' && <label className="ep-campo">Texto de baixo<input maxLength={160} value={b} onChange={(e) => setB(e.target.value)} /></label>}<Mensagens />
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || escrevendo || !a.trim()} onClick={() => guardar({ ...antes, [c.k]: { a: a.trim(), b: b.trim() } })}>Guardar<Ajuda chave="g8-filme-texto" /></button>
      {pedir.length > 0 && <button type="button" className="ep-bt" disabled={ocupado || escrevendo} aria-busy={escrevendo} onClick={() => void executar(async () => { const r = await escreverFrases(periodo, pedir.map((m) => ({ org: m.org, id: m.pid, fase: m.fase }))); setFrases(r.frases) })}>{escrevendo ? 'Escrevendo…' : 'Escrever as frases das metas'}<Ajuda chave="g8-filme-escrever" /></button>}
      {antes[c.k] && <button type="button" className="ep-link" disabled={ocupado} onClick={() => guardar(outros)}>Voltar ao texto de antes</button>}</div>
  </>
}
