import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Falta de luz (mapa da gestão, 21/12): DEC e FEC da ANEEL (functions/aneel.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/energia_aneel.
 */
type Par = { dec: number; fec: number } | null
type Dist = { distribuidora: string; uf: string; dec: number; fec: number }
type Conj = { id: string; nome: string; dec: number; fec: number; consumidores: number }
export type EnergiaAneelDados = {
  distribuidora?: string; estado?: string; ultimo?: { ano: number; mes: number }; consumidores?: number | null
  doze_meses?: Par; doze_antes?: Par; ano?: number; no_ano?: Par; posicao?: number | null; de?: number
  melhor?: Dist | null; pior?: Dist | null; media_brasil?: Par; ranking?: Dist[]
  serie?: { ano: number; dec: number; fec: number }[]; conjuntos_total?: number; conjuntos?: Conj[]
  aviso?: string | null; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string; rotulo?: string
}
const um = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 1 }) : '-')
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const mesAno = (u?: { ano: number; mes: number }) => (u ? `${String(u.mes).padStart(2, '0')}/${u.ano}` : '')

export function statusEnergiaAneel(d: EnergiaAneelDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.doze_meses) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${um(d.doze_meses.dec)} horas sem luz em 12 meses; ${d.posicao}ª de ${d.de} distribuidoras`
}

export function PainelEnergiaAneel({ d }: { d: EnergiaAneelDados | null | undefined }) {
  const [todos, setTodos] = useState(false)
  if (d === undefined) return null
  if (!d || !d.doze_meses || !d.conjuntos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Falta de luz</b><small>ANEEL</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const a = d.doze_meses, b = d.doze_antes
  const varDec = b && b.dec ? (100 * (a.dec - b.dec)) / b.dec : null
  const conj = todos ? d.conjuntos : d.conjuntos.slice(0, 10)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Falta de luz ({d.distribuidora})</b><small>DEC = horas sem luz por consumidor; FEC = quantas vezes a luz caiu</small></div>
      <div className="dp-kpis">
        <div><b>{um(a.dec)} h</b><small>sem luz nos 12 meses até {mesAno(d.ultimo)}{varDec != null && <> <span className={'dp-var ' + (varDec <= 0 ? 'bom' : 'ruim')}>{varDec >= 0 ? '+' : ''}{numBR(varDec, { maximumFractionDigits: 1 })}%</span> sobre os 12 meses anteriores</>}</small></div>
        <div><b>{um(a.fec)}</b><small>vezes que a luz caiu, por consumidor</small></div>
        {d.no_ano && <div><b>{um(d.no_ano.dec)} h</b><small>em {d.ano}: {d.posicao}ª de {d.de} distribuidoras dos estados (1ª = menos falta de luz)</small></div>}
        {d.media_brasil && <div><b>{um(d.media_brasil.dec)} h</b><small>média das distribuidoras dos estados em {d.ano}</small></div>}
        <div><b>{int(d.consumidores)}</b><small>consumidores atendidos</small></div>
      </div>
      {d.melhor && d.pior && <p className="dica">Em {d.ano}, a melhor foi {d.melhor.distribuidora} ({d.melhor.uf}) com {um(d.melhor.dec)} h, e a pior {d.pior.distribuidora} ({d.pior.uf}) com {um(d.pior.dec)} h.</p>}
      <p className="dp-sec">AO LONGO DOS ANOS</p>
      <table className="tabela"><thead><tr><th>Ano</th><th>Horas sem luz</th><th>Vezes que caiu</th></tr></thead>
        <tbody>{(d.serie || []).map((p) => <tr key={p.ano}><td>{p.ano}</td><td>{um(p.dec)}</td><td>{um(p.fec)}</td></tr>)}</tbody></table>
      <p className="dp-sec">BAIRROS E REGIÕES COM MAIS FALTA DE LUZ (12 MESES)</p>
      <table className="tabela"><thead><tr><th>Conjunto</th><th>Horas</th><th>Vezes</th><th>Consumidores</th></tr></thead>
        <tbody>{conj.map((c) => <tr key={c.id}><td>{c.nome}</td><td>{um(c.dec)}</td><td>{um(c.fec)}</td><td>{int(c.consumidores)}</td></tr>)}</tbody></table>
      {d.conjuntos.length > 10 && <button className="btn" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar só os 10 piores' : `Ver os ${d.conjuntos.length} conjuntos`}</button>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'ANEEL'} · todo mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
