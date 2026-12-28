import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Áreas de risco (mapa da gestão, Defesa civil, 20/12): setores de risco alto e muito alto do Serviço Geológico do Brasil
 * (functions/risco-geologico.js). Prefeitura: setor por setor. Governo: as cidades do estado.
 * Lê instituicoes_extensoes/{inst}/indicadores/risco_geologico.
 */
type Setor = { id: string; local: string; tipos?: string[]; grau: string; peso: number; casas: number; moradias: number; pessoas: number; data: string | null }
type CidadeR = { nome: string; setores: number; muito_alto: number; pessoas: number; moradias: number }
export type RiscoDados = {
  setores: number; muito_alto: number; pessoas: number; moradias: number; por_tipo?: { tipo: string; setores: number }[]
  lista?: Setor[]; cidades?: CidadeR[]; cidades_com_risco?: number; mapeado_de?: string | null; mapeado_ate?: string | null
  local?: string; link?: string; aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const ano = (s?: string | null) => (s ? s.slice(0, 4) : '')
const doSgb = (u?: string) => !!u && /^https:\/\/geoportal\.sgb\.gov\.br\//.test(u)

export function statusRisco(d: RiscoDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.setores == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  if (!d.setores) return 'nenhum setor de risco mapeado'
  return `${n(d.setores)} setores · ${n(d.pessoas)} pessoas`
}

export function PainelRisco({ d }: { d: RiscoDados | null | undefined }) {
  const [tudo, setTudo] = useState(false)
  if (d === undefined) return null
  if (!d || d.setores == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Áreas de risco</b><small>Serviço Geológico do Brasil</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const estado = d.local === 'estado'
  const itens = estado ? d.cidades ?? [] : d.lista ?? []
  const vis = tudo ? itens : itens.slice(0, 10)
  const maior = Math.max(1, ...itens.map((x) => x.pessoas))
  const velho = d.mapeado_ate && Number(ano(d.mapeado_ate)) <= new Date().getFullYear() - 5
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>{estado ? 'Áreas de risco no estado' : 'Áreas de risco da cidade'}</b><small>deslizamento, inundação, enxurrada e erosão: risco alto e muito alto</small></div>
      <div className="dp-kpis">
        <div className={d.setores ? 'ruim' : undefined}><b>{n(d.setores)}</b><small>setores de risco{estado ? ` em ${n(d.cidades_com_risco)} cidades` : ''}</small></div>
        <div className={d.muito_alto ? 'ruim' : undefined}><b>{n(d.muito_alto)}</b><small>com risco muito alto</small></div>
        <div><b>{n(d.pessoas)}</b><small>pessoas morando nesses setores</small></div>
        <div><b>{n(d.moradias)}</b><small>moradias</small></div>
      </div>
      {velho && <p className="dp-aviso">O último mapeamento é de {ano(d.mapeado_ate)}. A situação no local pode ter mudado.</p>}
      {d.por_tipo?.length ? <p className="dica">{d.por_tipo.map((t) => `${t.tipo}: ${n(t.setores)}`).join(' · ')}</p> : null}
      {itens.length > 0 && <>
        <p className="dp-sec">{estado ? 'CIDADES (MAIS PESSOAS EM RISCO PRIMEIRO)' : 'SETOR POR SETOR (RISCO MUITO ALTO PRIMEIRO)'}</p>
        {estado ? (vis as CidadeR[]).map((c) => (
          <div key={c.nome} className={'dp-linha' + (c.muito_alto ? ' ruim' : '')}>
            <div className="dp-t"><span>{c.nome}</span><b>{n(c.pessoas)} pessoas</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, (c.pessoas / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{n(c.setores)} setores · {n(c.muito_alto)} de risco muito alto · {n(c.moradias)} moradias</small>
          </div>
        )) : (vis as Setor[]).map((s) => (
          <div key={s.id} className={'dp-linha' + (s.peso >= 2 ? ' ruim' : '')}>
            <div className="dp-t"><span>{s.local}</span><b>{s.grau}</b></div>
            <div className="dp-trilho"><i style={{ width: `${Math.max(2, (s.pessoas / maior) * 100)}%` }} /></div>
            <small className="dp-doenca-r">{(s.tipos ?? []).join(', ') || 'tipo não informado'} · {n(s.pessoas)} pessoas · {n(s.moradias)} moradias{s.data ? ` · mapeado em ${ano(s.data)}` : ''}</small>
          </div>
        ))}
        {itens.length > 10 && <button className="dp-mais" onClick={() => setTudo(!tudo)}>{tudo ? 'Mostrar menos' : `Ver todos (${n(itens.length)})`}</button>}
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      {doSgb(d.link) && <p className="dica"><a href={d.link} target="_blank" rel="noopener noreferrer">Abrir o mapa do Serviço Geológico</a></p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Serviço Geológico do Brasil'} · confere todo mês se saiu mapeamento novo</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
