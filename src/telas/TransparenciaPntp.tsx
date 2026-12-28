import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Ranking de transparência (mapa da gestão, Contas e compras, 20/12): PNTP da Atricon e dos tribunais de contas
 * (functions/pntp.js). Lê instituicoes_extensoes/{inst}/indicadores/transparencia_pntp.
 */
type Orgao = { nome: string; indice: number; nivel: string; uf?: string }
export type TransparenciaDados = {
  ciclo?: number
  governo?: (Orgao & { anterior: number | null; posicao: number | null; de: number }) | null
  prefeitura?: (Orgao & { anterior: number | null; posicao_estado: number | null; de_estado: number; posicao_capitais: number | null; de_capitais: number }) | null
  prefeituras_estado?: { avaliadas: number; media: number | null; niveis?: { nome: string; n: number }[]; melhores?: Orgao[]; piores?: Orgao[] }
  capitais?: Orgao[] | null; governos?: Orgao[] | null; outros?: Orgao[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n1 = (v: number | null | undefined) => (v == null ? '-' : numBR(v, { maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

function Lista({ titulo, itens, destaque }: { titulo: string; itens: Orgao[]; destaque?: string }) {
  if (!itens.length) return null
  return (
    <>
      <p className="dp-sec">{titulo}</p>
      <table className="tabela">
        <tbody>{itens.map((o, i) => <tr key={`${o.nome}-${i}`}><td>{o.nome === destaque ? <b>{o.nome}</b> : o.nome}</td><td>{n1(o.indice)}</td><td>{o.nivel}</td></tr>)}</tbody>
      </table>
    </>
  )
}

export function statusTransparencia(d: TransparenciaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.prefeituras_estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const a = d.prefeitura || d.governo
  return a ? `índice ${n1(a.indice)} (${a.nivel}), ciclo ${d.ciclo}` : `ciclo ${d.ciclo}`
}

export function PainelTransparencia({ d }: { d: TransparenciaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.prefeituras_estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Ranking de transparência</b><small>PNTP</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const p = d.prefeitura, g = d.governo, e = d.prefeituras_estado
  const variacao = (a: { indice: number; anterior: number | null }) => (a.anterior == null ? null : a.indice - a.anterior)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Ranking de transparência</b><small>nota dos tribunais de contas para o portal de transparência, ciclo {d.ciclo}</small></div>
      <div className="dp-kpis">
        {p && <div><b>{n1(p.indice)}</b><small>prefeitura ({p.nivel}), {p.posicao_estado}ª de {p.de_estado} do estado{p.posicao_capitais ? `, ${p.posicao_capitais}ª de ${p.de_capitais} capitais` : ''}</small>
          {variacao(p) != null && <span className={`dp-var ${variacao(p)! >= 0 ? 'bom' : 'ruim'}`}>{variacao(p)! >= 0 ? '+' : ''}{n1(variacao(p))} desde o ciclo anterior ({n1(p.anterior)})</span>}</div>}
        {g && <div><b>{n1(g.indice)}</b><small>governo do estado ({g.nivel}), {g.posicao}º de {g.de} governos</small>
          {variacao(g) != null && <span className={`dp-var ${variacao(g)! >= 0 ? 'bom' : 'ruim'}`}>{variacao(g)! >= 0 ? '+' : ''}{n1(variacao(g))} desde o ciclo anterior ({n1(g.anterior)})</span>}</div>}
        <div><b>{n1(e.media)}</b><small>média das {e.avaliadas} prefeituras do estado</small></div>
      </div>
      {d.capitais && <Lista titulo="CAPITAIS" itens={d.capitais} destaque={p?.nome} />}
      {d.governos && <Lista titulo="GOVERNOS ESTADUAIS" itens={d.governos} destaque={g?.nome} />}
      {d.outros && <Lista titulo={p ? 'OUTROS ÓRGÃOS DA CIDADE' : 'OUTROS ÓRGÃOS DO ESTADO'} itens={d.outros} />}
      <p className="dp-sec">PREFEITURAS DO ESTADO POR NÍVEL</p>
      <table className="tabela"><tbody>{(e.niveis ?? []).map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{x.n}</td></tr>)}</tbody></table>
      <Lista titulo="AS 5 MELHORES DO ESTADO" itens={e.melhores ?? []} destaque={p?.nome} />
      <Lista titulo="AS 5 PIORES DO ESTADO" itens={e.piores ?? []} destaque={p?.nome} />
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'PNTP'} · uma vez por ciclo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
