import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * VAAR do Fundeb (mapa da gestão, Educação, 20/12): planilhas do FNDE (functions/vaar.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/vaar.
 */
type Condicao = { n: string; nome: string; ok: boolean }
type Cidade = { nome: string; codigo: string; beneficiario: boolean; valor: number; falhou?: string[]; sem_evolucao?: string[] }
export type VaarDados = {
  ano: number; rede: string; habilitado: boolean; beneficiario: boolean; condicoes?: Condicao[]
  evoluiu_atendimento: boolean; evoluiu_aprendizagem: boolean; indicador_atendimento: number | null; indicador_aprendizagem: number | null
  pendencia: string | null; valor_previsto: number; publicacao: string | null; ano_anterior: number | null; valor_anterior: number | null
  estado?: { uf: string; redes: number; beneficiarias: number; valor_total: number; falhas_por_condicao?: Record<string, number>; rede_estadual_recebe: boolean }
  brasil?: { redes: number; beneficiarias: number }
  cidades_que_recebem?: Cidade[]; cidades_que_nao_recebem?: Cidade[]
  aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const ind = (v: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 }))

export function statusVaar(d: VaarDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.ano == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.beneficiario ? `recebe ${reais(d.valor_previsto)} em ${d.ano}` : `fora do VAAR ${d.ano}`
}

export function PainelVaar({ d }: { d: VaarDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.ano == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>VAAR do Fundeb</b><small>FNDE</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const condicoes = d.condicoes ?? []
  const recebem = d.cidades_que_recebem ?? []
  const naoRecebem = d.cidades_que_nao_recebem ?? []
  const maior = Math.max(1, ...recebem.map((c) => c.valor))
  const e = d.estado
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>VAAR do Fundeb {d.ano}</b><small>{d.rede}: dinheiro extra da União para quem cumpre as condições e melhora os resultados</small></div>
      <div className="dp-kpis">
        <div><b className={`dp-var ${d.beneficiario ? 'bom' : 'ruim'}`}>{d.beneficiario ? 'Recebe' : 'Não recebe'}</b><small>{d.habilitado ? 'cumpre as 5 condições' : 'não cumpre todas as condições'}</small></div>
        <div><b>{reais(d.valor_previsto)}</b><small>previsto em {d.ano}</small></div>
        {d.ano_anterior != null && <div><b>{reais(d.valor_anterior)}</b><small>em {d.ano_anterior}</small></div>}
        {e && <div><b>{e.beneficiarias} de {e.redes}</b><small>redes de {e.uf} recebem ({reais(e.valor_total)})</small></div>}
      </div>
      {d.pendencia && <p className="dica">Motivo informado pelo FNDE: {d.pendencia}.</p>}
      <p className="dp-sec">AS 5 CONDIÇÕES DA LEI</p>
      <table className="tabela">
        <tbody>
          {condicoes.map((c) => (
            <tr key={c.n}><td>{c.n}</td><td>{c.nome}</td><td><b className={`dp-var ${c.ok ? 'bom' : 'ruim'}`}>{c.ok ? 'Cumpre' : 'Não cumpre'}</b></td></tr>
          ))}
        </tbody>
      </table>
      <p className="dp-sec">INDICADORES (PRECISA EVOLUIR NOS DOIS)</p>
      <table className="tabela">
        <tbody>
          <tr><td>Atendimento (crianças e jovens na escola)</td><td>{ind(d.indicador_atendimento)}</td><td><b className={`dp-var ${d.evoluiu_atendimento ? 'bom' : 'ruim'}`}>{d.evoluiu_atendimento ? 'Evoluiu' : 'Não evoluiu'}</b></td></tr>
          <tr><td>Aprendizagem com redução das desigualdades (SAEB)</td><td>{ind(d.indicador_aprendizagem)}</td><td><b className={`dp-var ${d.evoluiu_aprendizagem ? 'bom' : 'ruim'}`}>{d.evoluiu_aprendizagem ? 'Evoluiu' : 'Não evoluiu'}</b></td></tr>
        </tbody>
      </table>
      {recebem.length > 0 && <>
        <p className="dp-sec">CIDADES DE {e?.uf ?? 'ESTADO'} QUE MAIS RECEBEM</p>
        {recebem.map((c) => (
          <div key={c.codigo} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{reais(c.valor)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (c.valor / maior) * 100)}%` }} /></div>
          </div>
        ))}
      </>}
      {naoRecebem.length > 0 && <>
        <p className="dp-sec">CIDADES QUE FICARAM DE FORA ({naoRecebem.length})</p>
        <table className="tabela">
          <tbody>
            {naoRecebem.map((c) => (
              <tr key={c.codigo}><td>{c.nome}</td><td>{[(c.falhou ?? []).length ? `não cumpre a condição ${(c.falhou ?? []).join(', ')}` : '', (c.sem_evolucao ?? []).length ? `não evoluiu em ${(c.sem_evolucao ?? []).join(' e ')}` : ''].filter(Boolean).join('; ')}</td></tr>
            ))}
          </tbody>
        </table>
      </>}
      {d.brasil && <p className="dica">No Brasil, {numBR(d.brasil.beneficiarias)} das {numBR(d.brasil.redes)} redes recebem o VAAR em {d.ano}.{d.publicacao ? ` Valores da ${d.publicacao}.` : ''}</p>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'FNDE'} · a cada publicação do FNDE</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
