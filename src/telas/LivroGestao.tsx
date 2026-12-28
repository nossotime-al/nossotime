/*
 * O livro da gestão (dono 27/12 13h e 22h51, modelo A, a estrada). Abre pelo Histórico da Central, no período que está na tela: um ano ou o
 * mandato inteiro. O livro aparece aberto e se folheia; o chefe escolhe as metas, muda a capa e a palavra de abertura e baixa em PDF para ler
 * ou nos dois arquivos da gráfica. Contas em src/lib/livroDaGestao.ts, desenho em src/lib/desenhoDoLivro.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { escreverPalavra } from '../lib/dados'
import type { MetaNoMapa, Periodo } from '../lib/conclusao'
import { abrirDa, coresDoLivro, desenharPagina, PAG, pdfDoLivro, type Uso } from '../lib/desenhoDoLivro'
import type { Fotos } from '../lib/desenhoDaMeta'
import { entregarArquivo } from '../lib/entregarArquivo'
import { guardarLivro, useLivro, type MetaGuardada } from '../lib/historico'
import { capaDoLivro, entraNoLivro, escolhaDe, fichaDaGrafica, folhasAbertas, fraseDaCapa, metasDoLivro, miolo, plural, quandoFoi, resultadoDe, type DadosDoLivro, type LivroGuardado, type MetaDoLivro, type Pagina } from '../lib/livroDaGestao'
import { ehChefe, type Membro } from '../lib/modelo'
import { carimboDeQuem } from '../lib/quemGerou'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import { Janela } from './EtapaDoTime'
import './etapa-do-time.css'
import './analise-meta.css'

const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const falado = (p: Pagina): string => (p.tipo === 'capa' ? `Capa. ${p.lugar}, ${p.periodo}. ${p.n} ${p.frase}` : p.tipo === 'mapa' ? `${p.titulo}. ${p.paradas.map((x) => `${x.nome}: ${x.n}`).join('. ')}` : p.tipo === 'abre' ? `${p.titulo}. ${p.n} ${p.frase}` : p.tipo === 'lista' ? `${p.titulo}. ${p.itens.map((x) => `${x.t}, ${x.valor}`).join('. ')}`
  : p.tipo === 'meta' ? `${quandoFoi(p.m)}. ${p.m.numero} ${p.m.frase}. ${p.m.texto}` : p.tipo === 'imagem' ? `Foto: ${p.m.titulo}` : p.tipo === 'palavra' ? `Palavra de abertura. ${p.texto}` : p.tipo === 'vazia' ? '' : p.nome)
/** Folhas prontas para virar: guarda as últimas, já desenhadas. */
type Folhada = { chave: string; tela: HTMLCanvasElement }

