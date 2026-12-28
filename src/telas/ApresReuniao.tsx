/*
 * A apresentação da reunião das metas na tela (dono 27/12). Três modelos: Caminho (já vem marcado), Cartas e Letreiro.
 * Completa: como a meta anda, o que ficou pronto, o que foi combinado, a pauta e cada assunto. "Só a pauta" fica nos assuntos.
 * Nada rola: o desenho tem um tamanho só (deitado ou em pé) e cresce ou diminui inteiro para caber na tela.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { LAYOUTS_APRES } from '../lib/layoutInicio'
import { diaMes, ehModelo, MODELO_PADRAO, MODELOS_REUNIAO, preenchido, slidesDaPauta, slidesDaReuniao, type DadosSlides, type LinhaPauta, type Parada, type Slide } from '../lib/slidesReuniao'
import { telasDe } from '../lib/apresReuniao'
import { CabeNaTela } from './CabeNaTela'
import { MiniModelo } from './MiniModelo'
import { ApresViva, type Quadro } from './inicio/ApresViva'
import type { VistaApres } from './inicio/cenaApres'
import { useOrbita } from './fone/Orbita'
import './apres-reuniao.css'

type S<T extends Slide['tipo']> = Extract<Slide, { tipo: T }>
const falta = (d: DadosSlides) => (d.preenche ? `${d.preenche} ainda vai preencher` : 'Ainda sem o que decidir')

export function ApresReuniao({ d, so: so0, assunto, modelo, mudarModelo, fechar }: { d: DadosSlides; so: boolean; /** abre direto neste assunto */ assunto?: number; modelo: string; mudarModelo: (m: string) => void; fechar: () => void }) {
  const [so, setSo] = useState(so0), [m, setM] = useState(modelo), [troca, setTroca] = useState(false), celular = useOrbita(), completa = Boolean(d.projs || telasDe(d.apres).length), alterna = completa && d.pauta.length > 0
  const slides = useMemo(() => (so || !completa ? slidesDaPauta(d) : slidesDaReuniao(d)), [d, so, completa])
  const [k0, setK] = useState(() => (assunto == null ? 0 : Math.max(0, slides.findIndex((s) => s.tipo === 'assunto' && s.n === assunto + 1)))), k = Math.min(k0, slides.length - 1), s = slides[k]
  const outro = !ehModelo(m) && !celular && LAYOUTS_APRES.some((l) => 'v:' + l.id === m), nome = ehModelo(m) ? m : MODELO_PADRAO
  const andar = (n: number) => setK(Math.max(0, Math.min(slides.length - 1, k + n)))
  // trocar entre completa e só a pauta fica no mesmo assunto, quando ele existe nas duas
  const alternar = () => { const l = so ? slidesDaReuniao(d) : slidesDaPauta(d), j = l.findIndex((x) => x.k === s?.k); setSo(!so); setK(so ? (j < 0 || s.tipo === 'pauta' ? 0 : j) : Math.max(0, j)) }
  const [tam, setTam] = useState({ w: innerWidth, h: innerHeight }), x0 = useRef<number | null>(null)
  useLayoutEffect(() => { const f = () => setTam({ w: innerWidth, h: innerHeight }); addEventListener('resize', f); return () => removeEventListener('resize', f) }, [])
  useEffect(() => {
    if (celular || document.fullscreenElement) return
    void document.documentElement.requestFullscreen?.().catch(() => undefined)
    return () => { if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => undefined) }
  }, [celular])
  useEffect(() => {
    if (outro && !troca) return // a apresentação em cena já cuida das teclas
    const f = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); if (troca) setTroca(false); else fechar() }
      else if (troca) return
      else if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key) || (e.key === ' ' && !(e.target as Element).closest?.('button'))) { e.preventDefault(); andar(1) }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { e.preventDefault(); andar(-1) }
    }
    addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true)
  })
  if (!s) return null
  const tit = `Reunião de ${diaMes(d.quando)}`
  const escolher = (id: string) => { setM(id); mudarModelo(id); setTroca(false) }
  const janela = troca && createPortal(<div className="rmx-veu" onClick={() => setTroca(false)}><div className="rmx-janela" role="dialog" aria-label="Modelo da apresentação" onClick={(e) => e.stopPropagation()}><header><b>Modelo</b><button type="button" aria-label="Fechar" onClick={() => setTroca(false)}><Icone n="fechar" t={20} /></button></header>
    <div role="radiogroup" aria-label="Modelo">{[...MODELOS_REUNIAO.map((x) => [x.id as string, x.nome]), ...(celular ? [] : LAYOUTS_APRES.filter((l) => l.id !== 'padrao' && l.id !== 'caminho').map((l) => ['v:' + l.id, l.nome]))].map(([id, t]) => <button key={id} type="button" role="radio" aria-checked={m === id} className={'rpa-mod' + (m === id ? ' on' : '')} onClick={() => escolher(id)}><MiniModelo id={id} /><span>{t}</span></button>)}</div></div></div>, document.body)
  if (outro) return <><ApresViva vista={m.slice(2) as VistaApres} tipo="reuniao" titulo={tit} quadros={slides.map((x) => quadro(x, d))} k={k} ir={setK} fechar={fechar} semLayout controles={<><button type="button" className="ini-bt" onClick={() => setTroca(true)}><Icone n="layout" t={18} />Modelo</button>{alterna && <button type="button" className="ini-bt" onClick={alternar}>{so ? 'Ver a apresentação completa' : 'Só a pauta'}</button>}<button type="button" className="ini-bt" onClick={fechar}><Icone n="fechar" t={18} />Fechar</button></>} />{janela}</>
  // deitado 1280 x 720; em pé 390 de largura com a altura que a tela tiver
  const pe = tam.h > tam.w, z = pe ? Math.min(tam.w / 390, tam.h / 640) : Math.min(tam.w / 1280, tam.h / 720), W = pe ? 390 : 1280, H = pe ? tam.h / z : 720
  return createPortal(<>
    <div className={`rmx rmx-${nome} rmx-t-${s.tipo}${pe ? ' pe' : ''}`} role="dialog" aria-modal="true" aria-label={'Apresentação: ' + tit}
      onTouchStart={(e) => { x0.current = e.touches[0].clientX }} onTouchEnd={(e) => { if (x0.current == null) return; const n = e.changedTouches[0].clientX - x0.current; x0.current = null; if (Math.abs(n) > 60) andar(n < 0 ? 1 : -1) }}>
      <div className="rmx-folha" style={{ width: W, height: H, transform: `translate(${(tam.w - W * z) / 2}px, ${(tam.h - H * z) / 2}px) scale(${z})` }}>
        <Fundo s={s} nome={nome} pe={pe} />
        <header className="rmx-cab"><b>{tit}</b><span><button type="button" onClick={() => setTroca(true)}><Icone n="layout" t={18} />Modelo</button>{alterna && <button type="button" onClick={alternar}>{so ? (pe ? 'Completa' : 'Ver a apresentação completa') : 'Só a pauta'}</button>}<button type="button" className="x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={20} /></button></span></header>
        <main key={nome + s.k + pe} className="rmx-cena" aria-live="polite">{s.tipo === 'andamento' ? <Andamento s={s} nome={nome} pe={pe} /> : <CabeNaTela className={'rmx-cabe' + (s.tipo === 'pauta' && nome === 'caminho' ? ' papel' : '')}>{s.tipo === 'tela' ? <Tela s={s} /> : s.tipo === 'lista' ? <Lista s={s} /> : s.tipo === 'pauta' ? <Pauta s={s} d={d} nome={nome} pe={pe} /> : <Assunto s={s} d={d} />}</CabeNaTela>}</main>
        <footer className="rmx-pe"><span>{k + 1} de {slides.length}</span><button type="button" disabled={k === 0} onClick={() => andar(-1)}>Anterior</button><button type="button" className="cheio" autoFocus disabled={k === slides.length - 1} onClick={() => andar(1)}>Próximo</button></footer>
      </div>
    </div>{janela}</>, document.body)
}

