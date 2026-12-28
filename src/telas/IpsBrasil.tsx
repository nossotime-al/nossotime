import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * IPS Brasil (mapa da gestão, 20/12): relatório geral em PDF lido pelo robô (functions/ips-brasil.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/ips_brasil.
 */
type Capital = { posicao: number; nome: string; uf: string; ips: number; grupo: number }
type Estado = { posicao: number; nome: string; uf: string; ips: number }
export type IpsDados = {
  ano?: number; edicao?: string; escala?: string; brasil?: number | null
  cidade?: { nome: string; uf: string; ips: number; posicao_capitais: number; capitais: number; grupo: number; media_grupo: number | null } | null
  estado?: (Estado & { de: number }) | null
  capital_do_estado?: Capital | null; regiao?: string
  capitais_regiao?: Capital[]; estados_regiao?: Estado[]
  ficha_cidade?: string | null; aviso?: string | null; relatorio_url?: string
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n2 = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusIps(d: IpsDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.ano == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (d.cidade) return `nota ${n2(d.cidade.ips)}, ${d.cidade.posicao_capitais}ª de ${d.cidade.capitais} capitais`
  if (d.estado) return `nota ${n2(d.estado.ips)}, ${d.estado.posicao}º de ${d.estado.de} estados`
  return `IPS Brasil ${d.ano}`
}

function Barras({ itens, destaque }: { itens: { chave: string; nome: string; v: number }[]; destaque?: string }) {
  return <>
    {itens.map((x) => (
      <div key={x.chave} className="dp-linha">
        <div className="dp-t"><span>{x.chave === destaque ? <b>{x.nome}</b> : x.nome}</span><b>{n2(x.v)}</b></div>
        <div className="dp-trilho"><i style={{ width: `${Math.max(1, Math.min(100, x.v))}%` }} /></div>
      </div>
    ))}
  </>
}

export function PainelIps({ d }: { d: IpsDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.ano == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Índice de Progresso Social</b><small>IPS Brasil</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const c = d.cidade
  const e = d.estado
  const capReg = d.capitais_regiao ?? []
  const estReg = d.estados_regiao ?? []
  const acima = (v?: number | null) => (v != null && d.brasil != null ? (v >= d.brasil ? 'bom' : 'ruim') : '')
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Índice de Progresso Social {d.ano}</b><small>qualidade de vida medida só por resultados sociais e ambientais (saúde, água, moradia, segurança, educação, direitos), {d.escala ?? '0 a 100'}</small></div>
      <div className="dp-kpis">
        {c && <div><b className={`dp-var ${acima(c.ips)}`}>{n2(c.ips)}</b><small>{c.nome}: {c.posicao_capitais}ª de {c.capitais} capitais</small></div>}
        {e && <div><b className={`dp-var ${acima(e.ips)}`}>{n2(e.ips)}</b><small>{e.nome}: {e.posicao}º de {e.de} estados</small></div>}
        <div><b>{n2(d.brasil)}</b><small>média do Brasil</small></div>
        {c && <div><b>Grupo {c.grupo} de 9</b><small>média do grupo {n2(c.media_grupo)} (grupo 1 é o melhor)</small></div>}
      </div>
      {!c && d.capital_do_estado && <p className="dica">A capital, {d.capital_do_estado.nome}, tem nota {n2(d.capital_do_estado.ips)} e está em {d.capital_do_estado.posicao}º entre as capitais.</p>}
      {capReg.length > 0 && <>
        <p className="dp-sec">CAPITAIS DO {(d.regiao ?? '').toUpperCase()}</p>
        <Barras itens={capReg.map((x) => ({ chave: x.uf, nome: `${x.posicao}º ${x.nome} (${x.uf})`, v: x.ips }))} destaque={d.capital_do_estado?.uf} />
      </>}
      {estReg.length > 0 && <>
        <p className="dp-sec">ESTADOS DO {(d.regiao ?? '').toUpperCase()}</p>
        <Barras itens={estReg.map((x) => ({ chave: x.uf, nome: `${x.posicao}º ${x.nome}`, v: x.ips }))} destaque={e?.uf} />
      </>}
      {d.aviso && <p className="dica">{d.aviso}{d.ficha_cidade && !c ? <> <a href={d.ficha_cidade} target="_blank" rel="noreferrer">Abrir a ficha da cidade</a>.</> : null}</p>}
      {d.relatorio_url && <p className="dica"><a href={d.relatorio_url} target="_blank" rel="noreferrer">Abrir o relatório oficial (PDF)</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IPS Brasil'} · uma edição por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
