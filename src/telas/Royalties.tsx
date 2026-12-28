import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Royalties e compensações (mapa da gestão, Dinheiro que chega, 20/12): balanço anual no Siconfi, DCA Anexo I-C
 * (functions/royalties.js). Lê instituicoes_extensoes/{inst}/indicadores/royalties.
 */
type Ano = { ano: number; total: number }
export type RoyaltiesDados = {
  ano: number; total: number; pct: number | null; correntes: number | null; tipos?: { id: string; nome: string; valor: number }[]; detalhe?: { nome: string; valor: number }[]
  ano_anterior: number | null; total_anterior: number | null; variacao: number | null; serie?: Ano[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusRoyalties(d: RoyaltiesDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total)} em ${d.ano}`
}

export function PainelRoyalties({ d }: { d: RoyaltiesDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Royalties e compensações</b><small>Siconfi, balanço anual</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const tipos = d.tipos ?? []
  const serie = d.serie ?? []
  const maiorTipo = Math.max(1, ...tipos.map((t) => t.valor))
  const maiorAno = Math.max(1, ...serie.map((s) => s.total))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Royalties e compensações em {d.ano}</b><small>petróleo e gás, minérios e hidrelétricas</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total)}</b><small>recebidos no ano</small></div>
        {d.variacao != null && <div><b>{um(d.variacao)}</b><small>contra {d.ano_anterior} ({reais(d.total_anterior)})</small></div>}
        {d.pct != null && <div><b>{numBR(d.pct, { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%</b><small>das receitas correntes ({reais(d.correntes)})</small></div>}
      </div>
      <p className="dp-sec">DE ONDE VEM</p>
      {tipos.map((t) => (
        <div key={t.id} className="dp-linha">
          <div className="dp-t"><span>{t.nome}</span><b>{reais(t.valor)}</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (t.valor / maiorTipo) * 100)}%` }} /></div>
        </div>
      ))}
      {(d.detalhe ?? []).length > 0 && <>
        <p className="dp-sec">PETRÓLEO EM DETALHE</p>
        <ul className="dica">{(d.detalhe ?? []).map((x) => <li key={x.nome}>{x.nome}: <b>{reais(x.valor)}</b></li>)}</ul>
      </>}
      {serie.length > 1 && <>
        <p className="dp-sec">ANO A ANO</p>
        {serie.map((s) => (
          <div key={s.ano} className="dp-linha">
            <div className="dp-t"><span>{s.ano}</span><b>{reais(s.total)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.total / maiorAno) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Siconfi'} · uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
