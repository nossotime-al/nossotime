/*
 * O dinheiro do projeto (dono 28/12). O número grande é o que já custou; quem lança é o responsável financeiro, escolhido pelo chefe entre
 * os responsáveis. Aparece na Central (Dinheiro) e na tela do projeto, a mesma peça nos dois lugares.
 */
import { useState } from 'react'
import { Icone } from '../icones'
import { emReais, financeiroDe, gastosDe, lerReais, custoDe } from '../lib/financeiro'
import { escolherFinanceiro, lancarGasto, tirarGasto } from '../lib/financeiroDados'
import { ehChefe, euTopo, fechado, paraCampo, responsaveisDe, type Item, type Membro } from '../lib/modelo'
import { useAcao } from '../ui'
import { Ajuda } from './Ajuda'
import './gasto-projeto.css'

const dia = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')

/** Um toque escolhe, entre os responsáveis, quem lança os gastos. */
export function QuemLanca({ pessoas, valor, mudar, trava, rotulo = 'Quem lança os gastos?' }: { pessoas: { id: string; nome: string }[]; valor?: string; mudar: (id: string) => void; trava?: boolean; rotulo?: string }) {
  return (
    <div className="gp-quem" role="radiogroup" aria-label={rotulo}>
      <span><Icone n="dinheiro" t={17} />{rotulo}</span>
      <div>{pessoas.map((p) => <button key={p.id} type="button" role="radio" aria-checked={p.id === valor} className={p.id === valor ? 'on' : ''} disabled={trava} onClick={() => mudar(p.id)}>{p.id === valor && <Icone n="ok" t={15} />}{p.nome}</button>)}</div>
    </div>
  )
}

export function GastoDoProjeto({ item, eu }: { item: Item; eu: Membro }) {
  const { ocupado, executar, Mensagens } = useAcao(), [pondo, setPondo] = useState(false), [trocando, setTrocando] = useState(false), [tudo, setTudo] = useState(false), [tirando, setTirando] = useState('')
  const [v, setV] = useState(''), [t, setT] = useState(''), [em, setEm] = useState(() => paraCampo(Date.now()).slice(0, 10))
  const f = financeiroDe(item), l = gastosDe(item), c = custoDe([{ i: item, orc: item.plano?.orcamento }]), sou = f?.id === eu.id, aberto = !fechado(item)
  const manda = item.criador === eu.id || ehChefe(eu.tipo) || euTopo(eu) || Boolean(eu.adm || eu.dono), gente = Object.entries(responsaveisDe(item)).filter(([id]) => id !== item.criador).map(([id, nome]) => ({ id, nome }))
  const valor = lerReais(v)
  const guardar = () => void executar(async () => { if (valor == null) throw new Error('Escreva quanto custou. Ex.: 1.250,00'); await lancarGasto(item, eu, { v: valor, t, em: new Date((em || paraCampo(Date.now()).slice(0, 10)) + 'T12:00:00').getTime() }); setV(''); setT(''); setPondo(false) })
  return (
    <section className={'gp' + (c.passou ? ' passou' : '')} aria-label="Dinheiro do projeto">
      <h2>Dinheiro do projeto</h2>
      <p className="gp-num"><strong>{emReais(c.gasto)}</strong><span>{c.previsto ? <>gastos de {emReais(c.previsto)} previstos{c.passou ? `. Passou ${emReais(c.gasto - c.previsto)}` : ''}</> : 'gastos até agora'}</span></p>
      {c.pct != null && <span className="gp-barra" role="img" aria-label={`${c.pct}% do previsto`}><i style={{ width: `${Math.min(100, c.pct)}%` }} /></span>}
      <Mensagens />
      {(trocando || !f) && manda && gente.length > 0 && aberto ? <QuemLanca pessoas={gente} valor={f?.id} trava={ocupado} mudar={(id) => void executar(async () => { await escolherFinanceiro(item, eu, id); setTrocando(false) })} />
        : <p className="gp-f">{f ? <><b>{sou ? 'Você' : f.nome}</b> lança os gastos.</> : gente.length ? 'O chefe ainda vai escolher quem lança os gastos.' : 'Escolha primeiro os responsáveis pelo projeto.'}{f && manda && gente.length > 1 && aberto && <button type="button" className="gs-link" onClick={() => setTrocando(true)}>Trocar</button>}</p>}
      {sou && aberto && (pondo ? <form className="gp-form" onSubmit={(e) => { e.preventDefault(); guardar() }}>
        <label>Quanto custou<input className="gs-campo" inputMode="decimal" autoFocus value={v} placeholder="Ex.: 1.250,00" disabled={ocupado} onChange={(e) => setV(e.target.value)} /></label>
        <label>Em que foi gasto<input className="gs-campo" value={t} maxLength={200} placeholder="Ex.: material de exame" disabled={ocupado} onChange={(e) => setT(e.target.value)} /></label>
        <label>Quando<input className="gs-campo" type="date" value={em} max={paraCampo(Date.now()).slice(0, 10)} disabled={ocupado} onChange={(e) => setEm(e.target.value)} /></label>
        <div><button className="gs-prim" disabled={ocupado || !v.trim() || t.trim().length < 3}>{ocupado ? 'Guardando…' : 'Guardar o gasto'}</button><button type="button" className="gs-sec" disabled={ocupado} onClick={() => setPondo(false)}>Cancelar</button></div>
      </form> : <button type="button" className="gs-prim gp-novo" onClick={() => setPondo(true)}><Icone n="mais" t={17} />Lançar um gasto<Ajuda chave="g9-gasto-lancar" /></button>)}
      {l.length > 0 && <ul className="gp-lista">{(tudo ? l : l.slice(0, 4)).map((g) => <li key={g.id}><span><b>{g.t}</b><small>{dia(g.em)}, por {g.nome}</small></span><strong>{emReais(g.v)}</strong>{sou && aberto && <button type="button" className="gs-link" disabled={ocupado} onBlur={() => setTirando('')} onClick={() => (tirando === g.id ? void executar(() => tirarGasto(item, eu, g)) : setTirando(g.id))}>{tirando === g.id ? 'Tirar mesmo?' : 'Tirar'}</button>}</li>)}</ul>}
      {l.length > 4 && <button type="button" className="gs-link" onClick={() => setTudo(!tudo)}>{tudo ? 'Ver só os últimos' : `Ver os ${l.length} gastos`}</button>}
    </section>
  )
}
