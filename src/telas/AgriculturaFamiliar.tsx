import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Agricultura familiar (mapa da gestão, Agricultura, 20/12): compras do PAA e cisternas, pelo MI Social do MDS
 * (functions/agricultura-familiar.js). Lê instituicoes_extensoes/{inst}/indicadores/agricultura_familiar.
 */
export type AgriculturaFamiliarDados = {
  ano: number | null; ate_mes: string | null; pago_ano: number; agricultores_ano: number; mulheres_ano: number; pago_ano_anterior: number | null; agricultores_ano_anterior: number | null
  kg_12m: number; cisternas_beber: number; cisternas_produzir: number; cisternas_novas_12m: number; cisternas_ate: string | null
  anos?: { ano: number; valor: number; agricultores: number }[]; aderiu?: boolean; cidades_com_adesao?: number; local?: string
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusAgriculturaFamiliar(d: AgriculturaFamiliarDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.pago_ano == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.pago_ano)} no PAA em ${d.ano ?? '-'}`
}

export function PainelAgriculturaFamiliar({ d }: { d: AgriculturaFamiliarDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.pago_ano == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Agricultura familiar: PAA e cisternas</b><small>MDS, todo mês</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const anos = d.anos ?? []
  const maior = Math.max(1, ...anos.map((a) => a.valor))
  const caiu = d.pago_ano_anterior != null && d.pago_ano < d.pago_ano_anterior
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Compras da agricultura familiar (PAA) em {d.ano ?? '-'}</b><small>até {d.ate_mes ?? '-'}</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.pago_ano)}</b><small>pagos a agricultores familiares no ano ({reais(d.pago_ano_anterior)} no ano anterior inteiro)</small></div>
        <div><b>{n(d.agricultores_ano)}</b><small>agricultores venderam ao PAA ({n(d.mulheres_ano)} mulheres)</small></div>
        <div><b>{n(d.kg_12m)} kg</b><small>de alimentos comprados e doados em 12 meses</small></div>
        {d.local === 'estado' ? <div><b>{n(d.cidades_com_adesao)}</b><small>cidades aderiram ao PAA</small></div> : <div className={d.aderiu ? undefined : 'ruim'}><b>{d.aderiu ? 'Sim' : 'Não'}</b><small>a prefeitura aderiu ao PAA</small></div>}
      </div>
      {caiu && <p className="dica">Até agora o ano está abaixo do ano anterior inteiro; o MDS ainda pode lançar os últimos meses.</p>}
      {anos.length > 1 && <>
        <p className="dp-sec">PAGO POR ANO</p>
        {anos.map((a) => (
          <div key={a.ano} className="dp-linha">
            <div className="dp-t"><span>{a.ano}</span><b>{reais(a.valor)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (a.valor / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(a.agricultores)} agricultores</small>
          </div>
        ))}
      </>}
      {(d.cisternas_beber + d.cisternas_produzir) > 0 && <>
        <p className="dp-sec">CISTERNAS (TOTAL ENTREGUE ATÉ {String(d.cisternas_ate ?? '').toUpperCase()})</p>
        <div className="dp-kpis">
          <div><b>{n(d.cisternas_beber)}</b><small>cisternas de água para beber</small></div>
          <div><b>{n(d.cisternas_produzir)}</b><small>cisternas para produzir</small></div>
          <div><b>{n(d.cisternas_novas_12m)}</b><small>entregues nos últimos 12 meses</small></div>
        </div>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'MI Social'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
