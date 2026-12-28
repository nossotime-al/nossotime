/*
 * Item 6 da varredura de dados públicos (dono aprovou em 16/12): contas de fim de mandato.
 *  - No alto, a pergunta do chefe: o caixa paga o que fica para o ano seguinte? (caixa líquido depois dos restos a pagar)
 *  - Nota CAPAG do Tesouro (A, B, C, D) com os 3 indicadores.
 *  - Dívida consolidada líquida sobre a receita, com o limite de alerta e o do Senado.
 *  - Fontes (dinheiro carimbado) que fecham o ano sem caixa.
 * Lê indicadores/contas_mandato. Só lê. Todos veem (é a conta do cliente inteiro).
 */
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Divida = { periodo_rotulo?: string; divida_consolidada?: number | null; divida_liquida?: number | null; divida_liquida_antes?: number | null; rcl?: number | null
  pct_dcl_rcl?: number | null; pct_dcl_rcl_antes?: number | null; limite_senado?: number | null; limite_alerta?: number | null; precatorios_vencidos?: number | null; erro?: string }
type Caixa = { periodo_rotulo?: string; caixa_bruto: number; obrigacoes: number; restos_processados: number; restos_nao_processados_anteriores: number; restos_nao_processados_ano: number
  caixa_liquido_antes: number; caixa_liquido_depois: number; fontes_sem_caixa?: { fonte: string; falta: number }[]; erro?: string }
type Capag = { nota: string; edicao?: string; ano_base?: number | null; indicadores?: { nome: string; valor: number | null; nota: string | null }[]; pode_garantia?: boolean; erro?: string }
export type ContasMandatoDados = { divida?: Divida; caixa?: Caixa; capag?: Capag; aviso?: string; coletado_em?: number; erro?: string; periodo_rotulo?: string }

/** Só este endereço oficial vira botão: a consulta pública do Relatório de Gestão Fiscal no Siconfi. */
export const LINK_CONTAS = 'https://siconfi.tesouro.gov.br/siconfi/pages/public/consulta_finbra_rgf/finbra_rgf_list.jsf'

