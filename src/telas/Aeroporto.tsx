import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Aeroportos (mapa da gestão, Economia e Turismo, 20/12): Dados Estatísticos do Transporte Aéreo da ANAC
 * (functions/aeroporto.js). Lê instituicoes_extensoes/{inst}/indicadores/aeroporto.
 */
type Soma = { pax: number; dom: number; int: number; voos: number; carga: number }
type Principal = {
  sigla: string; nome: string; no_ano: Soma; mesmo_periodo_anterior: Soma; variacao: number | null
  por_mes?: { mes: string; pax: number; ano_anterior: number }[]; serie?: { ano: number; pax: number }[]; destinos?: { nome: string; n: number }[]; empresas?: { nome: string; n: number }[]
}
export type AeroportoDados = {
  ano: number; ate_rotulo: string; principal?: Principal; outros?: { sigla: string; nome: string; pax: number; variacao: number | null }[]
  link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusAeroporto(d: AeroportoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.principal) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.principal.no_ano.pax)} passageiros em ${d.ano}`
}

function Barras({ itens }: { itens: { nome: string; n: number }[] }) {
  const maior = Math.max(1, ...itens.map((i) => i.n))
  return <>{itens.map((i) => (
    <div key={i.nome} className="dp-linha">
      <div className="dp-t"><span>{i.nome}</span><b>{n(i.n)}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(1, (i.n / maior) * 100)}%` }} /></div>
    </div>
  ))}</>
}

export function PainelAeroporto({ d }: { d: AeroportoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.principal) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Aeroporto: passageiros e voos</b><small>ANAC, todo mês</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const p = d.principal
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Aeroporto de {p.nome} ({p.sigla})</b><small>{d.ate_rotulo}</small></div>
      <div className="dp-kpis">
        <div><b>{n(p.no_ano.pax)}</b><small>passageiros ({n(p.no_ano.int)} em voos internacionais)</small></div>
        {p.variacao != null && <div className={p.variacao < 0 ? 'ruim' : undefined}><b>{um(p.variacao)}</b><small>contra os mesmos meses do ano passado ({n(p.mesmo_periodo_anterior.pax)})</small></div>}
        <div><b>{n(p.no_ano.voos)}</b><small>voos que decolaram</small></div>
        <div><b>{n(Math.round(p.no_ano.carga / 1000))} t</b><small>de carga e correio</small></div>
      </div>
      <p className="dp-sec">MÊS A MÊS (PASSAGEIROS)</p>
      {(p.por_mes ?? []).map((m) => (
        <div key={m.mes} className="dp-linha">
          <div className="dp-t"><span>{m.mes}</span><b>{n(m.pax)}{m.ano_anterior ? <small className={`dp-var ${m.pax >= m.ano_anterior ? 'bom' : 'ruim'}`}> {um(((m.pax - m.ano_anterior) / m.ano_anterior) * 100)}</small> : null}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (m.pax / Math.max(1, ...(p.por_mes ?? []).map((x) => x.pax))) * 100)}%` }} /></div>
        </div>
      ))}
      {(p.destinos ?? []).length > 0 && <><p className="dp-sec">PARA ONDE MAIS VOAM (ÚLTIMOS 12 MESES, EMBARCADOS)</p><Barras itens={p.destinos ?? []} /></>}
      {(p.empresas ?? []).length > 0 && <><p className="dp-sec">EMPRESAS AÉREAS (ÚLTIMOS 12 MESES)</p><Barras itens={p.empresas ?? []} /></>}
      {(p.serie ?? []).length > 1 && <><p className="dp-sec">ANO A ANO</p><Barras itens={(p.serie ?? []).map((s) => ({ nome: String(s.ano), n: s.pax }))} /></>}
      {(d.outros ?? []).length > 0 && <>
        <p className="dp-sec">OUTROS AEROPORTOS DO ESTADO</p>
        <ul className="dica">{(d.outros ?? []).map((o) => <li key={o.sigla}>{o.nome} ({o.sigla}): <b>{n(o.pax)}</b> passageiros{o.variacao != null ? ` (${um(o.variacao)})` : ''}</li>)}</ul>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'ANAC'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
