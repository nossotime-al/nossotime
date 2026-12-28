import type { ReactNode } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * IDSC-BR (mapa da gestão, 20/12): base da edição lida da página oficial (functions/idsc.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/idsc.
 */
type Cid = { codigo: string; nome: string; uf: string; idsc: number; posicao: number; nivel: string | null; posicao_uf?: number }
type Ods = { n: number; nome: string; nota?: number | null; nivel?: string | null; anterior?: number | null; edicao_anterior?: number | null; media?: number | null }
type Ind = { ods: number; nome: string; valor: number; unidade: string; ano: number | null; meta?: number | null }
export type IdscDados = {
  edicao?: number; escala?: string; link?: string
  cidade?: (Cid & { de: number; posicao_uf: number; cidades_uf: number; posicao_capitais: number | null; capitais: number; sem_dado: number
    ods?: Ods[]; contagem: Record<string, number>; grandes_desafios?: Ind[]; metas_atingidas?: Ind[]; historico?: { edicao: number; idsc: number; posicao: number }[] }) | null
  estado?: { uf: string; cidades: number; media: number; media_brasil: number; posicao_uf: number; ufs: number; niveis: Record<string, number>
    melhores?: Cid[]; piores?: Cid[]; capital: Cid | null; ods?: Ods[]; ods_mais_fracos?: Ods[] } | null
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n2 = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const valor = (v: number) => numBR(v, { maximumFractionDigits: Math.abs(v) >= 100 ? 0 : 1 })
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const NIVEIS = ['Muito alto', 'Alto', 'Médio', 'Baixo', 'Muito baixo']

export function statusIdsc(d: IdscDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.edicao == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (d.cidade) return `nota ${n2(d.cidade.idsc)} (${(d.cidade.nivel ?? '').toLowerCase()}), ${numBR(d.cidade.posicao)}ª de ${numBR(d.cidade.de)}`
  if (d.estado) return `média ${n2(d.estado.media)}, ${d.estado.posicao_uf}º de ${d.estado.ufs} estados`
  return `IDSC-BR ${d.edicao}`
}

function Barra({ nome, v, extra }: { nome: string; v?: number | null; extra?: ReactNode }) {
  return (
    <div className="dp-linha">
      <div className="dp-t"><span>{nome}</span><b>{n2(v)}{extra}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(1, Math.min(100, v ?? 0))}%` }} /></div>
    </div>
  )
}

function Variacao({ agora, antes }: { agora?: number | null; antes?: number | null }) {
  if (agora == null || antes == null || antes === 0) return null
  const pct = ((agora - antes) / Math.abs(antes)) * 100
  // critério do próprio IDSC: acima de 5% melhorou, abaixo de -5% piorou, no meio ficou estável
  if (Math.abs(pct) <= 5) return <small> · estável</small>
  return <small className={`dp-var ${pct > 0 ? 'bom' : 'ruim'}`}> · {pct > 0 ? '+' : ''}{numBR(pct, { maximumFractionDigits: 0 })}%</small>
}

export function PainelIdsc({ d }: { d: IdscDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.edicao == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Desenvolvimento sustentável das cidades</b><small>IDSC-BR</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const c = d.cidade
  const e = d.estado
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Desenvolvimento sustentável (IDSC-BR {d.edicao})</b><small>o quanto a cidade está perto das metas dos 17 Objetivos de Desenvolvimento Sustentável da ONU, {d.escala ?? '0 a 100'}</small></div>
      {c && <>
        <div className="dp-kpis">
          <div><b className={`dp-var ${c.idsc >= 50 ? 'bom' : 'ruim'}`}>{n2(c.idsc)}</b><small>nível {(c.nivel ?? '-').toLowerCase()}</small></div>
          <div><b>{numBR(c.posicao)}ª</b><small>de {numBR(c.de)} cidades do Brasil</small></div>
          <div><b>{c.posicao_uf}ª</b><small>de {c.cidades_uf} cidades de {c.uf}</small></div>
          {c.posicao_capitais != null && <div><b>{c.posicao_capitais}ª</b><small>de {c.capitais} capitais</small></div>}
        </div>
        <p className="dp-sec">INDICADORES ({(c.contagem.g ?? 0) + (c.contagem.y ?? 0) + (c.contagem.o ?? 0) + (c.contagem.r ?? 0)} COM DADO)</p>
        <table className="tabela">
          <tbody>
            <tr><td>Meta atingida</td><td><b className="dp-var bom">{c.contagem.g ?? 0}</b></td></tr>
            <tr><td>Desafios</td><td>{c.contagem.y ?? 0}</td></tr>
            <tr><td>Desafios significativos</td><td>{c.contagem.o ?? 0}</td></tr>
            <tr><td>Grandes desafios</td><td><b className="dp-var ruim">{c.contagem.r ?? 0}</b></td></tr>
          </tbody>
        </table>
        <p className="dp-sec">NOTA DE CADA OBJETIVO (ODS){(c.ods ?? [])[0]?.edicao_anterior ? `, COMPARADA COM ${(c.ods ?? [])[0].edicao_anterior}` : ''}</p>
        {(c.ods ?? []).map((o) => <Barra key={o.n} nome={`${o.n}. ${o.nome}`} v={o.nota} extra={<Variacao agora={o.nota} antes={o.anterior} />} />)}
        {(c.grandes_desafios ?? []).length > 0 && <>
          <p className="dp-sec">GRANDES DESAFIOS ({(c.grandes_desafios ?? []).length})</p>
          <table className="tabela">
            <tbody>
              {(c.grandes_desafios ?? []).map((x, k) => (
                <tr key={k}><td>ODS {x.ods}</td><td>{x.nome}</td><td><b className="dp-var ruim">{valor(x.valor)}{x.unidade === '%' ? '%' : ''}</b></td><td>{x.meta != null ? `meta ${valor(x.meta)}` : ''}{x.ano ? ` · ${x.ano}` : ''}</td></tr>
              ))}
            </tbody>
          </table>
        </>}
        {(c.historico ?? []).length > 1 && <>
          <p className="dp-sec">EDIÇÕES</p>
          <table className="tabela">
            <tbody>
              {(c.historico ?? []).map((h) => <tr key={h.edicao}><td>{h.edicao}</td><td>{n2(h.idsc)}</td><td>{numBR(h.posicao)}ª no Brasil</td></tr>)}
            </tbody>
          </table>
        </>}
        {c.sem_dado > 0 && <p className="dica">{c.sem_dado} indicador(es) sem dado para esta cidade.</p>}
      </>}
      {e && <>
        <div className="dp-kpis">
          <div><b className={`dp-var ${e.media >= e.media_brasil ? 'bom' : 'ruim'}`}>{n2(e.media)}</b><small>média das {e.cidades} cidades de {e.uf}</small></div>
          <div><b>{e.posicao_uf}º</b><small>de {e.ufs} estados (média das cidades)</small></div>
          <div><b>{n2(e.media_brasil)}</b><small>média das cidades do Brasil</small></div>
          {e.capital && <div><b>{n2(e.capital.idsc)}</b><small>{e.capital.nome}, {e.capital.posicao_uf}ª do estado</small></div>}
        </div>
        <p className="dp-sec">CIDADES POR NÍVEL</p>
        <table className="tabela">
          <tbody>
            {NIVEIS.filter((n) => e.niveis[n]).map((n) => <tr key={n}><td>{n}</td><td>{e.niveis[n]}</td></tr>)}
          </tbody>
        </table>
        <p className="dp-sec">MELHORES CIDADES</p>
        {(e.melhores ?? []).map((x) => <Barra key={x.codigo} nome={`${x.nome} (${numBR(x.posicao)}ª no Brasil)`} v={x.idsc} />)}
        <p className="dp-sec">PIORES CIDADES</p>
        {(e.piores ?? []).map((x) => <Barra key={x.codigo} nome={`${x.nome} (${numBR(x.posicao)}ª no Brasil)`} v={x.idsc} />)}
        <p className="dp-sec">OBJETIVOS MAIS FRACOS NO ESTADO</p>
        {(e.ods_mais_fracos ?? []).map((o) => <Barra key={o.n} nome={`${o.n}. ${o.nome}`} v={o.media} />)}
      </>}
      {d.link && <p className="dica"><a href={d.link} target="_blank" rel="noreferrer">Abrir o painel oficial do IDSC-BR</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IDSC-BR'} · uma edição por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
