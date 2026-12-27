/*
 * Apresentações de reunião na pegada da Central (dono 24/12 0h28: "também mudar os layouts das apresentações"). Serve às três
 * que existem (reunião da Central, reunião com os técnicos e Pente-fino): cada uma só entrega os seus assuntos já escritos.
 * O padrão de sempre continua sendo o padrão; estes sete são escolha, no botão Layout. "Fazer diferente" vale aqui também.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'
import { atributos, chaveVisual, type TipoApres, type Visual } from '../../lib/diferente'
import { escolherLayoutApres, LAYOUTS_APRES, useLayoutApres, type LayoutApres } from '../../lib/layoutInicio'
import { CabeNaTela } from '../CabeNaTela'
import { FazerDiferente } from '../FazerDiferente'
import { useDispositivo } from '../../lib/bloqueio'
import { posesApres, type TomApres, type VistaApres } from './cenaApres'
import { criarFitas, type Fitas } from './fitas'
import { EscolherLayout } from './Inicio'
import { MINIS } from './minis'
import { LAYOUTS_DO_ESTILO, naCentral, useEstiloDaqui } from '../../lib/estilo'
import './inicio.css'
import './apres-viva.css'

export type Quadro = { k: string; olho: string; titulo: string; /** nome curto, para as paradas */ curto?: string; valor?: string; apoio?: string; itens?: { nome: string; valor?: string; detalhe?: string; tom?: TomApres; /** vira comando daqui: quem, o quê, até quando */ cmd?: [string, string, string] }[]; pergunta?: { a: string; q: string }; tom: TomApres }

export const MINI: Record<LayoutApres, ReactNode> = {
  padrao: <><rect x="8" y="10" width="92" height="44" rx="5" className="l" fill="none" /><rect x="16" y="18" width="52" height="9" rx="3" className="tc" /><path d="M16 36H84M16 44H62" className="l" /></>,
  caminho: <><rect x="10" y="9" width="54" height="17" rx="4" className="tc" /><path d="M0 50C18 50 20 40 34 42S62 54 78 48S100 38 108 40" className="z g" /></>,
  parede: <><rect x="8" y="12" width="46" height="40" rx="5" className="tc" /><path d="M56 32C66 32 64 16 74 16M56 32H74M56 32C66 32 64 48 74 48" className="z m" />{[11, 27, 43].map((y) => <rect key={y} x="78" y={y} width="23" height="10" rx="3" className="cc" />)}</>,
  manchete: <><rect x="12" y="12" width="84" height="24" rx="5" className="tc" /><path d="M0 52C20 46 34 58 54 52S90 46 108 52" className="z g" /></>,
  origem: MINIS.origem, mural: MINIS.mural, degraus: <>{[[6, 45], [30, 33], [54, 21], [78, 9]].map(([x, y], i) => <rect key={x} x={x} y={y} width="24" height={58 - y} className={i === 2 ? 'tc' : 'cc'} />)}<path d="M6 45H30M30 33H54M54 21H78M78 9H102" className="z g" /></>,
  cidade: <><rect x="8" y="8" width="66" height="13" rx="3" className="tc" />{[[8, 36, 16], [28, 28, 20], [52, 40, 16], [72, 34, 16]].map(([x, y, w], k) => <rect key={x} x={x} y={y} width={w} height={56 - y} className={k === 1 ? 'tc' : 'cc'} />)}<path d="M0 58H108" className="z g" /></>,
  capa: MINIS.capa,
  orbita: <><path d="M8 2C30 16 30 48 8 62" className="z g" /><circle cx="25" cy="32" r="6" className="tc" /><rect x="42" y="16" width="58" height="13" rx="3" className="tc" /><path d="M42 38H96M42 47H80" className="l" /></>,
}
/** Aberta de dentro da Central, a apresentação segue o layout da Central. */
function useApresDaqui(): LayoutApres { const l = useLayoutApres(), e = useEstiloDaqui(); return naCentral() ? LAYOUTS_DO_ESTILO[e].apres : l }
export function BotaoLayoutApres() {
  const l = useApresDaqui()
  return useDispositivo() === 'celular' ? null : <EscolherLayout tela="apres" atual={l} opcoes={LAYOUTS_APRES} mini={MINI} escolher={escolherLayoutApres} />
}
/** O layout em cena escolhido; null = a apresentação de sempre (no celular, sempre ela). */
export function useVistaApres(): VistaApres | null {
  const l = useApresDaqui(), cel = useDispositivo() === 'celular'
  return cel || l === 'padrao' ? null : l
}

/** Lista comprida vira mais de um assunto, para a letra continuar grande. */
export function fatiar<T>(l: T[], texto: (x: T) => string): T[][] {
  const r: T[][] = []; let s = 0
  for (const x of l) { const p = 60 + texto(x).length; if (!r.length || s + p > 640 || r[r.length - 1].length >= 6) { r.push([]); s = 0 } r[r.length - 1].push(x); s += p }
  return r
}

