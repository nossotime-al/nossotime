import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { extenso, maiuscula } from '../../lib/inicio'
import { escolherLayoutPaginas, LAYOUT_PAGINAS_PADRAO, LAYOUTS_PAGINAS, type LayoutPaginas } from '../../lib/layoutInicio'
import { AjusteDeEspaco } from '../CartaoPainel'
import { criarCenaPalco, LARGURA, posesIndice, posesMural, posesPalco, type CenaPalco, type VistaPalco } from './cenaPalco'
import { EscolherLayout, MINI, NavPaginas } from './Inicio'
import './inicio.css'
import './palco.css'

/*
 * Páginas 2 e 3 em tela cheia (dono 24/12: "tanto as páginas principais de 1 a 3... a pegada vai ser essa da central").
 * Os blocos são os mesmos que a pessoa pôs na página, vivos e na mesma ordem. Palco (padrão), Mural e Índice só mudam o lugar
 * de cada um; em Cartões ela arruma, muda a cor e tira, como antes. A página não rola.
 */
export type QuadroPalco = { layout: LayoutPaginas; comBarras: boolean; menu: () => void; sino: ReactNode }
type Bloco = { id: string; titulo: string; no: ReactNode; estilo?: CSSProperties; /** cor da fita, quando a pessoa escolheu a cor do bloco */ cor?: string }

const MINI_PAGINAS: Record<LayoutPaginas, ReactNode> = {
  palco: <><path d="M53 8L22 62M55 8L86 62" className="l" /><path d="M54 8V62" className="z g" /><path d="M6 22L26 26V44L6 50ZM102 22L82 26V44L102 50Z" className="tc" /><rect x="32" y="13" width="44" height="38" rx="5" className="cc" /></>,
  mural: <><path d="M0 18H108M0 34H108M0 50H108" className="z m" />{[[7, 9, 28, 20], [7, 34, 28, 22], [40, 9, 28, 30], [40, 44, 28, 12], [73, 9, 28, 14], [73, 28, 28, 28]].map(([x, y, w, h]) => <rect key={x + '-' + y} x={x} y={y} width={w} height={h} rx="4" className="cc" />)}</>,
  indice: <><path d="M36 31H62" className="z g" /><path d="M32 16C50 16 48 28 62 28M34 47C50 47 48 36 62 36" className="z" /><rect x="8" y="12" width="22" height="6" rx="3" className="tc" /><rect x="8" y="27" width="30" height="8" rx="3" className="rc" /><rect x="8" y="44" width="24" height="6" rx="3" className="tc" /><rect x="60" y="9" width="40" height="46" rx="5" className="cc" /></>,
  cartoes: MINI.cartoes,
}
export function BotaoLayoutPaginas({ layout }: { layout: LayoutPaginas }) {
  return <EscolherLayout atual={layout} padrao={LAYOUT_PAGINAS_PADRAO} opcoes={LAYOUTS_PAGINAS} mini={MINI_PAGINAS} escolher={escolherLayoutPaginas} />
}

/** Altura natural do cartão, sem o aperto de agora (mede e devolve na mesma hora, nada pisca). */
function natural(el: HTMLElement) {
  const h = el.style.height, z = el.style.getPropertyValue('--z'), ap = el.dataset.aperto, tinha = el.classList.contains('com-altura')
  el.style.height = ''; el.style.setProperty('--z', '1'); el.dataset.aperto = '0'; el.classList.remove('com-altura')
  const vazio = (el.querySelector<HTMLElement>(':scope > .peca-corpo')?.offsetHeight ?? 0) < 8
  const r = vazio ? 0 : el.offsetHeight
  el.style.height = h; el.style.setProperty('--z', z || '1'); if (ap != null) el.dataset.aperto = ap; if (tinha) el.classList.add('com-altura')
  return r
}
/** em que bloco a pessoa estava em cada página: ao voltar, continua nele */
const ondeEstava: Record<number, string> = {}

