import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { Icone } from '../../icones'
import { escolherLayoutDados, LAYOUTS_DADOS, type LayoutDados } from '../../lib/layoutInicio'
import { acharNumero, lerLinha, type Leitura, type NumeroLido } from '../../lib/leituraDado'
import { numerosDaPagina, type NumeroDaPagina } from '../../lib/numerosDaPagina'
import { mostrar, rotulo } from '../LeituraDado'
import { casosNoPente, porTela, posesCapa, posesCidade, posesDegraus, posesHistoria, posesMuralDados, posesNascente, posesNumeros, posesOrbita, posesOrigem, posesPente, type CenaDado, type VistaDados } from './cenaDados'
import { criarFitas, type Fitas } from './fitas'
import { EscolherLayout, porCima } from './Inicio'
import { MINIS } from './minis'
import './inicio.css'
import './cena-dados.css'

/*
 * Dados públicos na pegada da Central (dono 24/12: "os dados públicos e o pente fino também nessa mesma pegada... sempre com a
 * opção de mudar o layout"). A página de sempre continua inteira: ela fica guardada ao lado e abre por cima, já no número tocado,
 * com a explicação, a cobrança e as tabelas. A cena só mostra, grande, os números que estão escritos nela.
 */
export type ItemCena = Pick<NumeroDaPagina, 'k' | 'nome' | 'valor' | 'detalhe' | 'tom' | 'seta'> & { lido?: Pick<NumeroLido, 'serie' | 'prev' | 'meta' | 'meta_mostra' | 'frase' | 'u' | 'casas'> | null; /** o botão principal do número */ acao: string; /** pente-fino: grossura da fita (o dinheiro) */ peso?: number }

export const MINI: Record<LayoutDados, ReactNode> = {
  nascente: <><path d="M0 38H42C60 38 56 14 74 14M0 42H42C60 42 58 32 74 32M0 46H42C60 46 56 50 74 50" className="z g" /><rect x="8" y="14" width="32" height="17" rx="4" className="cc" /><rect x="79" y="10" width="21" height="8" rx="3" className="tc" /><rect x="79" y="28" width="21" height="8" rx="3" className="tc" /><rect x="79" y="46" width="21" height="8" rx="3" className="tc" /></>,
  historia: <><path d="M10 52C28 50 30 38 46 40S70 30 98 22" className="z g" /><rect x="8" y="8" width="38" height="16" rx="4" className="cc" /><rect x="54" y="11" width="28" height="5" rx="2.5" className="tc" /></>,
  numeros: MINIS.numeros,
  origem: MINIS.origem,
  mural: MINIS.mural,
  orbita: MINIS.orbita,
  degraus: MINIS.degraus,
  cidade: MINIS.cidade,
  capa: MINIS.capa,
  pagina: <><rect x="8" y="8" width="92" height="12" rx="3.5" className="cc" /><path d="M8 30H100M8 40H100M8 50H76" className="l" /></>,
}
export function BotaoLayoutDados({ layout }: { layout: LayoutDados }) {
  return <EscolherLayout tela="dados" atual={layout} opcoes={LAYOUTS_DADOS} mini={MINI} escolher={escolherLayoutDados} />
}

