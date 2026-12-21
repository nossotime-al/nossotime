/*
 * Dono 21/12 (item 9, peça do Monitoramento): todo monitoramento, dentro ou fora do Plano da gestão, mostra o feito
 * contra o previsto para hoje e avisa antes de atrasar (a mesma conta do Plano: src/lib/plano.ts, lerProjeto).
 * E o monitoramento solto pode entrar num objetivo do Plano sem perder o que já foi feito.
 */
import { useEffect, useState } from 'react'
import { destinosNoPlano, escutarPlanos, lerProjeto, ligarAoPlano, type Plano } from '../lib/plano'
import type { Item } from '../lib/modelo'
import './ritmo.css'

const COR = { bom: 'var(--ok)', reg: 'var(--ouro)', pes: 'var(--alerta)' } as const
export function RitmoDoMonitoramento({ i }: { i: Item }) {
  const l = lerProjeto(i)
  const aviso = l.atraso ? `No ritmo de hoje, termina ${l.atraso} ${l.atraso === 1 ? 'dia' : 'dias'} depois do prazo.` : l.e === 'pes' ? 'O prazo já passou.' : 'No ritmo para terminar no prazo.'
  return (
    <section className="it-ritmo" aria-label="Previsto x realizado">
      <div className="it-ritmo-n"><b style={{ color: COR[l.e] }}>{l.feito}%</b><span>feito</span></div>
      <div className="it-ritmo-n"><b>{l.previsto}%</b><span>previsto para hoje</span></div>
      <p style={{ borderColor: COR[l.e] }}>{aviso}</p>
    </section>
  )
}

export function LigarAoPlano({ i }: { i: Item }) {
  const [aberto, setAberto] = useState(false)
  const [planos, setPlanos] = useState<Plano[]>([])
  const [esc, setEsc] = useState('')
  const [estado, setEstado] = useState<'' | 'gravando' | 'erro'>('')
  useEffect(() => (aberto ? escutarPlanos(setPlanos) : undefined), [aberto])
  const op = destinosNoPlano(planos)
  if (!aberto) return <button type="button" onClick={() => setAberto(true)}>Ligar ao Plano da gestão</button>
  return (
    <span className="lp">
      <select aria-label="Objetivo e programa do Plano" value={esc} onChange={(e) => setEsc(e.target.value)}>
        <option value="">{op.length ? 'Escolha o objetivo e o programa' : 'Nenhum objetivo valendo no Plano'}</option>
        {op.map((o) => <option key={o.pid + o.programa} value={o.pid + '|' + o.programa}>{o.rotulo}</option>)}
      </select>
      <button type="button" className="primario" disabled={!esc || estado === 'gravando'} onClick={() => {
        const [pid, pr] = esc.split('|'); setEstado('gravando')
        ligarAoPlano(i, pid, pr).then(() => setAberto(false), () => setEstado('erro'))
      }}>{estado === 'gravando' ? 'Ligando…' : 'Ligar'}</button>
      <button type="button" className="quieto" onClick={() => setAberto(false)}>Cancelar</button>
      {estado === 'erro' && <small className="erro">Não deu para ligar agora.</small>}
    </span>
  )
}
