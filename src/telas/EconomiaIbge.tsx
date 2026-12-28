import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Economia (mapa da gestão, 20/12): empresas e salário (IBGE CEMPRE) e desemprego do trimestre (IBGE PNAD Contínua)
 * (functions/economia-ibge.js). Lê indicadores/empresas_cempre e indicadores/desemprego_pnad.
 */
type Base = { aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string }
type Ano = { ano?: number; nome?: string; empresas?: number; ocupados?: number; assalariados?: number; salario?: number; salario_minimos?: number }
export type EmpresasDados = Base & Ano & { var_empresas: number | null; var_ocupados: number | null; var_salario: number | null; ano_anterior: number | null; serie?: Ano[]; setores?: Ano[] }
export type DesempregoDados = Base & {
  taxa: number; subutilizacao: number | null; trimestre: string; tri_anterior: number | null; ano_passado: number | null
  comparacao?: { nome: string; taxa: number }[]; serie?: { codigo: string; trimestre: string; taxa?: number; subutilizacao?: number }[]
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const reais = (v?: number | null) => (v == null ? '-' : `R$ ${numBR(Math.round(v), undefined, '0')}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const sinal = (v: number | null) => (v == null ? '' : ` (${v > 0 ? '+' : ''}${um(v)}%)`)

function Vazio({ titulo, d }: { titulo: string; d: Base | null }) {
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>{titulo}</b><small>IBGE</small></div>
      <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
    </section>
  )
}
function Rodape({ d, freq }: { d: Base; freq: string }) {
  return <>
    {d.aviso && <p className="dica">{d.aviso}</p>}
    <Referente d={d as unknown as Record<string, unknown>} />
    <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE'} · {freq}</span></p>
    <Desatualizado d={d} />
  </>
}

export function statusEmpresas(d: EmpresasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.ocupados == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.empresas)} empresas · salário médio ${reais(d.salario)} (${d.ano})`
}

export function PainelEmpresas({ d }: { d: EmpresasDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.ocupados == null) return <Vazio titulo="Empresas e salário" d={d} />
  const setores = d.setores ?? []
  const maior = Math.max(1, ...setores.map((s) => s.ocupados ?? 0))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Empresas e salário ({d.ano})</b><small>empresas, órgãos e entidades com CNPJ</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.empresas)}</b><small>empresas e organizações{sinal(d.var_empresas)}</small></div>
        <div><b>{n(d.ocupados)}</b><small>pessoas trabalhando nelas{sinal(d.var_ocupados)}</small></div>
        <div className={(d.var_salario ?? 0) < 0 ? 'ruim' : undefined}><b>{reais(d.salario)}</b><small>salário médio por mês ({um(d.salario_minimos)} salários mínimos){sinal(d.var_salario)}</small></div>
      </div>
      <p className="dp-sec">POR SETOR (PESSOAS E SALÁRIO MÉDIO)</p>
      {setores.map((s) => (
        <div key={s.nome} className="dp-linha">
          <div className="dp-t"><span>{s.nome}</span><b>{n(s.ocupados)} · {reais(s.salario)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((s.ocupados ?? 0) / maior) * 100)}%` }} /></div>
        </div>
      ))}
      {(d.serie?.length ?? 0) > 1 && <>
        <p className="dp-sec">ANO A ANO</p>
        {d.serie!.map((s) => (
          <div key={s.ano} className="dp-t"><span>{s.ano}</span><b>{n(s.empresas)} empresas · {n(s.ocupados)} pessoas · {reais(s.salario)}</b></div>
        ))}
      </>}
      <Rodape d={d} freq="pesquisa anual" />
    </section>
  )
}

export function statusDesemprego(d: DesempregoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.taxa == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${um(d.taxa)}% sem trabalho (${d.trimestre})`
}

export function PainelDesemprego({ d }: { d: DesempregoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.taxa == null) return <Vazio titulo="Desemprego do trimestre" d={d} />
  const serie = (d.serie ?? []).filter((s) => s.taxa != null)
  const maior = Math.max(1, ...serie.map((s) => s.taxa ?? 0), ...(d.comparacao ?? []).map((c) => c.taxa))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Desemprego ({d.trimestre})</b><small>pessoas de 14 anos ou mais procurando trabalho</small></div>
      <div className="dp-kpis">
        <div><b>{um(d.taxa)}%</b><small>taxa de desocupação</small></div>
        <div><b>{um(d.subutilizacao)}%</b><small>subutilização (inclui quem trabalha pouco ou desistiu)</small></div>
        <div className={d.ano_passado != null && d.taxa > d.ano_passado ? 'ruim' : undefined}><b>{um(d.ano_passado)}%</b><small>no mesmo trimestre do ano passado</small></div>
      </div>
      {!!d.comparacao?.length && <>
        <p className="dp-sec">COMPARAÇÃO NO MESMO TRIMESTRE</p>
        {d.comparacao.map((c) => (
          <div key={c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{um(c.taxa)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.taxa / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      <p className="dp-sec">TRIMESTRE A TRIMESTRE</p>
      {serie.map((s) => (
        <div key={s.codigo} className="dp-linha">
          <div className="dp-t"><span>{s.trimestre}</span><b>{um(s.taxa)}%</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((s.taxa ?? 0) / maior) * 100)}%` }} /></div>
        </div>
      ))}
      <Rodape d={d} freq="a cada 3 meses" />
    </section>
  )
}
