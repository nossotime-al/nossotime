import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Servidores por vínculo (mapa da gestão, Pessoas, 20/12): IBGE MUNIC (Prefeitura) e ESTADIC (Governo)
 * (functions/servidores.js). Lê instituicoes_extensoes/{inst}/indicadores/servidores_vinculo.
 */
type Vinculo = { id: string; nome: string; n: number | null; pct: number | null }
export type ServidoresDados = {
  total: number; indireta: number | null; edicao: number; vinculos?: Vinculo[]; pct_sem_concurso: number | null
  serie?: { ano: number; total: number; estatutarios?: number; comissionados?: number; sem_vinculo?: number }[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

export function statusServidores(d: ServidoresDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.total)} servidores (${d.edicao})`
}

export function PainelServidores({ d }: { d: ServidoresDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Servidores por vínculo</b><small>IBGE, pesquisa anual</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const serie = d.serie ?? []
  const maior = Math.max(1, ...serie.map((s) => s.total))
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Servidores por vínculo ({d.edicao})</b><small>administração direta, informada pelo próprio governo ao IBGE</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.total)}</b><small>pessoas na administração direta</small></div>
        <div className={(d.pct_sem_concurso ?? 0) > 20 ? 'ruim' : undefined}><b>{um(d.pct_sem_concurso)}%</b><small>sem concurso (só comissionados e sem vínculo permanente)</small></div>
        {d.indireta != null && <div><b>{n(d.indireta)}</b><small>na administração indireta (autarquias, fundações, empresas)</small></div>}
      </div>
      <p className="dp-sec">POR VÍNCULO</p>
      {(d.vinculos ?? []).map((v) => (
        <div key={v.id} className="dp-linha">
          <div className="dp-t"><span>{v.nome}</span><b>{n(v.n)} ({um(v.pct)}%)</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, v.pct ?? 0)}%` }} /></div>
        </div>
      ))}
      {serie.length > 1 && <>
        <p className="dp-sec">EVOLUÇÃO DO QUADRO</p>
        {[...serie].reverse().map((s) => (
          <div key={s.ano} className="dp-linha">
            <div className="dp-t"><span>{s.ano}</span><b>{n(s.total)}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.total / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(s.estatutarios)} estatutários · {n(s.comissionados)} só comissionados · {n(s.sem_vinculo)} sem vínculo permanente</small>
          </div>
        ))}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'IBGE'} · o IBGE pergunta todo ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
