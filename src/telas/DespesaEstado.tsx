import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Gasto do Estado por secretaria (mapa da gestão, Contas, 20/12): consulta avançada do Portal da Transparência de
 * Alagoas (functions/despesa-estado.js). Lê instituicoes_extensoes/{inst}/indicadores/despesa_estado.
 * Na prefeitura a fonte volta { so_estado: true } e a tela manda para a página Contas (Siconfi).
 */
type Valores = { empenhado: number; liquidado: number; pago: number }
type Orgao = Valores & { nome: string; pessoal: Valores; pago_ano_anterior: number | null; variacao: number | null }
export type DespesaEstadoDados = {
  so_estado?: boolean; ano?: number; ate?: string; total?: Valores; pessoal?: Valores; pessoal_pct?: number | null
  total_ano_anterior?: Valores | null; variacao_pago?: number | null; so_pago?: boolean; comparacao_meses?: string | null; orgaos?: Orgao[]; funcoes?: (Valores & { nome: string })[]; link?: string
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusDespesaEstado(d: DespesaEstadoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (d && d.so_estado) return 'página do Governo do Estado'
  if (!d || !d.total) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total.pago)} pagos no ano`
}

export function PainelDespesaEstado({ d }: { d: DespesaEstadoDados | null | undefined }) {
  const [ver, setVer] = useState<'orgaos' | 'folha' | 'areas'>('orgaos')
  const [todos, setTodos] = useState(false)
  if (d === undefined) return null
  if (d && d.so_estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Gasto do Estado por secretaria</b><small>Portal da Transparência de Alagoas</small></div>
        <p className="dica">Esta página é do Governo do Estado. O gasto da prefeitura por área (saúde, educação e as outras) está na página Contas (Siconfi).</p>
      </section>
    )
  }
  if (!d || !d.total) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Gasto do Estado por secretaria</b><small>Portal da Transparência de Alagoas, dias úteis</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const orgaos = d.orgaos ?? []
  const folha = orgaos.filter((o) => o.pessoal && o.pessoal.pago > 0).sort((a, b) => b.pessoal.pago - a.pessoal.pago)
  const funcoes = d.funcoes ?? []
  const lista = ver === 'orgaos' ? orgaos : ver === 'folha' ? folha : funcoes
  const valorDe = (o: Valores & { pessoal?: Valores }) => (ver === 'folha' ? o.pessoal?.pago ?? 0 : o.pago)
  const maior = Math.max(1, ...lista.map(valorDe))
  const mostrar = todos ? lista : lista.slice(0, 15)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Gasto do Governo do Estado em {d.ano}</b><small>de 1º de janeiro a {d.ate}</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total.pago)}</b><small>{d.so_pago ? 'pagos no ano' : <>pagos ({reais(d.total.empenhado)} empenhados)</>}</small></div>
        {d.variacao_pago != null && <div><b>{um(d.variacao_pago)}</b><small>{d.comparacao_meses ? `de ${d.comparacao_meses}, contra os mesmos meses do ano anterior` : 'contra o mesmo período do ano anterior'} ({reais(d.total_ano_anterior?.pago)})</small></div>}
        {d.pessoal && <div><b>{reais(d.pessoal.pago)}</b><small>de folha (pessoal e encargos){d.pessoal_pct != null ? `, ${numBR(d.pessoal_pct, { maximumFractionDigits: 1 })}% do pago` : ''}</small></div>}
      </div>
      <div className="dp-chips">
        <button className={ver === 'orgaos' ? 'on' : ''} onClick={() => setVer('orgaos')}>Por secretaria</button>
        <button className={ver === 'folha' ? 'on' : ''} onClick={() => setVer('folha')}>Folha por órgão</button>
        {funcoes.length > 0 && <button className={ver === 'areas' ? 'on' : ''} onClick={() => setVer('areas')}>Por área</button>}
      </div>
      {mostrar.map((o) => {
        const v = valorDe(o as Valores & { pessoal?: Valores })
        const org = o as Orgao
        return (
          <div key={o.nome} className="dp-linha">
            <div className="dp-t">
              <span>{o.nome}</span>
              <b>{reais(v)}{ver === 'orgaos' && org.variacao != null ? <small className={`dp-var ${org.variacao < 0 ? 'ruim' : 'bom'}`}> {um(org.variacao)}</small> : null}{ver === 'folha' && org.pago ? <small> {numBR((v / org.pago) * 100, { maximumFractionDigits: 0 })}% do órgão</small> : null}</b>
            </div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (v / maior) * 100)}%` }} /></div>
          </div>
        )
      })}
      {lista.length > 15 && <button className="dp-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver todos (${lista.length})`}</button>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {d.link && <p className="dica"><a href={d.link} target="_blank" rel="noreferrer">Abrir no Portal da Transparência de Alagoas</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Portal da Transparência de Alagoas'} · dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
