/*
 * O índice da meta (dono 28/12): a linha do tempo do número, na etapa em que a equipe está, no projeto e na Central. Dado público e número do
 * aplicativo, o Nosso Time atualiza. O que ele não mede, os responsáveis escolhem entre eles quem alimenta, antes da primeira etapa.
 * Chegar ao número não encerra nada: quem conclui é o chefe que criou a meta.
 */
import { useEffect, useId, useState, type PointerEvent } from 'react'
import { Icone } from '../icones'
import { escolherQuemAlimenta, informarIndice, ligarIndice } from '../lib/dados'
import { genteDo } from '../lib/etapaTime'
import { chegouNaMeta, desenhoDaLinha, faltaQuemAlimenta, lerValor, quemAlimenta, serieDoProjeto, type Serie } from '../lib/indiceMeta'
import { mostrar } from '../lib/metaCentral'
import { fechado, type Item, type Membro } from '../lib/modelo'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import './indice-da-meta.css'

const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: 'short', year: '2-digit' }).replace('.', '')

export function LinhaDoIndice({ s, lista = true }: { s: Serie; /** a lista dos valores embaixo do desenho */ lista?: boolean }) {
  const d = desenhoDaLinha(s), [toque, setToque] = useState<number | null>(null), [tudo, setTudo] = useState(false), p = d.l[toque ?? d.l.length - 1] ?? d.l[0], degrau = d.l.map((q, k) => (k ? `H${q.x} V${q.y}` : `M${q.x} ${q.y}`)).join(' ') + ' H100'
  const perto = (e: PointerEvent<HTMLDivElement>) => { const r = e.currentTarget.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 100; setToque(d.l.reduce((m, q, k) => (Math.abs(q.x - x) < Math.abs(d.l[m].x - x) ? k : m), 0)) }
  const linhas = [...d.l].reverse().map((q, k) => ({ ...q, comeco: k === d.l.length - 1 })), chegou = chegouNaMeta(s, s.atual)
  return (
    <div className="im-linha">
      <div className="im-topo"><span><small>Hoje</small><strong>{mostrar(s, s.atual)}</strong></span><span><small>Começou em</small><b>{mostrar(s, s.base)}</b></span><span><small>Meta</small><b>{mostrar(s, s.meta)}</b></span></div>
      {chegou && <p className="im-chegou"><Icone n="ok" t={17} />O número chegou na meta. O acompanhamento segue até o chefe que criou a meta concluir.</p>}
      <div className="im-graf" onPointerMove={perto} onPointerDown={perto} onPointerLeave={() => setToque(null)} role="img" aria-label={`Linha do tempo: ${mostrar(s, s.base)} em ${dia(s.desde)}, ${mostrar(s, s.atual)} hoje, meta ${mostrar(s, s.meta)}`}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path className="im-meta" d={`M0 ${d.meta}H100`} /><path className="im-v" d={degrau} /></svg>
        <span className={'im-rm' + (d.meta > 80 ? ' cima' : '')} style={{ top: `${d.meta}%` }}>meta</span>
        {toque != null && <i className="im-fio" style={{ left: `${p.x}%` }} />}
        <i className="im-ponto" style={{ left: `${toque == null ? 100 : p.x}%`, top: `${p.y}%` }} />
      </div>
      <p className="im-diz" aria-live="polite">{toque != null ? <><b>{mostrar(s, p.v)}</b> em {dia(p.em)}{p.etapa_nome ? `, na etapa ${p.etapa_nome}` : ''}</> : <><span>{dia(s.desde)}</span><span>hoje</span></>}</p>
      {lista && <ol className="im-lista">{(tudo ? linhas : linhas.slice(0, 4)).map((q) => <li key={q.em + '-' + q.v}><b>{mostrar(s, q.v)}</b><span>{dia(q.em)}{q.comeco ? ', quando a meta foi criada' : `${q.etapa_nome ? `, na etapa ${q.etapa_nome}` : ''}${q.nome ? `, por ${q.nome}` : ''}`}</span></li>)}</ol>}
      {lista && linhas.length > 4 && <button type="button" className="gs-link" onClick={() => setTudo(!tudo)}>{tudo ? 'Ver só os últimos' : `Ver os ${linhas.length} valores`}</button>}
    </div>
  )
}

