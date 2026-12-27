import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Icone } from '../../icones'
import { extenso, maiuscula } from '../../lib/inicio'
import { escolherLayoutPaginas, LAYOUTS_PAGINAS, type LayoutPaginas } from '../../lib/layoutInicio'
import { AjusteDeEspaco } from '../CartaoPainel'
import { criarCenaPalco, LARGURA, posesCapaB, posesCidadeB, posesDegrausB, posesIndice, posesMural, posesOrbitaB, posesOrigemB, posesPalco, type CenaPalco, type VistaPalco } from './cenaPalco'
import { BotaoTimi } from '../Assessor'
import { BarraDaCena, BotoesDoPainel } from './Barra'
import { useFerramentas } from './ferramentas'
import { EdicaoDeHoje } from './EdicaoDeHoje'
import { EscolherLayout, MINI } from './Inicio'
import './inicio.css'
import { BotaoVideo } from '../BotaoVideo'
import './palco.css'

/*
 * Páginas 2 e 3 em tela cheia (dono 24/12: "tanto as páginas principais de 1 a 3... a pegada vai ser essa da central").
 * Os blocos são os mesmos que a pessoa pôs na página, vivos e na mesma ordem. Palco (padrão), Mural e Índice só mudam o lugar
 * de cada um; em Cartões ela arruma, muda a cor e tira, como antes. A página não rola.
 */
export type QuadroPalco = { layout: LayoutPaginas; menu: () => void; sino: ReactNode; /** página 1: o botão Layout dela */ botaoLayout?: ReactNode; /** página 1: aberto por cima da Estrada, da Origem ou do Um por vez */ voltar?: () => void }
type Bloco = { id: string; titulo: string; no: ReactNode; estilo?: CSSProperties; /** cor da fita, quando a pessoa escolheu a cor do bloco */ cor?: string }

