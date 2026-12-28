import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Anuário Brasileiro de Segurança Pública (mapa da gestão, Segurança, 20/12): planilha anual do FBSP
 * (functions/fbsp.js), só por estado. Lê instituicoes_extensoes/{inst}/indicadores/anuario_fbsp.
 */
type Coluna = { rotulo: string; uf: number | null; brasil: number | null }
type Tabela = { id: string; titulo: string; colunas?: Coluna[]; principal: (Coluna & { posicao: number | null; estados: number }) | null }
export type AnuarioDados = {
  estado?: string; ano_dados?: number | null; edicao?: number; tabelas?: Tabela[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const num = (v: number | null | undefined, rotulo = '') => {
  if (v == null) return '-'
  if (/varia/i.test(rotulo)) return `${v > 0 ? '+' : ''}${numBR(v, { maximumFractionDigits: 1 })}%`
  if (/percentual|propor/i.test(rotulo)) return `${numBR(v, { maximumFractionDigits: 1 })}%`
  return numBR(v, { maximumFractionDigits: Number.isInteger(v) ? 0 : 1 })
}

export function statusAnuario(d: AnuarioDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.tabelas || !d.tabelas.length) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const mvi = d.tabelas.find((t) => t.id === 'mvi')
  return mvi && mvi.principal ? `${num(mvi.principal.uf)} mortes violentas por 100 mil (Brasil ${num(mvi.principal.brasil)}), ${mvi.principal.posicao}º estado` : `${d.tabelas.length} temas do Anuário`
}

export function PainelAnuario({ d }: { d: AnuarioDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.tabelas || !d.tabelas.length) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Anuário de Segurança Pública</b><small>Fórum Brasileiro de Segurança Pública</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const destaques = d.tabelas.filter((t) => t.principal && t.principal.uf != null)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Anuário Brasileiro de Segurança Pública</b><small>{d.estado} contra o Brasil, dados de {d.ano_dados}</small></div>
      <div className="dp-kpis">
        {destaques.slice(0, 4).map((t) => <div key={t.id}><b>{num(t.principal!.uf, t.principal!.rotulo)}</b><small>{t.titulo}: {t.principal!.posicao ? `${t.principal!.posicao}º de ${t.principal!.estados} estados, ` : ''}Brasil {num(t.principal!.brasil, t.principal!.rotulo)}</small></div>)}
      </div>
      <p className="dp-sec">POSIÇÃO DO ESTADO EM CADA TEMA (DO MAIOR PARA O MENOR)</p>
      <table className="tabela">
        <thead><tr><th>Tema</th><th>{d.estado}</th><th>Brasil</th><th>Posição</th></tr></thead>
        <tbody>{destaques.map((t) => <tr key={t.id}><td>{t.titulo} <small>({t.principal!.rotulo})</small></td><td>{num(t.principal!.uf, t.principal!.rotulo)}</td><td>{num(t.principal!.brasil, t.principal!.rotulo)}</td><td>{t.principal!.posicao ? `${t.principal!.posicao}º de ${t.principal!.estados}` : '-'}</td></tr>)}</tbody>
      </table>
      {d.tabelas.map((t) => (
        <div key={t.id}>
          <p className="dp-sec">{t.titulo.toUpperCase()}</p>
          <table className="tabela">
            <thead><tr><th /><th>{d.estado}</th><th>Brasil</th></tr></thead>
            <tbody>{(t.colunas ?? []).map((c, i) => <tr key={i}><td>{c.rotulo}</td><td>{num(c.uf, c.rotulo)}</td><td>{num(c.brasil, c.rotulo)}</td></tr>)}</tbody>
          </table>
        </div>
      ))}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'FBSP'} · uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