/** Os números que a página mostra agora. Refaz sozinho quando chega dado novo ou a página troca de assunto. */
export function useNumerosDaPagina(raiz: RefObject<HTMLElement | null>, chave: string, ativo: boolean, abriu: () => void): NumeroDaPagina[] | undefined {
  const [g, setG] = useState<{ chave: string; l: NumeroDaPagina[] } | null>(null)
  const avisar = useRef(abriu); avisar.current = abriu
  useEffect(() => {
    const r = raiz.current
    if (!r || !ativo) return
    let t = 0
    const inicio = performance.now()
    const ler = () => {
      const l = numerosDaPagina(r)
      // dado ainda chegando: espera um pouco antes de dizer que a página não tem número
      if (!l.length && performance.now() - inicio < 1100) { t = window.setTimeout(ler, 200); return }
      setG((v) => (v?.chave === chave && v.l.length === l.length && v.l.every((x, i) => x.k === l[i].k && x.el === l[i].el && x.tom === l[i].tom && x.seta === l[i].seta && x.detalhe === l[i].detalhe) ? v : { chave, l }))
    }
    t = window.setTimeout(ler, 60)
    const mo = new MutationObserver((m) => {
      // o número pedido na lista, ou a volta de uma cobrança, abre a explicação sozinho: a página vem junto
      if (m.some((x) => x.type === 'attributes' && x.attributeName === 'data-aberta' && (x.target as HTMLElement).dataset.aberta)) avisar.current()
      clearTimeout(t); t = window.setTimeout(ler, 90)
    })
    mo.observe(r, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-aberta', 'data-seta', 'data-tom', 'data-cor'] })
    return () => { clearTimeout(t); mo.disconnect() }
  }, [raiz, chave, ativo])
  return g?.chave === chave ? g.l : undefined
}
export const lidoDe = (l: Leitura | null | undefined, n: NumeroDaPagina) => acharNumero(l, lerLinha(n.el)) ?? acharNumero(l, n)

/** Os alertas da página na cena (dono 24/12 9h40): um botão com quantos são, que abre todos por cima, cada um com o seu X. */
export function AlertasDaCena({ children }: { children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null), [n, setN] = useState(0), [aberto, setAberto] = useState(false)
  useEffect(() => {
    const el = caixa.current; if (!el) return
    const f = () => setN(el.querySelectorAll('.ar-faixa').length + (Number(/\+(\d+)/.exec(el.querySelector('.ar-pilha')?.textContent ?? '')?.[1]) || 0))
    f(); const mo = new MutationObserver(f); mo.observe(el, { childList: true, subtree: true, characterData: true }); return () => mo.disconnect()
  }, [])
  useEffect(() => { if (!n) setAberto(false) }, [n])
  useEffect(() => { if (!aberto) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); setAberto(false) } }; addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true) }, [aberto])
  return <>
    {n > 0 && <button type="button" className="ini-bt cd-alertas" aria-haspopup="dialog" onClick={() => setAberto(true)}><Icone n="alerta" t={18} />{n === 1 ? 'Um alerta novo' : `${n} alertas novos`}</button>}
    {porCima(<div className="ini-veu alto" style={aberto ? undefined : { display: 'none' }} onClick={() => setAberto(false)}><div className="ini-janela ini-escolha cd-alertas-j" role={aberto ? 'dialog' : undefined} aria-label="Alertas" onClick={(e) => e.stopPropagation()}>
      <header><b>Alertas</b><button type="button" className="ini-x" aria-label="Fechar" onClick={() => setAberto(false)}><Icone n="fechar" t={20} /></button></header>
      <div ref={caixa}>{children}</div>
    </div></div>)}
  </>
}

