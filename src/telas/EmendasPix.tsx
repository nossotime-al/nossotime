/*
 * Item 3 da varredura de dados públicos (dono aprovou em 16/12): emendas PIX (transferências especiais) do Transferegov.
 *  - No alto, quantas emendas estão com o relatório de gestão atrasado (prestação de contas) e o dinheiro delas.
 *  - Filtros: atrasadas, vencem logo, impedidas, em dia, todas; por área para quem vê tudo; por ano.
 *  - Cada emenda mostra o parlamentar, o objeto, o valor e quanto já foi executado; ao tocar, abre a folha com o plano de
 *    ação, quem executa, as metas, o último relatório e o botão da consulta oficial do Transferegov.
 * Secretário vê só as da área dele. Governo do Estado: também as cidades que mais receberam. Só lê o banco.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

type Executor = { nome: string; objeto?: string; valor: number; executado: number; relatorio?: string | null; situacao_relatorio?: string | null; metas?: { nome: string; quantidade?: number | null; unidade?: string | null }[] }
export type PlanoPix = {
  id: string; plano?: string; emenda?: string; ano?: number | null; parlamentar: string; situacao_plano?: string; objeto: string; area: string
  valor: number; custeio?: number; investimento?: number; executado: number; pct_executado?: number | null; relatorios?: number; ultimo_relatorio?: string | null
  prestacao: 'atrasado' | 'vence_logo' | 'impedido' | 'em_dia'; prazo_relatorio?: string | null; dias_prazo?: number; impedimento?: string; executores?: Executor[]
}
export type EmendasPixDados = {
  total?: { quantos: number; valor: number; executado: number; atrasados: number; vence_logo: number; impedidos: number; sem_relatorio: number; por_area?: Record<string, { nome: string; quantos: number; valor: number; atrasados: number }> }
  planos?: PlanoPix[]; cortados?: number; beneficiario?: string; cidades?: { nome: string; quantos: number; valor: number }[]; parcial?: boolean
  aviso?: string; coletado_em?: number; erro?: string; periodo_rotulo?: string
}

/** Só este endereço oficial vira botão: a consulta pública de planos de ação do Transferegov. */
export const LINK_PIX = 'https://especiais.transferegov.sistema.gov.br/transferencia-especial/plano-acao/consulta'

const NOME_AREA: Record<string, string> = { saude: 'Saúde', educacao: 'Educação', 'assistencia-social': 'Assistência Social', saneamento: 'Saneamento', 'desporto-e-lazer': 'Esporte e Lazer',
  cultura: 'Cultura e Turismo', agricultura: 'Agricultura', habitacao: 'Habitação', transporte: 'Transporte e mobilidade', urbanismo: 'Infraestrutura e Urbanismo', 'seguranca-publica': 'Segurança Pública', outros: 'Outras áreas' }
const SIT: Record<PlanoPix['prestacao'], string> = { atrasado: 'Relatório atrasado', vence_logo: 'Relatório vence logo', impedido: 'Impedida', em_dia: 'Em dia' }
const FILTROS = [
  { id: 'atrasado', nome: 'Relatório atrasado' }, { id: 'vence_logo', nome: 'Vence logo' }, { id: 'impedido', nome: 'Impedidas' }, { id: 'em_dia', nome: 'Em dia' }, { id: 'todas', nome: 'Todas' },
] as const
type FiltroId = (typeof FILTROS)[number]['id']

