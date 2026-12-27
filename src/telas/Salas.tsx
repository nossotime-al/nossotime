import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Icone } from '../icones'
import { Avatar } from '../ui'
import { ORG } from '../lib/firebase'
import { LAYOUTS_DO_ESTILO, useEstilo } from '../lib/estilo'
import type { Membro } from '../lib/modelo'
import { chefeOuGabinete, ehMinhaSala, naSalaAgora, portaDaSala, tempoDaSala, type SalaAoVivo } from '../lib/salaVideo'
import { pedirNovaSala, useSalas } from '../lib/salasAoVivo'
import { Marca } from './fone/Completa'
import { Circulo, Giro, Grande, Mais } from './fone/Orbita'
import { BotaoLayoutDados, CenaDados, type ItemCena } from './inicio/CenaDados'
import { criarFitas, porOnde, type Fitas } from './inicio/fitas'
import './inicio/inicio.css'
import './salas.css'
import { Ajuda } from './Ajuda'

/*
 * Videoconferência (dono 27/12 9h32 a 9h55): o botão exclusivo e a tela das salas acontecendo. Chefes e gabinetes veem todas, cada uma com o
 * assunto, e entram em qualquer uma; Servidor só vê aquela para a qual foi convidado. Na tela grande "cada layout vai ter o seu modelo"
 * (no Nascente e no Cockpit, As fitas, que ele escolheu); no celular é um modelo só.
 */

const gente = (s: SalaAoVivo) => { const dentro = naSalaAgora(s.r, Date.now()); if (dentro.length) return dentro; const l = Object.entries(s.r.participantes ?? {}).filter(([, p]) => !['pedido', 'recusado'].includes(p.status)).map(([id, p]) => ({ id, nome: p.nome })); return l.some((p) => p.id === s.r.criador) ? l : [{ id: s.r.criador, nome: s.r.criador_nome }, ...l] }
const pessoas = (s: SalaAoVivo) => { const n = gente(s).length; return naSalaAgora(s.r, Date.now()).length ? `${n} na sala` : n === 1 ? '1 pessoa' : `${n} pessoas` }
const Rostos = ({ s }: { s: SalaAoVivo }) => <span className="sv-rostos" aria-hidden="true">{gente(s).slice(0, 3).map((p) => <Avatar key={p.id} nome={p.nome} uid={p.id} />)}</span>
const novaSala = (ir: (h: string) => void) => { pedirNovaSala(); ir('#reunioes') }
type Props = { eu: Membro; ir: (h: string) => void }

export function SalasNoFone({ eu, ir }: Props) {
  const { salas } = useSalas(), [k, setK] = useState(''), agora = useAgora(), n = salas.length, volta = salas.slice(0, 12)
  const atual = Math.max(0, volta.findIndex((s) => s.r.id === k)), s = volta[atual], minha = s && ehMinhaSala(s.r, eu.id)
  return (
    <div className="orb-painel sv-fone">
      <header className="orb-oi"><h1>Videoconferência</h1></header>
      {!s ? <>
        <Circulo trilho={14} partes={[]}><Icone n="video" t={52} /><b className="orb-tit">Nenhuma sala agora</b></Circulo>
        <div className="orb-botoes"><button type="button" className="orb-bt cheio" onClick={() => novaSala(ir)}><Icone n="mais" t={20} />Nova sala<Ajuda chave="g6-salas-nova" /></button></div>
      </> : <>
        <Giro cores={volta.map(() => 'azul')} atual={atual} mudar={(j) => setK(volta[j].r.id)} nome="Salas acontecendo">
          <div className="sv-centro">{n > 1 && <><Grande t={String(n)} /><small>salas agora</small></>}<b className="orb-tit">{s.r.assunto}</b>{minha && <small>Você foi convidado</small>}</div>
        </Giro>
        <Rostos s={s} />
        <p className="orb-conta">{s.org_nome}<br />{pessoas(s)} · {tempoDaSala(s.r.quando, agora)}</p>
        <div className="orb-botoes">
          <button type="button" className="orb-bt cheio" onClick={() => ir(portaDaSala(s, ORG))}><Icone n="video" t={20} />Entrar<Ajuda chave="g6-salas-entrar" /></button>
          {n > 1 && <button type="button" className="orb-bt" onClick={() => setK(volta[(atual + 1) % volta.length].r.id)}>Próxima</button>}
        </div>
        <Mais nome={n > 1 ? 'Ver a lista' : 'Mais'}>
          {n > 1 && <div className="orb-linhas">{salas.map((x) => <button key={x.r.id} type="button" onClick={() => ir(portaDaSala(x, ORG))}><span>{x.r.assunto}<small>{x.org_nome} · {tempoDaSala(x.r.quando, agora)}</small></span><Icone n="video" t={20} /></button>)}</div>}
          <button type="button" className="orb-mais" onClick={() => novaSala(ir)}>Nova sala</button>
        </Mais>
      </>}
    </div>
  )
}

const useAgora = () => { const [t, setT] = useState(Date.now); useEffect(() => { const x = setInterval(() => setT(Date.now()), 3e4); return () => clearInterval(x) }, []); return t }

