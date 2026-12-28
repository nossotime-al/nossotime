import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Calendário de plantio com risco climático, ZARC (mapa da gestão, Agricultura, 20/12): Tábua de risco do Ministério
 * da Agricultura (functions/zarc.js). Lê instituicoes_extensoes/{inst}/indicadores/zarc.
 */
type CulturaCidade = { cultura: string; manejo: string; portaria?: string; decs: string; janelas20?: string[]; janelas40?: string[] }
type CulturaEstado = { cultura: string; manejo: string; cidades: number; cidades20: number; melhor: string | null }
export type ZarcDados = {
  safra?: string
  estado?: { culturas: number; cidades: number; portarias: number; lista?: CulturaEstado[] } | null
  cidade?: { culturas: number; lista?: CulturaCidade[] } | null
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const texto = (l: string[]) => (l.length ? l.join('; ') : 'nenhum decêndio')

export function statusZarc(d: ZarcDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.cidade ? `${int(d.cidade.culturas)} culturas com calendário na cidade, safra ${d.safra}` : `${int(d.estado.culturas)} culturas com calendário no estado, safra ${d.safra}`
}

export function PainelZarc({ d }: { d: ZarcDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Calendário de plantio (ZARC)</b><small>Ministério da Agricultura</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Calendário de plantio com risco climático (ZARC)</b><small>quando plantar cada cultura com menos risco de perder a lavoura, safra {d.safra}</small></div>
      <div className="dp-kpis">
        {c && <div><b>{int(c.culturas)}</b><small>culturas com calendário na cidade</small></div>}
        <div><b>{int(e.culturas)}</b><small>culturas com calendário no estado</small></div>
        <div><b>{int(e.cidades)}</b><small>cidades do estado com algum calendário</small></div>
        <div><b>{int(e.portarias)}</b><small>portarias do ZARC em vigor no estado</small></div>
      </div>
      {c && (c.lista ?? []).length > 0 && <>
        <p className="dp-sec">QUANDO PLANTAR NA CIDADE</p>
        <table className="tabela">
          <thead><tr><th>Cultura</th><th>Manejo</th><th>Risco de 20% (o melhor)</th><th>Risco de até 40%</th></tr></thead>
          <tbody>
            {(c.lista ?? []).map((x) => <tr key={`${x.cultura}-${x.manejo}`}><td>{x.cultura}</td><td>{x.manejo}</td><td>{texto(x.janelas20 ?? [])}</td><td>{texto(x.janelas40 ?? [])}</td></tr>)}
          </tbody>
        </table>
      </>}
      {c && !(c.lista ?? []).length && <p className="dica">A cidade não tem cultura com calendário nesta safra.</p>}
      {(e.lista ?? []).length > 0 && <>
        <p className="dp-sec">CULTURAS NO ESTADO</p>
        <table className="tabela">
          <thead><tr><th>Cultura</th><th>Manejo</th><th>Cidades com calendário</th><th>Com risco de 20%</th><th>Decêndio com mais cidades</th></tr></thead>
          <tbody>
            {(e.lista ?? []).map((x) => <tr key={`${x.cultura}-${x.manejo}`}><td>{x.cultura}</td><td>{x.manejo}</td><td>{int(x.cidades)}</td><td>{int(x.cidades20)}</td><td>{x.melhor ?? '-'}</td></tr>)}
          </tbody>
        </table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Agricultura'} · quando sai portaria nova</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
