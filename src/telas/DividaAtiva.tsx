import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Dívida ativa (mapa da gestão, 20/12): estoque do que é devido ao governo e já foi inscrito para cobrança, pelo
 * balanço anual (DCA) do Siconfi (functions/divida-ativa.js). Lê instituicoes_extensoes/{inst}/indicadores/divida_ativa.
 */
type Ano = { ano: number; total: number; tributaria: number; nao_tributaria: number; impostos_ano: number | null }
export type DividaAtivaDados = {
  ano: number; total: number; tributaria: number; nao_tributaria: number; impostos_ano: number | null; anos_de_imposto: number | null
  variacao: number | null; ano_anterior: number | null; total_anterior: number | null; serie?: Ano[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const reais = (v?: number | null) => (v == null ? '-' : v >= 1e9 ? `R$ ${numBR(v / 1e9, { minimumFractionDigits: 1, maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${numBR(v / 1e6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} mi` : `R$ ${numBR(v, { maximumFractionDigits: 0 })}`)
const um = (v?: number | null) => (v == null ? '-' : `${v > 0 ? '+' : ''}${numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`)
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusDividaAtiva(d: DividaAtivaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${reais(d.total)} a receber`
}

export function PainelDividaAtiva({ d }: { d: DividaAtivaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Dívida ativa</b><small>Siconfi, balanço anual</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const serie = d.serie ?? []
  const maior = Math.max(1, ...serie.map((s) => s.total))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Dívida ativa em 31/12/{d.ano}</b><small>o que pessoas e empresas devem ao governo e já está em cobrança</small></div>
      <div className="dp-kpis">
        <div><b>{reais(d.total)}</b><small>a receber em dívida ativa</small></div>
        <div className={d.variacao != null && d.variacao > 0 ? 'ruim' : undefined}><b>{um(d.variacao)}</b><small>contra {d.ano_anterior ?? 'o ano anterior'} ({reais(d.total_anterior)})</small></div>
        {d.anos_de_imposto != null && <div><b>{numBR(d.anos_de_imposto, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} vez(es)</b><small>o que entrou de impostos e taxas no ano ({reais(d.impostos_ano)})</small></div>}
      </div>
      <p className="dp-sec">DE QUE É A DÍVIDA</p>
      <ul className="dica">
        <li>Impostos e taxas (tributária): {reais(d.tributaria)}</li>
        <li>Multas e outras (não tributária): {reais(d.nao_tributaria)}</li>
      </ul>
      {serie.length > 1 && (
        <>
          <p className="dp-sec">ANO A ANO</p>
          <div style={{ display: 'grid', gridTemplateColumns: `repeat(${serie.length}, 1fr)`, gap: 6, alignItems: 'end', height: 110 }}>
            {serie.map((s) => (
              <div key={s.ano} title={`${s.ano}: ${reais(s.total)}`} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%' }}>
                <small style={{ fontSize: 10 }}>{reais(s.total)}</small>
                <i style={{ display: 'block', width: '100%', height: `${Math.max(2, (s.total / maior) * 70)}px`, background: 'var(--acento, #2563eb)', borderRadius: 3 }} />
                <small style={{ fontSize: 10 }}>{s.ano}</small>
              </div>
            ))}
          </div>
        </>
      )}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Siconfi'} · sai uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
