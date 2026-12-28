import { VerTodos } from '../lib/verTodos'
/*
 * Item 3 da varredura de dados públicos (dono aprovou em 16/12): emendas PIX (transferências especiais, Transferegov.br).
 *  - No alto: quanto veio em emendas PIX, quanto já foi pago, quantas estão impedidas e quantas esperam prestação de contas.
 *  - Filtros: impedidas, sem prestação de contas, pagas, aguardando o dinheiro, todas; para quem vê tudo, também por área.
 *  - Cada plano mostra quem indicou, a área, o valor e quanto já foi pago; ao tocar, abre a folha com o plano de ação,
 *    o motivo do impedimento, o relatório de gestão e o botão do site oficial.
 *  - Ao lado: quem indicou (deputados e senadores) e, no Governo do Estado, as cidades que mais receberam.
 * Secretário vê só os planos da área dele (regra do dono). Lê instituicoes_extensoes/{inst}/indicadores/emendas_pix. Só lê.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Referente } from './Referente'
import { Icone } from '../icones'
import { numBR } from '../lib/numero'

type Relatorio = { data?: string; tipo?: string; situacao?: string; executado?: number; pendente?: number }
export type PlanoPix = {
  id: string; codigo: string; ano?: number | null; situacao: 'ciente' | 'impedido' | 'outra'; situacao_texto?: string; parlamentar: string; emenda?: string
  valor: number; custeio?: number; investimento?: number; area: string; area_nome: string; objeto?: string; motivo?: string | null; aceite?: string | null
  executor?: string; empenhado?: number; pago: number; pago_em?: string | null; relatorio?: Relatorio | null
  prestacao: 'aguardando_dinheiro' | 'falta' | 'em_elaboracao' | 'enviada'
}
type Soma = { nome?: string; quantos: number; valor: number; pago: number }
export type EmendasPix = {
  beneficiario?: { nome?: string; exibir?: string }; resumo?: { quantos: number; valor: number; pago: number; impedidos: number; falta_prestar: number; por_parlamentar?: Record<string, Soma> }
  planos?: PlanoPix[]; cidades?: { nome: string; quantos: number; valor: number; impedidos: number }[]; parcial?: boolean
  aviso?: string; coletado_em?: number; erro?: string; fonte?: string
}

/** Só este endereço oficial vira botão: a página das transferências especiais no portal Transferegov.br. */
export const LINK_PIX = 'https://www.gov.br/transferegov/pt-br/sobre/transferencias-especiais'

const impedido = (p: PlanoPix) => p.situacao === 'impedido'
const FILTROS = [
  { id: 'impedidas', nome: 'Impedidas', f: impedido },
  { id: 'prestar', nome: 'Sem prestação de contas', f: (p: PlanoPix) => p.prestacao === 'falta' },
  { id: 'pagas', nome: 'Já pagas', f: (p: PlanoPix) => p.pago > 0 },
  { id: 'esperando', nome: 'Aguardando o dinheiro', f: (p: PlanoPix) => !impedido(p) && !p.pago },
  { id: 'todas', nome: 'Todas', f: () => true },
] as const
type FiltroId = (typeof FILTROS)[number]['id']
const PRESTACAO: Record<PlanoPix['prestacao'], string> = { aguardando_dinheiro: 'ainda não recebeu', falta: 'falta o relatório de gestão', em_elaboracao: 'relatório em elaboração', enviada: 'relatório enviado' }

