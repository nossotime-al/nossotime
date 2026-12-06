import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { db, INST } from '../lib/firebase'
import { Titulo } from '../ui'
import { notaTrimestral, type MesFechado } from '../lib/indice'
import type { Membro } from '../lib/modelo'
import { BotaoRelatorioTela } from './Relatorio'

const NOME_MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** Meses anteriores a AAAA-MM, do mais recente para o mais antigo (até 3). */
function tresMeses(periodo: string): string[] {
  let [a, m] = periodo.split('-').map(Number)
  const out: string[] = []
  for (let i = 0; i < 3; i++) {
    out.push(`${a}-${String(m).padStart(2, '0')}`)
    m -= 1
    if (m === 0) { m = 12; a -= 1 }
  }
  return out
}

type Visao = Record<string, { nota: number | null; resolvidosNoPrazo: number; pendentesVencidos: number }>

/** Histórico do trimestre, opção 1: nota trimestral e os três meses lado a lado. */
export function HistoricoTrimestre({ eu, periodo }: { eu: Membro; periodo: string }) {
  const meses = tresMeses(periodo)
  const [dados, setDados] = useState<Record<string, Visao>>({})
  useEffect(() => {
    const parar = meses.map((mes) =>
      onValue(ref(db, `instituicoes_extensoes/${INST}/indices_mensais/${mes}`), (snap) => {
        setDados((d) => ({ ...d, [mes]: (snap.val() ?? {}) as Visao }))
      }))
    return () => parar.forEach((p) => p())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo])

  const orgs = Array.from(new Set(meses.flatMap((m) => Object.keys(dados[m] ?? {}))))
  const nomeMes = (p: string) => NOME_MES[Number(p.slice(5, 7)) - 1]

  return (
    <>
      <Titulo sobre={eu.nome} titulo="Histórico do trimestre"><BotaoRelatorioTela alvo={() => document.querySelector('.conteudo')} titulo="Histórico do trimestre" sub={eu.nome} /></Titulo>
      {orgs.length === 0 && <div className="cartao"><p>Ainda não há fechamentos neste trimestre.</p></div>}
      {orgs.map((org) => {
        const hist: MesFechado[] = meses.map((m) => {
          const x = dados[m]?.[org]
          return { periodo: m, nota: x?.nota ?? null, resolvidosNoPrazo: x?.resolvidosNoPrazo ?? 0, pendentesVencidos: x?.pendentesVencidos ?? 0 }
        })
        const tri = notaTrimestral(hist)
        return (
          <div key={org} className="cartao" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
              <span>{org}</span>
              <span>Trimestral {tri == null ? '—' : Math.round(tri)}</span>
            </div>
            <div style={{ fontSize: 12, color: '#555', marginTop: 4 }}>Nota trimestral: 50% do mês atual, 30% do mês anterior, 20% do mês anterior ao anterior.</div>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              {[...meses].reverse().map((m, i) => {
                const h = hist[meses.length - 1 - i]
                return (
                  <div key={m} style={{ flex: 1, textAlign: 'center', background: '#f1f5f9', borderRadius: 8, padding: '8px 4px', fontSize: 12 }}>
                    {nomeMes(m)}
                    <div style={{ fontSize: 18, fontWeight: 700 }}>{h.nota == null ? '—' : Math.round(h.nota)}</div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}
    </>
  )
}
