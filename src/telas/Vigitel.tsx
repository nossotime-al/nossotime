import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Fatores de risco de doenças crônicas na capital (mapa da gestão, Saúde, 21/12): Vigitel do Ministério da Saúde
 * (functions/vigitel.js). Lê instituicoes_extensoes/{inst}/indicadores/vigitel.
 */
type Ponto = { ano: number; valor: number | null; capitais: number | null }
type Indicador = {
  id: string; nome: string; bom: boolean; ano: number; valor: number | null; capitais: number | null; posicao: number; de: number
  melhor: { nome: string; v: number } | null; pior: { nome: string; v: number } | null; antes: { ano: number; valor: number | null } | null; serie?: Ponto[]
}
export type VigitelDados = { ano?: number; capital?: string; indicadores?: Indicador[]; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string }
const pct = (v: unknown) => (typeof v === 'number' ? numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%' : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

/** Melhor ou pior que o conjunto das capitais (mais é melhor só em frutas/hortaliças e atividade física). */
function Compara({ i }: { i: Indicador }) {
  if (i.valor == null || i.capitais == null) return <>-</>
  const d = i.valor - i.capitais
  const melhor = i.bom ? d >= 0 : d <= 0
  return <span className={'dp-var ' + (melhor ? 'bom' : 'ruim')}>{d >= 0 ? '+' : ''}{numBR(d, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} p.p.</span>
}

export function statusVigitel(d: VigitelDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.indicadores) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const ob = d.indicadores.find((i) => i.id === 'obesid_i')
  return ob ? `obesidade ${pct(ob.valor)} em ${d.capital} (${ob.ano}), ${ob.posicao}ª de ${ob.de} capitais` : `${d.indicadores.length} fatores de risco em ${d.capital}`
}

export function PainelVigitel({ d }: { d: VigitelDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.indicadores) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Fatores de risco (Vigitel)</b><small>Ministério da Saúde</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const pega = (id: string) => d.indicadores!.find((i) => i.id === id)
  const kpis = ['obesid_i', 'hart', 'diab', 'fumante'].map(pega).filter((i): i is Indicador => !!i)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Fatores de risco de doenças crônicas em {d.capital}</b><small>adultos, inquérito por telefone do Ministério da Saúde (Vigitel); posição entre as 27 capitais, 1ª = melhor</small></div>
      <div className="dp-kpis">
        {kpis.map((i) => <div key={i.id}><b>{pct(i.valor)}</b><small>{i.nome.toLowerCase()} em {i.ano} ({i.posicao}ª de {i.de}; capitais {pct(i.capitais)})</small></div>)}
      </div>
      <p className="dp-sec">TODOS OS INDICADORES</p>
      <table className="tabela">
        <thead><tr><th>Indicador</th><th>{d.capital}</th><th>Capitais</th><th>Diferença</th><th>Posição</th><th>Antes</th></tr></thead>
        <tbody>{d.indicadores.map((i) => (
          <tr key={i.id}><td>{i.nome}{i.ano !== d.ano ? ` (${i.ano})` : ''}</td><td>{pct(i.valor)}</td><td>{pct(i.capitais)}</td><td><Compara i={i} /></td><td>{i.posicao}ª de {i.de}</td><td>{i.antes ? `${pct(i.antes.valor)} em ${i.antes.ano}` : '-'}</td></tr>
        ))}</tbody>
      </table>
      <p className="dp-sec">OBESIDADE AO LONGO DOS ANOS</p>
      <table className="tabela">
        <thead><tr><th>Ano</th><th>{d.capital}</th><th>Capitais</th></tr></thead>
        <tbody>{(pega('obesid_i')?.serie ?? []).map((p) => <tr key={p.ano}><td>{p.ano}</td><td>{pct(p.valor)}</td><td>{pct(p.capitais)}</td></tr>)}</tbody>
      </table>
      <p className="dica">Pressão alta, diabetes e depressão são as pessoas que dizem ter recebido o diagnóstico de um médico. Os números saem uma vez por ano.</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Saúde, Vigitel'} · toda semana</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
