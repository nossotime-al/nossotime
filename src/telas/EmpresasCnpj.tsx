import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Empresas abertas, fechadas e MEI (mapa da gestão, Economia, 20/12): base aberta do CNPJ da Receita (functions/empresas-cnpj.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/empresas_cnpj. Só contagens; nenhum CNPJ ou nome de empresa.
 */
type Mes = { mes: string; abertas: number; fechadas: number }
type Cidade = { nome: string; ativas: number; mei: number; abertas_ano: number; fechadas_ano: number }
export type EmpresasCnpjDados = {
  mes_base?: string; ano?: number; ativas?: number; matrizes?: number; filiais?: number; mei?: number; mei_pct?: number | null
  inaptas?: number; suspensas?: number; abertas_ano?: number; fechadas_ano?: number; saldo_ano?: number; meses_no_ano?: number
  abertas_mesmo_periodo_ant?: number; fechadas_mesmo_periodo_ant?: number
  meses?: Mes[]; setores?: { nome: string; ativas: number }[]; cidades_uf?: Cidade[]; posicao_uf?: number | null; total_cidades_uf?: number
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => (v == null ? '-' : numBR(v))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const NOMES_MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const mesTexto = (m: string) => `${NOMES_MES[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`

function Comparar({ agora, antes, maiorBom }: { agora?: number; antes?: number; maiorBom: boolean }) {
  if (agora == null || !antes) return null
  const pct = ((agora - antes) / antes) * 100
  const bom = maiorBom ? pct >= 0 : pct <= 0
  return <small className={`dp-var ${bom ? 'bom' : 'ruim'}`}> {pct >= 0 ? '+' : ''}{numBR(pct, { maximumFractionDigits: 0 })}%</small>
}

export function statusEmpresasCnpj(d: EmpresasCnpjDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.ativas == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.abertas_ano)} abertas e ${n(d.fechadas_ano)} fechadas em ${d.ano}`
}

export function PainelEmpresasCnpj({ d }: { d: EmpresasCnpjDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.ativas == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Empresas abertas, fechadas e MEI</b><small>Receita Federal</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const meses = d.meses ?? []
  const maior = Math.max(1, ...meses.map((m) => Math.max(m.abertas, m.fechadas)))
  const setores = d.setores ?? []
  const maiorSetor = Math.max(1, ...setores.map((s) => s.ativas))
  const cidades = d.cidades_uf ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Empresas abertas, fechadas e MEI</b><small>cadastro do CNPJ na Receita Federal, todo estabelecimento (matriz e filial)</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.abertas_ano)}</b><small>abertas em {d.ano} ({d.meses_no_ano} meses)<Comparar agora={d.abertas_ano} antes={d.abertas_mesmo_periodo_ant} maiorBom /></small></div>
        <div><b>{n(d.fechadas_ano)}</b><small>fechadas (baixadas) em {d.ano}<Comparar agora={d.fechadas_ano} antes={d.fechadas_mesmo_periodo_ant} maiorBom={false} /></small></div>
        <div><b className={`dp-var ${(d.saldo_ano ?? 0) >= 0 ? 'bom' : 'ruim'}`}>{(d.saldo_ano ?? 0) >= 0 ? '+' : ''}{n(d.saldo_ano)}</b><small>saldo do ano</small></div>
        <div><b>{n(d.ativas)}</b><small>ativas hoje</small></div>
        <div><b>{n(d.mei)}</b><small>MEI ativos{d.mei_pct != null ? ` (${numBR(d.mei_pct, { maximumFractionDigits: 1 })}% das empresas)` : ''}</small></div>
      </div>
      <p className="dica">Comparação com o mesmo período do ano anterior. {n(d.inaptas)} empresas estão inaptas e {n(d.suspensas)} suspensas na Receita.</p>
      {meses.length > 0 && <>
        <p className="dp-sec">MÊS A MÊS: ABERTAS E FECHADAS</p>
        <table className="tabela">
          <tbody>
            {meses.map((m) => (
              <tr key={m.mes}><td>{mesTexto(m.mes)}</td>
                <td><div className="dp-trilho"><i style={{ width: `${Math.max(1, (m.abertas / maior) * 100)}%` }} /></div></td><td>{n(m.abertas)} abertas</td>
                <td>{n(m.fechadas)} fechadas</td></tr>
            ))}
          </tbody>
        </table>
      </>}
      {setores.length > 0 && <>
        <p className="dp-sec">EMPRESAS ATIVAS POR SETOR</p>
        <VerTodos lista={setores} primeiros={12} nome="setores">{(vis) => vis.map((s) => (
          <div key={s.nome} className="dp-linha">
            <div className="dp-t"><span>{s.nome}</span><b>{n(s.ativas)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.ativas / maiorSetor) * 100)}%` }} /></div>
          </div>
        ))}</VerTodos>
      </>}
      {cidades.length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS EMPRESAS{d.posicao_uf ? ` (ESTA É A ${d.posicao_uf}ª DE ${d.total_cidades_uf})` : ''}</p>
        <table className="tabela">
          <tbody>
            {cidades.map((c) => <tr key={c.nome}><td>{c.nome}</td><td>{n(c.ativas)} ativas</td><td>{n(c.mei)} MEI</td><td>+{n(c.abertas_ano)} / -{n(c.fechadas_ano)} no ano</td></tr>)}
          </tbody>
        </table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Receita Federal'} · base mensal</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