export function Palco({ quadro, pagina, blocos, outros, trazer, adicionar, ir }: {
  quadro: QuadroPalco; pagina: number; blocos: Bloco[]
  /** blocos que estão nas outras páginas e podem vir para esta */ outros: { id: string; titulo: string; pagina: number }[]
  trazer: (id: string) => void; adicionar: () => void; ir: (h: string) => void
}) {
  const vista = (quadro.layout === 'cartoes' ? 'palco' : quadro.layout) as VistaPalco
  const raiz = useRef<HTMLDivElement>(null), cena = useRef<CenaPalco | null>(null)
  const [tam, setTam] = useState({ w: innerWidth, alto: innerHeight })
  const [alturas, setAlturas] = useState<Record<string, number>>({})
  const [focoId, setFocoId] = useState(ondeEstava[pagina] ?? '')
  const [area, setArea] = useState({ topo: 100, piso: 700 })
  const focar = (id: string) => { ondeEstava[pagina] = id; setFocoId(id) }

  useLayoutEffect(() => {
    const el = raiz.current!
    const f = () => {
      const r = el.getBoundingClientRect(), z = r.width / (el.clientWidth || 1) || 1, alto = Math.max(420, Math.floor((innerHeight - r.top - scrollY) / z))
      setTam((t) => (t.w === el.clientWidth && t.alto === alto ? t : { w: el.clientWidth, alto }))
    }
    f(); const ro = new ResizeObserver(f); ro.observe(document.body); if (el.parentElement) ro.observe(el.parentElement)
    addEventListener('resize', f); const t = setTimeout(f, 400)
    return () => { ro.disconnect(); removeEventListener('resize', f); clearTimeout(t) }
  }, [quadro.comBarras])
  const u = Math.max(0.85, Math.min(tam.w / 1440, tam.alto / 810, 2.2))

  // a altura de cada bloco muda sozinha (dado que chega, lista que cresce): mede de novo e a cena se rearruma
  const ids = blocos.map((b) => b.id).join('|')
  useLayoutEffect(() => {
    const els = [...raiz.current!.querySelectorAll<HTMLElement>('[data-bloco]')]
    let f = 0
    const medir = () => {
      f = 0
      const novo = Object.fromEntries(els.map((e) => [e.dataset.bloco!, natural(e)]))
      setAlturas((v) => (els.length === Object.keys(v).length && els.every((e) => Math.abs((v[e.dataset.bloco!] ?? -9) - novo[e.dataset.bloco!]) < 3) ? v : novo))
    }
    medir()
    const mo = new MutationObserver(() => { if (!f) f = requestAnimationFrame(medir) })
    for (const e of els) { const c = e.querySelector(':scope > .peca-corpo'); if (c) mo.observe(c, { childList: true, subtree: true, characterData: true }) }
    void document.fonts?.ready.then(medir); const t = setTimeout(medir, 600)
    return () => { mo.disconnect(); cancelAnimationFrame(f); clearTimeout(t) }
  }, [ids])

  const vivos = useMemo(() => blocos.filter((b) => alturas[b.id] > 0), [ids, alturas])
  // sem escolha da pessoa, abre no primeiro bloco com algo a mostrar (um "nada por aqui" é baixinho)
  const achado = vivos.findIndex((b) => b.id === focoId), cheio = vivos.findIndex((b) => alturas[b.id] > 150)
  const foco = achado >= 0 ? achado : Math.max(0, cheio), atual = vivos[foco]
  const andar = (n: number) => { if (vivos.length) focar(vivos[(foco + n + vivos.length) % vivos.length].id) }

  useLayoutEffect(() => {
    const r = raiz.current!, cab = r.querySelector<HTMLElement>('.ini-cab')!, pe = r.querySelector<HTMLElement>('.pal-pe')
    const topo = Math.max(cab.offsetTop + cab.offsetHeight, 74 * u) + 20 * u, piso = pe ? pe.offsetTop - 16 * u : tam.alto - 32 * u
    setArea((a) => (Math.abs(a.topo - topo) < 1 && Math.abs(a.piso - piso) < 1 ? a : { topo, piso }))
  }, [tam, u, vista, vivos.length])
  const poses = useMemo(() => {
    const l = vivos.map((b) => ({ id: b.id, h: alturas[b.id] })), a = { W: tam.w, H: tam.alto, u, ...area }
    return vista === 'palco' ? posesPalco(l, foco, a) : vista === 'mural' ? posesMural(l, a) : posesIndice(l, foco, a)
  }, [vivos, alturas, foco, vista, tam, u, area])
  // só o bloco da frente responde ao toque; os outros vêm para o centro
  useLayoutEffect(() => { for (const c of raiz.current!.querySelectorAll<HTMLElement>('.pal-peca > .peca-corpo')) c.inert = Boolean(c.closest('.longe')) }, [foco, vista, vivos])
  useEffect(() => { const c = criarCenaPalco(raiz.current!); cena.current = c; return () => { c.fim(); cena.current = null } }, [])
  useEffect(() => {
    const r = raiz.current!, o = r.getBoundingClientRect(), z = o.width / (r.clientWidth || 1) || 1
    const nomes = vivos.map((b) => { const e = r.querySelector<HTMLElement>(`[data-nome="${CSS.escape(b.id)}"] span`); if (!e) return null; const q = e.getBoundingClientRect(); return { x: (q.right - o.left) / z + 14 * u, y: (q.top + q.height / 2 - o.top) / z } })
    cena.current?.ir({ ids: vivos.map((b) => b.id), hs: vivos.map((b) => alturas[b.id]), poses, vista, foco, area: { W: tam.w, H: tam.alto, u, ...area }, nomes })
  }, [poses, vista])
  useEffect(() => {
    if (vista === 'mural') return
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,[role=dialog],[contenteditable]') || document.querySelector('[role=dialog]')) return
      if (e.key === 'ArrowRight' || (vista === 'indice' && e.key === 'ArrowDown')) { e.preventDefault(); andar(1) } else if (e.key === 'ArrowLeft' || (vista === 'indice' && e.key === 'ArrowUp')) { e.preventDefault(); andar(-1) }
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })

  const n = vivos.length, medido = Object.keys(alturas).length > 0 || !blocos.length
  const frase = n ? `${maiuscula(extenso(n))} ${n === 1 ? 'bloco seu.' : 'blocos seus.'}` + (n > 1 && vista === 'palco' ? ' Toque em um para trazer ao centro.' : '') : ''
  const parar = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div ref={raiz} className={'pal pal-' + vista} style={{ height: tam.alto, '--u': u } as CSSProperties} onPointerDown={parar} onPointerUp={parar} onTouchStart={parar} onTouchEnd={parar} onWheel={parar}>
      <div className={'ini' + (tam.w < 980 ? ' estreito' : '') + (quadro.comBarras ? ' com-barras' : '')} data-vista={vista}>
        <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
        <i className="ini-cor ini-cor-a" aria-hidden="true" />
        {vivos.map((b, i) => <i key={b.id} data-corfita={b.id} className={'ini-cor pal-c' + (i % 4)} style={b.cor ? { color: b.cor } : undefined} aria-hidden="true" />)}
        <header className="ini-cab"><h1>Página {pagina}</h1>{frase && <p>{frase}</p>}</header>
        <div className="ini-botoes">
          {!quadro.comBarras && <NavPaginas pagina={pagina} ir={ir} />}
          <button type="button" className="ini-bt" onClick={adicionar}><Icone n="mais" t={19} />Adicionar</button>
          <BotaoLayoutPaginas layout={quadro.layout} />
          {!quadro.comBarras && quadro.sino}
          <button type="button" className="ini-bt so-icone" onClick={quadro.menu} aria-label={quadro.comBarras ? 'Esconder as barras' : 'Mostrar as barras e as outras páginas'} title={quadro.comBarras ? 'Esconder as barras' : 'Mostrar as barras e as outras páginas'}><Icone n={quadro.comBarras ? 'tela-cheia' : 'menu'} t={20} /></button>
        </div>
        {vista === 'indice' && n > 0 && <ol className="pal-nomes" style={{ top: area.topo, height: area.piso - area.topo, '--fn': `${Math.min(34, Math.max(17, ((area.piso - area.topo) / u / n) * 0.52))}px` } as CSSProperties}>
          {vivos.map((b, i) => <li key={b.id}><button type="button" data-nome={b.id} title={b.titulo} className={i === foco ? 'on' : ''} aria-current={i === foco || undefined} onClick={() => focar(b.id)}><span>{b.titulo}</span></button></li>)}
        </ol>}
        {medido && !n && <div className="pal-vazia">
          <h2>Esta página ainda está livre.</h2>
          <p>{outros.length ? 'Escolha o que quer ver aqui. O bloco sai da página onde está e vem para esta.' : 'Adicione um bloco para começar.'}</p>
          <div>{[...outros].sort((a, b) => Number(a.id.startsWith('topo-')) - Number(b.id.startsWith('topo-'))).slice(0, 10).map((o) => <button key={o.id} type="button" className="ini-bt forte" onClick={() => trazer(o.id)}>{o.titulo}</button>)}</div>
          <button type="button" className="ini-bt forte cheio" onClick={adicionar}><Icone n="mais" t={20} />Adicionar outro bloco</button>
        </div>}
        {vista !== 'mural' && n > 1 && atual && <footer className="pal-pe">
          <button type="button" className="ini-bt so-icone" aria-label="Bloco anterior" title="Bloco anterior" onClick={() => andar(-1)}><Icone n="voltar" t={20} /></button>
          <span aria-live="polite"><b>{foco + 1} de {n}</b>{vista === 'palco' && <> {atual.titulo}</>}</span>
          <button type="button" className="ini-bt" onClick={() => andar(1)}>Próximo</button>
        </footer>}
      </div>
      <div className="mesa-col pal-blocos">
        {blocos.map((b) => {
          const i = vivos.findIndex((v) => v.id === b.id), p = poses[i], longe = vista !== 'mural' && i !== foco, some = !p || p.o < 0.02
          return (
            <div key={b.id} data-bloco={b.id} data-peca={b.id} className={'peca pal-peca' + (p?.alt ? ' com-altura' : '') + (b.estilo ? ' com-cor' : '') + (longe ? ' longe' : '')} style={{ width: LARGURA, ...b.estilo, ...(p?.alt ? { height: p.alt } : {}) }}>
              <b className="peca-nome">{b.titulo}</b>
              {b.no}
              <AjusteDeEspaco />
              {longe && !some && <button type="button" className="pal-traz" aria-label={'Trazer ao centro: ' + b.titulo} title={b.titulo} onClick={() => focar(b.id)} />}
              {vista === 'mural' && n > 1 && <button type="button" className="pal-amplia" aria-label={'Ver grande: ' + b.titulo} title="Ver grande" onClick={() => { focar(b.id); escolherLayoutPaginas('palco') }}><Icone n="tela-cheia" t={15} /></button>}
            </div>)
        })}
      </div>
    </div>
  )
}
