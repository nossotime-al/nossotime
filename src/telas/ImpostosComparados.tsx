import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Impostos por habitante comparados (mapa da gestão, 20/12): cidade contra as capitais da região, estado contra os
 * estados da região (functions/impostos-comparados.js). Lê instituicoes_extensoes/{inst}/indicadores/impostos_comparados.
 */
type Linha = { codigo: number; nome: string; eu: boolean; populacao: number | null; enviou: boolean; total: number | null; total_hab: number | null; [k: string]: unknown }
export type ImpostosComparadosDados = {
  ano: number; tipo: 'municipio' | 'estado'; regiao: string; impostos?: { id: string; nome: string }[]; meu: Linha; posicao: number | null; de: number
  media_regiao: number | null; lista?: Linha[]; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const hab = (v?: unknown) => (typeof v === 'number' ? `R$ ${numBR(v, { maximumFractionDigits: 0 })}` : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusImpostosComparados(d: ImpostosComparadosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.meu) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.posicao ? `${d.posicao}º de ${d.de} por habitante${d.media_regiao != null && d.meu.total_hab != null && d.meu.total_hab < d.media_regiao ? ', abaixo da média' : ''}` : 'sem posição'
}

export function PainelImpostosComparados({ d }: { d: ImpostosComparadosDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.meu) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Impostos por habitante: comparação</b><small>Siconfi e IBGE, uma vez por ano</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const quem = d.tipo === 'estado' ? 'estados' : 'capitais'
  const abaixo = d.media_regiao != null && d.meu.total_hab != null && d.meu.total_hab < d.media_regiao
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Impostos por habitante em {d.ano}: {d.meu.nome} e {quem} do {d.regiao}</b><small>impostos e taxas do próprio governo divididos pela população</small></div>
      <div className="dp-kpis">
        <div><b>{hab(d.meu.total_hab)}</b><small>por habitante no ano</small></div>
        {d.posicao != null && <div className={abaixo ? 'ruim' : undefined}><b>{d.posicao}º de {d.de}</b><small>entre as {quem} do {d.regiao}</small></div>}
        <div><b>{hab(d.media_regiao)}</b><small>média das {quem} do {d.regiao}</small></div>
      </div>
      <table className="tabela">
        <thead><tr><th>#</th><th>{d.tipo === 'estado' ? 'Estado' : 'Capital'}</th><th>Total</th>{(d.impostos ?? []).map((i) => <th key={i.id}>{i.nome}</th>)}</tr></thead>
        <tbody>
          {(d.lista ?? []).map((l, n) => (
            <tr key={l.codigo}>
              <td>{l.total_hab != null ? n + 1 : '-'}</td>
              <td>{l.eu ? <b>{l.nome}</b> : l.nome}</td>
              <td>{l.enviou ? hab(l.total_hab) : 'não enviou'}</td>
              {(d.impostos ?? []).map((i) => <td key={i.id}>{hab(l[`${i.id}_hab`])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Siconfi'} · sai uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
