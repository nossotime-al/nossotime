import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Patrimônio tombado pelo IPHAN (mapa da gestão, Cultura e esporte, 20/12): lista oficial do IPHAN
 * (functions/patrimonio-iphan.js). Lê instituicoes_extensoes/{inst}/indicadores/patrimonio_iphan.
 */
type Bem = { nome: string; cidade: string; classe: string; ano: number | null; estagio: string }
export type PatrimonioDados = {
  brasil_tombados?: number
  estado?: { tombados: number; em_andamento: number; posicao: number | null; estados: number; cidades?: { nome: string; tombados: number }[]; classes?: { nome: string; n: number }[]; bens?: Bem[]; processos?: Bem[] } | null
  cidade?: { nome: string; tombados: number; em_andamento: number; bens?: Bem[]; processos?: Bem[]; outros?: Bem[] } | null
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const estagio = (e: string) => e.charAt(0) + e.slice(1).toLowerCase()

function Lista({ titulo, bens, comCidade }: { titulo: string; bens: Bem[]; comCidade: boolean }) {
  if (!bens.length) return null
  return (
    <>
      <p className="dp-sec">{titulo}</p>
      <table className="tabela">
        <tbody>
          {bens.map((b, i) => <tr key={`${b.nome}-${i}`}><td>{b.nome}</td>{comCidade && <td>{b.cidade}</td>}<td>{b.classe}</td><td>{b.ano ?? '-'}</td>{b.estagio !== 'TOMBADO' && <td>{estagio(b.estagio)}</td>}</tr>)}
        </tbody>
      </table>
    </>
  )
}

export function statusPatrimonio(d: PatrimonioDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.cidade ? `${int(d.cidade.tombados)} bens tombados na cidade, ${int(d.estado.tombados)} no estado` : `${int(d.estado.tombados)} bens tombados no estado`
}

export function PainelPatrimonio({ d }: { d: PatrimonioDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Patrimônio tombado</b><small>IPHAN</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Patrimônio tombado</b><small>bens protegidos pelo IPHAN (tombamento federal) e pedidos em andamento</small></div>
      <div className="dp-kpis">
        {c && <div><b>{int(c.tombados)}</b><small>bens tombados na cidade ({int(c.em_andamento)} pedidos em andamento)</small></div>}
        <div><b>{int(e.tombados)}</b><small>bens tombados no estado, {e.posicao}º de {e.estados} estados</small></div>
        <div><b>{int(e.em_andamento)}</b><small>pedidos de tombamento em andamento no estado</small></div>
        <div><b>{int(d.brasil_tombados)}</b><small>bens tombados no Brasil</small></div>
      </div>
      {c && <>
        <Lista titulo="BENS TOMBADOS NA CIDADE" bens={c.bens ?? []} comCidade={false} />
        <Lista titulo="PEDIDOS EM ANDAMENTO NA CIDADE" bens={c.processos ?? []} comCidade={false} />
        <Lista titulo="PEDIDOS JÁ ANALISADOS NA CIDADE (NÃO TOMBADOS)" bens={c.outros ?? []} comCidade={false} />
      </>}
      {(e.cidades ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM BENS TOMBADOS</p>
        <table className="tabela">
          <tbody>
            {(e.cidades ?? []).map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{int(x.tombados)}</td></tr>)}
          </tbody>
        </table>
      </>}
      <Lista titulo="TODOS OS BENS TOMBADOS NO ESTADO" bens={e.bens ?? []} comCidade />
      <Lista titulo="PEDIDOS EM ANDAMENTO NO ESTADO" bens={e.processos ?? []} comCidade />
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IPHAN'} · quando o IPHAN atualiza a lista</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
