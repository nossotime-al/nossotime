/*
 * A apresentação da meta (dono 27/12, modelo A): o número gigante e a estrada. Passa na tela, sai em vídeo ou em PDF, sempre com o mesmo
 * desenho (src/lib/desenhoDaMeta.ts). O chefe muda o texto de cada tela. O vídeo é gravado no próprio aparelho.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { guardarApresentacao } from '../lib/analiseDados'
import { abrirFotos, comFoto, coresDaTela, desenhar, fotografarTelas, gravarVideo, PRONTA, TAM, tipoDeVideo, type Fotos } from '../lib/desenhoDaMeta'
import { entregarArquivo } from '../lib/entregarArquivo'
import { carimboDeQuem } from '../lib/quemGerou'
import { segundos, telasDaMeta, textoDeBaixo, type DadosDaMeta, type TelaMeta } from '../lib/slidesDaMeta'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { Janela } from './EtapaDoTime'
import './etapa-do-time.css'
import './analise-meta.css'

const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches
/** O texto da tela, para quem ouve em vez de ver. */
const falado = (s: TelaMeta) => [s.tipo === 'capa' && s.v ? `${s.cima}. ${s.antes}${s.n.toLocaleString('pt-BR')}${s.depois}` : '', s.a, s.tipo === 'lista' ? s.itens.join('. ') : s.b].filter(Boolean).join('. ')

