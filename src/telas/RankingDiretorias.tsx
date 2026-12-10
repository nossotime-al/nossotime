import { useState } from 'react'
import { numBR } from '../lib/numero'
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
  // B3-05 (dono 07/12): é um cartão como os outros (arrasta, muda tamanho e cor); nunca some, e a lista tem limite
  const [aberto, setAberto] = useState(false)
  const LIMITE = 5, LIMITE_ABERTO = 10
  const vistas = ordenadas.slice(0, aberto ? LIMITE_ABERTO : LIMITE)
  return (
    <section className="bloco rk-dir">
      <h2>Ranking das diretorias</h2>
      {!ordenadas.length ? <p className="dica">O ranking aparece quando as diretorias tiverem comandos ou tarefas com responsável neste mês.</p> : <>
        <ol className="rk-lista">
          {vistas.map((x, n) => (
            <li key={x.d.id} className={'rk-l rk-' + faixa(x.nota)}>
              <span className="rk-pos">{n + 1}º</span>
              <span className="rk-nome"><b>{x.nome}</b><small>no prazo {x.d.noPrazo} de {x.d.total}{x.d.pendentesVencidos ? ` · ${x.d.pendentesVencidos} atrasado${x.d.pendentesVencidos > 1 ? 's' : ''}` : ''}</small></span>
              <span className="rk-faixa">{ROTULO[faixa(x.nota)]}<small>nota {numBR(x.nota, { maximumFractionDigits: 0 })}</small></span>
            </li>
          ))}
        </ol>
        {ordenadas.length > LIMITE && <div className="mesa-pe"><button type="button" className="quieto" onClick={() => setAberto(!aberto)}>{aberto ? 'Mostrar menos' : `Ver mais (${Math.min(ordenadas.length, LIMITE_ABERTO) - LIMITE})`}</button></div>}
        {aberto && ordenadas.length > LIMITE_ABERTO && <p className="dica">E mais {ordenadas.length - LIMITE_ABERTO} diretorias. Veja todas no Ranking do mês.</p>}
      </>}
    </section>
  )
}
