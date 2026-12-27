import { abreLink } from '../lib/salaVideo'
import { useState } from 'react'
import { Titulo } from '../ui'
import type { Membro, Reuniao } from '../lib/modelo'

export type ReuniaoAoVivo = { id: string; titulo: string; local: string; inicio: string; presentes: number; total: number; status: 'ao vivo' | 'agendada' | 'encerrada'; link?: string }

const LIMITE_CARTOES = 3

/** Converte as reuniões do app para o formato do radar. Presentes = quem aceitou. */
export function paraRadar(reunioes: Reuniao[]): ReuniaoAoVivo[] {
  return reunioes.filter((r) => r.status !== 'encerrada').map((r) => {
    const ps = Object.values(r.participantes ?? {})
    return { id: r.id, titulo: r.assunto, local: r.local || 'Sem local', inicio: new Date(r.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }), presentes: ps.filter((p) => p.status === 'aceito').length, total: ps.length, status: r.status === 'ativa' ? 'ao vivo' : 'agendada', link: r.link }
  })
}

/** Radar de Reuniões ao Vivo, opção A. Até 3 reuniões viram cartões; de 4 em diante, mostra só o número e abre a lista ao tocar. */
export function RadarReunioes({ eu, reunioes }: { eu: Membro; reunioes: ReuniaoAoVivo[] }) {
  const [abrir, setAbrir] = useState(false)
  const vivas = reunioes.filter((r) => r.status === 'ao vivo')
  const mostrar = vivas.length > LIMITE_CARTOES && !abrir ? [] : vivas

  return (
    <>
      <Titulo sobre={eu.nome} titulo="Radar de Reuniões" />
      {vivas.length === 0 && <div className="cartao"><p>Nenhuma reunião ao vivo agora.</p></div>}
      {vivas.length > LIMITE_CARTOES && !abrir && (
        <button type="button" className="cartao" style={{ width: '100%', textAlign: 'left', cursor: 'pointer' }} onClick={() => setAbrir(true)}>
          <span style={{ display: 'inline-block', background: '#d9534f', color: '#fff', fontSize: 11, fontWeight: 700, padding: '3px 8px', borderRadius: 999 }}>● AO VIVO</span>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{vivas.length} reuniões</div>
          <small>Toque para ver a lista</small>
        </button>
      )}
      {abrir && vivas.length > LIMITE_CARTOES && (
        <button type="button" className="botao" style={{ marginBottom: 10 }} onClick={() => setAbrir(false)}>Fechar lista</button>
      )}
      {(vivas.length <= LIMITE_CARTOES || abrir ? vivas : mostrar).map((r) => (
        <div key={r.id} className={(r.status === 'ao vivo' ? 'reuniao-ao-vivo ' : 'cartao ') } style={{ marginBottom: 10, padding: 14 }}>
          {r.status === 'ao vivo' && <span className="etiqueta-vivo">● AO VIVO</span>}
          <div><b>{r.titulo}</b></div>
          <div style={{ color: 'var(--tx-suave, #5b6b7d)', fontSize: 13, marginTop: 4 }}>{r.local} · desde {r.inicio} · {r.presentes} de {r.total} presentes</div>
          {r.link && /^https:\/\//.test(r.link) && <a className="btn primario" style={{ display: 'inline-block', marginTop: 8 }} {...abreLink(r.link)}>▶ Entrar</a>}
          <div style={{ height: 8, background: 'var(--tx-chip, #e1e9f2)', borderRadius: 999, marginTop: 10, overflow: 'hidden' }}>
            <i style={{ display: 'block', height: '100%', background: 'var(--tx-acento, #1f4e79)', width: `${r.total ? (r.presentes / r.total) * 100 : 0}%` }} />
          </div>
        </div>
      ))}
    </>
  )
}
