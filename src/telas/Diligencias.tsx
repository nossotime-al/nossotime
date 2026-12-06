import { useEffect, useState } from 'react'
import { escutarDiligencias } from '../lib/dados'
import { quando, type Diligencia } from '../lib/modelo'

/*
 * B2-27 (dono, 06/12): diligências de auditoria do órgão. Só o chefe vê (as regras do banco não deixam mais ninguém ler):
 * o responsável marcou menos do que a equipe declarou. Tocar abre o comando, onde está o Relatório de auditoria.
 */
export function Diligencias({ ir }: { ir: (h: string) => void }) {
  const [l, setL] = useState<(Diligencia & { id: string })[]>([])
  useEffect(() => escutarDiligencias(setL), [])
  const cab = <h2 className="dil-cab">Diligências de auditoria <small>só você (chefe) vê</small></h2>
  if (!l.length) return <section className="bloco">{cab}<p className="dica">Nenhuma diligência aberta.</p></section>
  return (
    <section className="bloco dil-lista">{cab}
      {l.map((d) => (
        <button key={d.id} className="diligencia dil-it" onClick={() => ir('#item/' + d.id)}>
          <b>{d.titulo}</b>
          <small>{d.responsavel_nome} (responsável) marcou {d.pct_responsavel}% · {Object.values(d.partes).map((x) => `${x.nome}: ${x.pct}%`).join(', ')} · {quando(d.em)}</small>
        </button>
      ))}
    </section>
  )
}