const MINI_PAGINAS: Record<LayoutPaginas, ReactNode> = {
  palco: MINI.palco, mural: MINI.mural, indice: MINI.indice, cartoes: MINI.cartoes, origem: MINI.origem, orbita: MINI.orbita, degraus: MINI.degraus, cidade: MINI.cidade, capa: MINI.capa,
}
export function BotaoLayoutPaginas({ layout }: { layout: LayoutPaginas }) {
  return <EscolherLayout tela="paginas" atual={layout} opcoes={LAYOUTS_PAGINAS} mini={MINI_PAGINAS} escolher={escolherLayoutPaginas} />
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
export const focarNoBloco = (pagina: number, id: string) => { ondeEstava[pagina] = id }

export function Palco({ quadro, pagina, blocos, outros, trazer, ir }: {
  quadro: QuadroPalco; pagina: number; blocos: Bloco[]
  /** blocos que estão nas outras páginas e podem vir para esta */ outros: { id: string; titulo: string; pagina: number }[]
  trazer: (id: string) => void; ir: (h: string) => void
}) {
  const vista = (quadro.layout === 'cartoes' ? 'palco' : quadro.layout) as VistaPalco, f = useFerramentas()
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
  }, [])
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

  // Números: "Ver grande" deixa só aquele bloco, no mesmo estilo, até a pessoa voltar para todos
  const [so, setSo] = useState('')
  const vivos = useMemo(() => { const l = blocos.filter((b) => alturas[b.id] > 0), um = vista === 'mural' ? l.filter((b) => b.id === so) : []; return um.length ? um : l }, [ids, alturas, so, vista])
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
    return vista === 'mural' ? posesMural(l, a) : { palco: posesPalco, indice: posesIndice, origem: posesOrigemB, orbita: posesOrbitaB, degraus: posesDegrausB, cidade: posesCidadeB, capa: posesCapaB }[vista](l, foco, a)
  }, [vivos, alturas, foco, vista, tam, u, area])
  // só o bloco da frente responde ao toque; os outros vêm para o centro
  useLayoutEffect(() => { for (const c of raiz.current!.querySelectorAll<HTMLElement>('.pal-peca > .peca-corpo')) c.inert = Boolean(c.closest('.longe')) }, [foco, vista, vivos, poses])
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
  const frase = n ? `${maiuscula(extenso(n))} ${n === 1 ? 'bloco seu.' : 'blocos seus.'}` + (n > 1 && !['mural', 'indice'].includes(vista) ? ' Toque em um para trazer ao centro.' : '') : ''
  const parar = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div ref={raiz} className={'pal pal-' + vista} style={{ height: tam.alto, '--u': u } as CSSProperties} onPointerDown={parar} onPointerUp={parar} onTouchStart={parar} onTouchEnd={parar} onWheel={parar}>
      <div className={'ini' + (tam.w < 980 ? ' estreito' : '')} data-vista={vista}>
        <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
        <i className="ini-cor ini-cor-a" aria-hidden="true" />
        {vivos.map((b, i) => <i key={b.id} data-corfita={b.id} className={'ini-cor pal-c' + (i % 4)} style={b.cor ? { color: b.cor } : undefined} aria-hidden="true" />)}
        <header className="ini-cab"><h1>{vista === 'capa' && atual ? atual.titulo : `Página ${pagina}`}</h1>{frase && <p>{vista === 'capa' && `Página ${pagina}. `}{frase}</p>}{f?.sairDoFoco && <button type="button" className="ini-pede" onClick={f.sairDoFoco}>Foco ligado: só o que pede ação. Sair do foco</button>}</header>
        {vista === 'capa' && <EdicaoDeHoje />}
        <BarraDaCena pagina={pagina} sino={quadro.sino} menu={quadro.menu} ir={ir}>
          {quadro.voltar && <button type="button" className="ini-bt cheio" onClick={quadro.voltar}><Icone n="voltar" t={19} /><span>Voltar</span></button>}
          {vista === 'mural' && so && n === 1 && <button type="button" className="ini-bt cheio" onClick={() => setSo('')}><Icone n="voltar" t={19} /><span>Ver todos</span></button>}
          <BotaoTimi classe="ini-bt cheio" />
          <BotaoVideo />
          <BotoesDoPainel />
          {quadro.botaoLayout ?? <BotaoLayoutPaginas layout={quadro.layout} />}
        </BarraDaCena>
        {vista === 'indice' && n > 0 && <ol className="pal-nomes" style={{ top: area.topo, height: area.piso - area.topo, '--fn': `${Math.min(34, Math.max(17, ((area.piso - area.topo) / u / n) * 0.52))}px` } as CSSProperties}>
          {vivos.map((b, i) => <li key={b.id}><button type="button" data-nome={b.id} title={b.titulo} className={i === foco ? 'on' : ''} aria-current={i === foco || undefined} onClick={() => focar(b.id)}><span>{b.titulo}</span></button></li>)}
        </ol>}
        {medido && !n && <div className="pal-vazia">
          <h2>Esta página ainda está livre.</h2>
          <p>{outros.length ? 'Escolha o que quer ver aqui. O bloco sai da página onde está e vem para esta.' : 'Adicione um bloco para começar.'}</p>
          <div>{[...outros].sort((a, b) => Number(a.id.startsWith('topo-')) - Number(b.id.startsWith('topo-'))).slice(0, 10).map((o) => <button key={o.id} type="button" className="ini-bt forte" onClick={() => trazer(o.id)}>{o.titulo}</button>)}</div>
          <button type="button" className="ini-bt forte cheio" onClick={f?.adicionar}><Icone n="mais" t={20} />Adicionar outro bloco</button>
        </div>}
        {vista !== 'mural' && n > 1 && atual && <footer className="pal-pe">
          <button type="button" className="ini-bt so-icone" aria-label="Bloco anterior" title="Bloco anterior" onClick={() => andar(-1)}><Icone n="voltar" t={20} /></button>
          <span aria-live="polite"><b>{foco + 1} de {n}</b>{vista !== 'indice' && <> {atual.titulo}</>}</span>
          <button type="button" className="ini-bt" onClick={() => andar(1)}>Próximo</button>
        </footer>}
      </div>
      <div className="mesa-col pal-blocos">
        {blocos.map((b) => {
          const i = vivos.findIndex((v) => v.id === b.id), p = poses[i], longe = vista !== 'mural' && i !== foco && !p?.perto, some = !p || p.o < 0.02
          return (
            <div key={b.id} data-bloco={b.id} data-peca={b.id} className={'peca pal-peca' + (p?.alt ? ' com-altura' : '') + (b.estilo ? ' com-cor' : '') + (longe ? ' longe' : '')} style={{ width: LARGURA, ...b.estilo, ...(p?.alt ? { height: p.alt } : {}) }}>
              <b className="peca-nome" onClick={(e) => e.currentTarget.parentElement?.querySelector<HTMLElement>('[data-abre]')?.click()}>{b.titulo}</b>
              {b.no}
              <AjusteDeEspaco />
              {longe && !some && <button type="button" className="pal-traz" aria-label={'Trazer ao centro: ' + b.titulo} title={b.titulo} onClick={() => focar(b.id)} />}
              {vista === 'mural' && n > 1 && <button type="button" className="pal-amplia" aria-label={'Ver grande: ' + b.titulo} title="Ver grande" onClick={() => setSo(b.id)}><Icone n="tela-cheia" t={15} /></button>}
              {f?.arrumar && !longe && <button type="button" className={'pal-arruma' + (vista === 'mural' && n > 1 ? ' dois' : '')} aria-label={'Arrumar: ' + b.titulo} title="Cor, página, ordem e tirar" onClick={() => f.arrumar!(b.id)}><i style={b.cor ? { background: b.cor } : undefined} /></button>}
            </div>)
        })}
      </div>
    </div>
  )
}
