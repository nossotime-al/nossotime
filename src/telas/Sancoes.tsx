import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Empresas punidas e impedidas de contratar (mapa da gestão, Contas e compras, 20/12): CEIS e CNEP da CGU
 * (functions/cgu-sancoes.js). Só contagens por quem pune; nenhum nome de quem foi punido.
 * Lê instituicoes_extensoes/{inst}/indicadores/sancoes_cgu.
 */
type Conta = { nome: string; n: number }
export type SancoesDados = {
  brasil?: { ativas: number; ceis: number; cnep: number }
  estado?: { ativas: number; ceis: number; cnep: number; empresas: number; por_esfera?: Conta[]; categorias?: Conta[]; executivo_estadual: number; prefeituras: number; cidades_que_registram: number; orgaos?: Conta[]; por_ano?: { ano: number; n: number }[]; local: number; posicao: number | null; estados: number; maior: { uf: string; n: number } | null } | null
  cidade?: { nome: string; prefeitura: number; orgaos_da_cidade: number; orgaos?: Conta[] } | null
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

function Tabela({ titulo, linhas }: { titulo: string; linhas: Conta[] }) {
  if (!linhas.length) return null
  return (
    <>
      <p className="dp-sec">{titulo}</p>
      <table className="tabela"><tbody>{linhas.map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{int(x.n)}</td></tr>)}</tbody></table>
    </>
  )
}

export function statusSancoes(d: SancoesDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.cidade ? `${int(d.cidade.prefeitura)} sanções registradas pela prefeitura, ${int(d.estado.ativas)} no estado` : `${int(d.estado.ativas)} sanções em vigor registradas no estado`
}

export function PainelSancoes({ d }: { d: SancoesDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Empresas punidas e impedidas</b><small>CGU</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Empresas punidas e impedidas de contratar</b><small>sanções em vigor no CEIS e no CNEP da CGU, contadas por quem puniu</small></div>
      <div className="dp-kpis">
        {c && <div><b>{int(c.prefeitura)}</b><small>sanções registradas pela própria prefeitura</small></div>}
        {c && <div><b>{int(c.orgaos_da_cidade)}</b><small>sanções registradas por órgãos da cidade (inclui Justiça)</small></div>}
        <div><b>{int(e.ativas)}</b><small>sanções em vigor registradas no estado ({int(e.empresas)} contra empresas)</small></div>
        <div><b>{int(e.executivo_estadual)}</b><small>registradas pelo Executivo estadual</small></div>
        <div><b>{int(e.prefeituras)}</b><small>registradas por prefeituras ({int(e.cidades_que_registram)} órgãos municipais)</small></div>
        <div><b>{e.posicao ? `${e.posicao}º` : '-'}</b><small>de {e.estados} estados em sanções registradas por órgãos estaduais e municipais ({int(e.local)})</small></div>
      </div>
      {c && <Tabela titulo="QUEM REGISTROU SANÇÕES NA CIDADE" linhas={c.orgaos ?? []} />}
      <Tabela titulo="QUEM REGISTROU NO ESTADO" linhas={e.por_esfera ?? []} />
      <Tabela titulo="TIPO DE SANÇÃO" linhas={e.categorias ?? []} />
      {(e.por_ano ?? []).length > 0 && <Tabela titulo="SANÇÕES NOVAS POR ANO NO ESTADO" linhas={(e.por_ano ?? []).map((x) => ({ nome: String(x.ano), n: x.n }))} />}
      <Tabela titulo="ÓRGÃOS QUE MAIS REGISTRAM NO ESTADO" linhas={e.orgaos ?? []} />
      {d.brasil && <p className="dica">No Brasil: {int(d.brasil.ativas)} sanções em vigor ({int(d.brasil.ceis)} no CEIS, {int(d.brasil.cnep)} no CNEP, da Lei Anticorrupção). {e.maior ? `${e.maior.uf} é o estado que mais registra (${int(e.maior.n)}).` : ''}</p>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'CGU'} · dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
