import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Água e esgoto da rede (mapa da gestão, Saneamento, 20/12): indicadores do SINISA água e esgoto
 * (functions/sinisa-agua-esgoto.js). Lê instituicoes_extensoes/{inst}/indicadores/sinisa_agua_esgoto.
 */
type Ind = { id: string; nome: string; unidade: string; parte: 'agua' | 'esgoto' }
type Cid = { codigo: string; nome: string; valor: number }
export type AguaEsgotoDados = {
  ano: number; local?: string; indicadores?: Ind[]; agua_total?: number | null; esgoto_total?: number | null; perdas?: number | null; esgoto_tratado_domicilios?: number | null
  prestador_agua?: string; prestador_esgoto?: string; cidades_agua?: number; cidades_esgoto?: number; menos_esgoto?: Cid[]; menos_agua?: Cid[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string; [k: string]: unknown
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const val = (v: unknown, un: string) => {
  if (typeof v !== 'number') return '-'
  if (un === '%') return `${numBR(v, { maximumFractionDigits: 1 })}%`
  if (un.startsWith('R$')) return `R$ ${numBR(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${un.slice(3)}`
  return `${numBR(v, { maximumFractionDigits: 2 })} ${un}`
}

export function statusAguaEsgoto(d: AguaEsgotoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (d.agua_total === undefined && d.esgoto_total === undefined)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `esgoto em ${val(d.esgoto_total, '%')}, água em ${val(d.agua_total, '%')}`
}

export function PainelAguaEsgoto({ d }: { d: AguaEsgotoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || (d.agua_total === undefined && d.esgoto_total === undefined)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Água e esgoto da rede</b><small>SINISA, uma vez por ano</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const estado = d.local === 'estado'
  const inds = d.indicadores ?? []
  const lista = (tit: string, l?: Cid[]) => (l && l.length ? <>
    <p className="dp-sec">{tit}</p>
    <ul className="dica">{l.map((c) => <li key={c.codigo}>{c.nome}: {val(c.valor, '%')}</li>)}</ul>
  </> : null)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Água e esgoto da rede em {d.ano}</b><small>{estado ? `média simples das cidades que responderam (água ${d.cidades_agua ?? 0}, esgoto ${d.cidades_esgoto ?? 0})` : [d.prestador_agua && `água: ${d.prestador_agua}`, d.prestador_esgoto && `esgoto: ${d.prestador_esgoto}`].filter(Boolean).join(' · ')}</small></div>
      <div className="dp-kpis">
        <div><b>{val(d.agua_total, '%')}</b><small>da população com água da rede</small></div>
        <div className={(d.esgoto_total ?? 100) < 50 ? 'ruim' : undefined}><b>{val(d.esgoto_total, '%')}</b><small>com rede de esgoto</small></div>
        <div><b>{val(d.esgoto_tratado_domicilios, '%')}</b><small>das casas com esgoto coletado e tratado</small></div>
        <div className={(d.perdas ?? 0) > 40 ? 'ruim' : undefined}><b>{val(d.perdas, '%')}</b><small>da água se perde no caminho</small></div>
      </div>
      <p className="dp-sec">ÁGUA</p>
      <ul className="dica">{inds.filter((i) => i.parte === 'agua').map((i) => <li key={i.id}>{i.nome}: <b>{val(d[i.id], i.unidade)}</b></li>)}</ul>
      <p className="dp-sec">ESGOTO</p>
      <ul className="dica">{inds.filter((i) => i.parte === 'esgoto').map((i) => <li key={i.id}>{i.nome}: <b>{val(d[i.id], i.unidade)}</b></li>)}</ul>
      {estado && lista('CIDADES COM MENOS REDE DE ESGOTO', d.menos_esgoto)}
      {estado && lista('CIDADES COM MENOS ÁGUA DA REDE', d.menos_agua)}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'SINISA'} · sai uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
