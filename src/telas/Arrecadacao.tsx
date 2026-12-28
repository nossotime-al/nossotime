import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Arrecadação própria (mapa da gestão, 20/12): impostos do próprio ente mês a mês, do RREO Anexo 03 do Siconfi
 * (functions/arrecadacao.js). Prefeitura: IPTU, ISS, ITBI. Governo: ICMS, IPVA, ITCD.
 * Lê instituicoes_extensoes/{inst}/indicadores/arrecadacao_propria.
 */
type Imposto = { id: string; nome: string; total12: number | null; previsao: number | null; meses?: { mes: string; valor: number | null }[]; ano_anterior: number | null; variacao: number | null; por_habitante: number | null }
export type ArrecadacaoDados = {
  total12: number; total_ano_anterior: number | null; variacao: number | null; por_habitante: number | null; ate_mes: string; impostos?: Imposto[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotMes = (m: string) => `${MES[Number(m.slice(5, 7)) - 1]}/${m.slice(2, 4)}`

export function statusArrecadacao(d: ArrecadacaoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total12 == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total12)} em 12 meses`
}

export function PainelArrecadacao({ d }: { d: ArrecadacaoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total12 == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Arrecadação própria</b><small>Siconfi, a cada bimestre</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const imp = d.impostos ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Arrecadação própria: 12 meses até {d.ate_mes}</b><small>impostos e taxas cobrados pelo próprio governo</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total12)}</b><small>em impostos, taxas e contribuições</small></div>
        <div className={d.variacao != null && d.variacao < 0 ? 'ruim' : undefined}><b>{um(d.variacao)}</b><small>contra os 12 meses do ano anterior ({reais(d.total_ano_anterior)})</small></div>
        {d.por_habitante != null && <div><b>R$ {numBR(d.por_habitante, { maximumFractionDigits: 0 })}</b><small>por habitante</small></div>}
      </div>
      {imp.map((i) => {
        const maior = Math.max(1, ...(i.meses ?? []).map((m) => m.valor ?? 0))
        return (
          <div key={i.id}>
            <p className="dp-sec">{i.nome.toUpperCase()} · {reais(i.total12)} EM 12 MESES · {um(i.variacao)}{i.por_habitante != null ? ` · R$ ${numBR(i.por_habitante, { maximumFractionDigits: 0 })} POR HABITANTE` : ''}</p>
            {i.previsao ? <p className="dica">Previsão para o ano: {reais(i.previsao)}.</p> : null}
            <div className="ar-meses" style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 4, alignItems: 'end', height: 90 }}>
              {(i.meses ?? []).map((m) => (
                <div key={m.mes} title={`${rotMes(m.mes)}: ${reais(m.valor)}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                  <i style={{ display: 'block', width: '100%', height: `${Math.max(2, ((m.valor ?? 0) / maior) * 70)}px`, background: 'var(--acento, #2563eb)', borderRadius: 3 }} />
                  <small style={{ fontSize: 10 }}>{rotMes(m.mes)}</small>
                </div>
              ))}
            </div>
          </div>
        )
      })}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Siconfi'} · sai a cada bimestre</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