/** Pede à equipe a pessoa que alimenta o índice. Só os responsáveis escolhem; o chefe só vê que falta. */
export function PedirQuemAlimenta({ item, eu }: { item: Item; eu: Membro }) {
  const { ocupado, executar, Mensagens } = useAcao(), gente = genteDo(item), souUm = gente.some((p) => p.id === eu.id), [quem, setQuem] = useState(gente.length === 1 ? gente[0].id : ''), id = useId()
  if (!item.indice) return null
  return (
    <section className="im-pede" aria-labelledby={id}>
      <h3 id={id}>Quem vai alimentar o índice?</h3>
      {souUm ? <>
        <p>O Nosso Time não mede <b>{item.indice.nome}</b> sozinho. Combinem entre vocês quem atualiza o número em cada etapa. Sem essa pessoa, a primeira etapa não começa.</p>
        <div className="im-gente" role="radiogroup" aria-label="Quem alimenta o índice">{gente.map((p) => <button key={p.id} type="button" role="radio" aria-checked={p.id === quem} className={p.id === quem ? 'on' : ''} disabled={ocupado} onClick={() => setQuem(p.id)}>{p.id === quem && <Icone n="ok" t={15} />}{p.id === eu.id ? 'Eu' : p.nome}</button>)}</div>
        <button type="button" className="ep-bt cheio" disabled={ocupado || !quem} aria-busy={ocupado} onClick={() => void executar(() => escolherQuemAlimenta(item, quem))}>{ocupado ? 'Guardando…' : 'Confirmar'}<Ajuda chave="g9-indice-quem" /></button>
      </> : <p>Os responsáveis ainda vão escolher entre eles quem atualiza <b>{item.indice.nome}</b>. Sem essa pessoa, a primeira etapa não começa.</p>}
      <Mensagens />
    </section>
  )
}

export function IndiceDaMeta({ item, eu, curto }: { item: Item; eu: Membro; /** dentro da etapa: o número e o botão, sem o desenho aberto */ curto?: boolean }) {
  const { ocupado, executar, Mensagens } = useAcao(), [pondo, setPondo] = useState(false), [ver, setVer] = useState(!curto), [trocando, setTrocando] = useState(false), [t, setT] = useState(''), pid = item.plano?.pid, x = item.indice?.pid === pid ? item.indice : undefined
  // projeto de antes desta função, ou recém-criado: pede ao servidor o retrato da meta. Se não der agora, a rotina do dia traz
  useEffect(() => { if (pid && !x) void ligarIndice({ item }).catch(() => undefined) }, [pid, !x, item.id]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!x) return null
  const s = serieDoProjeto(x), q = quemAlimenta(item), sou = q?.id === eu.id, souUm = genteDo(item).some((p) => p.id === eu.id), vivo = !fechado(item), v = lerValor(t), ult = s.pontos[s.pontos.length - 1]
  if (vivo && (faltaQuemAlimenta(item) || trocando)) return <><PedirQuemAlimenta item={item} eu={eu} key={q?.id ?? ''} />{trocando && <button type="button" className="gs-link" onClick={() => setTrocando(false)}>Deixar como está</button>}</>
  return (
    <section className={'im' + (curto ? ' curto' : '')} aria-label="Índice da meta">
      <div className="im-cab"><div><h3>Índice da meta</h3><p>{x.nome}</p></div>{curto && <div className="im-agora"><strong>{mostrar(s, s.atual)}</strong><small>meta {mostrar(s, s.meta)}</small></div>}</div>
      {ver && <LinhaDoIndice s={s} />}
      <p className="im-quem">{x.de === 'mao' ? <><b>{sou ? 'Você' : q?.nome}</b> alimenta este índice.{ult ? ` Última vez em ${dia(ult.em)}.` : ' Ainda sem atualização.'}</> : <>O Nosso Time atualiza.{ult ? ` Mudou em ${dia(ult.em)}.` : ' Ainda não mudou desde a criação.'}</>}</p>
      <Mensagens />
      {pondo ? <form className="im-form" onSubmit={(e) => { e.preventDefault(); if (v != null) void executar(async () => { await informarIndice({ item, v }); setT(''); setPondo(false) }) }}>
        <label>Quanto está hoje{x.u === '%' ? ', em %' : x.u === 'R$' ? ', em reais' : ''}<input className="gs-campo" inputMode="decimal" autoFocus value={t} placeholder={mostrar(s, s.atual)} disabled={ocupado} onChange={(e) => setT(e.target.value)} /></label>
        <div><button className="ep-bt cheio" disabled={ocupado || v == null} aria-busy={ocupado}>{ocupado ? 'Guardando…' : 'Guardar e avisar todos'}</button><button type="button" className="ep-link" disabled={ocupado} onClick={() => setPondo(false)}>Cancelar</button></div>
      </form> : <div className="im-acoes">
        {sou && vivo && x.de === 'mao' && <button type="button" className="ep-bt" onClick={() => setPondo(true)}><Icone n="lapis" t={17} />Atualizar o índice<Ajuda chave="g9-indice-atualizar" /></button>}
        {curto && <button type="button" className="ep-link" aria-expanded={ver} onClick={() => setVer(!ver)}>{ver ? 'Fechar a linha do tempo' : 'Ver a linha do tempo'}</button>}
        {souUm && vivo && x.de === 'mao' && <button type="button" className="ep-link" onClick={() => setTrocando(true)}>Trocar quem alimenta</button>}
      </div>}
    </section>
  )
}
