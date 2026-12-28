import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Crédito rural (mapa da gestão, Agricultura, 20/12): Matriz de Dados do Crédito Rural do Banco Central (SICOR,
 * functions/credito-rural.js). Lê instituicoes_extensoes/{inst}/indicadores/credito_rural.
 */
type Item = { nome: string; valor: number }
export type CreditoRuralDados = {
  ano: number; ate_rotulo: string; total: number; custeio: number; investimento: number; comercializacao?: number; contratos?: number
  pronaf: number; pronaf_pct: number | null; total_anterior: number; variacao: number | null; posicao?: number | null; cidades_com_credito?: number
  programas?: (Item & { contratos: number })[]; produtos?: Item[]; cidades?: (Item & { pronaf: number })[]; por_mes?: { mes: string; valor: number }[]
  link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusCreditoRural(d: CreditoRuralDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total)} em ${d.ano}`
}

function Barras({ itens }: { itens: Item[] }) {
  const maior = Math.max(1, ...itens.map((i) => i.valor))
  return <>{itens.map((i) => (
    <div key={i.nome} className="dp-linha">
      <div className="dp-t"><span>{i.nome}</span><b>{reais(i.valor)}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(1, (i.valor / maior) * 100)}%` }} /></div>
    </div>
  ))}</>
}

export function PainelCreditoRural({ d }: { d: CreditoRuralDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Crédito rural</b><small>Banco Central, todo mês</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Crédito rural contratado</b><small>{d.ate_rotulo}</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total)}</b><small>contratados nos bancos{d.contratos ? ` (${numBR(d.contratos)} contratos)` : ''}</small></div>
        {d.variacao != null && <div className={d.variacao < 0 ? 'ruim' : undefined}><b>{um(d.variacao)}</b><small>contra os mesmos meses do ano passado ({reais(d.total_anterior)})</small></div>}
        <div><b>{reais(d.pronaf)}</b><small>do Pronaf, agricultura familiar{d.pronaf_pct != null ? ` (${numBR(d.pronaf_pct, { maximumFractionDigits: 1 })}%)` : ''}</small></div>
        {d.posicao != null && <div><b>{d.posicao}º</b><small>entre as {d.cidades_com_credito} cidades do estado com crédito</small></div>}
      </div>
      <p className="dp-sec">PARA QUÊ</p>
      <Barras itens={[{ nome: 'Custeio (despesas da safra e da criação)', valor: d.custeio }, { nome: 'Investimento (máquinas, estrutura, animais)', valor: d.investimento },
        ...(d.comercializacao ? [{ nome: 'Comercialização e industrialização', valor: d.comercializacao }] : [])].filter((i) => i.valor > 0)} />
      {(d.programas ?? []).length > 0 && <><p className="dp-sec">POR PROGRAMA</p><Barras itens={d.programas ?? []} /></>}
      {(d.produtos ?? []).length > 0 && <><p className="dp-sec">PRINCIPAIS PRODUTOS E BENS FINANCIADOS</p><Barras itens={d.produtos ?? []} /></>}
      {(d.cidades ?? []).length > 0 && <><p className="dp-sec">CIDADES COM MAIS CRÉDITO (CUSTEIO E INVESTIMENTO)</p><Barras itens={d.cidades ?? []} /></>}
      {(d.por_mes ?? []).length > 0 && <><p className="dp-sec">MÊS A MÊS</p><Barras itens={(d.por_mes ?? []).map((m) => ({ nome: m.mes, valor: m.valor }))} /></>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Banco Central'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
