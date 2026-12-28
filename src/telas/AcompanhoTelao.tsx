/*
 * "O que eu acompanho" como tela de apresentação (dono 24/12 14h52): "imagine que o gestor tá com essa tela lá ligada no telão dele".
 * Um assunto por vez, enorme, com o caminho do número atrás; o resto fica na fileira de baixo e a tela troca sozinha.
 * O que mudou vem primeiro e pulsa até o Ciente. Aqui não se escolhe nada: a meta entra sozinha (dono 27/12 23h00: o botão Vigiar saiu de tudo; o que já estava guardado continua aqui).
 * "Pôr no telão" cobre a janela inteira. Os botões de cada cartão continuam em "Ver todos os cartões".
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { useTelaCheia } from '../lib/telaCheia'
import { caminhoSuave, tracoDoTelao, type NoTelao } from '../lib/telao'
import './acompanho-telao.css'

const TROCA = 12_000, ESCOLHEU = 45_000, NA_FILEIRA = 7

export function AcompanhoTelao({ itens, abrir, botoes, verTodos }: { itens: NoTelao[]; abrir: (k: string) => void; /** o que dá para fazer com o assunto da vez */ botoes: (k: string) => ReactNode; verTodos: () => void }) {
  const { cheia, alternar } = useTelaCheia(), [vez, setVez] = useState(itens[0]?.k), [espera, setEspera] = useState(TROCA), [parado, setParado] = useState(false)
  const n = Math.max(0, itens.findIndex((i) => i.k === vez)), d = itens[n], prox = itens[(n + 1) % itens.length]?.k, so = itens.length === 1
  useEffect(() => { if (so || parado) return; const t = setTimeout(() => { setEspera(TROCA); setVez(prox) }, espera); return () => clearTimeout(t) }, [vez, prox, espera, so, parado])
  // o cursor some do telão quando ninguém mexe
  const [mexeu, setMexeu] = useState(true)
  useEffect(() => { if (!cheia) return; let t = 0; const f = () => { setMexeu(true); clearTimeout(t); t = window.setTimeout(() => setMexeu(false), 4000) }; f(); addEventListener('pointermove', f); addEventListener('keydown', f); return () => { clearTimeout(t); removeEventListener('pointermove', f); removeEventListener('keydown', f) } }, [cheia])
  if (!d) return null
  const ir = (k: string) => { setEspera(ESCOLHEU); setVez(k) }
  const ini = Math.floor(n / NA_FILEIRA) * NA_FILEIRA, fila = itens.slice(ini, ini + NA_FILEIRA)
  const tela = <section className={`ac-telao${cheia ? ' cheio' : ''}${so ? ' so' : ''}${cheia && !mexeu ? ' quieto' : ''}`} aria-label="O que eu acompanho">
    {cheia && <Relogio />}
    <div key={d.k} className={`ac-vez t-${d.tom || 'nada'}${d.mudou ? ' mudou' : ''}${d.linha.length + (d.alvo ? 1 : 0) < 2 ? ' sem' : ''}`}>
      <Traco d={d} />
      <div className="ac-txt"><small>{d.tipo}</small><h2>{d.nome}</h2>
        <div className="ac-meio"><Numero v={d.valor} /><div className="ac-diz"><b>{d.situacao}</b>{d.frase && <p>{d.frase}</p>}</div></div></div>
    </div>
    <div className="ac-botoes">{botoes(d.k)}<button type="button" onClick={() => abrir(d.k)}>{d.acao}</button><span />
      {!so && <button type="button" aria-pressed={parado} onClick={() => setParado(!parado)}><Icone n={parado ? 'play' : 'pausa'} t={16} />{parado ? 'Voltar a trocar' : 'Parar neste'}</button>}
      {!cheia && <button type="button" onClick={verTodos}>Ver todos os cartões</button>}
      <button type="button" className="ac-cheio" onClick={alternar}><Icone n="tela-cheia" t={16} />{cheia ? 'Sair do telão' : 'Pôr no telão'}</button></div>
    {!so && <nav className="ac-fila" aria-label="Tudo o que eu acompanho" style={{ gridTemplateColumns: `repeat(${Math.max(4, fila.length)}, minmax(0, 1fr))` }}>
      {fila.map((i) => <button key={i.k} type="button" className={`t-${i.tom || 'nada'}${i.k === d.k ? ' on' : ''}${i.mudou ? ' mudou' : ''}`} aria-current={i.k === d.k} onClick={() => ir(i.k)}>
        <i>{i.k === d.k && !parado && <em key={vez} style={{ animationDuration: `${espera}ms` }} />}</i><span>{i.nome}</span><b className={i.valor.length > 9 ? 'texto' : ''}>{i.valor}</b></button>)}
    </nav>}
    {itens.length > NA_FILEIRA && <p className="ac-pag">{Math.floor(ini / NA_FILEIRA) + 1} de {Math.ceil(itens.length / NA_FILEIRA)}</p>}
  </section>
  return cheia ? createPortal(tela, document.body) : tela
}