/** Capa: a data e a hora da edição, como num jornal. */
export function EdicaoDeHoje({ classe = 'cd-data' }: { classe?: string }) {
  const [t, setT] = useState(Date.now)
  useEffect(() => { const i = setInterval(() => setT(Date.now()), 3e4); return () => clearInterval(i) }, [])
  const f = (o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', ...o })
  return <p className={classe}><span>{f({ weekday: 'long' })}</span><span>{f({ day: 'numeric', month: 'long' })}</span><b>Edição das {f({ hour: 'numeric', minute: '2-digit' }).replace(':', 'h')}</b></p>
}

export function CenaDados({ vista, itens, chave, titulo, agir, extra, pe, coberta, regua = 'meta', focarEm, aoFocar, alto: noAlto }: {
  /** página 1: a linha do alto, com as páginas e os botões */ alto?: ReactNode; vista: VistaDados; itens: ItemCena[]; /** a página: trocou, volta ao primeiro número */ chave: string; /** frase do alto */ titulo?: string
  agir: (i: ItemCena) => void; /** botões ao lado do principal */ extra?: (i: ItemCena) => ReactNode; /** embaixo da cena */ pe?: ReactNode; /** a página está aberta por cima */ coberta?: boolean; /** nome da linha tracejada da História */ regua?: string; /** caso aberto ao lado: a cena acompanha */ focarEm?: string; /** o número que está em destaque agora */ aoFocar?: (k: string) => void
}) {
  const raiz = useRef<HTMLDivElement>(null), fitas = useRef<Fitas | null>(null)
  const [tam, setTam] = useState({ w: innerWidth, alto: innerHeight })
  const [area, setArea] = useState({ topo: 60, piso: 600 })
  const [foco0, setFoco] = useState({ chave, k: '' })
  const foco = Math.max(0, foco0.chave === chave ? itens.findIndex((x) => x.k === foco0.k) : 0)
  useLayoutEffect(() => {
    const el = raiz.current!
    const f = () => { const cab = el.parentElement?.querySelector<HTMLElement>('.dp-cab'); if (cab) el.parentElement!.style.setProperty('--dp-topo', `${cab.offsetHeight}px`); const r = el.getBoundingClientRect(), z = r.width / (el.clientWidth || 1) || 1, alto = Math.max(400, Math.floor((innerHeight - r.top - scrollY) / z)); setTam((t) => (t.w === el.clientWidth && t.alto === alto ? t : { w: el.clientWidth, alto })) }
    f(); const ro = new ResizeObserver(f); ro.observe(document.body); if (el.parentElement) ro.observe(el.parentElement)
    addEventListener('resize', f); const t = setTimeout(f, 400)
    return () => { ro.disconnect(); removeEventListener('resize', f); clearTimeout(t) }
  }, [])
  const u = Math.max(0.8, Math.min(tam.w / 1440, tam.alto / 750, 2.4))
  useLayoutEffect(() => {
    const r = raiz.current!, p = r.querySelector<HTMLElement>('.cd-pe'), t = r.querySelector<HTMLElement>('.cd-titulo')
    const topo = (t ? t.offsetTop + t.offsetHeight + 14 * u : 30 * u), piso = p?.offsetHeight ? p.offsetTop - 14 * u : tam.alto - 26 * u
    setArea((a) => (Math.abs(a.topo - topo) < 1 && Math.abs(a.piso - piso) < 1 ? a : { topo, piso }))
  })
  const n = itens.length, escritos = itens.map((i) => (i.seta ? '↑' : '') + i.valor).join('\n'), valores = useMemo(() => escritos.split('\n'), [escritos]), a = { W: tam.w, H: tam.alto, u, ...area }
  const lido = itens[foco]?.lido, serie = lido?.serie && lido.serie.length > 1 ? lido.serie.slice(-24) : undefined
  // no pente o primeiro é o total e fica parado; quem anda são os casos
  const fixo = vista === 'pente' ? 1 : 0, cabem = fixo ? casosNoPente(a) : porTela(n, a), telas = Math.max(1, Math.ceil((n - fixo) / cabem)), tela = Math.floor(Math.max(0, foco - fixo) / cabem)
  useEffect(() => { if (focarEm) setFoco({ chave, k: focarEm }) }, [focarEm, chave])
  const emDestaque = itens[foco]?.k ?? ''
  useEffect(() => { aoFocar?.(emDestaque) }, [emDestaque]) // eslint-disable-line react-hooks/exhaustive-deps
  const cena = useMemo((): CenaDado => {
    if (!n) return { lugares: [], fitas: [], pontos: [] }
    if (vista === 'pente') return posesPente(valores, itens.map((i) => i.peso ?? 0), tela * cabem, a)
    const P = { nascente: posesNascente, origem: posesOrigem, mural: posesMuralDados, orbita: posesOrbita, degraus: posesDegraus, cidade: posesCidade }
    if (vista === 'capa') return posesCapa(valores, foco, a, itens.map((i) => i.nome), Boolean(titulo))
    return vista in P ? P[vista as keyof typeof P](valores, foco, a) : vista === 'numeros' ? posesNumeros(valores, tela * cabem, a) : posesHistoria(valores, foco, a, serie?.map((s) => s.v), lido?.prev?.v, lido?.meta)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vista, valores, foco, tela, cabem, tam, area, u, lido])
  useEffect(() => { const c = criarFitas(raiz.current!); fitas.current = c; return () => { c.fim(); fitas.current = null } }, [])
  // a fita de cada número tem o nome dele: ao trocar de layout ou de número, é a mesma fita que anda
  useEffect(() => { fitas.current?.ir(cena.fitas.map((f) => ({ ...f, id: itens[Number(f.id)]?.k ?? f.id })), tam.w, tam.alto) }, [cena])
  // quem sai some onde estava, e quem entra aparece já no lugar (ninguém atravessa a tela)
  const cheias = vista === 'origem' || vista === 'mural' || vista === 'degraus' || vista === 'cidade' || vista === 'capa' // o lugar inteiro é uma caixa
  const antes = useRef(new Map<string, CSSProperties>()), visiveis = useRef(new Set<string>())
  useEffect(() => { visiveis.current = new Set(cena.lugares.map((l) => itens[l.i]?.k)) }, [cena])
  const estiloDe = (k: string, l?: (typeof cena.lugares)[number]) => {
    if (l) antes.current.set(k, { transform: `translate(${Math.round(l.x)}px, ${Math.round(l.y)}px)`, width: l.w, '--f': `${l.f}px`, '--fn': `${l.fn}px`, '--g': `${l.g}px`, ...(cheias ? { height: Math.round(l.h) } : {}), ...(l.nl ? { '--nl': l.nl } : {}), ...(l.pl ? { '--pl': l.pl } : {}) } as CSSProperties)
    return antes.current.get(k)
  }
  // Cidade: a parte acesa do prédio é a porcentagem do número; no Pente-fino, o dinheiro do caso perto do maior; sem uma nem outro, todas acesas
  const maior = Math.max(...itens.map((i) => i.peso ?? 0), 0), luzDe = (i: ItemCena) => (i.peso != null && maior ? i.peso / maior : /%$/.test(i.valor) ? Math.max(0, Math.min(1, parseFloat(i.valor.replace(/[^\d,-]/g, '').replace(',', '.')) / 100)) || 0 : 1)
  const andar = (d: number) => { if (!n) return; const p = vista === 'numeros' || fixo ? fixo + ((tela + d + telas) % telas) * cabem : (foco + d + n) % n; setFoco({ chave, k: itens[p].k }) }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (coberta || (e.target as HTMLElement).closest('input,textarea,select,[role=dialog],[contenteditable]') || document.querySelector('[role=dialog]')) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); andar(1) } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); andar(-1) }
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })
  const onde = new Map(cena.lugares.map((l) => [l.i, l])), atual = itens[foco], passa = vista === 'numeros' || fixo ? telas > 1 : n > 1
  const frase = (i: ItemCena) => i.lido?.frase || i.detalhe
  return (
    <div ref={raiz} className={'ini cd cd-' + vista + (noAlto ? ' cd-com-alto' : '')} style={{ height: tam.alto, '--u': u, ...(vista === 'cidade' || vista === 'capa' ? { '--cena-topo': `${area.topo}px`, '--cena-piso': `${area.piso}px` } : {}) } as CSSProperties} inert={coberta}>
      <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
      {itens.map((x, i) => <i key={x.k} data-corfita={i} className={`ini-cor cd-c${i % 4} cd-${x.tom || 'neutro'}`} aria-hidden="true" />)}
      {cena.dentes && <i className="cd-dentes" aria-hidden="true" style={{ left: cena.dentes.x, width: cena.dentes.w, top: cena.dentes.y1, height: cena.dentes.y2 - cena.dentes.y1 }} />}
      {noAlto}
      {vista === 'capa' && <EdicaoDeHoje />}
      {titulo && <h1 className="cd-titulo">{titulo}</h1>}
      {itens.map((x, i) => {
        const l = onde.get(i), noFoco = l?.papel === 'foco', curta = l?.papel === 'celula' || (vista === 'capa' && l?.papel === 'lado') ? x.detalhe : ''
        return (
          <div key={x.k} className={`cd-n cd-${x.tom || 'neutro'} ${l ? 'cd-p-' + l.papel + (l.dir ? ' cd-dir' : '') + (visiveis.current.has(x.k) ? '' : ' cd-novo') : 'cd-some'}`} inert={!l} style={estiloDe(x.k, l)}>
            {l?.predio && <i className="cd-predio" aria-hidden="true" style={{ width: l.predio.w, height: l.predio.h, '--cel': `${l.predio.cel}px`, '--jan': `${l.predio.fil * l.predio.cel * 1.2}px`, '--luz': `${Math.round(l.predio.fil * luzDe(x)) * l.predio.cel * 1.2}px` } as CSSProperties}><i /></i>}
            <button type="button" className="cd-b" title={x.nome} onClick={() => (noFoco || vista === 'numeros' || fixo ? agir(x) : setFoco({ chave, k: x.k }))}>
              <strong data-seta={x.seta || undefined}>{x.valor || '·'}</strong><b>{x.nome}</b>{curta && <small>{curta}</small>}
            </button>
            {noFoco && <div className="cd-mais">
              {frase(x) && <p>{frase(x)}</p>}
              <div className="cd-bts"><button type="button" className="ini-bt cheio" onClick={() => agir(x)}>{x.acao}</button>{extra?.(x)}</div>
            </div>}
          </div>)
      })}
      {vista === 'historia' && serie && cena.metaY != null && <div className="cd-meta" style={{ top: cena.metaY }}><span style={{ left: cena.metaX }}>{regua} {lido!.meta_mostra}</span></div>}
      {vista === 'historia' && serie && cena.pontos.map((p) => p.escrito && <span key={atual.k + p.k} className={'cd-ponto' + (p.previsto ? ' previsto' : p.k === serie.length - 1 ? ' ultimo' : '') + (p.jeito ? ' p-' + p.jeito : '')} style={{ transform: `translate(${p.x}px, ${p.y}px)`, '--sobe': `${p.sobe ?? 0}px` } as CSSProperties}>
        <b>{p.previsto ? lido!.prev.mostra ?? mostrar(lido!, lido!.prev.v!) : mostrar(lido!, serie[p.k].v)}</b><small>{p.previsto ? `previsão ${lido!.prev.quando ?? ''}` : rotulo(serie[p.k].t)}</small>
      </span>)}
      <footer className="cd-pe">
        {passa && <div className="cd-anda">
          <button type="button" className="ini-bt so-icone" aria-label="Anterior" title="Anterior" onClick={() => andar(-1)}><Icone n="voltar" t={20} /></button>
          <span aria-live="polite">{vista === 'numeros' || fixo ? `${tela + 1} de ${telas}` : `${foco + 1} de ${n}`}</span>
          <button type="button" className="ini-bt" onClick={() => andar(1)}>Próximo</button>
        </div>}
        {pe}
      </footer>
    </div>
  )
}
