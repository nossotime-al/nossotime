import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Internet fixa (mapa da gestão, Economia, 21/12): banda larga da Anatel (functions/anatel.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/internet_anatel.
 */
type Ponto = { ano: number; valor: number | null }
type Nome = { nome: string; valor: number | null }
export type InternetAnatelDados = {
  densidade?: { periodo: number; cidade: number | null; posicao: number | null; cidades: number; estado: number | null; brasil: number | null; maiores?: Nome[]; menores?: Nome[]; serie?: Ponto[] }
  acessos?: { mes: string; total: number; fibra_pct: number | null; acima_34_pct: number | null; empresas: number; maiores?: { nome: string; acessos: number; pct: number | null }[]; inicio_ano: { mes: string; total: number } | null }
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string; rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const um = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 1 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusInternetAnatel(d: InternetAnatelDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.densidade) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const x = d.densidade
  return x.cidade != null ? `${um(x.cidade)} acessos por 100 domicílios, ${x.posicao}ª de ${x.cidades} cidades` : `${um(x.estado)} acessos por 100 domicílios no estado`
}

export function PainelInternetAnatel({ d }: { d: InternetAnatelDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.densidade || !d.acessos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Internet fixa</b><small>Anatel</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const x = d.densidade, a = d.acessos
  const cresc = a.inicio_ano && a.inicio_ano.total ? (100 * (a.total - a.inicio_ano.total)) / a.inicio_ano.total : null
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Internet fixa (banda larga)</b><small>acessos registrados na Anatel; densidade = acessos para cada 100 domicílios</small></div>
      <div className="dp-kpis">
        {x.cidade != null && <div><b>{um(x.cidade)}</b><small>acessos por 100 domicílios na cidade ({x.posicao}ª de {x.cidades} no estado)</small></div>}
        <div><b>{um(x.estado)}</b><small>no estado; Brasil {um(x.brasil)}</small></div>
        <div><b>{int(a.total)}</b><small>acessos em {a.mes.split('-').reverse().join('/')}{cresc != null && <> <span className={'dp-var ' + (cresc >= 0 ? 'bom' : 'ruim')}>{cresc >= 0 ? '+' : ''}{numBR(cresc, { maximumFractionDigits: 1 })}%</span> desde {a.inicio_ano!.mes.split('-').reverse().join('/')}</>}</small></div>
        <div><b>{um(a.fibra_pct)}%</b><small>por fibra ótica; {um(a.acima_34_pct)}% acima de 34 Mbps</small></div>
        <div><b>{int(a.empresas)}</b><small>empresas com clientes</small></div>
      </div>
      <p className="dp-sec">MAIORES EMPRESAS</p>
      <table className="tabela"><tbody>{(a.maiores ?? []).map((m) => <tr key={m.nome}><td>{m.nome}</td><td>{int(m.acessos)}</td><td>{um(m.pct)}%</td></tr>)}</tbody></table>
      <p className="dp-sec">ACESSOS POR 100 DOMICÍLIOS AO LONGO DOS ANOS</p>
      <table className="tabela"><tbody>{(x.serie ?? []).map((p) => <tr key={p.ano}><td>{p.ano}</td><td>{um(p.valor)}</td></tr>)}</tbody></table>
      <p className="dp-sec">CIDADES DO ESTADO</p>
      <table className="tabela"><thead><tr><th>Mais acesso</th><th></th><th>Menos acesso</th><th></th></tr></thead>
        <tbody>{(x.maiores ?? []).map((m, i) => <tr key={m.nome}><td>{m.nome}</td><td>{um(m.valor)}</td><td>{(x.menores ?? [])[i]?.nome ?? ''}</td><td>{(x.menores ?? [])[i] ? um((x.menores ?? [])[i].valor) : ''}</td></tr>)}</tbody></table>
      <p className="dica">A série tem buracos onde a Anatel não publicou o número da cidade.</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Anatel'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