export function LivroGestao({ eu, metas, mapa, p, chave, periodo, lugar, quem, voltar }: { eu: Membro; metas: MetaGuardada[]; mapa: MetaNoMapa[]; p: Periodo; /** onde ficam guardadas as escolhas deste livro */ chave: string; periodo: string; lugar: string; quem: string; voltar: () => void }) {
  const guardado = useLivro(chave), chefe = ehChefe(eu.tipo) || eu.dono === true, { ocupado, executar, Mensagens } = useAcao()
  const todas = useMemo(() => metasDoLivro(metas, mapa, p), [metas, mapa, p.ini, p.fim]), dentroDele = useMemo(() => todas.filter((m) => entraNoLivro(m, guardado)), [todas, guardado])
  const d: DadosDoLivro = useMemo(() => ({ metas: dentroDele, lugar, periodo, quem, guardado, gerado: `Livro feito no Nosso Time em ${new Date().toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' })}. ${carimboDeQuem()}` }), [dentroDele, lugar, periodo, quem, guardado])
  const { capa, contra } = useMemo(() => capaDoLivro(d), [d]), dentro = useMemo(() => miolo(d), [d])
  const [emPe, setEmPe] = useState(() => innerHeight > innerWidth), folhas = useMemo(() => folhasAbertas(capa, dentro, contra, emPe), [capa, dentro, contra, emPe])
  const [k0, setK] = useState(0), k = Math.min(k0, folhas.length - 1), [janela, setJanela] = useState<'metas' | 'texto' | 'grafica' | null>(null), [faz, setFaz] = useState<number | null>(null)
  const palco = useRef<HTMLDivElement>(null), tela = useRef<HTMLCanvasElement>(null), raiz = useRef<HTMLDivElement>(null), parar = useRef<AbortController | null>(null), x0 = useRef<number | null>(null), antes = useRef<Folhada | null>(null), kAntes = useRef(0), fotos = useRef<Fotos>(new Map())
  const andar = (n: number) => setK(Math.max(0, Math.min(folhas.length - 1, k + n))), v = useRef({ andar, voltar, ocupada: false }); v.current = { andar, voltar, ocupada: janela != null || faz != null }
  useEffect(() => {
    raiz.current?.focus({ preventScroll: true })
    const f = (e: KeyboardEvent) => {
      if (v.current.ocupada || document.querySelector('.ep-janela, .senha-fundo, #entrega-arquivo')) return
      if (e.key === 'Escape') { e.stopPropagation(); v.current.voltar() }
      else if (['ArrowRight', 'PageDown'].includes(e.key)) { e.preventDefault(); v.current.andar(1) }
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); v.current.andar(-1) }
    }
    addEventListener('keydown', f, true); return () => { removeEventListener('keydown', f, true); parar.current?.abort() }
  }, [])
  // desenha a folha aberta e vira a página, devagar no fim; quem pediu menos movimento só troca
  useEffect(() => {
    const c = tela.current, pl = palco.current; if (!c || !pl || guardado === undefined) return
    let vivo = true, q = 0; const aberta = folhas[k], frente = k >= kAntes.current
    const mostrar = async (virar: boolean) => {
      const w = pl.clientWidth, h = pl.clientHeight, lados = aberta.length, z = Math.min((w - 8) / (PAG.W * lados), (h - 12) / PAG.H); if (z <= 0) return
      const dpr = Math.min(2.5, devicePixelRatio || 1), cw = Math.round(PAG.W * lados * z * dpr), ch = Math.round(PAG.H * z * dpr), nova = document.createElement('canvas'); nova.width = cw; nova.height = ch
      const cores = coresDoLivro(), g = nova.getContext('2d')!, memoria = fotos.current
      const abertas = await Promise.all(aberta.map((x) => (x ? abrirDa(x, memoria) : null))); if (!vivo) return
      while (memoria.size > 14) memoria.delete(memoria.keys().next().value!)
      aberta.forEach((x, i) => { if (!x) return; const n = dentro.indexOf(x) + 1; g.setTransform(z * dpr, 0, 0, z * dpr, i * PAG.W * z * dpr, 0); g.save(); g.beginPath(); g.rect(0, 0, PAG.W, PAG.H); g.clip(); desenharPagina(g, x, n, cores, abertas[i]!)
        // a dobra do papel
        if (lados === 2 && n) { const s = g.createLinearGradient(i ? 0 : PAG.W, 0, i ? 120 : PAG.W - 120, 0); s.addColorStop(0, cores.veu); s.addColorStop(1, cores.nada); g.globalAlpha = 0.42; g.fillStyle = s; g.fillRect(i ? 0 : PAG.W - 120, 0, 120, PAG.H) } g.restore() })
      const velha = antes.current?.tela; c.width = cw; c.height = ch; c.style.width = `${cw / dpr}px`; c.style.height = `${ch / dpr}px`
      const t = c.getContext('2d')!, fim = () => { t.clearRect(0, 0, cw, ch); t.drawImage(nova, 0, 0); antes.current = { chave: `${k}`, tela: nova } }
      if (!virar || !velha || velha.width !== cw || velha.height !== ch || parado()) return fim()
      const meio = lados === 2 ? cw / 2 : 0, ini = performance.now()
      const quadro = (a: number) => {
        if (!vivo) return
        const u = Math.min(1, (a - ini) / 620), e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2, gira = Math.cos(e * Math.PI); t.clearRect(0, 0, cw, ch)
        if (lados === 1) { const x = (1 - e) * cw * (frente ? 1 : -1); t.drawImage(velha, x - cw * (frente ? 1 : -1), 0); t.drawImage(nova, x, 0) }
        else {
          // por baixo: de um lado a folha nova, do outro a velha; por cima, a página que está virando
          const [esq, dir] = frente ? [velha, nova] : [nova, velha]
          t.drawImage(esq, 0, 0, meio, ch, 0, 0, meio, ch); t.drawImage(dir, meio, 0, meio, ch, meio, 0, meio, ch)
          const larg = Math.abs(gira) * meio, naDireita = frente ? gira > 0 : gira < 0, qual = gira > 0 ? velha : nova
          t.drawImage(qual, naDireita ? meio : 0, 0, meio, ch, naDireita ? meio : meio - larg, 0, larg, ch); t.globalAlpha = 0.3 * (1 - Math.abs(gira)); t.fillStyle = cores.fundo; t.fillRect(naDireita ? meio : meio - larg, 0, larg, ch); t.globalAlpha = 1
        }
        if (u < 1) q = requestAnimationFrame(quadro); else fim()
      }
      q = requestAnimationFrame(quadro)
    }
    void mostrar(kAntes.current !== k); kAntes.current = k
    let primeira = true; const o = new ResizeObserver(() => { if (primeira) { primeira = false; return } setEmPe(innerHeight > innerWidth); cancelAnimationFrame(q); void mostrar(false) }); o.observe(pl)
    // as próximas fotos já vão abrindo
    void Promise.all((folhas[k + 1] ?? []).map((x) => (x ? abrirDa(x, fotos.current) : null)))
    return () => { vivo = false; cancelAnimationFrame(q); o.disconnect() }
  }, [folhas, k, dentro, guardado === undefined]) // eslint-disable-line react-hooks/exhaustive-deps
  const titulo = `${d.guardado?.lugar || lugar}, ${periodo}`
  const baixar = (uso: Uso) => void executar(async () => {
    const a = new AbortController(); parar.current = a; setFaz(0)
    try { const b = await pdfDoLivro(uso, { capa, contra, dentro, titulo, carimbo: carimboDeQuem(), c: coresDoLivro() }, setFaz, a.signal); await entregarArquivo(b, `livro-${periodo.replace(/\s+/g, '-')}${uso === 'ler' ? '' : `-${uso}`}.pdf`, 'application/pdf') }
    catch (e) { if ((e as Error).name !== 'AbortError') throw e } finally { setFaz(null); parar.current = null }
  })
  const guardar = (l: LivroGuardado) => executar(async () => { await guardarLivro(chave, { ...(guardado ?? {}), ...l }, eu.id); setJanela(null) })
  const onde = folhas[k].map((x) => (x ? dentro.indexOf(x) + 1 : 0)).filter(Boolean), aqui = onde.length ? `${onde.length > 1 ? 'Páginas' : 'Página'} ${onde.join(' e ')} de ${dentro.length}` : k ? 'Contracapa' : 'Capa'
  return createPortal(
    <div className="lv anm-apres" role="dialog" aria-modal="true" aria-label={`Livro da gestão: ${titulo}`} tabIndex={-1} ref={raiz}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }} onTouchEnd={(e) => { if (x0.current == null || janela) return; const n = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(n) > 60) andar(n < 0 ? 1 : -1) }}>
      <header><button type="button" className="ep-link" onClick={voltar}>‹ Voltar ao histórico</button><nav aria-label="Páginas"><button type="button" aria-label="Página anterior" disabled={k === 0} onClick={() => andar(-1)}><Icone n="voltar" t={18} /></button><span>{aqui}</span><button type="button" aria-label="Próxima página" disabled={k === folhas.length - 1} onClick={() => andar(1)}><Icone n="seta" t={18} /></button></nav></header>
      <div className="anm-palco" ref={palco}><canvas ref={tela} className={emPe ? '' : k === 0 ? 'so-capa' : k === folhas.length - 1 ? 'so-contra' : ''} role="img" aria-label={folhas[k].map((x) => (x ? falado(x) : '')).filter(Boolean).join('. ')} onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); andar(e.clientX - r.left > r.width / 2 ? 1 : -1) }} /></div>
      <footer className="ep-acoes">
        <button type="button" className="ep-bt cheio" disabled={ocupado || !dentroDele.length} onClick={() => baixar('ler')}><Icone n="documento" t={18} />Baixar em PDF<Ajuda chave="g8-livro-ler" /></button>
        <button type="button" className="ep-bt" disabled={ocupado || !dentroDele.length} onClick={() => setJanela('grafica')}><Icone n="livro" t={18} />Para a gráfica<Ajuda chave="g8-livro-grafica" /></button><Mensagens />
        {chefe && <span className="lv-muda"><button type="button" className="ep-link" onClick={() => setJanela('metas')}>Escolher as metas<Ajuda chave="g8-livro-metas" /></button><button type="button" className="ep-link" onClick={() => setJanela('texto')}>Mudar o texto<Ajuda chave="g8-livro-texto" /></button></span>}
      </footer>
      {faz != null && <div className="anm-grava" role="status"><div><b>Montando o livro</b><span>{Math.round(faz * 100)}%</span><i><i style={{ width: `${faz * 100}%` }} /></i><p>Deixe esta tela aberta até terminar.</p><button type="button" className="ep-bt" onClick={() => parar.current?.abort()}>Parar</button></div></div>}
      {janela === 'grafica' && <Janela titulo="Para a gráfica" fechar={() => setJanela(null)}>
        <p>Mande os dois arquivos e estas medidas:</p><ul className="lv-ficha">{fichaDaGrafica(dentro.length).map((x) => <li key={x}>{x}</li>)}</ul>
        <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado} onClick={() => baixar('miolo')}>Páginas de dentro</button><button type="button" className="ep-bt" disabled={ocupado} onClick={() => baixar('capa')}>Capa</button></div>
      </Janela>}
      {janela === 'metas' && <Janela titulo="Escolher as metas" fechar={() => setJanela(null)}><Escolher todas={todas} inicial={new Set(dentroDele.map((m) => m.id))} ocupado={ocupado} guardar={(s) => void guardar({ escolha: { ...Object.fromEntries(Object.entries(guardado?.escolha ?? {}).filter(([id]) => !todas.some((m) => m.id === id))), ...escolhaDe(todas, s) } })} /></Janela>}
      {janela === 'texto' && <Janela titulo="Mudar o texto" fechar={() => setJanela(null)}><Texto inicial={{ lugar: d.guardado?.lugar || lugar, frase: fraseDaCapa(dentroDele, guardado).frase, palavra: guardado?.palavra ?? '' }} ocupado={ocupado} escrever={dentroDele.length ? () => escreverPalavra(periodo, dentroDele.map((m) => ({ org: m.org, id: m.pid, fase: m.fase }))).then((r) => r.palavra) : undefined}
        guardar={(t) => void guardar({ lugar: t.lugar === lugar ? undefined : t.lugar, frase: t.frase === fraseDaCapa(dentroDele).frase ? undefined : t.frase, palavra: t.palavra || undefined })} /></Janela>}
    </div>, document.body)
}
function Escolher({ todas, inicial, ocupado, guardar }: { todas: MetaDoLivro[]; inicial: Set<string>; ocupado: boolean; guardar: (s: Set<string>) => void }) {
  const [s, setS] = useState(inicial), troca = (id: string) => setS((a) => new Set(a.has(id) ? [...a].filter((x) => x !== id) : [...a, id]))
  return <>
    <p className="ep-dica">{plural(todas.length, 'meta concluída', 'metas concluídas')} no período. As cumpridas já entram. As outras só entram se você marcar, e o livro conta como terminaram.</p>
    <div className="ep-escolha lv-metas" role="group" aria-label="Metas do livro">{todas.map((m) => <button key={m.id} type="button" role="checkbox" aria-checked={s.has(m.id)} onClick={() => troca(m.id)}><i aria-hidden="true" /><span>{m.titulo}<small>{resultadoDe(m.res)}, {quandoFoi(m)}</small></span></button>)}</div>
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || !s.size} onClick={() => guardar(s)}>Guardar {plural(s.size, 'meta', 'metas')}<Ajuda chave="g8-livro-metas" /></button></div>
  </>
}
type Textos = { lugar: string; frase: string; palavra: string }
function Texto({ inicial, ocupado, escrever, guardar }: { inicial: Textos; ocupado: boolean; escrever?: () => Promise<string>; guardar: (t: Textos) => void }) {
  const [t, setT] = useState(inicial), { ocupado: escrevendo, executar, Mensagens } = useAcao()
  return <>
    <label className="ep-campo">Nome na capa<input maxLength={80} value={t.lugar} onChange={(e) => setT({ ...t, lugar: e.target.value })} /></label>
    <label className="ep-campo">Frase ao lado do número<input maxLength={60} value={t.frase} onChange={(e) => setT({ ...t, frase: e.target.value })} /></label>
    <label className="ep-campo">Palavra de abertura<textarea rows={7} maxLength={2400} value={t.palavra} onChange={(e) => setT({ ...t, palavra: e.target.value })} /></label>
    <p className="ep-dica">Sem a palavra de abertura, o livro começa direto na estrada.</p><Mensagens />
    <div className="ep-fim"><button type="button" className="ep-bt cheio" disabled={ocupado || escrevendo || !t.lugar.trim() || !t.frase.trim()} onClick={() => guardar({ lugar: t.lugar.trim(), frase: t.frase.trim(), palavra: t.palavra.trim() })}>Guardar<Ajuda chave="g8-livro-texto" /></button>
      {escrever && <button type="button" className="ep-bt" disabled={ocupado || escrevendo} aria-busy={escrevendo} onClick={() => void executar(async () => { const p = await escrever(); setT((a) => ({ ...a, palavra: p })) })}>{escrevendo ? 'Escrevendo…' : 'Escrever um rascunho'}<Ajuda chave="g8-livro-escrever" /></button>}</div>
  </>
}
