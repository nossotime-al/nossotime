import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Insegurança alimentar (mapa da gestão, Assistência social, 20/12): PNAD Contínua (estado) e CadÚnico (cidade).
 * functions/seguranca-alimentar.js; lê instituicoes_extensoes/{inst}/indicadores/seguranca_alimentar.
 */
type Medida = { pct_domicilios?: number; domicilios_mil?: number; pct_moradores?: number; moradores_mil?: number }
type Situacao = Partial<Record<'total' | 'seguranca' | 'inseguranca' | 'leve' | 'moderada' | 'grave', Medida>>
type Lugar = Partial<Record<'total' | 'urbana' | 'rural', Situacao>>
export type FomeDados = {
  estado?: (Lugar & { uf?: string; ano?: number; anterior?: (Lugar & { ano?: number }) | null; posicao?: number | null; estados?: number }) | null
  brasil?: Lugar | null; regiao?: Lugar | null
  ranking?: { uf: string; grave: number | null; inseguranca: number | null }[]
  cidade_cadunico?: { grave_pct: number; mes: string; posicao: number | null; cidades: number; media_estado: number | null } | null
  aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const pct = (v?: number | null) => (v == null ? '-' : `${numBR(v, { maximumFractionDigits: 1 })}%`)
const mil = (v?: number | null) => (v == null ? '-' : v >= 1000 ? `${numBR(v / 1000, { maximumFractionDigits: 2 })} milhões` : `${numBR(v)} mil`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const NIVEIS: ['seguranca' | 'leve' | 'moderada' | 'grave', string][] = [['seguranca', 'Com segurança alimentar'], ['leve', 'Insegurança leve'], ['moderada', 'Insegurança moderada'], ['grave', 'Insegurança grave (fome)']]

function Mudou({ agora, antes }: { agora?: number; antes?: number }) {
  if (agora == null || antes == null) return null
  const d = agora - antes
  if (Math.abs(d) < 0.05) return <small className="dp-var"> igual ao ano anterior</small>
  return <small className={`dp-var ${d < 0 ? 'bom' : 'ruim'}`}> {d > 0 ? '+' : ''}{numBR(d, { maximumFractionDigits: 1 })} ponto no ano</small>
}

export function statusFome(d: FomeDados | null | undefined) {
  if (d === undefined) return 'carregando'
  const g = d?.estado?.total?.grave?.pct_domicilios
  if (!d || g == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const antes = d.estado?.anterior?.total?.inseguranca?.pct_domicilios
  return `${pct(d.estado?.total?.inseguranca?.pct_domicilios)} dos lares com insegurança alimentar (${d.estado?.ano}${antes != null ? `; eram ${pct(antes)}` : ''})`
}

export function PainelFome({ d }: { d: FomeDados | null | undefined }) {
  if (d === undefined) return null
  const e = d?.estado
  if (!d || !e || e.total?.grave?.pct_domicilios == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Insegurança alimentar</b><small>IBGE e MDS</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const t = e.total ?? {}, a = e.anterior?.total ?? {}, b = d.brasil?.total ?? {}, r = d.regiao?.total ?? {}
  const c = d.cidade_cadunico
  const ranking = d.ranking ?? []
  const maior = Math.max(1, ...ranking.map((x) => x.inseguranca ?? 0))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Insegurança alimentar</b><small>PNAD Contínua {e.ano} (estado) · CadÚnico (cidade)</small></div>
      <div className="dp-kpis">
        <div><b>{pct(t.inseguranca?.pct_domicilios)}</b><small>dos lares do estado com alguma insegurança alimentar ({e.posicao ?? '-'}º de {e.estados}; 1º = menor)<Mudou agora={t.inseguranca?.pct_domicilios} antes={a.inseguranca?.pct_domicilios} /></small></div>
        <div><b>{pct(t.grave?.pct_domicilios)}</b><small>em insegurança grave (fome): {mil(t.grave?.moradores_mil)} pessoas<Mudou agora={t.grave?.pct_domicilios} antes={a.grave?.pct_domicilios} /></small></div>
        <div><b>{pct(b.grave?.pct_domicilios)}</b><small>grave no Brasil; {pct(r.grave?.pct_domicilios)} na região</small></div>
        {c && <div><b>{pct(c.grave_pct)}</b><small>das famílias do CadÚnico da cidade em insegurança grave ({c.mes.slice(4)}/{c.mes.slice(0, 4)}); {c.posicao ?? '-'}ª de {c.cidades} no estado (média {pct(c.media_estado)})</small></div>}
      </div>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <p className="dp-sec">COMO ESTÃO OS LARES DO ESTADO</p>
      <table className="tabela">
        <tbody>
          {NIVEIS.map(([k, nome]) => (
            <tr key={k}><td>{nome}</td><td>{pct(t[k]?.pct_domicilios)} ({mil(t[k]?.domicilios_mil)} lares)</td><td>{e.anterior?.ano}: {pct(a[k]?.pct_domicilios)}</td><td>Brasil {pct(b[k]?.pct_domicilios)}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="dp-sec">CIDADE E CAMPO NO ESTADO</p>
      <table className="tabela">
        <tbody>
          {(['urbana', 'rural'] as const).map((s) => <tr key={s}><td>{s === 'urbana' ? 'Área urbana' : 'Área rural'}</td><td>{pct(e[s]?.inseguranca?.pct_domicilios)} com insegurança</td><td>{pct(e[s]?.grave?.pct_domicilios)} grave</td></tr>)}
        </tbody>
      </table>
      {ranking.length > 0 && <>
        <p className="dp-sec">ESTADOS, DO MENOR AO MAIOR % DE LARES COM INSEGURANÇA ({e.ano})</p>
        {ranking.map((x, i) => (
          <div key={x.uf} className="dp-linha">
            <div className="dp-t"><span>{i + 1}º {x.uf}{x.uf === e.uf ? ' (este estado)' : ''}</span><b>{pct(x.inseguranca)} · grave {pct(x.grave)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((x.inseguranca ?? 0) / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE'} · anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