const reais = (v?: number | null) => (v == null ? '—' : Math.abs(v) >= 1e6 ? `R$ ${numBR(v / 1e6, { maximumFractionDigits: 1 })} mi` : numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }))
const pc = (v?: number | null) => (v == null ? '—' : `${numBR(v, { maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const ok = <T extends { erro?: string }>(x?: T | null): x is T => !!x && !x.erro

export function statusContasMandato(d: ContasMandatoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || (!d.divida && !d.caixa && !d.capag)) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (ok(d.caixa) && d.caixa.caixa_liquido_depois < 0) return `faltam ${reais(-d.caixa.caixa_liquido_depois)} de caixa`
  if (ok(d.capag)) return `CAPAG ${d.capag.nota}`
  return ok(d.divida) ? `dívida ${pc(d.divida.pct_dcl_rcl)} da receita` : 'contas'
}

export function PainelContasMandato({ d }: { d: ContasMandatoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || (!d.divida && !d.caixa && !d.capag)) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Contas de fim de mandato</b><small>caixa, restos a pagar, dívida e CAPAG</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Tesouro não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'Os números aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const x = ok(d.caixa) ? d.caixa : null, c = ok(d.capag) ? d.capag : null, v = ok(d.divida) ? d.divida : null
  const falta = x ? x.caixa_liquido_depois < 0 : false
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Contas de fim de mandato</b><small>o caixa paga o que fica? dívida e nota do Tesouro</small></div>
      {x && <div className={'ca-heroi' + (falta ? ' ruim' : '')}>
        <small>Caixa e restos a pagar · {x.periodo_rotulo}</small>
        <span className="ca-heroi-l"><b>{falta ? `Faltam ${reais(-x.caixa_liquido_depois)}` : `Sobram ${reais(x.caixa_liquido_depois)}`}</b></span>
        <span>Caixa bruto {reais(x.caixa_bruto)} − obrigações {reais(x.obrigacoes)} − restos a pagar do ano {reais(x.restos_nao_processados_ano)}.</span>
        <span className="em-a-dois"><em><i className="ca-bola" />Restos processados {reais(x.restos_processados)}</em><em><i className="ca-bola atencao" />Não processados de anos anteriores {reais(x.restos_nao_processados_anteriores)}</em></span>
      </div>}
      {c && <>
        <p className="dp-sec">NOTA CAPAG DO TESOURO{c.ano_base ? ` · ANO-BASE ${c.ano_base}` : ''}</p>
        <div className="em-lista">
          <div className="em-linha ob-cid"><span><b>Capacidade de pagamento</b><small>{c.pode_garantia ? 'A ou B: pode pegar empréstimo com garantia da União' : 'C ou D: não pode pegar empréstimo com garantia da União'}{c.edicao ? ` · ${c.edicao}` : ''}</small></span><strong className={c.pode_garantia ? '' : 'urg'}>{c.nota}</strong></div>
          {(c.indicadores ?? []).map((i) => <div key={i.nome} className="em-linha ob-cid"><span><b>{i.nome}</b><small>{i.valor != null ? numBR(i.valor, { maximumFractionDigits: 4 }) : 'sem número na planilha'}</small></span><strong className={i.nota === 'C' || i.nota === 'D' ? 'urg' : ''}>{i.nota ?? '—'}</strong></div>)}
        </div>
      </>}
      {v && <>
        <p className="dp-sec">DÍVIDA · {v.periodo_rotulo?.toUpperCase()}</p>
        <div className="em-lista">
          <div className="em-linha ob-cid"><span><b>Dívida líquida sobre a receita corrente líquida</b><small>alerta {pc(v.limite_alerta)} · limite do Senado {pc(v.limite_senado)}{v.pct_dcl_rcl_antes != null ? ` · no fim do ano anterior ${pc(v.pct_dcl_rcl_antes)}` : ''}</small></span><strong className={v.pct_dcl_rcl != null && v.limite_alerta != null && v.pct_dcl_rcl >= v.limite_alerta ? 'urg' : ''}>{pc(v.pct_dcl_rcl)}</strong></div>
          <div className="em-linha ob-cid"><span><b>Dívida consolidada</b><small>líquida: {reais(v.divida_liquida)}</small></span><strong>{reais(v.divida_consolidada)}</strong></div>
          <div className="em-linha ob-cid"><span><b>Receita corrente líquida (12 meses)</b><small>base dos limites da lei</small></span><strong>{reais(v.rcl)}</strong></div>
          {v.precatorios_vencidos ? <div className="em-linha ob-cid"><span><b>Precatórios vencidos e não pagos</b><small>dívida de decisão judicial</small></span><strong className="urg">{reais(v.precatorios_vencidos)}</strong></div> : null}
        </div>
      </>}
      {x?.fontes_sem_caixa?.length ? <>
        <p className="dp-sec">DINHEIRO CARIMBADO QUE FECHOU SEM CAIXA</p>
        <div className="em-lista">{x.fontes_sem_caixa.map((f) => <div key={f.fonte} className="em-linha ob-cid"><span><b>{f.fonte}</b><small>restos a pagar maiores que o caixa desta fonte</small></span><strong className="urg">−{reais(f.falta)}</strong></div>)}</div>
      </> : null}
      {[d.divida, d.caixa, d.capag].filter((p) => p && p.erro).map((p, k) => <p key={k} className="dica">{p!.erro}</p>)}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <a className="primario cc-pncp" href={LINK_CONTAS} target="_blank" rel="noopener noreferrer"><span>Ver o Relatório de Gestão Fiscal no Siconfi</span><Icone n="seta" t={16} /></a>
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Tesouro Nacional (Siconfi e CAPAG) · dias úteis às 6h</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
