import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Focos de queimada (mapa da gestão, Meio ambiente, 20/12): INPE, satélite de referência (functions/queimadas.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/queimadas.
 */
export type QueimadasDados = {
  ano: number; ate: string; total: number; todos_satelites?: number; por_mes?: { mes: string; n: number }[]; mesmo_periodo_anterior: number | null; variacao: number | null
  media_anos: number | null; pior_ano: number | null; pior_ano_focos: number | null; serie?: { ano: number; n: number }[]; cidades?: { nome: string; n: number }[]
  meses_faltando?: number; link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusQueimadas(d: QueimadasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.total)} focos em ${d.ano}`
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

export function PainelQueimadas({ d }: { d: QueimadasDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Focos de queimada</b><small>INPE, a cada 3 dias</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Focos de queimada em {d.ano}</b><small>de 1º de janeiro a {d.ate}, satélite de referência do INPE</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.total)}</b><small>focos no ano</small></div>
        {d.todos_satelites != null && <div><b>{n(d.todos_satelites)}</b><small>detecções somando todos os satélites (o mesmo fogo pode ser visto várias vezes)</small></div>}
        {d.variacao != null && <div className={d.variacao > 0 ? 'ruim' : undefined}><b>{um(d.variacao)}</b><small>contra o mesmo período do ano passado ({n(d.mesmo_periodo_anterior)})</small></div>}
        {d.media_anos != null && <div><b>{n(d.media_anos)}</b><small>média por ano (pior: {d.pior_ano}, com {n(d.pior_ano_focos)})</small></div>}
      </div>
      <p className="dp-sec">MÊS A MÊS</p>
      <Barras itens={(d.por_mes ?? []).map((m) => ({ nome: m.mes, n: m.n }))} />
      {(d.cidades ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES COM MAIS FOCOS NO ANO</p>
        <Barras itens={d.cidades ?? []} />
      </>}
      {(d.serie ?? []).length > 1 && <>
        <p className="dp-sec">ANO A ANO</p>
        <Barras itens={(d.serie ?? []).map((s) => ({ nome: String(s.ano), n: s.n }))} />
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {d.link && <p className="dica"><a href={d.link} target="_blank" rel="noreferrer">Ver o mapa de focos do INPE</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'INPE'} · a cada 3 dias</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
