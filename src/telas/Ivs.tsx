import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Vulnerabilidade social (IVS) e IDHM (mapa da gestão, Assistência social, 20/12): IPEA (functions/ivs.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/ivs_idhm. IVS: quanto menor, melhor. IDHM: quanto maior, melhor.
 */
type Num = number | null | undefined
type Ranking = { codigo: string; sigla: string; valor: number }[]
type Estado = Record<string, Num | string | Ranking | undefined> & {
  uf?: string; ano?: number; ano_anterior?: number | null; estados?: number; ivs_faixa?: string | null; idhm_faixa?: string | null
  ivs_ranking?: Ranking; idhm_ranking?: Ranking
}
type Cidade = Record<string, Num | string | { codigo: string; nome: string; valor: number }[] | undefined> & {
  ano?: number; ivs_faixa?: string | null; idhm_faixa?: string | null; cidades_estado_ivs?: { codigo: string; nome: string; valor: number }[]
}
export type IvsDados = {
  estado?: Estado | null; brasil?: Record<string, Num> | null; cidade?: Cidade | null
  serie?: { ano: number; ivs: Num; idhm: Num }[]; aviso?: string | null
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const ind = (v: unknown) => (typeof v === 'number' ? numBR(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 }) : '-')
const num = (v: unknown, casas = 1) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: casas }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const DIM_IVS: [string, string][] = [['ivs_infra', 'Infraestrutura urbana'], ['ivs_capital', 'Capital humano'], ['ivs_renda', 'Renda e trabalho']]
const DIM_IDHM: [string, string][] = [['idhm_longevidade', 'Longevidade'], ['idhm_educacao', 'Educação'], ['idhm_renda', 'Renda']]

/** Variação contra o ano anterior; no IVS cair é bom. */
function Mudou({ agora, antes, menorMelhor }: { agora: unknown; antes: unknown; menorMelhor: boolean }) {
  if (typeof agora !== 'number' || typeof antes !== 'number') return null
  const d = agora - antes
  if (Math.abs(d) < 0.0005) return <small className="dp-var"> igual ao ano anterior</small>
  const bom = menorMelhor ? d < 0 : d > 0
  return <small className={`dp-var ${bom ? 'bom' : 'ruim'}`}> {d > 0 ? '+' : ''}{ind(d)} no ano</small>
}

export function statusIvs(d: IvsDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado || typeof d.estado.ivs !== 'number') return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `IVS ${ind(d.estado.ivs)} e IDHM ${ind(d.estado.idhm)} no estado (${d.estado.ano})`
}

