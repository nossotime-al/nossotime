import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Produção do campo (mapa da gestão, Agricultura e pesca, 20/12): IBGE PAM (lavouras) e PPM (rebanhos, leite, ovos,
 * mel, aquicultura) (functions/producao-agro.js). Lê instituicoes_extensoes/{inst}/indicadores/producao_agro.
 */
type Produto = { nome: string; qtd: number | null; unidade: string | null; valor: number | null; qtd_ant: number | null; valor_ant: number | null }
export type ProducaoAgroDados = {
  total: number; total_ant: number | null; variacao: number | null; ano: number; ano_anterior: number | null; lavouras_total?: number
  lavouras?: Produto[]; rebanhos?: Produto[]; origem?: Produto[]; aquicultura?: Produto[]; peixes?: Produto[]
  cidades?: { codigo: string; nome: string; valor: number }[]
  censo?: { ano: number; estabelecimentos: number; familiar: number | null; pct_familiar: number | null; orientacao: number | null; pct_orientacao: number | null; orientacao_governo: number | null; pct_governo: number | null }
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const reais = (v?: number | null) => {
  const x = v ?? 0
  if (x >= 1e9) return `R$ ${um(x / 1e9)} bi`
  if (x >= 1e6) return `R$ ${um(x / 1e6)} mi`
  return `R$ ${n(Math.round(x / 1000))} mil`
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const varia = (a?: number | null, b?: number | null) => (a != null && b ? Math.round(((a - b) / b) * 1000) / 10 : null)

function Variacao({ v }: { v: number | null }) {
  if (v == null) return null
  return <span className={`dp-var ${v < 0 ? 'ruim' : 'bom'}`}> {v > 0 ? '+' : ''}{um(v)}%</span>
}

export function statusProducaoAgro(d: ProducaoAgroDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total)} produzidos no campo (${d.ano})`
}

function Lista({ titulo, itens, porValor }: { titulo: string; itens?: Produto[]; porValor: boolean }) {
  if (!itens?.length) return null
  const maior = Math.max(1, ...itens.map((x) => (porValor ? x.valor : x.qtd) ?? 0))
  return (
    <>
      <p className="dp-sec">{titulo}</p>
      {itens.map((x) => {
        const v = porValor ? x.valor : x.qtd
        return (
          <div key={x.nome} className="dp-linha">
            <div className="dp-t"><span>{x.nome}</span><b>{porValor ? reais(x.valor) : n(x.qtd)}<Variacao v={porValor ? varia(x.valor, x.valor_ant) : varia(x.qtd, x.qtd_ant)} /></b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((v ?? 0) / maior) * 100)}%` }} /></div>
            {porValor && x.qtd != null && <small className="dp-doenca-r">{n(x.qtd)} {String(x.unidade ?? '').toLowerCase()}</small>}
          </div>
        )
      })}
    </>
  )
}

export function PainelProducaoAgro({ d }: { d: ProducaoAgroDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Produção do campo</b><small>IBGE, pesquisa anual</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const maiorCid = Math.max(1, ...(d.cidades ?? []).map((c) => c.valor))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Produção do campo ({d.ano})</b><small>lavouras, criação de animais e aquicultura</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total)}</b><small>valor da produção no ano</small></div>
        <div className={(d.variacao ?? 0) < 0 ? 'ruim' : undefined}><b>{d.variacao == null ? '-' : `${d.variacao > 0 ? '+' : ''}${um(d.variacao)}%`}</b><small>contra {d.ano_anterior ?? 'o ano anterior'}</small></div>
        <div><b>{reais(d.lavouras_total)}</b><small>só das lavouras</small></div>
      </div>
      <Lista titulo="LAVOURAS (VALOR DA PRODUÇÃO)" itens={d.lavouras} porValor />
      <Lista titulo="REBANHOS (CABEÇAS)" itens={d.rebanhos} porValor={false} />
      <Lista titulo="LEITE, OVOS E MEL" itens={d.origem} porValor />
      <Lista titulo="AQUICULTURA (CRIAÇÃO DE PEIXES, CAMARÃO E OSTRAS)" itens={d.aquicultura} porValor />
      {!!d.peixes?.length && <p className="dica">Peixes mais criados: {d.peixes.map((p) => p.nome).join(', ')}.</p>}
      {!!d.cidades?.length && <>
        <p className="dp-sec">CIDADES QUE MAIS PRODUZEM NAS LAVOURAS</p>
        {d.cidades.map((c) => (
          <div key={c.codigo} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{reais(c.valor)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.valor / maiorCid) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {d.censo && <>
        <p className="dp-sec">QUEM PRODUZ (CENSO AGROPECUÁRIO {d.censo.ano})</p>
        <div className="dp-kpis">
          <div><b>{n(d.censo.estabelecimentos)}</b><small>estabelecimentos no campo</small></div>
          <div><b>{um(d.censo.pct_familiar)}%</b><small>de agricultura familiar ({n(d.censo.familiar)})</small></div>
          <div className={(d.censo.pct_orientacao ?? 100) < 20 ? 'ruim' : undefined}><b>{um(d.censo.pct_orientacao)}%</b><small>recebem orientação técnica ({um(d.censo.pct_governo)}% do governo)</small></div>
        </div>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE'} · pesquisa anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
