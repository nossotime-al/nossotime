import { notaMensal, cargaMedia, faixa, ranquear, type Dados } from '../lib/indice'
import type { Item, Membro } from '../lib/modelo'
import { atrasado, fechado } from '../lib/modelo'

const ROTULO: Record<string, string> = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }

/*
 * Item 19: no painel do secretário, o ranking das diretorias (setores) pela mesma fórmula do ranking
 * das secretarias. Diretoria de um item = setor do responsável. Usa os itens e a equipe atuais.
 */
export function RankingDiretorias({ itens, membros }: { itens: Item[]; membros: Membro[] }) {
  const porSetor = new Map<string, { nome: string; d: Dados & { id: string } }>()
  const ativos = membros.filter((m) => m.ativo && m.setor_id)
  for (const m of ativos) {
    const k = m.setor_id as string
    if (!porSetor.has(k)) porSetor.set(k, { nome: m.setor_nome ?? 'Diretoria', d: { id: k, total: 0, noPrazo: 0, comAtraso: 0, pendentesVencidos: 0, servidores: 0 } })
    porSetor.get(k)!.d.servidores += 1
  }
  for (const i of itens) {
    const resp = Object.keys(i.responsaveis ?? {})
    for (const uid of resp) {
      const m = membros.find((x) => x.id === uid)
      if (!m?.setor_id) continue
      const k = m.setor_id
      if (!porSetor.has(k)) porSetor.set(k, { nome: m.setor_nome ?? 'Diretoria', d: { id: k, total: 0, noPrazo: 0, comAtraso: 0, pendentesVencidos: 0, servidores: 0 } })
      const d = porSetor.get(k)!.d
      d.total += 1
      if (i.status === 'resolvido') { if ((i.atualizado_em ?? i.criado_em) <= i.prazo) d.noPrazo += 1; else d.comAtraso += 1 }
      else if (!fechado(i) && atrasado(i)) d.pendentesVencidos += 1
    }
  }
  const lista = [...porSetor.values()]
  const media = cargaMedia(lista.map((x) => x.d))
  const linhas = lista.map((x) => ({ ...x, nota: notaMensal(x.d, media), resolvidosNoPrazo: x.d.noPrazo, pendentesVencidos: x.d.pendentesVencidos }))
    .filter((x): x is typeof x & { nota: number } => x.nota != null)
  const ordenadas = ranquear(linhas)
  if (!ordenadas.length) return null
  return (
    <section className="bloco">
      <h2>Diretorias: ranking do mês</h2>
      <ol>
        {ordenadas.map((x) => (
          <li key={x.d.id}><b>{x.nome}</b> · {ROTULO[faixa(x.nota)]} · nota {x.nota.toFixed(0)} · no prazo {x.d.noPrazo} de {x.d.total}</li>
        ))}
      </ol>
    </section>
  )
}
