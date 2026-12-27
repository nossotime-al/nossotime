import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'
import { Ajuda } from '../Ajuda'
import { toque } from '../../lib/toque'
import { useCartaoLimpo } from '../../lib/cartaoLimpo'
import './abrir.css'

/*
 * Tudo que está num cartão abre ao tocar (dono 24/12 15h05: "todos sem exceções são clicáveis. Quando tiver números, você vai lá e
 * clica, saber o que é aquele número"). O número, a barra ou a linha abre o que ele é e a lista que está por trás; o resto do cartão
 * abre o cartão inteiro, com o que não aparece nele fechado.
 */
export type LinhaAberta = { t: string; /** o número dela na lista inteira */ n?: number; s?: string; d?: string; c?: string; id?: string; org?: string; /** o que ela abre: um comando, as fotos, a reunião */ f?: () => void; /** o que explica esta linha */ q?: string; /** o que está por trás dela */ l?: LinhaAberta[] }
/** v = o valor, t = o nome dele, q = em uma frase, o que ele é, l = de onde ele vem. Sem l, mostra o cartão inteiro ao lado. */
export type Parte = { v?: ReactNode; t: string; s?: string; q?: string; c?: string; l?: LinhaAberta[]; vazio?: string }

export const Abre = createContext<((p: Parte) => void) | undefined>(undefined)
/** Dentro do cartão aberto as listas vêm inteiras. */
export const Inteiro = createContext(false)
export const useAbre = () => useContext(Abre)

/** Um pedaço do cartão que não era botão (quadradinho do calor, coluna do mês) abrindo o que ele é. */
export function Toca({ p, como: C = 'div', children, ...resto }: { p: Parte; como?: 'div' | 'i' | 'span'; className?: string; title?: string; style?: CSSProperties; children?: ReactNode }) {
  const abre = useAbre()
  return <C {...resto} {...toque(abre && (() => abre(p)))}>{children}</C>
}

const RESPONDE = 'button, a, input, select, textarea, label, summary, [role=button], [contenteditable]'
/** O cartão em volta: tocar fora de um número ou de uma linha abre o cartão inteiro. */
export function CartaoQueAbre({ classe, id, titulo, texto, dado, lista, cheio, children }: {
  classe: string; id?: string; titulo: string; /** o que este cartão mostra */ texto?: string; /** página do dado público */ dado?: string
  lista: (l: LinhaAberta[], vazio: string) => ReactNode; cheio: ReactNode; children: ReactNode
}) {
  // no Cockpit o título continua aumentando o cartão, como sempre
  const limpo = useCartaoLimpo()
  const [pilha, setPilha] = useState<Parte[]>([])
  const abre = (p: Parte) => setPilha((x) => [...x, p])
  return (
    <Abre.Provider value={abre}>
      <section className={classe} data-bk={id} data-abre="" onClick={(e) => { if (!(e.target as Element).closest(limpo ? RESPONDE : RESPONDE + ', h2')) abre({ t: titulo, q: texto }) }}>{children}</section>
      {pilha.length > 0 && <Aberto titulo={titulo} texto={texto} dado={dado} p={pilha[pilha.length - 1]} todo={pilha[pilha.length - 1].t === titulo && pilha[pilha.length - 1].v == null} lista={lista} cheio={cheio} voltar={() => setPilha((x) => x.slice(0, -1))} fechar={() => setPilha([])} />}
    </Abre.Provider>
  )
}

function Aberto({ titulo, texto, dado, p, todo, lista, cheio, voltar, fechar }: { titulo: string; texto?: string; dado?: string; p: Parte; todo: boolean; lista: (l: LinhaAberta[], vazio: string) => ReactNode; cheio: ReactNode; voltar: () => void; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null), agora = useRef(voltar)
  agora.current = voltar
  useEffect(() => { caixa.current?.focus() }, [p])
  useEffect(() => {
    // as fotos da vistoria abrem por cima: ali o Esc é delas
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.cin')) { e.stopPropagation(); agora.current() } }
    addEventListener('keydown', k, true); return () => removeEventListener('keydown', k, true)
  }, [])
  // abriu um comando, uma reunião ou a página do dado: esta tela sai junto
  useEffect(() => { addEventListener('hashchange', fechar); return () => removeEventListener('hashchange', fechar) })
  const para = (e: { stopPropagation: () => void }) => e.stopPropagation()
  const tam = typeof p.v === 'string' || typeof p.v === 'number' ? String(p.v).length : 0
  return createPortal(
    <div ref={caixa} tabIndex={-1} className="abre no-estilo aberto" role="dialog" aria-modal="true" aria-label={p.t} onClick={para} onPointerDown={para} onPointerUp={para} onPointerMove={para} onTouchStart={para} onTouchEnd={para} onWheel={para}>
      <header className="abre-topo"><button type="button" className="abre-volta" onClick={voltar}><Icone n="voltar" t={19} />Voltar</button>{!todo && <span>{titulo}</span>}</header>
      <div className="abre-meio">
        <div className={'abre-n ' + (p.c ?? '')}>
          {p.v != null && p.v !== '' && <b className="abre-v" data-n={tam > 7 ? 'g' : tam > 4 ? 'm' : undefined}>{p.v}</b>}
          <h2>{p.t}</h2>
          {p.s && <p className="abre-s">{p.s}</p>}
          {(p.q ?? texto) && <p>{p.q ?? texto}</p>}
          {dado && <button type="button" className="abre-dado" onClick={() => { location.hash = '#dados/' + dado }}>Abrir a página deste dado<Ajuda chave="g3-abrir-dado" /></button>}
        </div>
        <div className="abre-l bk"><Inteiro.Provider value={true}>{p.l ? lista(p.l, p.vazio ?? 'Nada por aqui agora.') : cheio}</Inteiro.Provider></div>
      </div>
    </div>, document.body)
}
