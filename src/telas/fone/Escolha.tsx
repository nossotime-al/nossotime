/*
 * Escolher o que mostrar (dono 27/12 1h45, sobre o menu cinza do iPhone: "Melhore isso, cinematográfico").
 * No lugar do menu do aparelho, a tela inteira: um arco de luz com uma parada para cada opção e o número grande. Só no celular.
 */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../../icones'
import { Marca } from './Completa'
import type { CorOrbita } from './Orbita'
import './escolha.css'

export type OpcaoDaEscolha = { id: string; nome: string; n?: number; cor?: CorOrbita }

/** Onde o arco passa, em % da largura, na altura y (0 a 1). */
const noArco = (y: number) => 3 + 17 * Math.sqrt(Math.max(0, 1 - ((y - 0.5) / 0.56) ** 2))
const trecho = (de: number, ate: number) => Array.from({ length: 13 }, (_, k) => { const y = de + ((ate - de) * k) / 12; return `${k ? 'L' : 'M'}${noArco(y).toFixed(2)} ${(y * 100).toFixed(2)}` }).join('')

export function Escolha({ nome, valor, opcoes, escolher }: { /** o que está sendo escolhido */ nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void }) {
  const [aberta, setAberta] = useState(false), botao = useRef<HTMLButtonElement>(null), atual = opcoes.find((o) => o.id === valor) ?? opcoes[0]
  const fechar = () => { setAberta(false); botao.current?.focus({ preventScroll: true }) }
  return <>
    <button ref={botao} type="button" className="es-abre" aria-haspopup="dialog" aria-label={`${nome}: ${atual?.nome}${atual?.n === undefined ? '' : `, ${atual.n}`}`} onClick={() => setAberta(true)}>{atual?.n !== undefined && <b>{atual.n}</b>}<span>{atual?.nome}</span></button>
    {aberta && createPortal(<Cena nome={nome} valor={atual?.id ?? ''} opcoes={opcoes} fechar={fechar} escolher={(id) => { fechar(); if (id !== valor) escolher(id) }} />, document.body)}
  </>
}

function Cena({ nome, valor, opcoes, escolher, fechar }: { nome: string; valor: string; opcoes: OpcaoDaEscolha[]; escolher: (id: string) => void; fechar: () => void }) {
  const el = useRef<HTMLDivElement>(null), sair = useRef(fechar), [vai, setVai] = useState(valor), indo = useRef<number>(undefined)
  sair.current = fechar
  useEffect(() => {
    const antes = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    el.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); return sair.current() }
      const b = [...(el.current?.querySelectorAll<HTMLElement>('button') ?? [])], k = b.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Tab') { e.preventDefault(); b[(k + (e.shiftKey ? b.length - 1 : 1)) % b.length]?.focus() }
    }
    addEventListener('keydown', tecla, true)
    return () => { document.body.style.overflow = antes; removeEventListener('keydown', tecla, true); clearTimeout(indo.current) }
  }, [])
  // a luz chega na opção tocada e a tela sai
  const tocar = (id: string) => { setVai(id); clearTimeout(indo.current); indo.current = window.setTimeout(() => escolher(id), id === valor ? 0 : 220) }
  const N = opcoes.length, folga = 0.09 / N
  return (
    <div ref={el} className="es" role="dialog" aria-modal="true" aria-label={nome}>
      <header><Marca /><button type="button" className="es-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={24} /></button></header>
      <div className="es-rola"><div className="es-palco" role="radiogroup" aria-label={nome} style={{ minHeight: N * 62 }}>
        {/* a mesma fita duas vezes: a de trás, larga e desfocada, é o brilho */}
        {['es-brilho', 'es-fita'].map((camada) => <svg key={camada} className={camada} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">{opcoes.map((o, k) => <path key={o.id} d={trecho(k / N + folga, (k + 1) / N - folga)}
          className={`orb-${o.n === 0 ? 'apagada' : o.cor ?? 'azul'}${o.id === vai ? ' on' : ''}`} style={{ animationDelay: `${k * 45}ms` }} />)}</svg>)}
        {opcoes.map((o, k) => <button key={o.id} type="button" role="radio" aria-checked={o.id === vai} aria-label={o.n === undefined ? o.nome : `${o.nome}, ${o.n}`} className={`es-op${o.n === 0 ? ' vazia' : ''}`} style={{ paddingLeft: `calc(${noArco((k + 0.5) / N).toFixed(2)}% + 30px)`, animationDelay: `${80 + k * 45}ms` }} onClick={() => tocar(o.id)}>
          {o.n !== undefined && <b className={o.n === 0 ? '' : `orb-${o.cor ?? 'azul'}`}>{o.n}</b>}<span>{o.nome}</span></button>)}
      </div></div>
    </div>
  )
}
