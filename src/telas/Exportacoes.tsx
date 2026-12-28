import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Exportações e importações (mapa da gestão, Economia, 20/12): Comex Stat do governo federal (functions/exportacoes.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/comex.
 */
type Item = { nome: string; valor: number }
export type ComexDados = {
  ano: number; meses: string; exportacoes: number; exportacoes_ant: number; var_exportacoes: number | null
  importacoes: number; importacoes_ant: number; var_importacoes: number | null; saldo: number
  produtos?: Item[]; paises?: Item[]; importados?: Item[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dolar = (v?: number | null) => {
  const x = Math.abs(v ?? 0)
  const s = (v ?? 0) < 0 ? '-' : ''
  if (x >= 1e9) return `${s}US$ ${um(x / 1e9)} bi`
  if (x >= 1e6) return `${s}US$ ${um(x / 1e6)} mi`
  return `${s}US$ ${numBR(Math.round(x / 1000), undefined, '0')} mil`
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const sinal = (v: number | null) => (v == null ? '' : ` (${v > 0 ? '+' : ''}${um(v)}%)`)

export function statusComex(d: ComexDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.exportacoes == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${dolar(d.exportacoes)} exportados em ${d.ano}${sinal(d.var_exportacoes)}`
}

function Lista({ titulo, itens }: { titulo: string; itens?: Item[] }) {
  if (!itens?.length) return null
  const maior = Math.max(1, ...itens.map((x) => x.valor))
  return <>
    <p className="dp-sec">{titulo}</p>
    {itens.map((x) => (
      <div key={x.nome} className="dp-linha">
        <div className="dp-t"><span>{x.nome}</span><b>{dolar(x.valor)}</b></div>
        <div className="dp-trilho"><i style={{ width: `${Math.max(1, (x.valor / maior) * 100)}%` }} /></div>
      </div>
    ))}
  </>
}

export function PainelComex({ d }: { d: ComexDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.exportacoes == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Exportações e importações</b><small>Comex Stat</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Exportações e importações ({d.meses} de {d.ano})</b><small>comparado com o mesmo período do ano anterior</small></div>
      <div className="dp-kpis">
        <div className={(d.var_exportacoes ?? 0) < 0 ? 'ruim' : undefined}><b>{dolar(d.exportacoes)}</b><small>exportado{sinal(d.var_exportacoes)}</small></div>
        <div><b>{dolar(d.importacoes)}</b><small>importado{sinal(d.var_importacoes)}</small></div>
        <div className={d.saldo < 0 ? 'ruim' : undefined}><b>{dolar(d.saldo)}</b><small>saldo (exportado menos importado)</small></div>
      </div>
      <Lista titulo="O QUE MAIS SE EXPORTA" itens={d.produtos} />
      <Lista titulo="PARA ONDE VAI" itens={d.paises} />
      <Lista titulo="O QUE MAIS SE IMPORTA" itens={d.importados} />
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Comex Stat'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
