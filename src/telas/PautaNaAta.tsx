/** Quem faz a ata vê os assuntos da pauta no mesmo cartão (dono 27/12), para não esquecer nenhum. */
import type { Reuniao } from '../lib/modelo'
import './pauta-reuniao.css'

export function PautaNaAta({ r }: { r: Reuniao }) {
  const l = Object.values(r.assuntos ?? {}).filter((a) => a?.t)
  if (!l.length) return null
  return <ol className="rpa-lembra" aria-label="Pauta desta reunião">{l.map((a, i) => <li key={i}><i>{i + 1}</i><span><b>{a.t}</b>{a.ponto && <small>{a.ponto}</small>}</span></li>)}</ol>
}
