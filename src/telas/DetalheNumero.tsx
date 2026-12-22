/*
 * Pacotão item 10 (dono 21/12): todo número dos dados públicos abre o detalhe dentro do próprio app, cabendo na tela e
 * legível nos três modelos. Um clique em qualquer número de um quadro abre o quadro inteiro em tamanho de leitura, com o
 * número tocado marcado, o que ele mede e de onde veio (a fonte e a data que o quadro já mostra). Nada sai do app.
 */
import { useEffect, useRef } from 'react'
import { Icone } from '../icones'
import './detalhe-numero.css'

export type NumeroTocado = { card: HTMLElement; caminho: number[]; numero: string; linha: string; titulo: string; secao: string }

const INTERATIVO = 'button, a, input, select, textarea, label, summary, [role="button"], [role="tab"], .dn'
const temNumero = (t: string) => /\d/.test(t)

/** Acha o número tocado dentro de um quadro dos dados (ou null quando o toque não foi num número). */
export function numeroClicado(alvo: EventTarget | null): NumeroTocado | null {
  const t = alvo instanceof HTMLElement ? alvo : null
  if (!t || t.closest(INTERATIVO)) return null
  const card = t.closest<HTMLElement>('.dp-card')
  if (!card) return null
  let el: HTMLElement | null = t
  while (el && el !== card && !(temNumero(el.textContent ?? '') && (el.textContent ?? '').trim().length <= 60)) el = el.parentElement
  if (!el || el === card) return null
  const caminho: number[] = []
  for (let x: HTMLElement = el; x !== card && x.parentElement; x = x.parentElement) caminho.unshift([...x.parentElement.children].indexOf(x))
  const linha = (el.closest('li, tr, .dp-barra, .dp-linha, .dp-kpi') ?? el.parentElement ?? el).textContent ?? ''
  return {
    card, caminho, numero: (el.textContent ?? '').trim(), linha: linha.replace(/\s+/g, ' ').trim().slice(0, 200),
    titulo: (card.querySelector('.dp-tit b, h2, h3')?.textContent ?? '').trim(), secao: (card.querySelector('.dp-sec')?.textContent ?? '').trim(),
  }
}

export function DetalheNumero({ d, fechar }: { d: NumeroTocado; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fecharBt = useRef<HTMLButtonElement>(null)
  const sair = useRef(fechar)
  sair.current = fechar
  useEffect(() => {
    const c = caixa.current
    if (!c) return
    // cópia do próprio quadro (nós, não texto): o mesmo conteúdo que já está na tela, só maior e com o número marcado
    const copia = d.card.cloneNode(true) as HTMLElement
    copia.setAttribute('inert', '')
    let x: Element | undefined = copia
    for (const i of d.caminho) x = x?.children[i]
    x?.classList.add('dn-marca')
    c.replaceChildren(copia)
    fecharBt.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') sair.current() }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  }, [d])
  return (
    <div className="dn" role="dialog" aria-modal="true" aria-label={`Detalhe: ${d.numero}`} onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <div className="dn-folha">
        <div className="dn-cab">
          <div className="dn-tit">
            {d.secao && <small>{d.secao}</small>}
            <b>{d.titulo || 'Detalhe do número'}</b>
          </div>
          <button ref={fecharBt} type="button" className="dn-x" onClick={fechar} aria-label="Fechar o detalhe"><Icone n="fechar" t={20} /></button>
        </div>
        <div className="dn-numero"><strong>{d.numero}</strong>{d.linha && d.linha !== d.numero && <span>{d.linha}</span>}</div>
        <div className="dn-quadro" ref={caixa} />
      </div>
    </div>
  )
}
