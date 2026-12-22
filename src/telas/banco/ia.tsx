import { useState } from 'react'
import { pedirIABanco } from '../../lib/dados'

/** B3-10: botão de IA do banco. Só chama (e gasta) quando o chefe aperta; a última resposta fica no cartão nesta aba. */
const memoria = new Map<string, { texto: string; em: number }>()
export function PerguntarIA({ tipo, fonte, rotulo, dica }: { tipo: 'previsao' | 'numero' | 'pauta' | 'explicar'; fonte?: string; rotulo: string; dica?: string }) {
  const chave = tipo + '|' + (fonte ?? '')
  const [r, setR] = useState(memoria.get(chave) ?? null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const pedir = async () => {
    setOcupado(true); setErro('')
    try { const texto = await pedirIABanco(tipo, fonte, Boolean(r)); const x = { texto, em: Date.now() }; memoria.set(chave, x); setR(x) } catch (e) { setErro((e as Error).message) } finally { setOcupado(false) }
  }
  return (
    <div className="bk-ia">
      {!r && dica && <p className="bk-dica">{dica}</p>}
      {r && <div className="bk-ia-r">{r.texto.split('\n').filter(Boolean).map((l, k) => <p key={k}>{l.replace(/^[-*•]\s*/, '• ')}</p>)}<small>Análise do time · {new Date(r.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small></div>}
      {erro && <p className="bk-erro">{erro}</p>}
      <button type="button" className="bk-ia-b" disabled={ocupado} onClick={() => void pedir()}><em>Análise</em>{ocupado ? 'Analisando…' : r ? 'Perguntar de novo' : rotulo}</button>
    </div>
  )
}
