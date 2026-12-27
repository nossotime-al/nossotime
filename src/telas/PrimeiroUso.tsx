import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { acharAlvo, aoPedirPrimeiroUso, conceitosDe, jaConheceu, marcarConheceu, paradasDaqui, type Parada } from '../lib/primeiroUso'
import { type Membro } from '../lib/modelo'
import { treinarComTimi } from '../lib/timi'
import marcaClara from '../assets/nosso-time-escuro.svg'
import marca from '../assets/nosso-time.svg'
import timi from '../assets/timi/timi.webp'
import './primeiro-uso.css'

/** Primeiro uso: o Timi apresenta cada coisa e depois faz a visita pelos botões (dono 26/12: "1 e 2 juntos"). Dá para pular e rever no menu. */
export function PrimeiroUso({ eu, ir, sozinho }: { /** abre sem pedir no primeiro uso; o dono abre pelo menu */ sozinho: boolean; eu: Membro; ir: (h: string) => void }) {
  const [passo, setPasso] = useState<number | 'visita' | null>(null)
  useEffect(() => {
    let vivo = true
    // o robô de testes entra todo dia do zero: para ele a apresentação só abre pelo menu
    if (sozinho && !navigator.webdriver) void jaConheceu(eu.id).then((ja) => { if (vivo && !ja) setPasso(0) })
    const fim = aoPedirPrimeiroUso(() => setPasso(0))
    return () => { vivo = false; fim() }
  }, [eu.id])
  const sair = () => { marcarConheceu(eu.id); setPasso(null) }
  // dono 27/12 21h33: o Servidor(a) também monta pelo Timi, então também treina com ele
  const treinar = () => { sair(); treinarComTimi() }
  if (passo === null) return null
  return createPortal(passo === 'visita' ? <Visita sair={sair} treinar={treinar} /> : <Apresentacao eu={eu} passo={passo} mudar={setPasso} sair={sair} visita={() => { ir('#painel'); setPasso('visita') }} />, document.body)
}

/** A janela prende o foco nela e o Esc sai. */
function useJanela(sair: () => void, chave: unknown) {
  const el = useRef<HTMLDivElement>(null), fechar = useRef(sair)
  fechar.current = sair
  useEffect(() => { el.current?.querySelector<HTMLElement>('.pu-ir')?.focus({ preventScroll: true }) }, [chave])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return fechar.current()
      if (e.key !== 'Tab') return
      const b = [...(el.current?.querySelectorAll<HTMLElement>('button') ?? [])]
      if (!b.length) return
      e.preventDefault(); b[(b.indexOf(document.activeElement as HTMLElement) + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus()
    }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  }, [])
  return el
}

function Apresentacao({ eu, passo, mudar, sair, visita }: { eu: Membro; passo: number; mudar: (n: number) => void; sair: () => void; visita: () => void }) {
  const lista = conceitosDe(eu.tipo), c = lista[passo - 1], prox = lista[passo]
  const el = useJanela(sair, passo)
  return (
    <div ref={el} className="pu" role="dialog" aria-modal="true" aria-label="Conhecer o app">
      <header className="pu-marca"><img src={marcaClara} alt="Nosso Time" /><span>Gestão pública em equipe</span></header>
      {!c ? <section className="pu-texto pu-ola" key="ola">
        <h1>Nada se perde. <em>Tudo tem dono e prazo.</em></h1>
        <p>Eu sou o Timi, seu assessor. Em 1 minuto eu mostro o que é cada coisa e para que serve cada botão.</p>
      </section> : <section className="pu-texto" key={c.nome}>
        <small>O que é {/a$|Reunião/.test(c.nome) ? 'uma' : 'um'}</small>
        <h1><em style={{ '--n': c.nome.length } as CSSProperties}>{c.nome}</em></h1>
        <p className="pu-frase">{c.frase}</p>
        <div className="pu-cartao"><b>Por exemplo</b><p>“{c.exemplo}”</p><ul>{c.detalhes.map((d) => <li key={d}>{d}</li>)}</ul></div>
      </section>}
      <footer className="pu-pe">
        {c && <div className="pu-pontos" aria-label={`${passo} de ${lista.length}`}>{lista.map((x, i) => <i key={x.nome} className={i === passo - 1 ? 'on' : ''} />)}</div>}
        <button type="button" className="pu-ir" onClick={() => (c && !prox ? visita() : mudar(passo + 1))}>{!c ? 'Começar com o Timi' : prox ? `Próximo: ${prox.nome}` : 'Agora, os botões'}</button>
        <div className="pu-sai">{c && <button type="button" onClick={() => mudar(passo - 1)}>Voltar</button>}<button type="button" onClick={sair}>{c ? 'Pular' : 'Já conheço, entrar direto'}</button></div>
      </footer>
    </div>
  )
}