const reais = (v: number) => (v >= 1e6 ? `R$ ${numBR(v / 1e6, { maximumFractionDigits: 1 })} mi` : numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }))
const cheio = (v: number) => numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const br = (iso?: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const tom = (p: PlanoPix) => (p.prestacao === 'atrasado' || p.prestacao === 'impedido' ? 'ruim' : p.prestacao === 'vence_logo' ? 'atencao' : 'bom')

export function statusEmendasPix(d: EmendasPixDados | null | undefined, area: string | null) {
  if (d === undefined) return 'carregando'
  if (!d || !d.planos) return d && d.erro ? 'a busca falhou; tenta de novo às 6h' : 'aguardando coleta'
  const l = area ? d.planos.filter((p) => p.area === area) : d.planos
  const a = l.filter((p) => p.prestacao === 'atrasado').length
  return a ? `${a} sem relatório de gestão` : `${l.length} ${l.length === 1 ? 'emenda PIX' : 'emendas PIX'}`
}

function Linha({ p, abrir }: { p: PlanoPix; abrir: (p: PlanoPix) => void }) {
  const pct = p.pct_executado
  return (
    <button type="button" className={'ob-linha ' + tom(p)} onClick={() => abrir(p)} aria-label={`Emenda de ${p.parlamentar}, ${p.ano ?? ''}: ${SIT[p.prestacao]}, ${cheio(p.valor)}`}>
      <span className="ob-l-topo"><span className="ob-sit">{SIT[p.prestacao]}</span><small>{NOME_AREA[p.area] ?? p.area}{p.ano ? ` · ${p.ano}` : ''} · {p.parlamentar}</small></span>
      <b>{p.objeto}</b>
      <span className="ob-l-pe">
        {pct != null ? <span className="ob-trilho" aria-hidden="true"><i style={{ width: `${Math.max(2, pct)}%` }} /></span> : <span className="ob-sem">executado não informado</span>}
        {pct != null && <em>{Math.round(pct)}%</em>}
        <strong>{reais(p.valor)}</strong>
        <Icone n="seta" t={14} />
      </span>
    </button>
  )
}

/** Folha da emenda aberta; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ p, quem, fechar }: { p: PlanoPix; quem: string; fechar: () => void }) {
  const caixa = useRef<HTMLDivElement>(null)
  const fecharRef = useRef(fechar)
  fecharRef.current = fechar
  useEffect(() => {
    const antes = document.activeElement as HTMLElement | null
    caixa.current?.focus()
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') fecharRef.current() }
    addEventListener('keydown', k)
    return () => { removeEventListener('keydown', k); antes?.focus?.() }
  }, [])
  const linhas: [string, string][] = ([
    ['De onde veio', `Emenda PIX ${p.emenda ?? ''} de ${p.parlamentar}${p.ano ? ` (${p.ano})` : ''}`], ['Quem recebeu', quem],
    ['O que é o valor', `${cheio(p.valor)} do plano de ação (custeio ${cheio(p.custeio ?? 0)}, investimento ${cheio(p.investimento ?? 0)})`],
    ['Executado (informado)', `${cheio(p.executado)}${p.pct_executado != null ? ` · ${Math.round(p.pct_executado)}%` : ''}`],
    ['Último relatório de gestão', p.ultimo_relatorio ? br(p.ultimo_relatorio) : 'nenhum no Transferegov'], ['Prazo do relatório', br(p.prazo_relatorio)],
    ['Plano de ação', `${p.plano ?? ''}${p.situacao_plano ? ` · ${p.situacao_plano}` : ''}`],
  ] as [string, string][]).filter(([, v]) => v && v.trim())
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha ca-folha" role="dialog" aria-modal="true" aria-labelledby="px-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">Emenda PIX</span><small>Transferegov · {NOME_AREA[p.area] ?? p.area}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="px-folha-t">{p.objeto}</h2>
        <p className={'ca-sit ' + tom(p)}><i aria-hidden="true" />{SIT[p.prestacao]}{p.prestacao === 'vence_logo' && p.dias_prazo != null ? `: faltam ${p.dias_prazo} dias` : ''}</p>
        {p.impedimento ? <p className="em-alerta"><Icone n="alerta" t={16} /><span>Impedimento: {p.impedimento}</span></p> : null}
        <div className="ob-ficha">{linhas.map(([k, v]) => <p key={k}><small>{k}</small><b>{v}</b></p>)}</div>
        {p.executores?.length ? <>
          <p className="dp-sec">QUEM EXECUTA E AS METAS</p>
          <div className="em-lista">{p.executores.map((e, i) => (
            <div key={i} className="em-linha ob-cid"><span><b>{e.nome}</b><small>{e.objeto}{e.metas?.length ? ` · Metas: ${e.metas.map((m) => `${m.nome}${m.quantidade ? ` (${numBR(m.quantidade)} ${m.unidade ?? ''})` : ''}`).join('; ')}` : ''}</small></span><strong>{reais(e.executado)} de {reais(e.valor)}</strong></div>
          ))}</div>
        </> : null}
        <a className="primario cc-pncp" href={LINK_PIX} target="_blank" rel="noopener noreferrer"><span>Consultar o plano no Transferegov</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function PainelEmendasPix({ d, area, estado }: { d: EmendasPixDados | null | undefined; area: string | null; estado: boolean }) {
  const [filtro, setFiltro] = useState<FiltroId>('atrasado')
  const [areaSel, setAreaSel] = useState<string | null>(null)
  const [aberta, setAberta] = useState<PlanoPix | null>(null)
  const [mais, setMais] = useState(20)
  if (d === undefined) return null
  if (!d || !d.planos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Emendas PIX</b><small>plano de ação e prestação de contas no Transferegov</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Transferegov não deu certo desta vez; ela tenta de novo na próxima coleta automática (todo dia às 6h).' : 'As emendas PIX aparecem aqui depois da primeira coleta automática (todo dia às 6h).'}</p>
      </section>
    )
  }
  const base = area ? d.planos.filter((p) => p.area === area) : d.planos
  const vis = areaSel ? base.filter((p) => p.area === areaSel) : base
  const atrasadas = vis.filter((p) => p.prestacao === 'atrasado')
  const valorAtrasado = atrasadas.reduce((t, p) => t + p.valor, 0)
  const total = vis.reduce((t, p) => t + p.valor, 0), exec = vis.reduce((t, p) => t + p.executado, 0)
  const passa = (p: PlanoPix, id: FiltroId) => id === 'todas' || p.prestacao === id
  const lista = vis.filter((p) => passa(p, filtro))
  const conta = (id: FiltroId) => vis.filter((p) => passa(p, id)).length
  const areas = area ? [] : [...new Set(d.planos.map((p) => p.area))].map((a) => ({ id: a, n: d.planos!.filter((p) => p.area === a).length })).sort((a, b) => b.n - a.n)
  const quem = d.beneficiario || 'o cliente'
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Emendas PIX</b><small>dinheiro direto no caixa{area ? ` · ${NOME_AREA[area] ?? 'da sua área'}` : ''}: plano de ação e prestação de contas</small></div>
      <div className={'ca-heroi' + (atrasadas.length ? ' ruim' : '')}>
        <small>{vis.length} {vis.length === 1 ? 'emenda PIX' : 'emendas PIX'} · {reais(total)} recebidos · {reais(exec)} executados (informado)</small>
        <span className="ca-heroi-l"><b>{atrasadas.length ? `${atrasadas.length} sem relatório` : 'Relatórios em dia'}</b></span>
        <span>{atrasadas.length ? `${reais(valorAtrasado)} em emendas com o relatório de gestão atrasado no Transferegov.` : 'Nenhuma emenda com o relatório de gestão atrasado.'}</span>
        <span className="em-a-dois"><em><i className="ca-bola atencao" />{conta('vence_logo')} vencem logo</em><em><i className="ca-bola" />{conta('impedido')} impedidas</em><em><i className="ca-bola bom" />{conta('em_dia')} em dia</em></span>
      </div>
      {areas.length > 1 && <div className="ob-chips" role="group" aria-label="Área">
        <button type="button" className={!areaSel ? 'on' : ''} onClick={() => setAreaSel(null)}>Todas as áreas</button>
        {areas.map((a) => <button key={a.id} type="button" className={areaSel === a.id ? 'on' : ''} onClick={() => setAreaSel(a.id)}>{NOME_AREA[a.id] ?? a.id} · {a.n}</button>)}
      </div>}
      <div className="ob-chips ob-situ" role="group" aria-label="Prestação de contas">
        {FILTROS.map((x) => <button key={x.id} type="button" className={filtro === x.id ? 'on' : ''} onClick={() => { setFiltro(x.id); setMais(20) }}>{x.nome} · {conta(x.id)}</button>)}
      </div>
      <div className="ob-grid">
        <div className="ob-lista">
          {lista.length ? lista.slice(0, mais).map((p) => <Linha key={p.id} p={p} abrir={setAberta} />) : <p className="dica">Nenhuma emenda nesta situação{areaSel ? ` em ${NOME_AREA[areaSel]}` : ''}.</p>}
          {lista.length > mais && <button type="button" className="em-a-ano" onClick={() => setMais(mais + 40)}><span><b>Ver mais {Math.min(40, lista.length - mais)}</b><small>{lista.length - mais} ainda não mostradas</small></span><Icone n="seta" t={16} /></button>}
        </div>
        {estado && !area && d.cidades?.length ? <div>
          <p className="dp-sec">CIDADES QUE MAIS RECEBERAM EMENDA PIX</p>
          <div className="em-lista">{d.cidades.slice(0, 12).map((c) => (
            <div key={c.nome} className="em-linha ob-cid"><span><b>{c.nome}</b><small>{c.quantos} {c.quantos === 1 ? 'emenda' : 'emendas'}</small></span><strong>{reais(c.valor)}</strong></div>
          ))}</div>
        </div> : null}
      </div>
      {d.aviso && <p className="dica">{d.aviso}{d.parcial ? ' Nesta coleta parte dos relatórios não foi lida; a próxima completa.' : ''}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Transferegov, Ministério da Gestão · todo dia às 6h</span></p>
      <Desatualizado d={d} />
      {aberta && <Folha p={aberta} quem={quem} fechar={() => setAberta(null)} />}
    </section>
  )
}
