/* O Timi ensinando depois do primeiro uso (dono 26/12 22h53, "1 e 2 juntos"): a lição do dia no Painel e a explicação na primeira vez em cada botão. */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { acharDaLicao, aprendeuLicao, botaoNovo, desligarEnsino, ligarEnsino, licaoDeHoje, nomeDoBotao, rotaDaLicao, useEnsino, viuBotao, type Licao } from '../../lib/ensino'
import type { Item, Membro } from '../../lib/modelo'
import rosto from '../../assets/timi/rosto-pronto.webp'
import './ensino.css'
import '../janelas-grandes.css'

const PEDIR = 'nt-licao'
export const verLicao = (l: Licao) => dispatchEvent(new CustomEvent(PEDIR, { detail: l }))
/** No Painel: uma linha só, com o Timi. Some quando a pessoa aprende ou diz que já sabe. */
export function LicaoDoDia({ eu }: { eu: Membro }) {
  const hoje = licaoDeHoje(eu.tipo, useEnsino())
  if (!hoje) return null
  return <section className="en-dia" aria-label="Lição de hoje"><img src={rosto} alt="" /><div><small>Lição de hoje</small><b>{hoje.licao.nome}</b></div>
    <button type="button" className="en-ver" onClick={() => verLicao(hoje.licao)}>Ver</button><button type="button" className="en-sei" onClick={() => aprendeuLicao(hoje.licao.id)}>Já sei</button></section>
}

type Aula = { nome: string; texto: string; achar: () => HTMLElement | null; ok: (el: HTMLElement | null) => void; sair: () => void; sobre: string }
export function EnsinoDoTimi({ eu, itens, ir }: { eu: Membro; itens: Item[]; ir: (h: string) => void }) {
  const [aula, setAula] = useState<Aula | null>(null), passa = useRef<HTMLElement | null>(null), dados = useRef({ itens, ir })
  dados.current = { itens, ir }
  useEffect(() => { void ligarEnsino(eu.id); return desligarEnsino }, [eu.id])
  // a primeira vez em cada botão: o Timi explica e, no Entendi, o botão faz o que sempre fez
  useEffect(() => {
    const toque = (e: MouseEvent) => {
      const b = (e.target as Element | null)?.closest?.('button')
      // o robô de testes toca em tudo: para ele os botões respondem direto. As janelas do Timi e o formulário aberto também
      if (!b || b.disabled || navigator.webdriver || passa.current === b || b.closest('.en, .pu, .pv, .painel, .ci-veu, .cb-veu, .fx-veu, .pp-veu, .as-fala, .timi-lado, .es-veu') || (e.target as Element).closest('.aj-b')) return
      const novo = botaoNovo(nomeDoBotao(b))
      if (!novo) return
      e.preventDefault(); e.stopImmediatePropagation()
      const [k, , nome, texto] = novo
      setAula({ nome, texto, sobre: 'Primeira vez neste botão', achar: () => (b.isConnected ? b : null), sair: () => { viuBotao(k); setAula(null) }, ok: () => { viuBotao(k); setAula(null); if (b.isConnected) { passa.current = b; b.click(); passa.current = null } } })
    }
    const licao = (e: Event) => {
      const l = (e as CustomEvent<Licao>).detail, fim = () => { aprendeuLicao(l.id); if (l.botao) viuBotao(l.botao); setAula(null) }
      dados.current.ir(rotaDaLicao(l, dados.current.itens))
      setAula({ nome: l.nome, texto: l.texto, sobre: 'Lição de hoje', achar: () => acharDaLicao(l), ok: fim, sair: () => setAula(null) })
    }
    addEventListener('click', toque, true); addEventListener(PEDIR, licao)
    return () => { removeEventListener('click', toque, true); removeEventListener(PEDIR, licao) }
  }, [])
  return aula && createPortal(<Explica key={aula.nome} aula={aula} />, document.body)
}

function Explica({ aula }: { aula: Aula }) {
  const [onde, setOnde] = useState<DOMRect | null>(null), [pronto, setPronto] = useState(false), rolou = useRef(false), ok = useRef<HTMLButtonElement>(null)
  // a tela pode estar abrindo: acha o botão, traz para o meio e acende; se não existir aqui, só explica
  useLayoutEffect(() => {
    let q = 0, antes = '', desde = performance.now()
    const olhar = () => {
      const b = aula.achar()
      if (b && !rolou.current) { rolou.current = true; const r = b.getBoundingClientRect(); if (!b.closest('.dock, .topo') && (r.top < 90 || r.bottom > innerHeight - 100)) b.scrollIntoView({ block: 'center' }) }
      const r = b?.getBoundingClientRect() ?? null, s = r ? [r.x, r.y, r.width, r.height].map(Math.round).join() : ''
      if (s !== antes) { antes = s; setOnde(r) }
      if (b || performance.now() - desde > 2500) setPronto(true)
      q = requestAnimationFrame(olhar)
    }
    olhar(); return () => cancelAnimationFrame(q)
  }, [])
  useEffect(() => { if (pronto) ok.current?.focus({ preventScroll: true }) }, [pronto])
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') aula.sair() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [])
  if (!pronto) return <div className="en" role="status" aria-label="Abrindo" />
  const m = 6, acima = Boolean(onde && onde.top + onde.height / 2 > innerHeight / 2)
  // botão grande demais (o círculo inteiro): a explicação fica embaixo, na tela
  const cabe = onde && (acima ? onde.top > 240 : innerHeight - onde.bottom > 240)
  return <div className="en" role="dialog" aria-modal="true" aria-label={aula.nome}>
    <i className="en-luz" style={onde ? { left: onde.left - m, top: onde.top - m, width: onde.width + 2 * m, height: onde.height + 2 * m, borderRadius: Math.min(onde.width, onde.height) > 200 ? '50%' : 34 } : { left: '50%', top: -30, width: 0, height: 0 }} />
    <div className="en-cx" style={{ '--en-meio': onde ? `${onde.left + onde.width / 2}px` : '50vw', ...(!onde ? { top: '30vh' } : !cabe ? { bottom: 24 } : acima ? { bottom: innerHeight - onde.top + 18 } : { top: onde.bottom + 18 }) } as unknown as CSSProperties}>
      <header><img src={rosto} alt="" /><div><small>{aula.sobre}</small><h2>{aula.nome}</h2></div></header>
      <p>{aula.texto}</p>
      <footer><button ref={ok} type="button" className="en-ok" onClick={() => aula.ok(aula.achar())}>Entendi</button><button type="button" onClick={aula.sair}>Agora não</button></footer>
    </div>
  </div>
}
