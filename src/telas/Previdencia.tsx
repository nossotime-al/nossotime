import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Previdência própria dos servidores (mapa da gestão, Contas e controle, 20/12): Índice de Situação Previdenciária (ISP)
 * do Ministério da Previdência (functions/previdencia-isp.js). Lê instituicoes_extensoes/{inst}/indicadores/previdencia_isp.
 */
export type PrevidenciaDados = {
  ano: number; ente: string; nota: string; nota_texto: string; perfil_atuarial?: string; notas?: { nome: string; nota: string }[]
  ativos: number | null; aposentados: number | null; pensionistas: number | null; razao_beneficiarios: number | null
  dias_crp: number | null; irregulares?: { nome: string; situacao: string }[]; criterios_total: number; link?: string
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const ruim = (nota?: string) => (nota === 'C' || nota === 'D' ? 'ruim' : undefined)

export function statusPrevidencia(d: PrevidenciaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.nota) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `nota ${d.nota} · ${d.irregulares?.length ?? 0} critérios irregulares (${d.ano})`
}

export function PainelPrevidencia({ d }: { d: PrevidenciaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.nota) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Previdência dos servidores</b><small>Ministério da Previdência, uma vez por ano</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Previdência dos servidores (ISP {d.ano})</b><small>regime próprio de previdência: nota do Ministério</small></div>
      <div className="dp-kpis">
        <div className={ruim(d.nota)}><b>{d.nota_texto}</b><small>nota final de A a D</small></div>
        <div className={(d.irregulares?.length ?? 0) > 0 ? 'ruim' : undefined}><b>{d.irregulares?.length ?? 0} de {d.criterios_total}</b><small>critérios do CRP irregulares</small></div>
        <div><b>{d.razao_beneficiarios == null ? '-' : numBR(d.razao_beneficiarios, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b><small>aposentado ou pensionista para cada servidor ativo</small></div>
      </div>
      <p className="dp-sec">NOTAS POR PARTE</p>
      {(d.notas ?? []).map((x) => <div key={x.nome} className="dp-t"><span>{x.nome}</span><b className={ruim(x.nota) ? 'dp-var ruim' : x.nota === 'A' ? 'dp-var bom' : undefined}>{x.nota}</b></div>)}
      <p className="dp-sec">QUEM ESTÁ NO REGIME</p>
      <div className="dp-t"><span>Servidores ativos</span><b>{n(d.ativos)}</b></div>
      <div className="dp-t"><span>Aposentados</span><b>{n(d.aposentados)}</b></div>
      <div className="dp-t"><span>Pensionistas</span><b>{n(d.pensionistas)}</b></div>
      {d.dias_crp != null && <div className="dp-t"><span>Dias com CRP válido no ano</span><b>{n(d.dias_crp)}</b></div>}
      {!!d.irregulares?.length && <>
        <p className="dp-sec">CRITÉRIOS IRREGULARES</p>
        {d.irregulares.map((c) => <div key={c.nome} className="dp-linha"><div className="dp-t"><span>{c.nome}</span><b className="dp-var ruim">{c.situacao}</b></div></div>)}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Previdência'} · uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
