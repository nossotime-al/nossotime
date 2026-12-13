import { Titulo } from '../ui'
import type { Membro } from '../lib/modelo'

export type TelaCriada = { id: string; titulo: string; visao: 'lista' | 'numeros' | 'mapa'; quemVe: string; ativa: boolean }

const NOMES: Record<TelaCriada['visao'], string> = { lista: 'Lista', numeros: 'Números', mapa: 'Mapa' }

/** Arquivo de Telas, opção A (cartões). As telas vêm de `telas`; o salvamento ainda não está ligado. */
export function ArquivoTelas({ eu, telas = [] }: { eu: Membro; telas?: TelaCriada[] }) {
  return (
    <>
      <Titulo sobre={eu.nome} titulo="Arquivo de Telas" />
      {telas.length === 0 && (
        <div className="cartao"><p>Nenhuma tela criada ainda.</p></div>
      )}
      {telas.map((t) => (
        <div key={t.id} className="cartao" style={{ marginBottom: 10 }}>
          <b>{t.titulo}</b>
          <div style={{ color: 'var(--tx-suave, #5b6b7d)', marginTop: 4, fontSize: 13 }}>{NOMES[t.visao]} · {t.quemVe}</div>
          <span style={{ display: 'inline-block', marginTop: 8, fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999, background: t.ativa ? 'var(--tx-ok-f, #e5f6ec)' : 'var(--tx-chip, #eee)', color: t.ativa ? 'var(--tx-ok, #1d6b3a)' : 'var(--tx-suave, #555)' }}>
            {t.ativa ? 'Ativa' : 'Arquivada'}
          </span>
        </div>
      ))}
    </>
  )
}
