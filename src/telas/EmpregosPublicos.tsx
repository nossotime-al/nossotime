import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Empregos públicos por cidade e por esfera (mapa da gestão, Contas e compras, 20/12): IPEA, Atlas do Estado
 * Brasileiro (RAIS), functions/empregos-publicos.js. Lê instituicoes_extensoes/{inst}/indicadores/empregos_publicos.
 */
type Nivel = { federal: number; estadual: number; municipal: number }
type Cidade = { codigo: string; nome: string; total: number; municipal: number; municipal_por_mil: number | null }
export type EmpregosPublicosDados = {
  uf?: string
  estado?: {
    ano: number; total: number; nivel: Nivel; poder: { executivo: number; legislativo: number; judiciario: number }
    ano_comparar: number | null; total_antes: number | null; nivel_antes: Nivel | null; municipal_pct: number | null; brasil_municipal_pct: number | null
    posicao: number | null; estados: number; serie?: ({ ano: number; total: number } & Nivel)[]
  } | null
  remuneracao?: Record<string, number> | null
  cidades?: {
    ano: number; cidades_estado: number; maiores?: Cidade[]; mais_por_mil?: Cidade[]
    cidade: (Cidade & { federal: number; estadual: number; legislativo: number; executivo: number; judiciario: number; por_mil: number | null; posicao_total: number; posicao_municipal_por_mil: number | null }) | null
  } | null
  alerta_rais?: string | null; aviso?: string
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const um = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 1 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const NOMES: [string, string][] = [['executivo_municipal', 'Prefeituras'], ['legislativo_municipal', 'Câmaras de vereadores'], ['executivo_estadual', 'Governo do estado'],
  ['legislativo_estadual', 'Assembleia e TCE'], ['judiciario_estadual', 'Tribunal de Justiça e MP'], ['executivo_federal', 'Governo federal'], ['judiciario_federal', 'Justiça federal']]

export function statusEmpregosPublicos(d: EmpregosPublicosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const c = d.cidades?.cidade
  return c ? `${int(c.total)} vínculos públicos na cidade (${d.cidades?.ano})` : `${int(d.estado.total)} vínculos públicos no estado (${d.estado.ano})`
}

export function PainelEmpregosPublicos({ d }: { d: EmpregosPublicosDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Empregos públicos</b><small>IPEA, Atlas do Estado</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidades?.cidade, r = d.remuneracao
  const varia = e.total_antes ? Math.round(((e.total - e.total_antes) / e.total_antes) * 1000) / 10 : null
  const maxSerie = Math.max(...(e.serie ?? []).map((s) => s.total), 1)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Empregos públicos</b><small>vínculos de trabalho no setor público (RAIS), por esfera e Poder</small></div>
      {c && <>
        <p className="dp-sec">A CIDADE EM {d.cidades?.ano}</p>
        <div className="dp-kpis">
          <div><b>{int(c.total)}</b><small>vínculos públicos na cidade ({um(c.por_mil)} por mil habitantes), {c.posicao_total}ª de {d.cidades?.cidades_estado} no estado</small></div>
          <div><b>{int(c.municipal)}</b><small>da prefeitura e da câmara ({um(c.municipal_por_mil)} por mil habitantes{c.posicao_municipal_por_mil ? `, ${c.posicao_municipal_por_mil}ª no estado` : ''})</small></div>
          <div><b>{int(c.estadual)}</b><small>do governo do estado lotados na cidade</small></div>
          <div><b>{int(c.federal)}</b><small>federais lotados na cidade</small></div>
        </div>
        {d.alerta_rais && <p className="dica">{d.alerta_rais}</p>}
      </>}
      <p className="dp-sec">O ESTADO EM {e.ano}</p>
      <div className="dp-kpis">
        <div><b>{int(e.total)}</b><small>vínculos públicos no estado{varia != null ? ` (${varia > 0 ? '+' : ''}${um(varia)}% desde ${e.ano_comparar})` : ''}, {e.posicao}º de {e.estados} em número</small></div>
        <div><b>{um(e.municipal_pct)}%</b><small>estão nas prefeituras e câmaras (Brasil {um(e.brasil_municipal_pct)}%)</small></div>
        <div><b>{int(e.nivel.estadual)}</b><small>no estado (governo, Assembleia, Justiça)</small></div>
        <div><b>{int(e.nivel.federal)}</b><small>federais no estado</small></div>
      </div>
      {r && <>
        <p className="dp-sec">SALÁRIO MÉDIO POR MÊS NO ESTADO ({r.ano})</p>
        <table className="tabela">
          <tbody>
            {NOMES.filter(([k]) => typeof r[k] === 'number').map(([k, nome]) => <tr key={k}><td>{nome}</td><td>R$ {int(r[k])}</td></tr>)}
          </tbody>
        </table>
      </>}
      {(e.serie ?? []).length > 1 && <>
        <p className="dp-sec">ANO A ANO NO ESTADO</p>
        {(e.serie ?? []).map((s) => (
          <div key={s.ano} className="dp-linha">
            <div className="dp-t"><span>{s.ano}</span><b>{int(s.total)} · prefeituras {int(s.municipal)} · estado {int(s.estadual)} · federal {int(s.federal)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.total * 100) / maxSerie)}%` }} /></div>
          </div>
        ))}
      </>}
      {(d.cidades?.mais_por_mil ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES COM MAIS EMPREGO NA PREFEITURA POR MIL HABITANTES ({d.cidades?.ano})</p>
        <table className="tabela">
          <tbody>
            {(d.cidades?.mais_por_mil ?? []).map((x, i) => <tr key={x.codigo}><td>{i + 1}ª</td><td>{x.nome}</td><td>{um(x.municipal_por_mil)} por mil</td><td>{int(x.municipal)} vínculos</td></tr>)}
          </tbody>
        </table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IPEA'} · anual</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