export function ApresMeta({ d, pid, org, fase, muda, voltar, rotuloVoltar = 'Voltar à análise' }: { d: DadosDaMeta; pid: string; org?: string; fase?: string; /** o chefe muda o texto */ muda: boolean; voltar: () => void; rotuloVoltar?: string }) {
  const [fotos, setFotos] = useState<Fotos | null>(null), todas = useMemo(() => telasDaMeta(d), [d]), telas = useMemo(() => comFoto(todas, fotos ?? new Map()), [todas, fotos])
  const [k0, setK] = useState(0), k = Math.min(k0, telas.length - 1), s = telas[k], [mudando, setMudando] = useState(false), [cheia, setCheia] = useState(false), [grava, setGrava] = useState<number | null>(null)
  const { ocupado, executar, Mensagens } = useAcao(), tela = useRef<HTMLCanvasElement>(null), palco = useRef<HTMLDivElement>(null), raiz = useRef<HTMLDivElement>(null), parar = useRef<AbortController | null>(null), x0 = useRef<number | null>(null)
  const chaveFotos = todas.flatMap((x) => (x.tipo === 'foto' ? [x.foto.url] : x.tipo === 'antes' ? [x.antes.url, x.depois.url] : [])).join('|')
  useEffect(() => { let vivo = true; void abrirFotos(todas).then((f) => { if (vivo) setFotos(f) }); return () => { vivo = false } }, [chaveFotos]) // eslint-disable-line react-hooks/exhaustive-deps
  const andar = (n: number) => setK(Math.max(0, Math.min(telas.length - 1, k + n))), v = useRef({ andar, voltar, mudando, gravando: false }); v.current = { andar, voltar, mudando, gravando: grava != null }
  useEffect(() => {
    // o app inteiro pode já estar em tela cheia: só conta quando é esta janela
    const minha = raiz.current; minha?.focus({ preventScroll: true })
    const f = (e: KeyboardEvent) => {
      if (v.current.mudando || v.current.gravando || document.querySelector('.ep-janela, .senha-fundo, #entrega-arquivo')) return
      if (e.key === 'Escape') { e.stopPropagation(); if (document.fullscreenElement !== raiz.current) v.current.voltar() }
      else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !(e.target as Element).closest?.('button'))) { e.preventDefault(); v.current.andar(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); v.current.andar(-1) }
    }
    const g = () => setCheia(Boolean(raiz.current) && document.fullscreenElement === raiz.current)
    addEventListener('keydown', f, true); document.addEventListener('fullscreenchange', g)
    return () => { removeEventListener('keydown', f, true); document.removeEventListener('fullscreenchange', g); parar.current?.abort(); if (minha && document.fullscreenElement === minha) void document.exitFullscreen().catch(() => undefined) }
  }, [])
  // desenha a tela de agora; depois que tudo entrou, para de gastar
  useEffect(() => {
    const c = tela.current, p = palco.current; if (!c || !p || !s) return
    const cores = coresDaTela(), g = c.getContext('2d')!, ini = performance.now(), calmo = parado(), fim = segundos(s) + 3; let q = 0
    const quadro = () => {
      const w = p.clientWidth, h = p.clientHeight, dpr = Math.min(2.5, devicePixelRatio || 1); if (!w || !h) return
      // em pé, a folha acompanha o celular; deitada, é a mesma do vídeo
      const pe = h > w, W = pe ? 900 : TAM.W, H = pe ? Math.max(1250, Math.min(1950, Math.round((900 * h) / w))) : TAM.H, z = Math.min(w / W, h / H), cw = Math.round(W * z * dpr), ch = Math.round(H * z * dpr)
      if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; c.style.width = `${W * z}px`; c.style.height = `${H * z}px` }
      g.setTransform(z * dpr, 0, 0, z * dpr, 0, 0)
      desenhar(g, s, calmo ? PRONTA : (performance.now() - ini) / 1000, { W, H, c: cores, fotos: fotos ?? new Map() })
    }
    const anda = () => { quadro(); if (!calmo && (performance.now() - ini) / 1000 < fim) q = requestAnimationFrame(anda) }
    anda(); const o = new ResizeObserver(quadro); o.observe(p)
    return () => { cancelAnimationFrame(q); o.disconnect() }
  }, [s, fotos])
  if (!s) return null
  const nome = (fim: string) => `${d.curto.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s-]/g, ' ').trim().replace(/\s+/g, '-').toLowerCase().slice(0, 60) || 'meta'}-${new Date().toLocaleDateString('pt-BR').replace(/\//g, '-')}.${fim}`
  const video = () => void executar(async () => {
    const a = new AbortController(); parar.current = a; setGrava(0)
    try { const b = await gravarVideo(telas, fotos ?? new Map(), coresDaTela(), carimboDeQuem(), setGrava, a.signal); await entregarArquivo(b, nome(b.type.includes('mp4') ? 'mp4' : 'webm'), b.type) }
    catch (e) { if ((e as Error).name !== 'AbortError') throw e } finally { setGrava(null); parar.current = null }
  })
  const pdf = () => void executar(async () => { const { pdfDeTelas } = await import('../lib/pdfDaFolha'); const b = await pdfDeTelas(await fotografarTelas(telas, fotos ?? new Map(), coresDaTela()), d.titulo); await entregarArquivo(b, nome('pdf'), 'application/pdf') })
  const dura = Math.round(telas.reduce((n, x) => n + segundos(x), 0)), abrindo = !fotos && chaveFotos !== ''
  return createPortal(
    <div className={'anm-apres' + (cheia ? ' cheia' : '')} role="dialog" aria-modal="true" aria-label={`Apresentação: ${d.titulo}`} tabIndex={-1} ref={raiz}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }} onTouchEnd={(e) => { if (x0.current == null || mudando) return; const n = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(n) > 60) andar(n < 0 ? 1 : -1) }}>
      <header><button type="button" className="ep-link" onClick={voltar}>‹ {rotuloVoltar}</button><nav aria-label="Telas"><button type="button" aria-label="Anterior" disabled={k === 0} onClick={() => andar(-1)}><Icone n="voltar" t={18} /></button><span>{k + 1} de {telas.length}</span><button type="button" aria-label="Próxima" disabled={k === telas.length - 1} onClick={() => andar(1)}><Icone n="seta" t={18} /></button></nav></header>
      <div className="anm-palco" ref={palco}><canvas ref={tela} role="img" aria-label={falado(s)} /></div>
      <footer className="ep-acoes">
        <button type="button" className="ep-bt cheio" disabled={ocupado || abrindo} onClick={video}><Icone n="video" t={18} />Vídeo<Ajuda chave="g8-apres-video" /></button>
        <button type="button" className="ep-bt" disabled={ocupado || abrindo} onClick={pdf}><Icone n="documento" t={18} />PDF<Ajuda chave="g8-apres-pdf" /></button>
        {!cheia && document.fullscreenEnabled && <button type="button" className="ep-bt" onClick={() => void raiz.current?.requestFullscreen().catch(() => undefined)}><Icone n="tela-cheia" t={18} />Tela cheia</button>}
        {abrindo && <span role="status" className="ep-dica">Abrindo as fotos…</span>}<Mensagens />
        {muda && <button type="button" className="ep-link anm-fim" disabled={ocupado} onClick={() => setMudando(true)}>Mudar o texto<Ajuda chave="g8-apres-mudar" /></button>}
      </footer>
      {grava != null && <div className="anm-grava" role="status"><div><b>Gravando o vídeo</b><span>{Math.round(grava * 100)}%</span><i><i style={{ width: `${grava * 100}%` }} /></i><p>Leva uns {dura} segundos. Deixe esta tela aberta.{tipoDeVideo()?.includes('webm') ? ' Neste aparelho o vídeo sai em WebM, que abre no computador.' : ''}</p><button type="button" className="ep-bt" onClick={() => parar.current?.abort()}>Parar</button></div></div>}
      {mudando && <Janela titulo="Mudar o texto" fechar={() => setMudando(false)}><Mudar key={s.k} s={s} ocupado={ocupado} guardar={(t) => void executar(async () => { await guardarApresentacao(pid, s.k, t, org, fase); setMudando(false) })} /></Janela>}
    </div>, document.body)
}
function Mudar({ s, ocupado, guardar }: { s: TelaMeta; ocupado: boolean; guardar: (t: { a: string; b: string } | null) => void }) {
  const [a, setA] = useState(s.a), [b, setB] = useState(textoDeBaixo(s)), lista = s.tipo === 'lista'
  return <>
    <label className="ep-campo">{s.tipo === 'capa' ? 'Frase ao lado do número' : 'Título'}<textarea rows={2} maxLength={200} value={a} autoFocus onChange={(e) => setA(e.target.value)} /></label>
    {s.tipo !== 'antes' && <label className="ep-campo">{lista ? 'Uma linha para cada item' : 'Texto de baixo'}<textarea rows={lista ? 6 : 3} maxLength={600} value={b} onChange={(e) => setB(e.target.value)} /></label>}
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !a.trim()} onClick={() => guardar({ a, b })}>Guardar<Ajuda chave="g8-apres-mudar" /></button><button type="button" className="ep-link" disabled={ocupado} onClick={() => guardar(null)}>Voltar ao texto de antes</button></div>
  </>
}
