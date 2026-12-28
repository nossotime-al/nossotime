import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Pescadores registrados (mapa da gestão, Agricultura e pesca, 20/12): Boletim do Registro Geral da Pesca, Volume II
 * (functions/rgp.js). Lê instituicoes_extensoes/{inst}/indicadores/rgp_pesca.
 */
type Numeros = Record<string, number>
type Cidade = Numeros & { nome: string; posicao?: number; de?: number }
export type PescaDados = {
  ano?: number; brasil?: number
  estado?: (Numeros & { cidades: number; posicao: number; estados: number; maiores?: { nome: string; registros: number; mulheres: number; artesanal: number; bolsa_familia: number }[] }) | null
  cidade?: Cidade | null
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const pct = (a?: number, b?: number) => (a != null && b ? `${numBR((a / b) * 100, { maximumFractionDigits: 0 })}%` : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

const LINHAS: [string, string][] = [
  ['mulheres', 'Mulheres'], ['alfabetizados', 'Alfabetizados'], ['capacitacao', 'Com curso de capacitação'], ['artesanal', 'Pesca artesanal'], ['embarcado', 'Pescam embarcados'],
  ['agua_doce', 'Água doce'], ['agua_salgada', 'Água salgada'], ['peixes', 'Peixes'], ['crustaceos', 'Crustáceos'], ['moluscos', 'Moluscos'], ['mariscos', 'Mariscos'],
  ['renda_ate_1045', 'Renda até R$ 1.045'], ['renda_1045_2000', 'Renda de R$ 1.045 a R$ 2.000'], ['renda_2000_3000', 'Renda de R$ 2.000 a R$ 3.000'], ['renda_acima_3000', 'Renda acima de R$ 3.000'],
  ['outras_fontes', 'Têm outra fonte de renda'], ['bolsa_familia', 'Recebem Bolsa Família'], ['celular', 'Têm celular'], ['acesso_internet', 'Têm acesso à internet'],
]

export function statusPesca(d: PescaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.cidade ? `${int(d.cidade.registros)} pescadores registrados na cidade, ${int(d.estado.registros)} no estado` : `${int(d.estado.registros)} pescadores registrados no estado`
}

export function PainelPesca({ d }: { d: PescaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Pescadores registrados</b><small>Registro Geral da Pesca</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidade
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Pescadores e pescadoras registrados</b><small>Registro Geral da Pesca, boletim de {d.ano}</small></div>
      <div className="dp-kpis">
        {c && <div><b>{int(c.registros)}</b><small>na cidade{c.posicao ? `, ${c.posicao}ª de ${c.de} cidades do estado` : ''}</small></div>}
        {c && c.idade != null && <div><b>{int(c.idade)} anos</b><small>idade média na cidade</small></div>}
        <div><b>{int(e.registros)}</b><small>no estado, {e.posicao}º de {e.estados} estados ({int(e.cidades)} cidades)</small></div>
        <div><b>{int(d.brasil)}</b><small>no Brasil</small></div>
      </div>
      <p className="dp-sec">QUEM SÃO E O QUE PESCAM</p>
      <table className="tabela">
        <thead><tr><th /> {c && <th>Cidade</th>}<th>Estado</th></tr></thead>
        <tbody>
          {LINHAS.map(([k, nome]) => <tr key={k}><td>{nome}</td>{c && <td>{int(c[k])} ({pct(c[k], c.registros)})</td>}<td>{int(e[k])} ({pct(e[k], e.registros)})</td></tr>)}
        </tbody>
      </table>
      {(e.maiores ?? []).length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS PESCADORES</p>
        <table className="tabela">
          <thead><tr><th>Cidade</th><th>Registros</th><th>Mulheres</th><th>Bolsa Família</th></tr></thead>
          <tbody>{(e.maiores ?? []).map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{int(x.registros)}</td><td>{int(x.mulheres)}</td><td>{int(x.bolsa_familia)}</td></tr>)}</tbody>
        </table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Pesca'} · quando sai o boletim novo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
