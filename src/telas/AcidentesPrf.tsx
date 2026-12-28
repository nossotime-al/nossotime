import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Acidentes nas rodovias federais (mapa da gestão, Mobilidade, 20/12): PRF, dados abertos (functions/acidentes-prf.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/acidentes_prf.
 */
type Soma = { acidentes: number; mortos: number; graves: number; feridos: number; com_morte: number }
type Grupo = { nome: string; acidentes: number; mortos: number; graves: number }
type Lugar = Soma & {
  ano: number; ate: string; mesmo_periodo_antes: Soma | null; serie?: (Soma & { ano: number; completo: boolean })[]
  meses?: { mes: string; acidentes: number; mortos: number }[]; rodovias?: Grupo[]; trechos?: Grupo[]; causas?: Grupo[]; tipos?: Grupo[]; posicao_mortos?: number | null
}
export type AcidentesPrfDados = {
  uf?: string; estado?: Lugar | null; cidade?: Lugar | null; cidades?: Grupo[]; aviso?: string
  erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const data = (s?: string) => (s ? s.split('-').reverse().join('/') : '')
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const titulo = (s: string) => s.toLowerCase().replace(/(^|\s)\S/g, (x) => x.toUpperCase())

/** Comparação com o mesmo período do ano anterior; aqui subir é ruim. */
function Var({ agora, antes }: { agora: number; antes?: number | null }) {
  if (antes == null) return null
  if (!antes) return agora ? <small className="dp-var ruim"> (eram 0)</small> : null
  const p = Math.round(((agora - antes) / antes) * 1000) / 10
  if (p === 0) return <small className="dp-var"> igual</small>
  return <small className={`dp-var ${p > 0 ? 'ruim' : 'bom'}`}> {p > 0 ? '+' : ''}{numBR(p, { maximumFractionDigits: 1 })}%</small>
}

function Kpis({ l, onde }: { l: Lugar; onde: string }) {
  const a = l.mesmo_periodo_antes
  return (
    <div className="dp-kpis">
      <div><b>{int(l.acidentes)}</b><small>acidentes {onde} em {l.ano} até {data(l.ate)}<Var agora={l.acidentes} antes={a?.acidentes} /></small></div>
      <div><b>{int(l.mortos)}</b><small>mortos<Var agora={l.mortos} antes={a?.mortos} /></small></div>
      <div><b>{int(l.graves)}</b><small>feridos graves<Var agora={l.graves} antes={a?.graves} /></small></div>
      <div><b>{int(l.feridos)}</b><small>feridos no total</small></div>
    </div>
  )
}

function Tabela({ titulo: t, lista }: { titulo: string; lista: Grupo[] }) {
  if (!lista.length) return null
  return (
    <>
      <p className="dp-sec">{t}</p>
      <table className="tabela">
        <tbody>
          {lista.map((x) => <tr key={x.nome}><td>{x.nome}</td><td>{int(x.acidentes)} acidentes</td><td>{int(x.mortos)} mortos</td><td>{int(x.graves)} feridos graves</td></tr>)}
        </tbody>
      </table>
    </>
  )
}

export function statusAcidentesPrf(d: AcidentesPrfDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.estado) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const l = d.cidade ?? d.estado
  return `${int(l.acidentes)} acidentes e ${int(l.mortos)} mortos nas BRs em ${l.ano}`
}

export function PainelAcidentesPrf({ d }: { d: AcidentesPrfDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.estado) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Acidentes nas rodovias federais</b><small>PRF</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const e = d.estado, c = d.cidade
  const maxSerie = Math.max(...(e.serie ?? []).map((s) => s.mortos), 1)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Acidentes nas rodovias federais</b><small>atendidos pela PRF nas BRs · comparado com o mesmo período do ano anterior</small></div>
      {c && <>
        <p className="dp-sec">NA CIDADE</p>
        <Kpis l={c} onde="nas BRs da cidade" />
        {(c.rodovias ?? []).length > 0 && <p className="dica">Rodovias na cidade: {(c.rodovias ?? []).map((r) => `${r.nome} (${r.acidentes} acidentes, ${r.mortos} mortos)`).join(', ')}.</p>}
      </>}
      <p className="dp-sec">NO ESTADO</p>
      <Kpis l={e} onde="nas BRs do estado" />
      <p className="dp-sec">ANO A ANO NO ESTADO (MORTOS)</p>
      {(e.serie ?? []).map((s) => (
        <div key={s.ano} className="dp-linha">
          <div className="dp-t"><span>{s.ano}{s.completo ? '' : ` (até ${data(e.ate)})`}</span><b>{int(s.mortos)} mortos · {int(s.acidentes)} acidentes · {int(s.graves)} feridos graves</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, (s.mortos * 100) / maxSerie)}%` }} /></div>
        </div>
      ))}
      <Tabela titulo="RODOVIAS COM MAIS MORTES" lista={e.rodovias ?? []} />
      <Tabela titulo="TRECHOS MAIS PERIGOSOS (A CADA 10 KM)" lista={e.trechos ?? []} />
      <Tabela titulo="CIDADES COM MAIS MORTES NAS BRS" lista={(d.cidades ?? []).map((x) => ({ ...x, nome: titulo(x.nome) }))} />
      <Tabela titulo="CAUSAS" lista={e.causas ?? []} />
      <Tabela titulo="TIPOS DE ACIDENTE" lista={e.tipos ?? []} />
      {(e.meses ?? []).length > 0 && <>
        <p className="dp-sec">MÊS A MÊS EM {e.ano}</p>
        <table className="tabela">
          <tbody>
            {(e.meses ?? []).map((m) => <tr key={m.mes}><td>{MESES[Number(m.mes.slice(5)) - 1]}</td><td>{int(m.acidentes)} acidentes</td><td>{int(m.mortos)} mortos</td></tr>)}
          </tbody>
        </table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'PRF'} · mensal</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
