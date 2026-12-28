import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Lixo e limpeza urbana (mapa da gestão, Saneamento, 20/12): indicadores do SINISA resíduos sólidos
 * (functions/sinisa-residuos.js). Lê instituicoes_extensoes/{inst}/indicadores/sinisa_residuos.
 */
type Ind = { id: string; nome: string; unidade: string }
export type LixoDados = {
  ano: number; local?: string; respondeu?: boolean; indicadores?: Ind[]; coleta_total?: number | null; coleta_seletiva?: number | null; destino_inadequado?: number | null
  reciclado?: number | null; responderam?: number; cidades_total?: number; nao_responderam?: string[]
  cidades_destino_inadequado?: { codigo: string; nome: string; destino_inadequado: number }[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string; [k: string]: unknown
}
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const val = (v: unknown, un: string) => {
  if (typeof v !== 'number') return '-'
  if (un === '%') return `${numBR(v, { maximumFractionDigits: 1 })}%`
  if (un.startsWith('R$')) return `R$ ${numBR(v, { maximumFractionDigits: 0 })} ${un.slice(3)}`
  return `${numBR(v, { maximumFractionDigits: 2 })} ${un}`
}

export function statusLixo(d: LixoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.coleta_total === undefined) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (d.respondeu === false) return 'a prefeitura não respondeu ao SINISA'
  return `coleta em ${val(d.coleta_total, '%')} da população`
}

export function PainelLixo({ d }: { d: LixoDados | null | undefined }) {
  if (d === undefined) return null
  if (!d || d.coleta_total === undefined) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Lixo e limpeza urbana</b><small>SINISA, uma vez por ano</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const estado = d.local === 'estado'
  const inds = d.indicadores ?? []
  const ruins = d.cidades_destino_inadequado ?? []
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Lixo e limpeza urbana em {d.ano}</b><small>{estado ? `média das ${d.responderam ?? 0} cidades que responderam, pela população` : 'o que a prefeitura informou ao Ministério das Cidades'}</small></div>
      {d.respondeu === false && <p className="dica">A prefeitura não respondeu ao SINISA deste ano.</p>}
      <div className="dp-kpis">
        <div><b>{val(d.coleta_total, '%')}</b><small>da população com coleta de lixo</small></div>
        <div><b>{val(d.coleta_seletiva, '%')}</b><small>com coleta seletiva</small></div>
        <div className={(d.destino_inadequado ?? 0) > 0 ? 'ruim' : undefined}><b>{val(d.destino_inadequado, '%')}</b><small>do lixo vai para lixão ou aterro controlado</small></div>
        <div><b>{val(d.reciclado, '%')}</b><small>do lixo é reciclado ou compostado</small></div>
      </div>
      <p className="dp-sec">TODOS OS INDICADORES</p>
      <ul className="dica">{inds.map((i) => <li key={i.id}>{i.nome}: <b>{val(d[i.id], i.unidade)}</b></li>)}</ul>
      {estado && <>
        <p className="dp-sec">CIDADES COM LIXO EM DESTINO INADEQUADO</p>
        {ruins.length ? <ul className="dica">{ruins.map((c) => <li key={c.codigo}>{c.nome}: {val(c.destino_inadequado, '%')}</li>)}</ul> : <p className="dica">Nenhuma das cidades que responderam informou lixão ou aterro controlado.</p>}
        {(d.nao_responderam ?? []).length > 0 && <p className="dica">Não responderam ao SINISA ({d.nao_responderam!.length}): {d.nao_responderam!.join(', ')}.</p>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'SINISA'} · sai uma vez por ano</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
