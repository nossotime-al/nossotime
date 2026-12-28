import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Índice Firjan de Gestão Fiscal (mapa da gestão, Contas e controle, 20/12) (functions/ifgf.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/ifgf. Prefeitura: a cidade ano a ano; Governo: as cidades do estado.
 */
type Cidade = { nome: string; ifgf: number; nac: number | null; conceito: string }
export type IfgfDados = {
  ano: number; conceito: string | null; ifgf?: number; ifgf_ant?: number | null; ranking_estadual?: number | null; ranking_nacional?: number | null
  partes?: { parte: string; valor: number | null; conceito: string | null; ranking_nacional: number | null }[]; serie?: { ano: number; ifgf: number | null }[]
  media?: number; cidades?: number; faixas?: { conceito: string; n: number }[]; melhores?: Cidade[]; piores?: Cidade[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const NOME: Record<string, string> = { autonomia: 'Autonomia (receita local paga a estrutura)', pessoal: 'Gastos com pessoal', liquidez: 'Liquidez (caixa para as contas)', investimento: 'Investimento' }
const v4 = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 3, maximumFractionDigits: 3 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const ruim = (c?: string | null) => (c && /^[CD]/.test(c) ? 'ruim' : undefined)

export function statusIfgf(d: IfgfDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.conceito) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return d.ifgf != null ? `${v4(d.ifgf)} · ${d.conceito} (${d.ano})` : `média ${v4(d.media)} · ${d.conceito}`
}

function Barra({ nome, v, extra }: { nome: string; v: number | null | undefined; extra?: string }) {
  return (
    <div className="dp-linha">
      <div className="dp-t"><span>{nome}</span><b>{v4(v)}</b></div>
      <div className="dp-trilho"><i style={{ width: `${Math.max(1, (v ?? 0) * 100)}%` }} /></div>
      {extra && <small className="dp-doenca-r">{extra}</small>}
    </div>
  )
}

export function PainelIfgf({ d }: { d: IfgfDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.conceito) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Gestão fiscal (IFGF)</b><small>Firjan, uma vez por ano</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const estado = d.ifgf == null
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Gestão fiscal (IFGF, contas de {d.ano})</b><small>{estado ? 'nota das prefeituras do estado' : 'nota da prefeitura de 0 a 1'}</small></div>
      {estado ? <>
        <div className="dp-kpis">
          <div className={ruim(d.conceito)}><b>{v4(d.media)}</b><small>média das {d.cidades} cidades · {d.conceito}</small></div>
          {(d.faixas ?? []).map((f) => <div key={f.conceito} className={/[CD]/.test(f.conceito) ? 'ruim' : undefined}><b>{f.n}</b><small>cidades com conceito {f.conceito}</small></div>)}
        </div>
        <p className="dp-sec">MELHORES</p>
        {(d.melhores ?? []).map((c) => <Barra key={c.nome} nome={c.nome} v={c.ifgf} extra={`${c.conceito}${c.nac ? ` · ${c.nac}º no país` : ''}`} />)}
        <p className="dp-sec">PIORES</p>
        {(d.piores ?? []).map((c) => <Barra key={c.nome} nome={c.nome} v={c.ifgf} extra={`${c.conceito}${c.nac ? ` · ${c.nac}º no país` : ''}`} />)}
      </> : <>
        <div className="dp-kpis">
          <div className={ruim(d.conceito)}><b>{v4(d.ifgf)}</b><small>{d.conceito}{d.ifgf_ant != null ? ` · antes ${v4(d.ifgf_ant)}` : ''}</small></div>
          <div><b>{d.ranking_estadual ?? '-'}º</b><small>no estado</small></div>
          <div><b>{d.ranking_nacional ?? '-'}º</b><small>no país</small></div>
        </div>
        <p className="dp-sec">AS 4 PARTES DA NOTA</p>
        {(d.partes ?? []).map((p) => <Barra key={p.parte} nome={NOME[p.parte] ?? p.parte} v={p.valor} extra={p.conceito ?? undefined} />)}
        {(d.serie?.length ?? 0) > 1 && <>
          <p className="dp-sec">ANO A ANO</p>
          {[...d.serie!].reverse().map((s) => <Barra key={s.ano} nome={String(s.ano)} v={s.ifgf} />)}
        </>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Firjan'} · uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
