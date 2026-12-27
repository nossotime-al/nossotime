import { AltoDaJanela } from './fone/Completa'
import { useOrbita } from './fone/Orbita'
import { useState } from 'react'
import { SeloCobrado } from './SeloCobrado'
import { createPortal } from 'react-dom'
import { CIENCIA_DESDE, contagem, darCiencia, semCiencia, cienciaDoItem } from '../lib/ciencia'
import { etiquetaFormato, quando, type Item, type Membro } from '../lib/modelo'
import './ciencia.css'

/*
 * B2-04 · Modelo B (dono, 06/12): janela sem travar. Ao abrir o app, junta os comandos do chefe ainda sem ciência,
 * com a contagem por classificação; "Dar ciência" em cada um ou em todos. "Depois" fecha, e a janela volta na
 * próxima vez que o app abrir (só some com a ciência).
 */
const NIVEL: Record<string, { t: string; c: string }> = { urgente: { t: 'URGENTE', c: 'urg' }, media: { t: 'MÉDIA', c: 'med' }, normal: { t: 'NORMAL', c: 'nor' } }
const dia = (n: number) => new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })

export function JanelaCiencia({ eu, itens, membros, ir }: { eu: Membro; itens: Item[]; membros: Membro[]; ir: (h: string) => void }) {
  const orbita = useOrbita()
  const [depois, setDepois] = useState(false)
  const [ocupado, setOcupado] = useState('')
  const [feitos, setFeitos] = useState<string[]>([])
  const todos = semCiencia(itens, membros, eu.id)
  const lista = todos.filter((i) => !feitos.includes(i.id))
  if (depois || !lista.length) return null
  const dar = async (ids: string[]) => {
    setOcupado(ids.length > 1 ? 'todos' : ids[0])
    try { await darCiencia(eu, ids); setFeitos((f) => [...f, ...ids]) } finally { setOcupado('') }
  }
  const conta = contagem(lista)
  return createPortal(
    <div className="ci-veu" role="dialog" aria-modal="true" aria-labelledby="ci-tit">
      <div className="ci-jan">{orbita && <AltoDaJanela />}
        <header>
          <small>COMANDOS DO CHEFE</small>
          <h3 id="ci-tit">{lista.length === 1 ? '1 comando novo para você' : `${lista.length} comandos novos para você`}</h3>
          <div className="ci-cont">{conta.map((c) => <span key={c.k} className={NIVEL[c.k].c}>{c.t(c.n)}</span>)}</div>
        </header>
        <div className="ci-lista">
          {lista.map((i) => (
            <div key={i.id} className="ci-li">
              <button className="ci-abrir" onClick={() => { setDepois(true); ir('#item/' + i.id) }}>
                <span className="cm-tags"><span className={'ci-tag ' + (NIVEL[i.nivel] ?? NIVEL.normal).c}>{(NIVEL[i.nivel] ?? NIVEL.normal).t}</span>{i.formato !== 'simples' && <span className="ci-tag fmt">{etiquetaFormato(i)}</span>}<SeloCobrado i={i} curto /></span>
                <b>{i.titulo}</b>
                <small>{i.criador_assinatura || i.criador_nome} · prazo {dia(i.prazo)}</small>
              </button>
              <button className="ci-bt" disabled={Boolean(ocupado)} onClick={() => void dar([i.id])}>{ocupado === i.id ? '...' : 'Dar ciência'}</button>
            </div>
          ))}
        </div>
        <p className="ci-nota">Ciência não é iniciar: é o seu carimbo de que viu. O chefe vê o seu nome e a hora.</p>
        <div className="ci-rod">
          <button className="ci-bt" onClick={() => setDepois(true)}>Depois</button>
          <button className="ci-bt p" disabled={Boolean(ocupado)} onClick={() => void dar(lista.map((i) => i.id))}>{ocupado === 'todos' ? 'Enviando...' : lista.length > 1 ? 'Dar ciência em todos' : 'Dar ciência'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** No cartão (para o chefe e para a equipe): quem já deu ciência, com a hora, e quem falta. */
export function CarimboCiencia({ i }: { i: Item }) {
  const c = cienciaDoItem(i)
  if (!c.total || i.criado_em < CIENCIA_DESDE) return null
  return (
    <div className="ci-carimbo">
      <p>CIÊNCIA DA EQUIPE · {c.deram.length} DE {c.total}</p>
      {c.deram.map((d) => <div key={d.nome + d.em}><span>{d.nome}</span><span>{quando(d.em)}{d.via === 'whatsapp' ? ' · pelo WhatsApp' : ''}</span></div>)}
      {c.faltam.map((n) => <div key={n} className="pend"><span>{n}</span><span>ainda não deu ciência</span></div>)}
    </div>
  )
}

/** No painel do chefe: quantos dos comandos dele em aberto já têm ciência de todos. */
export function resumoCiencia(itens: Item[], uid: string) {
  const meus = itens.filter((i) => i.criador === uid && i.status !== 'resolvido' && i.status !== 'cancelado' && i.status !== 'rejeitado' && Object.keys(i.participantes ?? {}).length)
  const comTodos = meus.filter((i) => cienciaDoItem(i).faltam.length === 0).length
  return { total: meus.length, comTodos, pendentes: meus.length - comTodos }
}
