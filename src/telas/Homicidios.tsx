import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Homicídios: série longa e taxa por 100 mil (mapa da gestão, Segurança, 20/12). Critério do Atlas da Violência:
 * agressão (X85 a Y09) e intervenção legal (Y35 e Y36), pela residência. SIM no TABNET e população do IBGE
 * (functions/homicidios.js). Lê instituicoes_extensoes/{inst}/indicadores/homicidios.
 */
type Ano = { ano: number; total: number; mulheres: number; homens: number; populacao: number | null; taxa: number | null }
type Parte = { nome: string; n: number; pct: number | null }
type Ref = { ano: number; total: number; taxa: number | null }
export type HomicidiosDados = {
  ano: number; total: number; taxa: number | null; mulheres: number
  ano_anterior?: Ref | null; dez_anos?: Ref | null; pico?: Ref; serie?: Ano[]
  idades?: Parte[]; cores?: Parte[]; vitimas?: Parte[]; jovens_15_29?: number; pct_jovens?: number | null
  criterio?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const variacao = (a?: number | null, b?: number | null) => (a != null && b ? Math.round(((a - b) / b) * 1000) / 10 : null)

/* 20/12: a mesma tela mostra as mortes no trânsito (functions/homicidios.js coletarTransito); muda só o texto. */
const TXT = {
  homicidios: { tit: 'Homicídios', vazio: 'Homicídios: série longa e taxa', coisa: 'homicídios', mulheres: 'mulheres mortas por agressão' },
  transito: { tit: 'Mortes no trânsito', vazio: 'Mortes no trânsito', coisa: 'mortes no trânsito', mulheres: 'mulheres mortas no trânsito' },
}
export function statusHomicidios(d: HomicidiosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${um(d.taxa)} por 100 mil em ${d.ano}`
}

export function PainelHomicidios({ d, estado, tipo = 'homicidios' }: { d: HomicidiosDados | null | undefined; estado?: boolean; tipo?: keyof typeof TXT }) {
  const t = TXT[tipo]
  const [tudo, setTudo] = useState(false)
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>{t.vazio}</b><small>SIM (Ministério da Saúde) e IBGE</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const serie = d.serie ?? []
  const vis = tudo ? serie : serie.slice(-12)
  const maior = Math.max(1, ...serie.map((s) => s.taxa ?? 0))
  const vAnt = variacao(d.taxa, d.ano_anterior?.taxa)
  const v10 = variacao(d.taxa, d.dez_anos?.taxa)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>{t.tit} {estado ? 'no estado' : 'na cidade'}</b><small>por ano, pela cidade onde a pessoa morava</small></div>
      <div className="dp-kpis">
        <div className="ruim"><b>{um(d.taxa)}</b><small>{t.coisa} por 100 mil habitantes em {d.ano}</small></div>
        <div><b>{n(d.total)}</b><small>{t.coisa} em {d.ano}{vAnt != null ? ` (${vAnt > 0 ? '+' : ''}${um(vAnt)}% na taxa contra ${d.ano_anterior?.ano})` : ''}</small></div>
        <div><b>{n(d.mulheres)}</b><small>{t.mulheres} em {d.ano}</small></div>
        {d.dez_anos && <div className={v10 != null && v10 > 0 ? 'ruim' : undefined}><b>{v10 == null ? '-' : `${v10 > 0 ? '+' : ''}${um(v10)}%`}</b><small>na taxa em 10 anos (era {um(d.dez_anos.taxa)} em {d.dez_anos.ano})</small></div>}
      </div>
      {d.pico && <p className="dica">Pior ano da série: {d.pico.ano}, com {n(d.pico.total)} {t.coisa} ({um(d.pico.taxa)} por 100 mil).</p>}
      {vis.length > 0 && <>
        <p className="dp-sec">TAXA POR 100 MIL, ANO A ANO</p>
        {[...vis].reverse().map((s) => (
          <div key={s.ano} className="dp-linha">
            <div className="dp-t"><span>{s.ano}</span><b>{um(s.taxa)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, ((s.taxa ?? 0) / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(s.total)} {t.coisa} · {n(s.mulheres)} mulheres · população {n(s.populacao)}</small>
          </div>
        ))}
        {serie.length > 12 && <button className="dp-mais" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar só os últimos 12 anos' : `Ver a série toda (desde ${serie[0].ano})`}</button>}
      </>}
      {d.vitimas?.length ? <>
        <p className="dp-sec">QUEM MORREU EM {d.ano}, PELO TIPO DE VÍTIMA</p>
        {d.vitimas.map((v) => (
          <div key={'v' + v.nome} className="dp-linha">
            <div className="dp-t"><span>{v.nome}</span><b>{um(v.pct)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, v.pct ?? 0)}%` }} /></div>
          </div>
        ))}
      </> : null}
      {(d.idades?.length || d.cores?.length) ? <>
        <p className="dp-sec">QUEM MORREU EM {d.ano}</p>
        {d.pct_jovens != null && <p className="dica">{um(d.pct_jovens)}% eram jovens de 15 a 29 anos ({n(d.jovens_15_29)}).</p>}
        {(d.cores ?? []).map((c) => (
          <div key={'c' + c.nome} className="dp-linha">
            <div className="dp-t"><span>{c.nome}</span><b>{um(c.pct)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, c.pct ?? 0)}%` }} /></div>
          </div>
        ))}
      </> : null}
      {d.criterio && <p className="dica">{d.criterio}</p>}
      {d.aviso && <p className="dp-aviso">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'DATASUS e IBGE'} · confere toda semana se saiu ano novo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