export function ApresViva({ vista, tipo, titulo, quadros, k: k0, ir, fechar, visual: visual0 = null, controles, semLayout, botao, extra }: { /** a reunião das metas escolhe o modelo no botão dela */ semLayout?: boolean; vista: VistaApres; tipo: TipoApres; titulo: string; quadros: Quadro[]; k: number; ir: (k: number) => void; fechar: () => void; visual?: Visual | null; /** Análise do time e Reunião com os técnicos: os botões delas no alto, no lugar dos da apresentação */ controles?: ReactNode; /** botão de cada linha que pode virar comando */ botao?: (cmd: [string, string, string]) => ReactNode; /** janelas por cima */ extra?: ReactNode }) {
  const n = quadros.length, k = Math.max(0, Math.min(n - 1, k0)), q = quadros[k]
  const [visual, setVisual] = useState<Visual | null>(visual0), roupa = visual ? chaveVisual(visual) : ''
  const raiz = useRef<HTMLDivElement>(null), fitas = useRef<Fitas | null>(null), x0 = useRef<number | null>(null)
  const [tam, setTam] = useState({ w: innerWidth, h: innerHeight }), u = Math.max(0.75, Math.min(tam.w / 1440, tam.h / 750, 2.6))
  useLayoutEffect(() => {
    const el = raiz.current!, f = () => setTam((t) => (t.w === el.clientWidth && t.h === el.clientHeight ? t : { w: el.clientWidth, h: el.clientHeight })), ro = new ResizeObserver(f)
    f(); ro.observe(el); return () => ro.disconnect()
  }, [])
  // tela cheia do computador; se já estava, fechar a apresentação não tira
  useEffect(() => {
    if (document.fullscreenElement) return
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    return () => { if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
  }, [])
  const andar = (d: number) => { const p = Math.max(0, Math.min(n - 1, k + d)); if (p !== k) ir(p) }
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (document.querySelector('.ini-veu, .senha-fundo, .rmx-veu')) return
      if (e.key === 'Escape') fechar()
      else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !(e.target as Element).closest?.('button'))) { e.preventDefault(); andar(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); andar(-1) }
    }
    // antes de todos: com a janela do Layout aberta, o Esc é dela
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true)
  })
  const tons = quadros.map((x) => x.tom).join()
  const cena = useMemo(() => posesApres(vista, tons.split(',') as TomApres[], k, { W: tam.w, H: tam.h, u, topo: 96 * u, piso: tam.h - 92 * u }), [vista, tons, k, tam, u])
  useEffect(() => { const f = criarFitas(raiz.current!); fitas.current = f; return () => f.fim() }, [roupa])
  useEffect(() => { fitas.current?.ir(cena.fitas, tam.w, tam.h) }, [cena, tam, roupa])
  if (!q) return null
  const px = (c: { x: number; y: number; w: number; h: number }): CSSProperties => ({ transform: `translate(${Math.round(c.x)}px, ${Math.round(c.y)}px)`, width: c.w, height: c.h })
  return createPortal(
    <div ref={raiz} className={'ini av av-' + vista} role="dialog" aria-modal="true" aria-label={(controles ? '' : 'Apresentação: ') + titulo} style={{ '--u': u } as CSSProperties} data-sem-layout={semLayout || undefined} {...atributos(visual)}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }} onTouchEnd={(e) => { if (x0.current == null) return; const d = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(d) > 60) andar(d < 0 ? 1 : -1) }}>
      <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
      {quadros.map((x, i) => <i key={x.k} className={'ini-cor av-t-' + (x.tom || 'a')} data-corfita={i} />)}
      <header className="av-cab"><b>{titulo}</b><span className="av-ctl"><BotaoLayoutApres />{controles ?? <><FazerDiferente tipo={tipo} visual={visual} mudar={setVisual} classe="ini-bt" /><button type="button" className="ini-bt" onClick={fechar}><Icone n="fechar" t={18} />Fechar</button></>}</span></header>
      <main className="av-caixa" style={px(cena.caixa)}><CabeNaTela key={vista + q.k + roupa} className="av-entra"><article className={'av-q av-c-' + (q.tom || 'a') + (q.valor ? ' com-valor' : '')} aria-live="polite">
        <p className="av-olho">{q.olho}</p>
        {q.valor && <strong className="av-valor">{q.valor}</strong>}
        <h1 className={q.titulo.length > 90 ? 'longo' : ''}>{q.titulo}</h1>
        {q.apoio && <p className="av-apoio">{q.apoio}</p>}
        {q.itens && q.itens.length > 0 && <ul className={'av-itens' + (q.itens.some((x) => (x.nome + (x.detalhe ?? '')).length > 60) ? ' largos' : '')}>{q.itens.map((x, i) => <li key={i} className={'av-c-' + (x.tom || 'a')}>{x.valor && <b>{x.valor}</b>}<span>{x.nome}{x.detalhe && <small>{x.detalhe}</small>}</span>{x.cmd && botao?.(x.cmd)}</li>)}</ul>}
        {q.pergunta && <p className="av-perg"><small>Pergunte a {q.pergunta.a}</small><b>{q.pergunta.q}</b></p>}
      </article></CabeNaTela></main>
      <nav aria-label="Assuntos da apresentação">{cena.paradas.map((p) => <button key={quadros[p.i].k} type="button" className={'av-parada av-c-' + (quadros[p.i].tom || 'a') + (p.i === k ? ' on' : p.i < k ? ' foi' : '')} aria-current={p.i === k ? 'step' : undefined} aria-label={`Assunto ${p.i + 1}: ${quadros[p.i].curto ?? quadros[p.i].titulo}`} title={quadros[p.i].curto ?? quadros[p.i].titulo} style={px(p)} onClick={() => ir(p.i)}>
        {(vista === 'caminho' || vista === 'manchete' || vista === 'orbita') && <i style={{ transform: `translate(${p.px - p.x}px, ${p.py - p.y}px)` }} />}{vista !== 'manchete' && <span><small>{p.i + 1}</small><b>{quadros[p.i].curto ?? quadros[p.i].titulo}</b></span>}</button>)}</nav>
      {extra}
      <footer className="av-pe"><span>{k + 1} de {n}</span><button type="button" className="ini-bt forte" disabled={k === 0} onClick={() => andar(-1)}>Anterior</button><button type="button" className="ini-bt forte cheio" autoFocus disabled={k === n - 1} onClick={() => andar(1)}>Próximo</button></footer>
    </div>, document.body)
}
