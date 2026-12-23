import { useEffect, useRef } from 'react'
import { menorAperto } from '../lib/caber'

/*
 * Cartão do painel que cabe em qualquer espaço (dono 23/12: "se eu colocar ele num lugar bem apertadinho, ele vai ter
 * que se adaptar; se eu colocar ele na barra do lado, ele vai se adaptar ali, qualquer cartão").
 *  - A largura é do CSS (src/cartoes.css): o conteúdo segue a largura do próprio cartão, não a da tela.
 *  - A altura é daqui: quando o cartão tem altura escolhida (puxada, na barra de cima ou na do lado), o conteúdo cresce
 *    ou encolhe até caber. Se ainda faltar espaço, primeiro saem os detalhes; a lista nunca é cortada, ela rola.
 * Fica dentro do cartão (.peca) e só mexe nele: --z (tamanho), data-aperto (0 a 3) e data-cab (tem título próprio?).
 */
export function AjusteDeEspaco() {
  const marca = useRef<HTMLElement>(null)
  useEffect(() => {
    const peca = marca.current?.parentElement
    const corpo = peca?.querySelector<HTMLElement>(':scope > .peca-corpo')
    if (!peca || !corpo) return
    let f = 0
    const ajustar = () => {
      f = 0
      // cartão sem título no conteúdo ganha o nome no alto, para os botões nunca ficarem por cima do que está escrito
      const cab = corpo.querySelector(':scope > :is(h2, .pe-lbl, .pe-ola):first-child, :scope > :first-child > :is(h2, .pe-lbl, .pe-ola):first-child')
      peca.dataset.cab = cab ? 'sim' : 'nao'
      const limitado = peca.matches('.com-altura, .topo-peca, .lat-peca')
      const pode = !limitado ? 1 : peca.classList.contains('com-altura') ? 1.1 : 1
      const r = menorAperto(pode, limitado, (z, aperto) => {
        peca.style.setProperty('--z', String(z)); peca.dataset.aperto = String(aperto)
        return corpo.scrollHeight <= corpo.clientHeight + 1
      })
      peca.style.setProperty('--z', String(r.z)); peca.dataset.aperto = String(r.aperto)
      peca.dataset.rola = r.coube ? 'nao' : 'sim'
      // a faixa colorida do alto acompanha a altura do título (uma ou duas linhas)
      const t = cab ?? peca.querySelector(':scope > .peca-nome')
      if (t) peca.style.setProperty('--faixa', `${Math.round(t.getBoundingClientRect().bottom - peca.getBoundingClientRect().top + 10)}px`)
    }
    const pedir = () => { if (!f) f = requestAnimationFrame(ajustar) }
    ajustar()
    const ro = new ResizeObserver(pedir); ro.observe(peca)
    const mo = new MutationObserver(pedir); mo.observe(corpo, { childList: true, subtree: true, characterData: true })
    return () => { cancelAnimationFrame(f); ro.disconnect(); mo.disconnect() }
  }, [])
  return <i ref={marca} hidden />
}
