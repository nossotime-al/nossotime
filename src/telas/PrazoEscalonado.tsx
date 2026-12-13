import { Titulo } from '../ui'
import type { Membro } from '../lib/modelo'

export type PrazoItem = { id: string; titulo: string; responsavel: string; prazo: number; escalonadoPara?: string }

const DIA = 864e5

/** Prazos perto de vencer, opção A (cartões). Aviso ao responsável; se ficar sem resolver, já aparece escalonado para a chefia. */
export function PrazoEscalonado({ eu, prazos, agora = Date.now() }: { eu: Membro; prazos: PrazoItem[]; agora?: number }) {
  const proximos = prazos
    .map((p) => ({ ...p, dias: Math.ceil((p.prazo - agora) / DIA) }))
    .filter((p) => p.dias <= 3)
    .sort((a, b) => a.prazo - b.prazo)
  return (
    <>
      <Titulo sobre={eu.nome} titulo="Prazos perto de vencer" />
      {proximos.length === 0 && <div className="cartao"><p>Nenhum prazo perto de vencer.</p></div>}
      {proximos.map((p) => (
        <div key={p.id} className="cartao" style={{ marginBottom: 10, borderLeft: '6px solid var(--tx-acento, #0e7490)' }}>
          <b>{p.titulo}</b>
          <small style={{ display: 'block', color: 'var(--tx-suave, #5b6b7d)', marginTop: 4 }}>{p.responsavel}{p.escalonadoPara ? ` · chefia avisada (${p.escalonadoPara})` : ''}</small>
          <div style={{ fontSize: 24, fontWeight: 800, color: 'var(--tx-acento, #0e7490)', marginTop: 8 }}>{p.dias <= 0 ? 'vence hoje' : `faltam ${p.dias} ${p.dias === 1 ? 'dia' : 'dias'}`}</div>
          <span style={{ display: 'inline-block', marginTop: 6, fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: p.escalonadoPara ? 'var(--tx-chip, #e2e8f0)' : 'var(--tx-acento-f, #e0f2f7)', color: p.escalonadoPara ? 'var(--tx-texto, #334155)' : 'var(--tx-acento, #0e7490)' }}>
            {p.escalonadoPara ? 'Escalonado para a chefia' : 'Aviso ao responsável'}
          </span>
        </div>
      ))}
    </>
  )
}
