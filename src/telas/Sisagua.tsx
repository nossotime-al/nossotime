import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Qualidade da água de beber (mapa da gestão, Saneamento, 20/12): SISAGUA, controle mensal (functions/sisagua.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/sisagua. Só contagens de amostras.
 */
type Par = { id: string; nome: string; amostras: number; fora: number; fora_pct: number | null }
export type SisaguaDados = {
  ano?: number; amostras?: number; fora?: number; fora_pct?: number | null; parametros?: Par[]
  meses?: { mes: string; total: number; fora: number; fora_pct: number | null }[]
  cidades_com_mais_problema?: { codigo: string; nome: string; amostras: number; fora_pct: number | null }[]
  cidades_com_dado?: number; posicao?: number | null
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => (v == null ? '-' : numBR(v))
const pct = (v?: number | null) => (v == null ? '-' : `${numBR(v, { maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

export function statusSisagua(d: SisaguaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.amostras == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${pct(d.fora_pct)} das amostras fora do padrão em ${d.ano}`
}

export function PainelSisagua({ d }: { d: SisaguaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.amostras == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Qualidade da água de beber</b><small>SISAGUA, Ministério da Saúde</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const pars = d.parametros ?? []
  const meses = d.meses ?? []
  const cidades = d.cidades_com_mais_problema ?? []
  const maior = Math.max(1, ...meses.map((m) => m.fora_pct ?? 0))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Qualidade da água de beber</b><small>análises que a companhia de água informa ao Ministério da Saúde em {d.ano}</small></div>
      <div className="dp-kpis">
        <div><b className={`dp-var ${(d.fora_pct ?? 0) <= 5 ? 'bom' : 'ruim'}`}>{pct(d.fora_pct)}</b><small>das amostras fora do padrão ({n(d.fora)} de {n(d.amostras)})</small></div>
        {pars.filter((p) => p.amostras).map((p) => <div key={p.id}><b>{pct(p.fora_pct)}</b><small>{p.nome}: {n(p.fora)} de {n(p.amostras)} fora do padrão</small></div>)}
      </div>
      <p className="dica">Padrão da Portaria 888/2021: coliformes e E. coli ausentes, turbidez até 5 uT, cloro residual livre entre 0,2 e 5 mg/L.{d.posicao ? ` Esta cidade é a ${d.posicao}ª do estado com mais amostras fora do padrão.` : ''}</p>
      {meses.length > 0 && <>
        <p className="dp-sec">MÊS A MÊS: % FORA DO PADRÃO</p>
        {meses.map((m) => (
          <div key={m.mes} className="dp-linha">
            <div className="dp-t"><span>{MESES[Number(m.mes) - 1] ?? m.mes}</span><b>{pct(m.fora_pct)} · {n(m.total)} amostras</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, ((m.fora_pct ?? 0) / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS AMOSTRAS FORA DO PADRÃO ({d.cidades_com_dado} COM DADO)</p>
        <VerTodos lista={cidades} primeiros={15} nome="cidades" art="a">{(vis) => <table className="tabela">
          <tbody>
            {vis.map((c, i) => <tr key={c.codigo}><td>{i + 1}ª</td><td>{c.nome}</td><td>{pct(c.fora_pct)}</td><td>{n(c.amostras)} amostras</td></tr>)}
          </tbody>
        </table>}</VerTodos>
      </>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'SISAGUA'} · mensal</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
