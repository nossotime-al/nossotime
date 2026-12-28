import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Praias próprias e impróprias para banho (mapa da gestão, Saneamento, 20/12): relatório semanal REAB do IMA-AL
 * (functions/balneabilidade.js). Lê instituicoes_extensoes/{inst}/indicadores/balneabilidade.
 */
type Ponto = { ponto: string; regiao: string; local: string; chuva: boolean; propria: boolean; semanas_impropria: number }
type Conta = { pontos: number; improprios: number }
export type PraiasDados = {
  numero?: string | null; coleta?: string | null; data?: string | null
  cidade?: Conta | null; estado?: Conta; regioes?: (Conta & { nome: string })[]; pontos?: Ponto[]
  serie?: (Conta & { data: string | null; numero: string | null })[]; so_maceio?: boolean
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const dataBR = (s?: string | null) => (s ? s.split('-').reverse().join('/') : '-')

export function statusPraias(d: PraiasDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const a = d.cidade || d.estado
  return `${a.improprios} de ${a.pontos} pontos impróprios para banho (coleta de ${d.coleta ?? dataBR(d.data)})`
}

export function PainelPraias({ d }: { d: PraiasDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Praias próprias para banho</b><small>IMA-AL</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const c = d.cidade, e = d.estado
  const improprios = (d.pontos || []).filter((p) => !p.propria)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Praias próprias e impróprias para banho</b><small>relatório semanal do IMA-AL, coleta de {d.coleta ?? dataBR(d.data)}</small></div>
      <div className="dp-kpis">
        {c && <div><b>{c.improprios} de {c.pontos}</b><small>pontos impróprios nas praias de Maceió</small></div>}
        <div><b>{e.improprios} de {e.pontos}</b><small>pontos impróprios no litoral de Alagoas</small></div>
        {(d.regioes || []).filter((r) => !c || r.nome !== 'Maceió').map((r) => <div key={r.nome}><b>{r.improprios} de {r.pontos}</b><small>{r.nome}</small></div>)}
      </div>
      {d.so_maceio && <p className="dica">Só Maceió tem praias separadas no relatório; aqui aparece o litoral do estado.</p>}
      {improprios.length > 0 && <>
        <p className="dp-sec">PONTOS IMPRÓPRIOS PARA BANHO</p>
        <table className="tabela">
          <thead><tr><th>Ponto</th><th>Local</th><th>Há quantas semanas</th></tr></thead>
          <tbody>{improprios.map((p) => <tr key={p.ponto}><td>{p.ponto}</td><td>{p.local}{c ? '' : ` (${p.regiao})`}</td><td>{p.semanas_impropria >= (d.serie || []).length ? `${p.semanas_impropria} ou mais` : p.semanas_impropria}</td></tr>)}</tbody>
        </table>
      </>}
      {(d.serie || []).length > 1 && <>
        <p className="dp-sec">ÚLTIMAS SEMANAS</p>
        <table className="tabela">
          <thead><tr><th>Coleta</th><th>Impróprios</th><th>Pontos</th></tr></thead>
          <tbody>{(d.serie || []).map((s, i) => <tr key={`${s.numero}-${i}`}><td>{dataBR(s.data)} (REAB {s.numero})</td><td>{s.improprios}</td><td>{s.pontos}</td></tr>)}</tbody>
        </table>
      </>}
      <p className="dp-sec">TODOS OS PONTOS</p>
      <table className="tabela">
        <tbody>{(d.pontos || []).map((p) => <tr key={p.ponto}><td>{p.ponto}</td><td>{p.local}</td><td><span className={`dp-var ${p.propria ? 'bom' : 'ruim'}`}>{p.propria ? 'Própria' : 'Imprópria'}</span></td></tr>)}</tbody>
      </table>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IMA-AL'} · toda semana</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
