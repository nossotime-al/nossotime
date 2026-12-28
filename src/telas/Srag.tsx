import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Síndrome respiratória aguda grave (mapa da gestão, Saúde, 21/12): casos internados e mortes do SIVEP-Gripe
 * (functions/srag.js). Lê instituicoes_extensoes/{inst}/indicadores/srag.
 */
type Semana = { semana: number; casos: number; obitos: number }
type Resumo = { casos: number; obitos: number; letalidade: number | null; classes?: { classe: string; casos: number; obitos: number }[]; idades: { ate4: number; de5a59: number; mais60: number }; semanas?: Semana[] }
export type SragDados = {
  ano?: number; ultima_semana?: number; local?: Resumo; estado?: { casos: number; obitos: number } | null
  cidades_top?: { cod: string; nome: string; casos: number; obitos: number }[]; antes?: { ano: number; ate: number; casos: number; obitos: number } | null
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const int = (v: unknown) => (typeof v === 'number' ? numBR(v, { maximumFractionDigits: 0 }) : '-')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')

function Var({ agora, antes }: { agora: number; antes: number }) {
  if (!antes) return null
  const p = (100 * (agora - antes)) / antes
  return <span className={'dp-var ' + (p <= 0 ? 'bom' : 'ruim')}>{p >= 0 ? '+' : ''}{numBR(p, { maximumFractionDigits: 0 })}%</span>
}

export function statusSrag(d: SragDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.local) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${int(d.local.casos)} internações e ${int(d.local.obitos)} mortes por SRAG em ${d.ano}`
}

export function PainelSrag({ d }: { d: SragDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.local) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Síndrome respiratória grave (SRAG)</b><small>SIVEP-Gripe</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const l = d.local
  const ultimas = (l.semanas ?? []).slice(-12)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Síndrome respiratória aguda grave (SRAG)</b><small>pacientes internados e mortes, por onde a pessoa mora (SIVEP-Gripe)</small></div>
      <div className="dp-kpis">
        <div><b>{int(l.casos)}</b><small>internações por SRAG em {d.ano} (até a semana {d.ultima_semana}) {d.antes && <Var agora={l.casos} antes={d.antes.casos} />}</small></div>
        <div><b>{int(l.obitos)}</b><small>mortes {d.antes && <Var agora={l.obitos} antes={d.antes.obitos} />}</small></div>
        <div><b>{l.letalidade != null ? numBR(l.letalidade, { maximumFractionDigits: 1 }) + '%' : '-'}</b><small>dos internados morreram</small></div>
        {d.antes && <div><b>{int(d.antes.casos)}</b><small>internações em {d.antes.ano} até a mesma semana ({int(d.antes.obitos)} mortes)</small></div>}
        {d.estado && <div><b>{int(d.estado.casos)}</b><small>internações no estado ({int(d.estado.obitos)} mortes)</small></div>}
      </div>
      <p className="dp-sec">POR VÍRUS</p>
      <table className="tabela"><thead><tr><th>Causa</th><th>Internações</th><th>Mortes</th></tr></thead>
        <tbody>{(l.classes ?? []).map((c) => <tr key={c.classe}><td>{c.classe}</td><td>{int(c.casos)}</td><td>{int(c.obitos)}</td></tr>)}</tbody></table>
      <p className="dp-sec">POR IDADE</p>
      <table className="tabela"><tbody>
        <tr><td>Crianças até 4 anos</td><td>{int(l.idades.ate4)}</td></tr>
        <tr><td>5 a 59 anos</td><td>{int(l.idades.de5a59)}</td></tr>
        <tr><td>60 anos ou mais</td><td>{int(l.idades.mais60)}</td></tr>
      </tbody></table>
      <p className="dp-sec">ÚLTIMAS SEMANAS</p>
      <table className="tabela"><thead><tr><th>Semana</th><th>Internações</th><th>Mortes</th></tr></thead>
        <tbody>{ultimas.map((s) => <tr key={s.semana}><td>{s.semana}</td><td>{int(s.casos)}</td><td>{int(s.obitos)}</td></tr>)}</tbody></table>
      {d.cidades_top && d.cidades_top.length > 0 && <>
        <p className="dp-sec">CIDADES DO ESTADO COM MAIS INTERNAÇÕES</p>
        <table className="tabela"><tbody>{d.cidades_top.map((c) => <tr key={c.cod}><td>{c.nome}</td><td>{int(c.casos)}</td><td>{int(c.obitos)} mortes</td></tr>)}</tbody></table>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Ministério da Saúde, SIVEP-Gripe'} · dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