/** O número ocupa o lugar que tem: o texto comprido ("Ata registrada") diminui até caber, sem cortar. */
function Numero({ v }: { v: string }) {
  const tam = v.length <= 5 ? 1 : v.length <= 7 ? 0.78 : v.length <= 10 ? 0.56 : v.length <= 16 ? 0.38 : 0.26
  return <strong className={v.length > 16 ? 'longo' : ''} style={{ '--tam': tam } as React.CSSProperties}>{v}</strong>
}

function Relogio() {
  const [t, setT] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setT(new Date()), 10_000); return () => clearInterval(i) }, [])
  return <header className="ac-relogio"><b>O que eu acompanho</b><time>{t.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</time><span>{t.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}</span></header>
}

/** O caminho do número: o que já andou, cheio; o que falta até a meta, pontilhado. Só desenha o que foi lido. */
function Traco({ d }: { d: NoTelao }) {
  const caixa = useRef<HTMLDivElement>(null), id = useId().replace(/\W/g, ''), [m, setM] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => { const el = caixa.current; if (!el) return; const f = () => setM({ w: el.clientWidth, h: el.clientHeight }); f(); const o = new ResizeObserver(f); o.observe(el); return () => o.disconnect() }, [])
  const t = m.w ? tracoDoTelao(d, m.w, m.h) : null, e = Math.max(3, m.h / 60)
  return <div ref={caixa} className="ac-traco" aria-hidden="true">{t && <svg width={m.w} height={m.h}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".34" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
    <path d={`${caminhoSuave(t.pontos)}L${t.agora[0]},${m.h}L${t.pontos[0][0]},${m.h}Z`} fill={`url(#${id})`} />
    <path d={caminhoSuave(t.pontos)} fill="none" stroke="currentColor" strokeWidth={e * 3} opacity=".18" strokeLinecap="round" /><path d={caminhoSuave(t.pontos)} fill="none" stroke="currentColor" strokeWidth={e} strokeLinecap="round" />
    {t.alvo && <><path className="ac-falta" d={caminhoSuave([t.agora, t.alvo])} fill="none" strokeWidth={e * 0.6} strokeDasharray={`1 ${e * 2.2}`} strokeLinecap="round" /><circle className="ac-alvo" cx={t.alvo[0]} cy={t.alvo[1]} r={e * 1.8} strokeWidth={e * 0.6} /></>}
    <circle className="ac-pulso" cx={t.agora[0]} cy={t.agora[1]} r={e * 3} fill="currentColor" /><circle className="ac-ponto" cx={t.agora[0]} cy={t.agora[1]} r={e * 1.5} />
  </svg>}{t?.alvo && d.alvo && <p className="ac-rot" style={t.alvo[1] > m.h * 0.45 ? { bottom: m.h - t.alvo[1] + e * 4 } : { top: t.alvo[1] + e * 4 }}><b>{d.alvo.txt}</b><span>{d.alvo.ate}</span></p>}</div>
}
