/*
 * Faixa da entrada do dono como outra pessoa (pedido do dono, 13/12). Fica por cima do app, numa raiz React
 * própria, sem mexer no layout das telas. Sempre visível enquanto a entrada vale: com quem você está, quanto
 * tempo falta e o botão Sair. Três modelos (o dono escolhe): 'moldura', 'capsula' (padrão) e 'cartao'.
 */
import { useEffect, useId, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { sairDoEspelho, useEspelho, voltarAoTimeAdm } from '../lib/espelho'
import { ABA_ESPELHO } from '../lib/espelhoAba'
import './faixaEspelho.css'
import { Ajuda } from './Ajuda'

export type ModeloFaixa = 'moldura' | 'capsula' | 'cartao'
export const MODELO_FAIXA: ModeloFaixa = 'capsula'
const DURACAO = 60 * 60e3
const NOME_APP = { nt: 'Nosso Time', op: 'Time em Campo' } as const

const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?'
function useAgora(passo = 1000) {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => { const i = setInterval(() => setT(Date.now()), passo); return () => clearInterval(i) }, [passo])
  return t
}
const falta = (ms: number) => {
  const m = Math.max(0, Math.ceil(ms / 60000))
  return m >= 60 ? '1 h' : `${m} min`
}

function Anel({ parte, tam = 34 }: { parte: number; tam?: number }) {
  const r = tam / 2 - 2.5
  const c = 2 * Math.PI * r
  return (
    <svg className="fe-anel" width={tam} height={tam} viewBox={`0 0 ${tam} ${tam}`} aria-hidden="true">
      <circle cx={tam / 2} cy={tam / 2} r={r} className="fe-anel-fundo" />
      <circle cx={tam / 2} cy={tam / 2} r={r} className="fe-anel-tempo" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, parte)))} />
    </svg>
  )
}

export function FaixaEspelho({ modelo = MODELO_FAIXA, demo }: { modelo?: ModeloFaixa; demo?: { nome: string; app: 'nt' | 'op'; restam: number; terminou?: boolean } }) {
  const real = useEspelho()
  const agora = useAgora(demo ? 60e3 : 1000)
  const [aberto, setAberto] = useState(modelo !== 'cartao')
  const [saindo, setSaindo] = useState(false)
  const idDet = useId()
  const e = demo ? { nome: demo.nome, app: demo.app, ate: agora + demo.restam } : real.espelho
  const terminou = demo ? Boolean(demo.terminou) : real.terminou && !real.espelho
  if (!e && !terminou) return null
  const restam = e ? e.ate - agora : 0
  const urgente = restam > 0 && restam <= 5 * 60e3
  const classe = `fe fe-${modelo}${urgente ? ' fe-urgente' : ''}${terminou ? ' fe-fim' : ''}`
  const sair = () => { if (demo) return; setSaindo(true); void sairDoEspelho('botao') }

  if (terminou || !e) return (
    <div className={classe} role="alert">
      {modelo === 'moldura' && <i className="fe-borda" aria-hidden="true" />}
      <div className="fe-corpo">
        <span className="fe-ic" aria-hidden="true">✓</span>
        <span className="fe-texto"><b>A entrada como outra pessoa terminou.</b></span>
        <button type="button" className="fe-bt" onClick={demo ? undefined : voltarAoTimeAdm}>Voltar ao Time ADM</button>
      </div>
    </div>
  )

  const quem = <><span className="fe-rotulo">Você está como</span> <b className="fe-nome">{e.nome || 'outra pessoa'}</b></>
  const tempo = <span className="fe-tempo" aria-label={`Fecha sozinha em ${falta(restam)}`}>fecha em {falta(restam)}</span>
  const botaoSair = (
    <button type="button" className="fe-bt fe-sair" onClick={sair} disabled={saindo} aria-busy={saindo}>
      {saindo ? 'Saindo…' : 'Sair'}<Ajuda chave="g1-espelho-sair" />
    </button>
  )

  if (modelo === 'cartao' && !aberto) return (
    <div className={classe}>
      <button type="button" className="fe-bolha" onClick={() => setAberto(true)} aria-expanded={false} aria-controls={idDet}
        aria-label={`Você está como ${e.nome}. Fecha em ${falta(restam)}. Abrir detalhes`}>
        <Anel parte={restam / DURACAO} tam={56} />
        <span className="fe-av fe-av-g">{iniciais(e.nome)}</span>
      </button>
    </div>
  )

  return (
    <div className={classe} role="region" aria-label="Entrada como outra pessoa">
      {modelo === 'moldura' && <i className="fe-borda" aria-hidden="true" />}
      <div className="fe-corpo" id={idDet}>
        <span className="fe-av-wrap"><Anel parte={restam / DURACAO} /><span className="fe-av">{iniciais(e.nome)}</span></span>
        <span className="fe-texto">
          <span className="fe-linha1">{quem}</span>
          <span className="fe-linha2"><span className="fe-app">{NOME_APP[e.app] ?? ''}</span>{tempo}</span>
        </span>
        {botaoSair}
        {modelo === 'cartao' && <button type="button" className="fe-recolher" onClick={() => setAberto(false)} aria-label="Recolher" aria-expanded={true} aria-controls={idDet}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 15l6-6 6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>}
      </div>
      <span className="fe-sr" role="status" aria-live="polite">{urgente ? `Faltam ${falta(restam)} para a entrada fechar.` : ''}</span>
    </div>
  )
}

/** Põe a faixa na tela (só nas abas abertas pelo Time ADM como outra pessoa). */
export function montarFaixaEspelho() {
  if (!ABA_ESPELHO || document.getElementById('faixa-espelho')) return
  const el = document.createElement('div')
  el.id = 'faixa-espelho'
  document.body.appendChild(el)
  createRoot(el).render(<FaixaEspelho />)
}