export function SalasNaTelaGrande({ eu, ir, voltar }: Props & { voltar: () => void }) {
  const { salas } = useSalas(), agora = useAgora(), layout = LAYOUTS_DO_ESTILO[useEstilo()].dados, vista = layout === 'pagina' ? 'nascente' : layout
  const barra = (
    <div className="ini-barra sv-barra">
      <button type="button" className="ini-bt" onClick={voltar}><Icone n="voltar" t={19} /><span>Voltar</span></button>
      <Marca className="sv-marca" />
      <div className="ini-botoes"><button type="button" className="ini-bt cheio" onClick={() => novaSala(ir)}><Icone n="mais" t={19} />Nova sala<Ajuda chave="g6-salas-nova" /></button><BotaoLayoutDados layout={layout} /></div>
    </div>)
  if (vista === 'nascente' || !salas.length) return <AsFitas {...{ eu, ir, salas, agora, barra }} />
  const cena = salas.map((s): ItemCena => ({ k: s.r.id, nome: s.r.assunto, valor: tempoDaSala(s.r.quando, agora), detalhe: `${s.org_nome} · ${pessoas(s)}`, tom: '', seta: '', acao: 'Entrar', lido: { u: 'n', prev: {}, frase: `${s.org_nome}. ${pessoas(s)}.` } }))
  return <CenaDados vista={vista} itens={cena} chave="salas" titulo={salas.length === 1 ? 'Uma sala acontecendo agora' : `${salas.length} salas acontecendo agora`} alto={barra} agir={(x) => { const s = salas.find((y) => y.r.id === x.k); if (s) ir(portaDaSala(s, ORG)) }} />
}

/** Modelo 1, As fitas: o número de salas bem grande e uma fita para cada reunião, com o Entrar. */
function AsFitas({ eu, ir, salas, agora, barra }: Props & { salas: SalaAoVivo[]; agora: number; barra: React.ReactNode }) {
  const raiz = useRef<HTMLDivElement>(null), fitas = useRef<Fitas | null>(null)
  const [tam, setTam] = useState({ w: innerWidth, h: innerHeight }), [pag, setPag] = useState(0)
  useLayoutEffect(() => { const el = raiz.current!, f = () => setTam((t) => (t.w === el.clientWidth && t.h === el.clientHeight ? t : { w: el.clientWidth, h: el.clientHeight })); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect() }, [])
  const { w: W, h: H } = tam, u = Math.max(0.8, Math.min(W / 1440, H / 750, 2.4)), topo = 100 * u, area = H - topo - 28 * u
  const cabem = Math.max(1, Math.min(10, Math.floor(area / (60 * u)))), telas = Math.max(1, Math.ceil(salas.length / cabem)), p = Math.min(pag, telas - 1), mostra = salas.slice(p * cabem, (p + 1) * cabem), n = mostra.length
  const passo = n ? Math.min(area / n, 96 * u) : 0, y0 = topo + (area - passo * n) / 2, xl = W * 0.5, esp = Math.min(12 * u, (110 * u) / Math.max(1, n)), base = topo + area * 0.52
  useEffect(() => { const c = criarFitas(raiz.current!); fitas.current = c; return () => { c.fim(); fitas.current = null } }, [])
  const ids = mostra.map((s) => s.r.id).join()
  useEffect(() => {
    fitas.current?.ir(mostra.length ? mostra.map((s, j) => { const yb = base + (j - n / 2 + 0.5) * (esp + 4 * u), yf = y0 + passo * (j + 0.5); return { id: s.r.id, cor: String(j), pts: porOnde([[-30, yb, esp, 1], [W * 0.3, yb, esp, 1], [xl - 34 * u, yf, esp, 1], [xl - 22 * u, yf, esp, 1]]) } })
      : [0, 1, 2, 3].map((j) => ({ id: 'v' + j, cor: String(j), pts: porOnde([[-30, H * 0.7 + j * 20 * u, 12 * u, 0.5], [W * 0.5, H * 0.74 + j * 20 * u, 12 * u, 0.5], [W + 30, H * 0.56 + j * 20 * u, 12 * u, 0.5]]) })), W, H)
  }, [ids, W, H]) // eslint-disable-line react-hooks/exhaustive-deps
  const meio = (n / 2) * (esp + 4 * u) + 14 * u
  return (
    <div ref={raiz} className="ini sv-tela" style={{ '--u': u } as CSSProperties}>
      <canvas className="ini-brilho" aria-hidden="true" /><canvas className="ini-fitas" aria-hidden="true" /><canvas className="ini-luz" aria-hidden="true" />
      {Array.from({ length: 10 }, (_, j) => <i key={j} data-corfita={j} className={'ini-cor sv-c' + (j % 5)} aria-hidden="true" />)}
      {barra}
      {!n ? <div className="sv-vazia"><h1>Nenhuma sala agora</h1><p>Quando uma reunião online começar, ela aparece aqui.</p></div> : <>
        <strong className="sv-conta" style={{ bottom: H - base + meio }}>{salas.length}</strong>
        <div className="sv-frase" style={{ top: base + meio }}><h1>{salas.length === 1 ? 'sala acontecendo agora' : 'salas acontecendo agora'}</h1><p>{chefeOuGabinete(eu) ? 'Entre em qualquer uma.' : salas.length === 1 ? 'Você foi convidado para ela.' : 'Você foi convidado para elas.'}</p>
          {telas > 1 && <button type="button" className="ini-bt" onClick={() => setPag((p + 1) % telas)}>Ver as outras {salas.length - n}</button>}</div>
        {mostra.map((s, j) => <article key={s.r.id} className="sv-linha" style={{ left: xl, top: y0 + passo * j, height: passo }}>
          <div><b title={s.r.assunto}>{s.r.assunto}</b><small>{s.org_nome} · {pessoas(s)} · {tempoDaSala(s.r.quando, agora)}</small></div>
          <Rostos s={s} />
          <button type="button" className="ini-bt cheio" aria-label={`Entrar em ${s.r.assunto}`} onClick={() => ir(portaDaSala(s, ORG))}>Entrar</button>
        </article>)}
      </>}
    </div>
  )
}
