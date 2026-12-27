import { useEffect, useId, useRef, useState, type KeyboardEvent as TeclaReact } from 'react'
import { Ajuda } from './Ajuda'
import { diaCurto, diaDoMes, frase, naDia, proximos, type Freq, type Repeticao as Rep } from '../lib/repeticao'
import { doCampo, paraCampo } from '../lib/modelo'
import './repeticao.css'

/*
 * Comando ou Tarefa que se repete (sugestão 3, 14/12; o dono escolheu o desenho A, "linha com folha").
 * O dia vem do prazo; o cartão novo chega com a mesma antecedência do primeiro; "até" é opcional.
 * Uma linha discreta abaixo do prazo; o toque abre uma folha (celular) ou um painel no meio (tablet).
 */
type P = { valor: Rep | null; mudar: (r: Rep | null) => void; prazo: number | null; nomeTipo: string }

const IcRep = ({ t = 18 }: { t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 2.5 20.5 6 17 9.5" /><path d="M3.5 11.5V10a4 4 0 0 1 4-4h13" /><path d="M7 21.5 3.5 18 7 14.5" /><path d="M20.5 12.5V14a4 4 0 0 1-4 4h-13" />
  </svg>
)
const IcSeta = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
const ateCampo = (r: Rep | null) => (r?.ate ? paraCampo(r.ate).slice(0, 10) : '')
const ateDe = (s: string) => (s ? doCampo(s + 'T23:59') : undefined)

export function Repeticao({ valor, mudar, prazo, nomeTipo }: P) {
  const [aberta, setAberta] = useState(false)
  const id = useId()
  const pronto = useRef<HTMLButtonElement>(null)
  const linha = useRef<HTMLButtonElement>(null)
  const fechar = () => { setAberta(false); linha.current?.focus() }
  useEffect(() => {
    if (!aberta) return
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar() }
    addEventListener('keydown', f); pronto.current?.focus()
    const corpo = document.body.style.overflow; document.body.style.overflow = 'hidden' // a página não rola por trás da folha
    return () => { removeEventListener('keydown', f); document.body.style.overflow = corpo }
  }, [aberta])
  const ordem: (Freq | null)[] = [null, 'semana', 'mes']
  // setas mudam a escolha dentro do grupo (como um rádio de verdade)
  const setas = (e: TeclaReact) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const k = (ordem.indexOf(valor?.freq ?? null) + d + 3) % 3
    escolhe(ordem[k]); (e.currentTarget.children[k] as HTMLElement | undefined)?.focus()
  }
  const escolhe = (f: Freq | null) => mudar(f ? { freq: f, ate: valor?.ate } : null)
  const lista = prazo && valor ? proximos(prazo, valor) : []
  const op = (f: Freq | null, t: string, s: string) => (
    <button type="button" role="radio" aria-checked={(valor?.freq ?? null) === f} tabIndex={(valor?.freq ?? null) === f ? 0 : -1} className={'rpa-op' + ((valor?.freq ?? null) === f ? ' on' : '')} onClick={() => escolhe(f)}>
      <i aria-hidden="true" /><span><b>{t}</b>{s && <small>{s}</small>}</span>
    </button>
  )
  return (
    <div className="rpa">
      <button ref={linha} type="button" className={'rpa-linha' + (valor ? ' ativa' : '')} aria-haspopup="dialog" aria-expanded={aberta} onClick={() => setAberta(true)}>
        <span className="rpa-ic"><IcRep /></span>
        <span className="rpa-txt"><b>Repetir<Ajuda chave="g5-repetir" /></b><small>{valor && prazo ? frase(prazo, valor) : 'Não repete'}</small></span>
        <IcSeta />
      </button>
      {aberta && (
        <div className="rpa-fundo" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
          <div className="rpa-folha" role="dialog" aria-modal="true" aria-labelledby={id}>
            <i className="rpa-pega" aria-hidden="true" />
            <h3 id={id}>Repetir {nomeTipo.toLowerCase()}</h3>
            <div role="radiogroup" aria-label="Frequência" className="rpa-ops" onKeyDown={setas}>
              {op(null, 'Não repete', '')}
              {op('semana', 'Toda semana', prazo ? naDia(prazo) : '')}
              {op('mes', 'Todo mês', prazo ? `no dia ${diaDoMes(prazo)}` : '')}
            </div>
            {valor && (
              <label className="rpa-ate">Até quando<input type="date" min={prazo ? paraCampo(prazo).slice(0, 10) : undefined} value={ateCampo(valor)} onChange={(e) => mudar({ ...valor, ate: ateDe(e.target.value) })} /><small>{valor.ate ? '' : 'Sem data para acabar'}</small></label>
            )}
            {lista.length > 0 && <p className="rpa-prox">Próximos prazos <b>{lista.map(diaCurto).join(' · ')}</b></p>}
            <button ref={pronto} type="button" className="primario largo" onClick={fechar}>Pronto</button>
          </div>
        </div>
      )}
    </div>
  )
}