const reais = (v: number) => (v >= 1e6 ? `R$ ${numBR(v / 1e6, { maximumFractionDigits: 1 })} mi` : v >= 1e3 ? `R$ ${numBR(Math.round(v / 1e3))} mil` : numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }))
const cheio = (v: number) => numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const br = (iso?: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const tom = (p: PlanoPix) => (impedido(p) ? 'ruim' : p.prestacao === 'falta' ? 'atencao' : p.pago > 0 ? 'bom' : 'neutro')
const rotulo = (p: PlanoPix) => (impedido(p) ? 'Impedida' : p.prestacao === 'falta' ? 'Sem prestação de contas' : p.pago > 0 ? (p.pago >= p.valor - 0.5 ? 'Paga' : 'Paga em parte') : 'Aguardando o dinheiro')

export function statusPix(d: EmendasPix | null | undefined, area: string | null) {
  if (d === undefined) return 'carregando'
  if (!d || !d.planos) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const l = area ? d.planos.filter((p) => p.area === area) : d.planos
  const imp = l.filter(impedido).length
  return imp ? `${imp} ${imp === 1 ? 'impedida' : 'impedidas'}` : `${l.length} ${l.length === 1 ? 'emenda' : 'emendas'}`
}

function LinhaPlano({ p, abrir }: { p: PlanoPix; abrir: (p: PlanoPix) => void }) {
  const pct = p.valor > 0 ? Math.min(100, (p.pago / p.valor) * 100) : 0
  return (
    <button type="button" className={'ob-linha ' + tom(p)} onClick={() => abrir(p)} aria-label={`Emenda de ${p.parlamentar}, ${p.area_nome}: ${rotulo(p)}, ${cheio(p.valor)}`}>
      <span className="ob-l-topo"><span className="ob-sit">{rotulo(p)}</span><small>{p.area_nome}{p.ano ? ` · ${p.ano}` : ''}</small></span>
      <b>{p.parlamentar}{p.objeto ? ` · ${p.objeto}` : ''}</b>
      <span className="ob-l-pe">
        {impedido(p) ? <span className="ob-sem">{p.motivo || 'o dinheiro não sai enquanto o plano estiver impedido'}</span> : <span className="ob-trilho" aria-hidden="true"><i style={{ width: `${Math.max(2, pct)}%` }} /></span>}
        {!impedido(p) && <em>{reais(p.pago)} pagos</em>}
        <strong>{reais(p.valor)}</strong>
        <Icone n="seta" t={14} />
      </span>
    </button>
  )
}

/** Folha do plano aberto; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ p, para, fechar }: { p: PlanoPix; para: string; fechar: () => void }) {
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
  const r = p.relatorio
  const linhas: [string, string][] = ([
    ['Quem indicou', p.parlamentar], ['Quem recebeu', para], ['Quem executa', p.executor ?? ''], ['Área', p.area_nome], ['Para quê', p.objeto ?? ''],
    ['Valor do plano', cheio(p.valor)], ['Custeio', p.custeio ? cheio(p.custeio) : ''], ['Investimento', p.investimento ? cheio(p.investimento) : ''],
    ['Empenhado', p.empenhado ? cheio(p.empenhado) : ''], ['Já pago', p.pago ? `${cheio(p.pago)}${p.pago_em ? ` (último em ${br(p.pago_em)})` : ''}` : 'nada ainda'],
    ['Plano aceito em', br(p.aceite)], ['Prestação de contas', PRESTACAO[p.prestacao]],
    ['Relatório de gestão', r ? `${r.tipo || ''} · ${r.situacao || ''}${r.data ? ` · ${br(r.data)}` : ''}` : ''],
    ['Executado no relatório', r && r.executado ? cheio(r.executado) : ''], ['Pendente no relatório', r && r.pendente ? cheio(r.pendente) : ''],
  ] as [string, string][]).filter(([, v]) => v)
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha ca-folha" role="dialog" aria-modal="true" aria-labelledby="px-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">Emenda PIX</span><small>Transferegov.br · {p.area_nome}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="px-folha-t">Plano de ação {p.codigo}</h2>
        <p className={'ca-sit ' + tom(p)}><i aria-hidden="true" />{rotulo(p)}{p.situacao_texto && impedido(p) ? ` · ${p.situacao_texto}` : ''}</p>
        {p.motivo ? <p className="em-alerta"><Icone n="alerta" t={16} /><span>Motivo do impedimento: {p.motivo}</span></p> : null}
        {p.prestacao === 'falta' ? <p className="em-alerta"><Icone n="alerta" t={16} /><span>O dinheiro já foi pago e o relatório de gestão ainda não foi enviado no Transferegov.</span></p> : null}
        <div className="ob-ficha">{linhas.map(([k, v]) => <p key={k}><small>{k}</small><b>{v}</b></p>)}</div>
        <p className="cc-quem">{p.emenda ? `Emenda ${p.emenda} · ` : ''}Plano {p.codigo}</p>
        <a className="primario cc-pncp" href={LINK_PIX} target="_blank" rel="noopener noreferrer"><span>Ver as transferências especiais no Transferegov.br</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function PainelEmendasPix({ d, area, estado }: { d: EmendasPix | null | undefined; area: string | null; estado: boolean }) {
  const [filtro, setFiltro] = useState<FiltroId>('todas')
  const [areaSel, setAreaSel] = useState<string | null>(null)
  const [aberto, setAberto] = useState<PlanoPix | null>(null)
  const [mais, setMais] = useState(20)
  if (d === undefined) return null
  if (!d || !d.planos) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Emendas PIX</b><small>transferências especiais, plano de ação e prestação de contas</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Transferegov.br não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'As emendas PIX aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const base = area ? d.planos.filter((p) => p.area === area) : d.planos
  const vis = areaSel ? base.filter((p) => p.area === areaSel) : base
  const valor = vis.reduce((t, p) => t + p.valor, 0), pago = vis.reduce((t, p) => t + p.pago, 0)
  const imp = vis.filter(impedido)
  const f = FILTROS.find((x) => x.id === filtro)!
  const lista = vis.filter(f.f)
  const conta = (id: FiltroId) => vis.filter(FILTROS.find((x) => x.id === id)!.f).length
  const areas = area ? [] : [...new Map(d.planos.map((p) => [p.area, p.area_nome]))].map(([id, nome]) => ({ id, nome, n: d.planos!.filter((p) => p.area === id).length })).sort((a, b) => b.n - a.n)
  const porQuem = [...vis.reduce((m, p) => { const x = m.get(p.parlamentar) ?? { nome: p.parlamentar, quantos: 0, valor: 0, pago: 0 }; x.quantos++; x.valor += p.valor; x.pago += p.pago; return m.set(p.parlamentar, x) }, new Map<string, Soma>()).values()].sort((a, b) => b.valor - a.valor)
  const para = d.beneficiario?.exibir || (d.beneficiario?.nome ? d.beneficiario.nome.toLowerCase().replace(/(^|\s)(\p{L})/gu, (_m, a: string, c: string) => a + c.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase()) : '')
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Emendas PIX</b><small>transferências especiais da União{area ? ' · da sua área' : ''}, com plano de ação e prestação de contas</small></div>
      <div className="ca-heroi">
        <small>{vis.length} {vis.length === 1 ? 'plano de ação' : 'planos de ação'} no Transferegov.br{areaSel ? ` · ${areas.find((a) => a.id === areaSel)?.nome ?? ''}` : ''}</small>
        <span className="ca-heroi-l"><b>{reais(valor)}</b></span>
        <span>{reais(pago)} já pagos.{imp.length ? <> <b className="px-trava">{imp.length} {imp.length === 1 ? 'impedida' : 'impedidas'}: {reais(imp.reduce((t, p) => t + p.valor, 0))} travados.</b></> : null}</span>
        <span className="em-a-dois"><em><i className="ca-bola bom" />{conta('pagas')} pagas</em><em><i className="ca-bola atencao" />{conta('prestar')} sem prestação de contas</em><em><i className="ca-bola" />{conta('esperando')} aguardando</em></span>
      </div>
      {areas.length > 1 && <div className="ob-chips" role="group" aria-label="Área">
        <button type="button" className={!areaSel ? 'on' : ''} onClick={() => setAreaSel(null)}>Todas as áreas</button>
        {areas.map((a) => <button key={a.id} type="button" className={areaSel === a.id ? 'on' : ''} onClick={() => setAreaSel(a.id)}>{a.nome} · {a.n}</button>)}
      </div>}
      <div className="ob-chips ob-situ" role="group" aria-label="Situação">
        {FILTROS.map((x) => <button key={x.id} type="button" className={filtro === x.id ? 'on' : ''} onClick={() => { setFiltro(x.id); setMais(20) }}>{x.nome} · {conta(x.id)}</button>)}
      </div>
      <div className="ob-grid">
        <div className="ob-lista">
          {lista.length ? lista.slice(0, mais).map((p) => <LinhaPlano key={p.id} p={p} abrir={setAberto} />) : <p className="dica">Nenhuma emenda PIX nesta lista.</p>}
          {lista.length > mais && <button type="button" className="em-a-ano" onClick={() => setMais(mais + 40)}><span><b>Ver mais {Math.min(40, lista.length - mais)}</b><small>{lista.length - mais} ainda não mostradas</small></span><Icone n="seta" t={16} /></button>}
        </div>
        <div>
          <p className="dp-sec">QUEM INDICOU</p>
          <VerTodos lista={porQuem} primeiros={12} nome="parlamentares" art="o">{(vis) => <div className="em-lista">{vis.map((q) => (
            <div key={q.nome} className="em-linha ob-cid"><span><b>{q.nome}</b><small>{q.quantos} {q.quantos === 1 ? 'plano' : 'planos'} · {reais(q.pago)} pagos</small></span><strong>{reais(q.valor)}</strong></div>
          ))}</div>}</VerTodos>
          {estado && !area && d.cidades?.length ? <>
            <p className="dp-sec">CIDADES QUE MAIS RECEBERAM</p>
            <VerTodos lista={d.cidades} primeiros={12} nome="cidades" art="a">{(vis) => <div className="em-lista">{vis.map((c) => (
              <div key={c.nome} className="em-linha ob-cid"><span><b>{c.nome}</b><small>{c.quantos} {c.quantos === 1 ? 'plano' : 'planos'}{c.impedidos ? ` · ${c.impedidos} ${c.impedidos === 1 ? 'impedido' : 'impedidos'}` : ''}</small></span><strong>{reais(c.valor)}</strong></div>
            ))}</div>}</VerTodos>
          </> : null}
        </div>
      </div>
      {d.aviso && <p className="dica">{d.aviso}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Transferegov.br, Ministério da Gestão · dias úteis às 6h</span></p>
      <Desatualizado d={d} />
      {aberto && <Folha p={aberto} para={para} fechar={() => setAberto(null)} />}
    </section>
  )
}
