import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Titulo } from '../ui'
import { faixa, ranquear, type Faixa } from '../lib/indice'
import type { Membro } from '../lib/modelo'

type Linha = { org: string; nome: string; nota: number; total: number; resolvidosNoPrazo: number; pendentesVencidos: number }

const ROTULO: Record<Faixa, string> = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }
const COR: Record<Faixa, string> = { otima: '#4ade80', boa: '#60a5fa', media: '#fbbf24', atencao: '#f87171' }

/** Ranking do mês, opção 2 (cartões com barra de progresso). Lê instituicoes_extensoes/{inst}/indices_mensais/{periodo}. */
export function RankingMes({ eu, periodo }: { eu: Membro; periodo: string }) {
  const [linhas, setLinhas] = useState<Linha[]>([])
  useEffect(() => {
    return onValue(ref(db, `instituicoes_extensoes/${INST}/indices_mensais/${periodo}`), (snap) => {
      const v = (snap.val() ?? {}) as Record<string, { nota: number | null; total: number; resolvidosNoPrazo: number; pendentesVencidos: number }>
      const lista = Object.entries(v)
        .filter(([, x]) => x.nota != null)
        .map(([org, x]) => ({ org, nome: org, nota: x.nota as number, total: x.total, resolvidosNoPrazo: x.resolvidosNoPrazo, pendentesVencidos: x.pendentesVencidos }))
      setLinhas(ranquear(lista))
    })
  }, [periodo])

  return (
    <>
      <Titulo sobre={eu.nome} titulo="Ranking do mês" />
      <div style={{ color: '#5b6b7d', fontSize: 13, marginBottom: 12 }}>{periodo} · Secretarias</div>
      <button className="btn-sec no-print" onClick={() => window.print()} style={{ marginBottom: 12 }}>Gerar PDF</button>
      <style>{`@media print { .no-print, .menu, header, nav, aside { display: none !important } body { background: #fff !important } }`}</style>
      {linhas.length === 0 && <div className="cartao"><p>Ainda não há fechamento deste mês.</p></div>}
      {linhas.map((l, i) => {
        const f = faixa(l.nota)
        return (
          <div key={l.org} className="cartao" style={{ marginBottom: 10, background: '#1e293b', color: '#e2e8f0', borderRadius: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#1e3a5f', borderRadius: 10, padding: '10px 12px', borderBottom: '1px solid #e2e8f0' }}>
              <span style={{ fontWeight: 600, fontSize: 15, color: '#fff' }}>{i + 1}º {l.nome}</span>
              <span style={{ fontSize: 26, fontWeight: 800, color: COR[f] }}>{Math.round(l.nota)}</span>
            </div>
            <div style={{ height: 8, background: '#334155', borderRadius: 6, margin: '10px 0 6px', overflow: 'hidden' }}>
              <i style={{ display: 'block', height: '100%', borderRadius: 6, width: `${Math.min(100, l.nota)}%`, background: COR[f] }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#94a3b8' }}>
              <span style={{ color: COR[f] }}>{ROTULO[f]}</span>
              <span>{l.total} demandas · {l.resolvidosNoPrazo} no prazo</span>
            </div>
          </div>
        )
      })}
    </>
  )
}
