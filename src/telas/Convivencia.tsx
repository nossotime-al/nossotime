import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Serviço de convivência dos CRAS (mapa da gestão, Assistência, 20/12): SISC no MI Social do MDS
 * (functions/convivencia.js). Lê instituicoes_extensoes/{inst}/indicadores/convivencia_scfv.
 */
export type ConvivenciaDados = {
  mes_rotulo: string; total: number; mulheres: number; prioritarios: number; cras: number; por_cras: number | null
  total_ano_anterior: number | null; mes_anterior?: string | null; variacao: number | null; idades?: { nome: string; n: number }[]; situacoes?: { nome: string; n: number }[]
  local?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusConvivencia(d: ConvivenciaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.total)} pessoas atendidas`
}

export function PainelConvivencia({ d }: { d: ConvivenciaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Serviço de convivência dos CRAS</b><small>MDS, a cada 4 meses</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const idades = d.idades ?? []
  const maior = Math.max(1, ...idades.map((i) => i.n))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Serviço de convivência dos CRAS em {d.mes_rotulo}</b><small>atendimento em grupo para crianças, jovens, adultos e idosos</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.total)}</b><small>pessoas atendidas ({n(d.mulheres)} mulheres)</small></div>
        <div><b>{n(d.prioritarios)}</b><small>em situação prioritária ({d.total ? numBR((d.prioritarios / d.total) * 100, { maximumFractionDigits: 0 }) : 0}%)</small></div>
        {d.por_cras != null && <div><b>{n(d.por_cras)}</b><small>pessoas por CRAS ({n(d.cras)} CRAS)</small></div>}
        {d.variacao != null && <div className={d.variacao < 0 ? 'ruim' : undefined}><b>{d.variacao > 0 ? '+' : ''}{numBR(d.variacao, { maximumFractionDigits: 1 })}%</b><small>contra {d.mes_anterior} ({n(d.total_ano_anterior)})</small></div>}
      </div>
      <p className="dp-sec">POR IDADE</p>
      {idades.map((i) => (
        <div key={i.nome} className="dp-linha">
          <div className="dp-t"><span>{i.nome}</span><b>{n(i.n)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (i.n / maior) * 100)}%` }} /></div>
        </div>
      ))}
      {(d.situacoes ?? []).length > 0 && <>
        <p className="dp-sec">SITUAÇÕES PRIORITÁRIAS</p>
        <ul className="dica">{(d.situacoes ?? []).map((s) => <li key={s.nome}>{s.nome}: <b>{n(s.n)}</b></li>)}</ul>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'MI Social'} · a cada 4 meses</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