type Lugar = { x: number; y: number; w: number; h: number }
function Visita({ sair, treinar }: { sair: () => void; /** o primeiro pedido, de treino, com o Timi */ treinar?: () => void }) {
  const [lista, setLista] = useState<Parada[] | null>(null)
  const [n, setN] = useState(0), [onde, setOnde] = useState<Lugar | null>(null)
  const el = useJanela(sair, n + (lista ? 100 : 0))
  // espera o painel aparecer e fica só com os botões que existem nesta tela e neste cargo
  useEffect(() => {
    let voltas = 0
    const t = setInterval(() => {
      const achou = paradasDaqui()
      if (achou.some((p) => p.alvo === 'menu') || ++voltas > 20) { clearInterval(t); setLista(achou) }
    }, 200)
    return () => clearInterval(t)
  }, [])
  const p = lista?.[n]
  // a tela por baixo pode se mexer (dados chegando, aparelho virando): o destaque anda junto
  useLayoutEffect(() => {
    if (!p) return
    let q = 0, ult = ''
    const medir = () => {
      const r = acharAlvo(p.alvo)?.getBoundingClientRect(), v = r ? { x: r.left, y: r.top, w: r.width, h: r.height } : null, s = JSON.stringify(v)
      if (s !== ult) { ult = s; setOnde(v) }
      q = requestAnimationFrame(medir)
    }
    medir(); return () => cancelAnimationFrame(q)
  }, [p])
  useEffect(() => { if (lista && !lista.length) sair() }, [lista])
  if (!p) return <div ref={el} className="pv pv-espera" role="status" aria-label="Abrindo a visita" />
  const ultimo = n === lista!.length - 1, m = 7, embaixo = Boolean(onde && onde.y + onde.h / 2 > innerHeight / 2)
  const luz = onde && { left: Math.max(3, onde.x - m), top: Math.max(3, onde.y - m), width: Math.min(innerWidth - 6, onde.w + 2 * m), height: onde.h + 2 * m }
  const meio = onde ? onde.x + onde.w / 2 : innerWidth / 2
  return (
    <div ref={el} className="pv" role="dialog" aria-modal="true" aria-label={p.nome} onClick={(e) => e.stopPropagation()}>
      {luz ? <i className="pv-luz" style={luz} /> : <i className="pv-luz pv-sem" />}
      <div className="pv-cx" data-lado={embaixo ? 'cima' : 'baixo'} style={{ '--meio': meio + 'px', ...(luz ? embaixo ? { bottom: innerHeight - luz.top + 14 } : { top: luz.top + luz.height + 14 }  : { top: '28vh' }) } as unknown as CSSProperties}>
        <img className="pv-timi" src={timi} alt="" />
        <div className="pv-fala" aria-live="polite">
          <img className="pv-marca" src={marca} alt="Nosso Time" />
          <h2>{p.nome}</h2>
          <p>{p.texto}</p>
          <div className="pv-pe">
            <small>{n + 1} de {lista!.length}</small>
            <span>{n > 0 && <button type="button" onClick={() => setN(n - 1)}>Voltar</button>}{!ultimo ? <button type="button" onClick={sair}>Pular</button> : treinar && <button type="button" onClick={sair}>Entrar</button>}</span>
            <button type="button" className="pu-ir" onClick={() => (ultimo ? (treinar ?? sair)() : setN(n + 1))}>{ultimo ? (treinar ? 'Treinar com o Timi' : 'Começar a usar') : 'Próximo'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
