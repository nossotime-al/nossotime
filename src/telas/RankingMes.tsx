import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Titulo } from '../ui'
import { faixa, ranquear, type Faixa } from '../lib/indice'
import type { Membro } from '../lib/modelo'

type Linha = { org: string; nome: string; nota: number; total: number; resolvidosNoPrazo: number; pendentesVencidos: number }

const ROTULO: Record<Faixa, string> = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }
const COR: Record<Faixa, string> = { otima: '#15803d', boa: '#2563eb', media: '#b7791f', atencao: '#b91c1c' }

/** Ranking do mês, opção 1 (lista simples). Lê instituicoes_extensoes/{inst}/indices_mensais/{periodo}. */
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
      {linhas.length === 0 && <div className="cartao"><p>Ainda não há fechamento deste mês.</p></div>}
      {linhas.map((l, i) => {
        const f = faixa(l.nota)
        return (
          <div key={l.org} className="cartao" style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <span style={{ fontWeight: 700, width: 26, color: '#666' }}>{i + 1}</span>
            <span style={{ flex: 1, fontWeight: 600 }}>
              {l.nome}
              <small style={{ display: 'block', fontWeight: 400, color: '#777', fontSize: 12 }}>{l.total} demandas · {l.resolvidosNoPrazo} no prazo</small>
            </span>
            <span style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 20, fontWeight: 700 }}>{Math.round(l.nota)}</div>
              <span style={{ fontSize: 11, padding: '3px 8px', borderRadius: 10, color: '#fff', background: COR[f] }}>{ROTULO[f]}</span>
            </span>
          </div>
        )
      })}
    </>
  )
}
