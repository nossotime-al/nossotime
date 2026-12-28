import { VerTodos } from '../lib/verTodos'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Disque 100 (mapa da gestão, Assistência social, 20/12): denúncias de violação de direitos humanos, dados abertos do
 * Ministério dos Direitos Humanos (functions/disque100.js). Lê instituicoes_extensoes/{inst}/indicadores/disque100.
 */
type Item = { nome: string; total: number }
export type Disque100Dados = {
  ano: number | null; ate_mes: number | null; denuncias_ano: number; denuncias_mesmo_periodo_anterior: number | null; variacao: number | null
  meses?: { mes: string; denuncias: number }[]; grupos?: Item[]; tipos?: Item[]; cenarios?: Item[]; relacoes?: Item[]; generos?: Item[]
  cidades?: { nome: string; denuncias: number }[]; posicao_no_estado: number | null; publicacoes?: string[]
  aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v?: number | null) => (v == null ? '-' : numBR(v, { maximumFractionDigits: 0 }))
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const MES = ['', 'jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const rotMes = (m: string) => `${MES[Number(m.slice(4))]}/${m.slice(2, 4)}`
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusDisque100(d: Disque100Dados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.ano == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${int(d.denuncias_ano)} denúncias em ${d.ano}`
}

function Barras({ titulo, l, nome = 'linhas' }: { titulo: string; l?: Item[]; nome?: string }) {
  const x = l ?? []
  if (!x.length) return null
  const maior = Math.max(1, ...x.map((i) => i.total))
  return <>
    <p className="dp-sec">{titulo}</p>
    <VerTodos lista={x} primeiros={12} nome={nome} art="a">{(vis) => vis.map((i) => (
      <div key={i.nome} className="dp-linha">
        <div className="dp-t"><span>{i.nome}</span><b>{int(i.total)}</b></div>
        <div className="dp-trilho"><i style={{ width: `${Math.max(1, (i.total / maior) * 100)}%` }} /></div>
      </div>
    ))}</VerTodos>
  </>
}

export function PainelDisque100({ d }: { d: Disque100Dados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.ano == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Disque 100: denúncias de violação de direitos</b><small>Ministério dos Direitos Humanos</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta (os arquivos do ministério são grandes; a primeira leitura demora).'}</p>
      </section>
    )
  }
  const meses = d.meses ?? []
  const cidades = (d.cidades ?? []).map((c) => ({ nome: c.nome, total: c.denuncias }))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Disque 100: denúncias de violação de direitos</b><small>{d.periodo_rotulo}</small></div>
      <div className="dp-kpis">
        <div><b>{int(d.denuncias_ano)}</b><small>denúncias em {d.ano} (até {MES[d.ate_mes ?? 0]})</small></div>
        {d.variacao != null && <div><b className={`dp-var ${d.variacao > 0 ? 'ruim' : 'bom'}`}>{um(d.variacao)}</b><small>contra o mesmo período de {d.ano - 1} ({int(d.denuncias_mesmo_periodo_anterior)})</small></div>}
        {(d.grupos ?? [])[0] && <div><b>{int((d.grupos ?? [])[0].total)}</b><small>{(d.grupos ?? [])[0].nome.toLowerCase()}</small></div>}
        {d.posicao_no_estado != null && <div><b>{d.posicao_no_estado}º</b><small>no estado em número de denúncias</small></div>}
      </div>
      {meses.length > 1 && <Barras titulo="MÊS A MÊS" l={meses.map((m) => ({ nome: rotMes(m.mes), total: m.denuncias }))} />}
      <Barras titulo="QUEM SOFREU A VIOLAÇÃO (GRUPO)" l={d.grupos} />
      <Barras titulo="TIPO DE VIOLAÇÃO (UMA DENÚNCIA PODE TER VÁRIAS)" l={d.tipos} />
      <Barras titulo="ONDE ACONTECEU" l={d.cenarios} />
      <Barras titulo="QUEM É O SUSPEITO PARA A VÍTIMA" l={d.relacoes} />
      {cidades.length > 1 && <Barras titulo="CIDADES DO ESTADO COM MAIS DENÚNCIAS (PERÍODO LIDO)" l={cidades} nome="cidades" />}
      <p className="dica">Contagem de denúncias feitas ao Disque 100, pelo lugar onde a violação aconteceu. Não mostra dado de nenhuma vítima. Denúncia é relato: nem toda vira caso confirmado.{(d.publicacoes ?? []).length ? ` Arquivos lidos: ${(d.publicacoes ?? []).join(', ')}.` : ''}</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Disque 100'} · a cada publicação do ministério</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