/** Letra menor para frase comprida: nada é cortado. */
const letra = (t: string, ...faixas: [number, number][]) => ({ fontSize: (faixas.find(([n]) => t.length <= n) ?? faixas[faixas.length - 1])[1] })
const Ok = () => <Icone n="ok" t={30} />

/** As estradas do Caminho: a do andamento (até onde já andou) e a da pauta. */
function Fundo({ s, nome, pe }: { s: Slide; nome: string; pe: boolean }) {
  if (nome !== 'caminho' || s.tipo === 'andamento') return null
  const d = pe ? 'M-70 700C-20 650 14 590 14 490S-8 310 16 226 130 92 460 40' : 'M-400 700C160 690 208 560 144 448S48 264 264 168 560 72 760 -60'
  return <svg className={'rmx-est ' + s.tipo} aria-hidden="true"><path className="h" d={d} /><path className="f" d={d} /><path className="t" d={d} /></svg>
}
// onde fica cada parada no desenho deitado: até cinco, a de agora com o rótulo ao lado
const X = [130, 390, 650, 860, 1090], Y = [566, 508, 462, 364, 236]
function Andamento({ s, nome, pe }: { s: S<'andamento'>; nome: string; pe: boolean }) {
  const cab = <div className="rmx-tit"><h1>{s.titulo[0]} <br />{s.titulo[1]}</h1><p style={letra(s.sub, [90, 21], [160, 18], [999, 16])}>{s.sub}</p></div>
  const agora = s.paradas.findIndex((p) => p.e === 'agora'), a = s.paradas[agora], prox = agora >= 0 ? s.paradas[agora + 1] : undefined, prontas = s.paradas.filter((p) => p.e === 'pronta')
  if (!s.paradas.length) return <div className="rmx-solto">{cab}</div>
  if (nome === 'caminho') return pe ? <>{cab}<ol className="rmx-trilha">{s.paradas.map((p, i) => <li key={i} className={p.e}><i>{p.e === 'pronta' && <Ok />}</i><Rotulo p={p} s={s} prox={p === prox} /></li>)}</ol></> : <Estrada s={s} cab={cab} prox={prox} />
  if (nome === 'cartas') { const ult = prontas.slice(-3); return <div className="rmx-cts">{cab}<div className="mesa">
    {ult.length > 0 && <div className="pilha">{ult.map((p, i) => <article key={i} className="feita" style={{ '--i': i, '--n': ult.length } as CSSProperties}><Ok /><b style={letra(p.t, [26, 21], [60, 18], [999, 15])}>{p.t}</b><small>{p.data ? `Pronta em ${p.data}` : 'Pronta'}</small></article>)}</div>}
    {a ? <article className="agora"><header><b>Agora</b>{s.quem && <span>Responde: {s.quem}</span>}</header><strong>{s.valor}</strong><b style={letra(a.t, [28, 34], [70, 26], [999, 19])}>{a.t}</b>{a.falta && <small>{a.falta}</small>}<i><em style={{ width: s.valor }} /></i></article> : <article className="agora"><header><b>Entregue</b></header><strong>100%</strong><b style={{ fontSize: 30 }}>Todas as etapas prontas</b></article>}
    {prox && <article className="prox"><span>Próximo passo</span><b style={letra(prox.t, [30, 26], [70, 21], [999, 17])}>{prox.t}</b></article>}</div></div> }
  return <div className="rmx-letr"><strong className="num">{s.valor.replace('%', '')}<small>%</small></strong><p className="sub" style={letra(s.sub, [100, 20], [999, 17])}>{s.sub}</p>
    <ul>{prontas.slice(-3).map((p, i) => <li key={i}><Ok /><span style={letra(p.t, [34, 27], [80, 21], [999, 17])}>{p.t}</span></li>)}</ul>
    <h1 style={letra(a?.t ?? '', [22, pe ? 46 : 74], [45, pe ? 36 : 54], [90, pe ? 28 : 38], [999, pe ? 21 : 27])}>{a?.t ?? 'Tudo pronto'}</h1><p>{[a?.falta && a.falta + '.', s.quem && `Responde: ${s.quem}.`].filter(Boolean).join(' ')}</p>{prox && <p className="prox" style={letra(prox.t, [40, 27], [90, 21], [999, 17])}>Depois: {prox.t}</p>}</div>
}
function Rotulo({ p, s, prox }: { p: Parada; s: S<'andamento'>; prox: boolean }): ReactNode {
  if (p.e === 'pronta') return <span><b style={letra(p.t, [40, 17], [80, 15], [999, 13])}>{p.t}</b><small>{p.data ? `Pronta em ${p.data}` : 'Pronta'}</small></span>
  if (p.e === 'agora') return <span><small>Agora</small><b style={letra(p.t, [26, 28], [60, 22], [999, 17])}>{p.t}</b>{p.falta && <em>{p.falta}</em>}{s.quem && <em>Responde: {s.quem}</em>}</span>
  return <span>{prox && <small>Próximo passo</small>}<b style={letra(p.t, [30, 20], [70, 17], [999, 14])}>{p.t}</b></span>
}
function Estrada({ s, cab, prox }: { s: S<'andamento'>; cab: ReactNode; prox?: Parada }) {
  const n = s.paradas.length, ag = s.paradas.findIndex((p) => p.e === 'agora')
  // a de agora fica sempre no lugar grande (a quarta); as prontas antes dela e a próxima depois. Sem próxima, a estrada termina nela.
  const pos = s.paradas.map((_, i) => (ag < 0 ? i + (4 - n > 0 ? 4 - n : 0) : Math.max(0, i - ag + 3))), ir = 'M-500 640C-200 632 20 590 130 566S290 520 390 508 560 486 650 462 800 410 860 364', vai = 'M860 364C930 300 1010 270 1090 236S1220 140 1330 116 1600 60 1900 30'
  return <>{cab}<svg className="rmx-est" aria-hidden="true"><path className="h p" d={ir} /><path className="f p" d={ir} />{ag >= 0 && <><path className="h d" d={vai} /><path className="f d" d={vai} /><path className="t" d={vai} /></>}<path className="t" d={ir} />{ag >= 0 && <><circle className="ag-h" cx={X[3]} cy={Y[3]} r={68} /><circle className="ag" cx={X[3]} cy={Y[3]} r={43} /></>}</svg>
    {s.paradas.map((p, i) => pos[i] <= 4 && <div key={i} className={'rmx-par ' + p.e + ' l' + pos[i]} style={{ left: X[pos[i]], top: Y[pos[i]] }}><i>{p.e === 'pronta' && <Ok />}</i><Rotulo p={p} s={s} prox={p === prox} /></div>)}
    {s.antes > 0 && <p className="rmx-antes">Mais {s.antes} {s.antes === 1 ? 'pronta antes' : 'prontas antes'}</p>}</>
}
function Lista({ s }: { s: S<'lista'> }) {
  return <div className="rmx-lista"><h1>{s.titulo}</h1><p>{s.sub}</p><ul>{s.linhas.map((l, i) => <li key={i} className={'e-' + l.e}>{l.v ? <strong>{l.v}</strong> : <i>{l.e === 'bom' ? <Ok /> : <Icone n="relogio" t={28} />}</i>}<span><b>{l.t}</b><small>{l.d}</small></span></li>)}</ul></div>
}
/** A tela escrita para esta reunião: abertura, número, lista ou texto. */
function Tela({ s: { x } }: { s: S<'tela'> }) {
  if (x.tipo === 'lista') return <div className="rmx-lista rmx-tl"><h1>{x.t}</h1>{x.b && <p>{x.b}</p>}<ol>{(x.l ?? []).map((t, i) => <li key={i}><strong>{i + 1}</strong><span><b>{t}</b></span></li>)}</ol></div>
  return <div className={'rmx-tela ' + x.tipo}>{x.tipo === 'numero' && x.v && <strong className={x.v.length > 9 ? 'longo' : ''}>{x.v}</strong>}<h1 className={x.t.length > 70 ? 'longo' : ''}>{x.t}</h1>{x.b && <p>{x.b}</p>}</div>
}
const texto = (l: LinhaPauta, d: DadosSlides) => l.ponto || l.causa || falta(d)
function Pauta({ s, d, nome, pe }: { s: S<'pauta'>; d: DadosSlides; nome: string; pe: boolean }) {
  const cartas = nome === 'cartas' && !pe
  return <div className={'rmx-pauta' + (cartas ? ' cartas n' + s.linhas.length : '')}><header><div><h1>{s.titulo}{nome === 'letreiro' && !pe && `, ${s.hora}`}</h1><p>{s.sub}</p></div><div className="h"><strong>{s.hora}</strong><small>{s.dia}</small></div></header>
    <ol>{s.linhas.map((l) => <li key={l.n} className={preenchido(l) ? '' : 'falta'}><strong>{l.n}</strong><span><b>{l.t}</b><small>{texto(l, d)}</small></span>{l.quem && <em>{l.quem}</em>}</li>)}</ol></div>
}
function Assunto({ s, d }: { s: S<'assunto'>; d: DadosSlides }) {
  return <article className={'rmx-as' + (preenchido(s.linha) ? '' : ' falta')}><strong>{s.n}</strong><div><h1 className={s.linha.t.length > 70 ? 'longo' : ''}>{s.linha.t}</h1><p>{texto(s.linha, d)}</p>{s.linha.quem && <small>Conduz: {s.linha.quem}</small>}<em>Assunto {s.n} de {s.de}</em></div></article>
}
/** O mesmo slide para os layouts em cena do Nosso Time. */
function quadro(s: Slide, d: DadosSlides): Quadro {
  if (s.tipo === 'tela') return { k: s.k, olho: d.assunto, titulo: s.x.t, valor: s.x.v, tom: '', apoio: s.x.b, itens: s.x.l?.map((t, i) => ({ nome: t, valor: String(i + 1) })) }
  if (s.tipo === 'andamento') return { k: s.k, olho: s.sub, titulo: s.titulo.join(' '), curto: 'Andamento', valor: s.valor, tom: '', itens: s.paradas.map((p) => ({ nome: p.t, detalhe: p.e === 'pronta' ? (p.data ? `Pronta em ${p.data}` : 'Pronta') : p.e === 'agora' ? 'Agora' : 'Depois', tom: p.e === 'pronta' ? 'bom' as const : p.e === 'agora' ? 'atencao' as const : '' as const })) }
  if (s.tipo === 'lista') return { k: s.k, olho: s.sub, titulo: s.titulo, tom: '', itens: s.linhas.map((l) => ({ nome: l.t, valor: l.v, detalhe: l.d, tom: l.e === 'bom' ? 'bom' as const : l.e === 'reg' ? 'atencao' as const : 'ruim' as const })) }
  if (s.tipo === 'pauta') return { k: s.k, olho: `${s.dia}, ${s.hora}`, titulo: s.titulo, tom: '', itens: s.linhas.map((l) => ({ nome: l.t, valor: String(l.n), detalhe: texto(l, d) + (l.quem ? `. Conduz: ${l.quem}` : '') })) }
  return { k: s.k, olho: `Assunto ${s.n} de ${s.de}`, titulo: s.linha.t, tom: '', apoio: texto(s.linha, d) + (s.linha.quem ? `. Conduz: ${s.linha.quem}` : '') }
}
