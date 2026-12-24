import { useState, type ReactNode } from 'react'
import { numBR } from '../lib/numero'
import { notaMensal, cargaMedia, faixa, ranquear, type Dados } from '../lib/indice'
import type { Item, Membro } from '../lib/modelo'
import { atrasado, fechado } from '../lib/modelo'
import { toque } from '../lib/toque'
import { useCartaoLimpo } from '../lib/cartaoLimpo'
import { CartaoQueAbre, useAbre, type LinhaAberta } from './banco/Abrir'
import { Lista, listaAberta } from './banco/cartoes'

const ROTULO: Record<string, string> = { otima: 'Ótima', boa: 'Boa', media: 'Média', atencao: 'Atenção' }

/*
 * Item 19: no painel do secretário, o ranking das diretorias (setores) pela mesma fórmula do ranking
 * das secretarias. Diretoria de um item = setor do responsável. Usa os itens e a equipe atuais.
 */
function Linha({ classe, p, children }: { classe: string; p: LinhaAberta; children: ReactNode }) { const abre = useAbre(); return <li className={classe} {...toque(abre && (() => abre({ v: p.d, t: p.t, c: p.c, q: p.q, l: p.l })))}>{children}</li> }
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
  const limpo = useCartaoLimpo()
  const LIMITE = 5, LIMITE_ABERTO = 10
  const COR = { otima: 'verde', boa: 'azul', media: 'ouro', atencao: 'verm' }
  const doSetor = (id: string) => itens.filter((i) => Object.keys(i.responsaveis ?? {}).some((u) => membros.find((m) => m.id === u)?.setor_id === id))
  const linhas_ = ordenadas.map((x, n) => ({ t: `${n + 1}º ${x.nome}`, s: `no prazo ${x.d.noPrazo} de ${x.d.total}`, d: ROTULO[faixa(x.nota)], c: COR[faixa(x.nota)], q: `Nota ${numBR(x.nota, { maximumFractionDigits: 0 })}. Entregou no prazo ${x.d.noPrazo} de ${x.d.total}.`, l: doSetor(x.d.id).map((i) => ({ t: i.titulo, s: i.responsavel_nome, d: i.status === 'resolvido' ? 'feito' : atrasado(i) ? 'atrasado' : 'no prazo', c: i.status === 'resolvido' ? 'verde' : atrasado(i) ? 'verm' : 'azul', f: () => { location.hash = '#item/' + i.id } })) }))
  const corpo = <Lista vazio="O ranking aparece quando as diretorias tiverem comandos com responsável neste mês." nome="diretorias" l={linhas_} />
  const abre = { titulo: 'Ranking das diretorias', texto: 'Da melhor para a pior no mês: conta o que foi entregue no prazo, o que atrasou e o que está vencido.', lista: listaAberta, cheio: corpo }
  const vistas = ordenadas.slice(0, aberto ? LIMITE_ABERTO : LIMITE)
  if (limpo) return <CartaoQueAbre classe="bloco bk no-estilo" {...abre}><h2>{abre.titulo}</h2><div className="bk-corpo">{corpo}</div></CartaoQueAbre>
  return (
    <CartaoQueAbre classe="bloco rk-dir" {...abre}>
      <h2>Ranking das diretorias</h2>
      {!ordenadas.length ? <p className="dica">O ranking aparece quando as diretorias tiverem comandos ou tarefas com responsável neste mês.</p> : <>
        <ol className="rk-lista">
          {vistas.map((x, n) => (
            <Linha key={x.d.id} classe={'rk-l rk-' + faixa(x.nota)} p={linhas_[n]}>
              <span className="rk-pos">{n + 1}º</span>
              <span className="rk-nome"><b>{x.nome}</b><small>no prazo {x.d.noPrazo} de {x.d.total}{x.d.pendentesVencidos ? ` · ${x.d.pendentesVencidos} atrasado${x.d.pendentesVencidos > 1 ? 's' : ''}` : ''}</small></span>
              <span className="rk-faixa">{ROTULO[faixa(x.nota)]}<small>nota {numBR(x.nota, { maximumFractionDigits: 0 })}</small></span>
            </Linha>
          ))}
        </ol>
        {ordenadas.length > LIMITE && <div className="mesa-pe"><button type="button" className="quieto" onClick={() => setAberto(!aberto)}>{aberto ? 'Mostrar menos' : `Ver mais (${Math.min(ordenadas.length, LIMITE_ABERTO) - LIMITE})`}</button></div>}
        {aberto && ordenadas.length > LIMITE_ABERTO && <p className="dica">E mais {ordenadas.length - LIMITE_ABERTO} diretorias. Veja todas no Ranking do mês.</p>}
      </>}
    </CartaoQueAbre>
  )
}
