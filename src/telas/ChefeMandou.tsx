import { useState } from 'react'
import { chefeMeMandou, contagem } from '../lib/ciencia'
import './ciencia.css'
import type { Item, Membro } from '../lib/modelo'

/*
 * B2-05 · Modelo A (dono, 06/12): cartão "Chefe me mandou" no painel de quem recebe.
 * Lista com a faixa da cor da classificação (as mesmas cores do app), quem mandou, prazo e se já deu ciência.
 * Mostra os 5 primeiros; "Ver todos" abre o resto no próprio cartão.
 */
const ROT: Record<string, string> = { urgente: 'URGENTE', media: 'MÉDIA', normal: 'NORMAL' }
const CL: Record<string, string> = { urgente: 'urg', media: 'med', normal: 'nor' }
const dia = (n: number) => new Date(n).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })

export function ChefeMandou({ eu, itens, membros, ir }: { eu: Membro; itens: Item[]; membros: Membro[]; ir: (h: string) => void }) {
  const [todos, setTodos] = useState(false)
  const lista = chefeMeMandou(itens, membros, eu.id)
  const ver = todos ? lista : lista.slice(0, 5)
  return (
    <section className="bloco cm">
      <h2 className="cm-cab">Chefe me mandou{lista.length > 0 && <span className="cm-n">{lista.length}</span>}</h2>
      {!lista.length && <p className="vazio">Nenhum comando do chefe em aberto para você.</p>}
      {lista.length > 0 && <div className="ci-cont cm-cont">{contagem(lista).map((c) => <span key={c.k} className={CL[c.k]}>{c.t(c.n)}</span>)}</div>}
      {ver.map((i) => (
        <button key={i.id} className={'cm-it ' + CL[i.nivel]} onClick={() => ir('#item/' + i.id)}>
          <span className={'ci-tag ' + CL[i.nivel]}>{ROT[i.nivel]}</span>
          <b>{i.titulo}</b>
          <small>{i.criador_assinatura || i.criador_nome} · prazo {dia(i.prazo)} · {i.ciencias?.[eu.id] ? <em className="cm-ok">ciência dada</em> : <em className="cm-sem">sem ciência</em>}</small>
        </button>
      ))}
      {lista.length > 5 && <button className="cm-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver todos (${lista.length})`}</button>}
    </section>
  )
}
