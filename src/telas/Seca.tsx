import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Seca do mês (mapa da gestão, Defesa civil e Agricultura, 20/12): Monitor de Secas da ANA (functions/seca-monitor.js).
 * Mede por estado; a Prefeitura vê o resultado do seu estado. Lê instituicoes_extensoes/{inst}/indicadores/seca_monitor.
 */
type Pct = { S0: number; S1: number; S2: number; S3: number; S4: number }
export type SecaDados = {
  mes: string; atual: { pct: Pct; so: Pct; sem_seca: number; pior: string | null }; pior_nome: string; estadual?: boolean
  ano_passado?: { mes: string; pct: Pct } | null; serie?: ({ ano: number; mes: number } & Pct)[]; resumo_regiao?: string | null
  link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const um = (v?: number | null) => (v == null ? '-' : numBR(v, { minimumFractionDigits: 0, maximumFractionDigits: 1 }))
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const FAIXAS: [keyof Pct, string][] = [['S0', 'Seca fraca ou pior'], ['S1', 'Seca moderada ou pior'], ['S2', 'Seca grave ou pior'], ['S3', 'Seca extrema ou pior'], ['S4', 'Seca excepcional']]
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const daAna = (u?: string) => !!u && /^https:\/\/monitordesecas\.ana\.gov\.br\//.test(u)

export function statusSeca(d: SecaDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || !d.atual) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${d.pior_nome} · ${d.mes}`
}

export function PainelSeca({ d }: { d: SecaDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || !d.atual) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Seca do mês</b><small>Monitor de Secas (ANA)</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const p = d.atual.pct
  const serie = d.serie ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Seca do mês: {d.mes}</b><small>{d.estadual ? 'o Monitor de Secas mede o estado inteiro (não separa por cidade)' : 'quanto do estado está em cada grau de seca'}</small></div>
      <div className="dp-kpis">
        <div className={d.atual.pior && d.atual.pior >= 'S2' ? 'ruim' : undefined}><b>{d.pior_nome}</b><small>pior grau no estado</small></div>
        <div className={p.S1 >= 50 ? 'ruim' : undefined}><b>{um(p.S1)}%</b><small>do estado com seca moderada ou pior</small></div>
        <div className={p.S2 > 0 ? 'ruim' : undefined}><b>{um(p.S2)}%</b><small>com seca grave ou pior</small></div>
        {d.ano_passado && <div><b>{um(d.ano_passado.pct.S1)}%</b><small>com seca moderada ou pior em {d.ano_passado.mes}</small></div>}
      </div>
      <p className="dp-sec">GRAU DE SECA (PARTE DO ESTADO)</p>
      {FAIXAS.map(([k, nome]) => (
        <div key={k} className={'dp-linha' + (k >= 'S2' && p[k] > 0 ? ' ruim' : '')}>
          <div className="dp-t"><span>{nome}</span><b>{um(p[k])}%</b></div>
          <div className="dp-trilho"><i style={{ width: `${Math.max(1, p[k])}%` }} /></div>
        </div>
      ))}
      {serie.length > 1 && <>
        <p className="dp-sec">SECA MODERADA OU PIOR, MÊS A MÊS</p>
        {[...serie].reverse().slice(0, 12).map((s) => (
          <div key={`${s.ano}-${s.mes}`} className="dp-linha">
            <div className="dp-t"><span>{MES[s.mes - 1]}/{s.ano}</span><b>{um(s.S1)}%</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(1, s.S1)}%` }} /></div>
          </div>
        ))}
      </>}
      {d.resumo_regiao && <p className="dica">{d.resumo_regiao}</p>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {daAna(d.link) && <p className="dica"><a href={d.link} target="_blank" rel="noopener noreferrer">Abrir o mapa do Monitor de Secas</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'ANA · Monitor de Secas'} · sai um mapa por mês</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
