import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Farmácia Popular (mapa da gestão, Saúde, 21/12): boletim mensal do Ministério da Saúde, só por estado
 * (functions/farmacia-popular.js). Lê instituicoes_extensoes/{inst}/indicadores/farmacia_popular.
 */
type Local = {
  ano: number; pessoas: number | null; serie?: { ano: number; pessoas: number | null }[]; por_mil: number | null; posicao: number | null; de: number
  regiao?: { uf: string; v: number }[]
  dignidade: { ano: number; pessoas: number | null; absorventes: number | null; repasse: number | null; antes: number | null } | null
}
export type FarmaciaPopularDados = {
  uf?: string; ano?: number; local?: Local; brasil?: { farmacias: number | null; pessoas_mes: number | null; repasse_mes: number | null; municipios: number | null }
  aviso?: string; aviso_boletim?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const reais = (v: unknown) => (typeof v === 'number' ? 'R$ ' + numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mi' : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusFarmaciaPopular(d: FarmaciaPopularDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.local) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${int(d.local.pessoas)} pessoas atendidas em ${d.uf} em ${d.ano}`
}

export function PainelFarmaciaPopular({ d }: { d: FarmaciaPopularDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.local) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Farmácia Popular</b><small>Ministério da Saúde</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const l = d.local, g = l.dignidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Farmácia Popular em {d.uf}</b><small>remédios e fraldas de graça ou com desconto nas farmácias credenciadas; números do estado</small></div>
      <div className="dp-kpis">
        <div><b>{int(l.pessoas)}</b><small>pessoas atendidas em {l.ano}</small></div>
        <div><b>{l.por_mil != null ? numBR(l.por_mil, { maximumFractionDigits: 1 }) : '-'}</b><small>por mil habitantes ({l.posicao ? `${l.posicao}º de ${l.de} estados` : '-'})</small></div>
        {g && <div><b>{int(g.pessoas)}</b><small>pessoas com absorvente de graça (Dignidade Menstrual) em {g.ano}{g.antes ? `; ${int(g.antes)} no ano anterior` : ''}</small></div>}
        {g && <div><b>{reais(g.repasse)}</b><small>{int(g.absorventes)} absorventes entregues</small></div>}
      </div>
      <p className="dp-sec">PESSOAS ATENDIDAS POR ANO</p>
      <table className="tabela"><tbody>{(l.serie ?? []).map((s) => <tr key={s.ano}><td>{s.ano}</td><td>{int(s.pessoas)}</td></tr>)}</tbody></table>
      {(l.regiao ?? []).length > 0 && <>
        <p className="dp-sec">POR MIL HABITANTES NA REGIÃO</p>
        <table className="tabela"><tbody>{(l.regiao ?? []).map((r) => <tr key={r.uf}><td>{r.uf}</td><td>{numBR(r.v, { maximumFractionDigits: 1 })}</td></tr>)}</tbody></table>
      </>}
      {d.brasil && d.brasil.farmacias != null && <p className="dica">No Brasil: {int(d.brasil.farmacias)} farmácias credenciadas em {int(d.brasil.municipios)} cidades; {int(d.brasil.pessoas_mes)} pessoas atendidas no mês do boletim.</p>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {d.aviso_boletim && <p className="dica">{d.aviso_boletim}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Saúde'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
