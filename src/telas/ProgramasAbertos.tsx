import { useState } from 'react'
import { numBR } from '../lib/numero'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'

/*
 * Programas federais abertos para proposta (mapa da gestão, 20/12): Transferegov, programas com prazo aberto hoje
 * para prefeituras (ou governo do estado) do estado (functions/programas-abertos.js).
 * Lê instituicoes_extensoes/{inst}/indicadores/programas_abertos.
 */
type Janela = { tipo: 'voluntaria' | 'emenda' | 'especifico'; nome: string; ate: string }
type Programa = { id: number; codigo: string; nome: string; orgao: string; executor?: string; modalidade?: string; descricao?: string; janelas?: Janela[] }
export type ProgramasAbertosDados = {
  total: number; voluntaria: number; emenda: number; especifico: number; por_orgao?: { orgao: string; n: number }[]; programas?: Programa[]
  aviso?: string; erro?: string; coletado_em?: number; fonte?: string; periodo_rotulo?: string
}
const n = (v?: number | null) => numBR(v ?? 0, undefined, '0')
const dia = (t?: number) => (t ? new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : '')
const data = (s: string) => `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)}`
const FILTROS: [string, string][] = [['todos', 'Todos'], ['voluntaria', 'Proposta voluntária'], ['emenda', 'Com emenda'], ['especifico', 'Proponente indicado']]

export function statusProgramasAbertos(d: ProgramasAbertosDados | null | undefined) {
  if (d === undefined) return 'carregando'
  if (!d || d.total == null) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  return `${n(d.total)} abertos, ${n(d.voluntaria)} para qualquer um`
}

export function PainelProgramasAbertos({ d }: { d: ProgramasAbertosDados | null | undefined }) {
  const [filtro, setFiltro] = useState('todos')
  const [todos, setTodos] = useState(false)
  if (d === undefined) return null
  if (!d || d.total == null) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Programas federais abertos</b><small>Transferegov, dias úteis</small></div>
        <p className="dica">{d && d.erro ? 'A busca não deu certo desta vez; ela tenta de novo na próxima coleta.' : 'Os números aparecem aqui depois da primeira coleta.'}</p>
      </section>
    )
  }
  const lista = (d.programas ?? []).filter((p) => filtro === 'todos' || (p.janelas ?? []).some((j) => j.tipo === filtro))
  const vis = todos ? lista : lista.slice(0, 15)
  return (
    <section className="bloco dp-card dp-pagina">
      <div className="dp-tit"><b>Programas federais com prazo aberto</b><small>para mandar proposta no Transferegov</small></div>
      <div className="dp-kpis">
        <div><b>{n(d.total)}</b><small>programas abertos agora</small></div>
        <div><b>{n(d.voluntaria)}</b><small>aceitam proposta voluntária (qualquer um pode mandar)</small></div>
        <div><b>{n(d.emenda)}</b><small>só com emenda parlamentar</small></div>
        <div><b>{n(d.especifico)}</b><small>só para quem o ministério indicou</small></div>
      </div>
      <div className="dp-chips">
        {FILTROS.map(([k, nome]) => <button key={k} className={filtro === k ? 'on' : undefined} onClick={() => setFiltro(k)}>{nome}</button>)}
      </div>
      {vis.map((p) => (
        <div key={p.id} className="dp-linha">
          <div className="dp-t"><span>{p.nome}</span><b>{p.janelas?.length ? `até ${data(p.janelas.map((j) => j.ate).sort()[0])}` : ''}</b></div>
          <small className="dp-doenca-r">{p.orgao}{p.modalidade ? ` · ${p.modalidade.toLowerCase()}` : ''} · {(p.janelas ?? []).map((j) => j.nome).join(', ')}</small>
        </div>
      ))}
      {lista.length > 15 && <button className="dp-mais" onClick={() => setTodos(!todos)}>{todos ? 'Mostrar menos' : `Ver os ${n(lista.length)} programas`}</button>}
      {(d.por_orgao ?? []).length > 0 && <>
        <p className="dp-sec">POR MINISTÉRIO</p>
        <ul className="dica">{(d.por_orgao ?? []).slice(0, 8).map((o) => <li key={o.orgao}>{o.orgao}: {n(o.n)}</li>)}</ul>
      </>}
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · {d.fonte ?? 'Transferegov'} · dias úteis</span></p>
      <Desatualizado d={d} />
    </section>
  )
}
