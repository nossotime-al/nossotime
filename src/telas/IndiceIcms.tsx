import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Índice do ICMS dos municípios (mapa da gestão, Contas e compras, 21/12): parte de cada prefeitura no ICMS que o
 * Estado reparte, calculada pelos repasses (functions/coleta.js, indiceIcms). O índice oficial sai em portaria (PDF);
 * aqui é o índice efetivo, do dinheiro que de fato entrou. Lê instituicoes_extensoes/{inst}/indicadores/indice_icms.
 */
type Linha = { cod_ibge: string; municipio: string; icms: number; indice: number; posicao: number; indice_antes: number | null; posicao_antes: number | null }
export type IndiceIcmsDados = {
  valor?: number; ano?: number; ano_antes?: number | null; total_icms?: number; cidades?: number; de?: number
  lista?: Linha[]; cidade?: Linha; concentracao_top10?: number
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const pct = (v: unknown, c = 3) => (typeof v === 'number' ? numBR(v, { minimumFractionDigits: c, maximumFractionDigits: c }) + '%' : '-')
const reais = (v: unknown) => (typeof v === 'number' ? 'R$ ' + numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' mi' : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

function Variacao({ l }: { l: Linha }) {
  if (l.indice_antes == null) return <>-</>
  const d = l.indice - l.indice_antes
  return <span className={'dp-var ' + (d >= 0 ? 'bom' : 'ruim')}>{d >= 0 ? '+' : ''}{numBR(d, { minimumFractionDigits: 3, maximumFractionDigits: 3 })} p.p.</span>
}

export function statusIndiceIcms(d: IndiceIcmsDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.lista) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.cidade ? `${pct(d.cidade.indice)} do ICMS repartido, ${d.cidade.posicao}ª de ${d.cidades}` : `${reais(d.total_icms)} de ICMS repartido entre ${d.cidades} prefeituras`
}

export function PainelIndiceIcms({ d }: { d: IndiceIcmsDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.lista) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Índice do ICMS dos municípios</b><small>Transparência de Alagoas</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const c = d.cidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Índice do ICMS dos municípios</b><small>parte de cada prefeitura no ICMS que o Estado reparte (25% do imposto vai para as cidades)</small></div>
      <div className="dp-kpis">
        {c && <div><b>{pct(c.indice)}</b><small>parte da cidade no ICMS repartido em {d.ano}</small></div>}
        {c && <div><b>{c.posicao}ª</b><small>de {d.cidades} cidades do estado{c.posicao_antes ? ` (era ${c.posicao_antes}ª em ${d.ano_antes})` : ''}</small></div>}
        {c && <div><b>{reais(c.icms)}</b><small>de ICMS recebido em {d.ano}</small></div>}
        {c && c.indice_antes != null && <div><b><Variacao l={c} /></b><small>mudança na parte desde {d.ano_antes} ({pct(c.indice_antes)})</small></div>}
        {!c && <div><b>{reais(d.total_icms)}</b><small>de ICMS repartido entre as prefeituras em {d.ano}</small></div>}
        {!c && <div><b>{d.cidades}</b><small>prefeituras com repasse (de {d.de})</small></div>}
        {!c && d.concentracao_top10 != null && <div><b>{pct(d.concentracao_top10, 1)}</b><small>do ICMS vai para as 10 maiores cidades</small></div>}
      </div>
      <p className="dp-sec">{c ? 'AS MAIORES PARTES DO ESTADO' : 'PARTE DE CADA PREFEITURA'}</p>
      <table className="tabela">
        <thead><tr><th>#</th><th>Cidade</th><th>Índice</th><th>ICMS</th><th>Desde {d.ano_antes ?? '-'}</th></tr></thead>
        <tbody>{d.lista.map((l) => <tr key={l.cod_ibge}><td>{l.posicao}</td><td>{l.municipio}</td><td>{pct(l.indice)}</td><td>{reais(l.icms)}</td><td><Variacao l={l} /></td></tr>)}</tbody>
      </table>
      <p className="dica">O índice oficial de cada ano sai em portaria no Diário Oficial. Este é o índice de fato: o ICMS que cada prefeitura recebeu dividido pelo total repartido no período.</p>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Transparência de Alagoas'} · toda semana</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