function Dimensoes({ titulo, dims, e, c, b, menorMelhor }: { titulo: string; dims: [string, string][]; e: Estado; c?: Cidade | null; b?: Record<string, Num> | null; menorMelhor: boolean }) {
  return (
    <>
      <p className="dp-sec">{titulo}</p>
      <table className="tabela">
        <tbody>
          {dims.map(([k, nome]) => (
            <tr key={k}><td>{nome}</td><td>{ind(e[k])} no estado<Mudou agora={e[k]} antes={e[`${k}_anterior`]} menorMelhor={menorMelhor} /></td><td>{ind(b?.[k])} no Brasil</td>{c && <td>{ind(c[k])} na cidade (2010)</td>}</tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function PainelIvs({ d }: { d: IvsDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado || typeof d.estado.ivs !== 'number') {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Vulnerabilidade social (IVS) e IDHM</b><small>IPEA</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, b = d.brasil, c = d.cidade
  const serie = d.serie ?? []
  const rankIvs = e.ivs_ranking ?? []
  const uf = String(e.uf ?? '')
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Vulnerabilidade social (IVS) e IDHM</b><small>IVS: quanto menor, melhor · IDHM: quanto maior, melhor (de 0 a 1)</small></div>
      <div className="dp-kpis">
        <div><b>{ind(e.ivs)}</b><small>IVS do estado em {e.ano}: vulnerabilidade {String(e.ivs_faixa ?? '').toLowerCase()}, {String(e.ivs_posicao ?? '-')}º de {e.estados} (1º = menos vulnerável)<Mudou agora={e.ivs} antes={e.ivs_anterior} menorMelhor /></small></div>
        <div><b>{ind(e.idhm)}</b><small>IDHM do estado em {e.ano}: {String(e.idhm_faixa ?? '').toLowerCase()}, {String(e.idhm_posicao ?? '-')}º de {e.estados}<Mudou agora={e.idhm} antes={e.idhm_anterior} menorMelhor={false} /></small></div>
        <div><b>{ind(b?.ivs)} / {ind(b?.idhm)}</b><small>IVS / IDHM do Brasil</small></div>
        <div><b>{num(e.vulneraveis_pobreza)}%</b><small>vulneráveis à pobreza no estado (Brasil {num(b?.vulneraveis_pobreza)}%)</small></div>
      </div>
      <div className="dp-kpis">
        <div><b>{num(e.esperanca_vida)} anos</b><small>esperança de vida ({String(e.esperanca_vida_posicao ?? '-')}º; Brasil {num(b?.esperanca_vida)})</small></div>
        <div><b>R$ {num(e.renda_per_capita, 0)}</b><small>renda por pessoa ({String(e.renda_per_capita_posicao ?? '-')}º; Brasil R$ {num(b?.renda_per_capita, 0)})</small></div>
      </div>
      {c && <>
        <p className="dp-sec">A CIDADE NO CENSO 2010</p>
        <div className="dp-kpis">
          <div><b>{ind(c.ivs)}</b><small>IVS: {String(c.ivs_faixa ?? '').toLowerCase()}, {String(c.ivs_posicao_estado ?? '-')}ª de {String(c.ivs_cidades_estado ?? '-')} no estado{c.ivs_posicao_capitais ? `, ${String(c.ivs_posicao_capitais)}ª capital` : ''}</small></div>
          <div><b>{ind(c.idhm)}</b><small>IDHM: {String(c.idhm_faixa ?? '').toLowerCase()}, {String(c.idhm_posicao_estado ?? '-')}ª de {String(c.idhm_cidades_estado ?? '-')} no estado{c.idhm_posicao_capitais ? `, ${String(c.idhm_posicao_capitais)}ª capital` : ''}</small></div>
        </div>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Dimensoes titulo="AS 3 PARTES DO IVS" dims={DIM_IVS} e={e} c={c} b={b} menorMelhor />
      <Dimensoes titulo="AS 3 PARTES DO IDHM" dims={DIM_IDHM} e={e} c={c} b={b} menorMelhor={false} />
      {serie.length > 1 && <>
        <p className="dp-sec">ANO A ANO NO ESTADO</p>
        <table className="tabela">
          <tbody>
            {serie.map((s) => <tr key={s.ano}><td>{s.ano}</td><td>IVS {ind(s.ivs)}</td><td>IDHM {ind(s.idhm)}</td></tr>)}
          </tbody>
        </table>
      </>}
      {rankIvs.length > 0 && <>
        <p className="dp-sec">ESTADOS DO MENOS AO MAIS VULNERÁVEL (IVS {e.ano})</p>
        {rankIvs.map((x, i) => (
          <div key={x.codigo} className="dp-linha">
            <div className="dp-t"><span>{i + 1}º {x.sigla}{x.sigla === uf ? ' (este estado)' : ''}</span><b>{ind(x.valor)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, x.valor * 100 / Math.max(...rankIvs.map((y) => y.valor)))}%` }} /></div>
          </div>
        ))}
      </>}
      {c && (c.cidades_estado_ivs ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO, DA MENOS À MAIS VULNERÁVEL (CENSO 2010)</p>
        <VerTodos lista={(c.cidades_estado_ivs ?? [])} primeiros={10} nome="cidades" art="a">{(vis) => <table className="tabela">
          <tbody>
            {vis.map((x, i) => <tr key={x.codigo}><td>{i + 1}ª</td><td>{x.nome}</td><td>{ind(x.valor)}</td></tr>)}
          </tbody>
        </table>}</VerTodos>
      </>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IPEA'} · anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
