import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Lei Rouanet (mapa da gestão, Cultura e esporte, 20/12): projetos na API aberta do SALIC (functions/rouanet.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/rouanet.
 */
type Ano = { ano: number; projetos: number; aprovado: number; captado: number }
type Projeto = { pronac: string; nome: string; cidade: string; ano: number | null; aprovado: number; captado: number; situacao: string }
export type RouanetDados = {
  projetos: number; ano: number; projetos_ano: number; aprovado_ano: number; captado_ano: number
  projetos_ano_anterior: number; aprovado_ano_anterior: number; captado_ano_anterior: number
  serie?: Ano[]; situacoes?: { nome: string; total: number }[]; segmentos?: { nome: string; total: number }[]; maiores?: Projeto[]
  cidades?: { nome: string; projetos: number; aprovado: number }[]; posicao_no_estado: number | null; cidades_no_estado: number
  aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusRouanet(d: RouanetDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.projetos == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${d.projetos_ano} projetos em ${d.ano}${d.projetos_ano_anterior != null ? ` (${d.projetos_ano_anterior} em ${d.ano - 1})` : ''}`
}

export function PainelRouanet({ d }: { d: RouanetDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.projetos == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Lei Rouanet</b><small>SALIC, Ministério da Cultura</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const serie = d.serie ?? []
  const maiorAno = Math.max(1, ...serie.map((s) => s.aprovado))
  const cidades = d.cidades ?? []
  const maiorCid = Math.max(1, ...cidades.map((c) => c.projetos))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Lei Rouanet: projetos culturais</b><small>aprovados para captar patrocínio com incentivo fiscal</small></div>
      <div className="dp-kpis">
        <div><b>{d.projetos_ano}</b><small>projetos de {d.ano} ({d.projetos_ano_anterior} em {d.ano - 1})</small></div>
        <div><b>{reais(d.aprovado_ano)}</b><small>aprovados para captar em {d.ano}</small></div>
        <div><b>{reais(d.captado_ano_anterior)}</b><small>já captados pelos projetos de {d.ano - 1}</small></div>
        {d.posicao_no_estado != null && <div><b>{d.posicao_no_estado}º</b><small>de {d.cidades_no_estado} cidades do estado com projetos</small></div>}
      </div>
      {serie.length > 1 && <>
        <p className="dp-sec">ANO A ANO (VALOR APROVADO E CAPTADO)</p>
        {serie.map((s) => (
          <div key={s.ano} className="dp-linha">
            <div className="dp-t"><span>{s.ano}: {s.projetos} projetos, {reais(s.captado)} captados</span><b>{reais(s.aprovado)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.aprovado / maiorAno) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {(d.maiores ?? []).length > 0 && <>
        <p className="dp-sec">MAIORES PROJETOS RECENTES</p>
        <table className="tabela">
          <tbody>
            {(d.maiores ?? []).map((p) => (
              <tr key={p.pronac}><td>{p.nome}<br /><small>{p.cidade} · {p.ano} · {p.situacao}</small></td><td>{reais(p.aprovado)}</td><td>{reais(p.captado)} captado</td></tr>
            ))}
          </tbody>
        </table>
      </>}
      {(d.segmentos ?? []).length > 0 && <>
        <p className="dp-sec">SEGMENTOS (ÚLTIMOS 2 ANOS)</p>
        <ul className="dica">{(d.segmentos ?? []).map((s) => <li key={s.nome}>{s.nome}: <b>{s.total}</b></li>)}</ul>
      </>}
      {(d.situacoes ?? []).length > 0 && <>
        <p className="dp-sec">SITUAÇÃO (ÚLTIMOS 2 ANOS)</p>
        <ul className="dica">{(d.situacoes ?? []).map((s) => <li key={s.nome}>{s.nome}: <b>{s.total}</b></li>)}</ul>
      </>}
      {cidades.length > 1 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS PROJETOS</p>
        <VerTodos lista={cidades} primeiros={10} nome="cidades" art="a">{(vis) => vis.map((c) => (
          <div key={c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome} ({reais(c.aprovado)})</span><b>{c.projetos}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.projetos / maiorCid) * 100)}%` }} /></div>
          </div>
        ))}</VerTodos>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'SALIC'} · toda semana</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
