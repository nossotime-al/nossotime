import { VerTodos } from '../lib/verTodos'
/*
 * Item 2 da varredura de dados públicos (dono aprovou em 16/12): obras com dinheiro federal (Obrasgov.br).
 *  - No alto, as obras paradas (paralisadas e inacabadas) e o dinheiro parado nelas, em número grande.
 *  - Filtros por situação (paradas, atrasadas, em execução, a começar, concluídas) e, para quem vê tudo, por área.
 *  - Cada obra mostra o % feito, a cidade e o valor; ao tocar, abre a folha com datas, quem repassou, quem executa,
 *    motivo da paralisação e o botão do site oficial. Governo do Estado: também as cidades com mais obras paradas.
 * Secretário vê só as obras da área dele (regra do dono). Lê instituicoes_extensoes/{inst}/indicadores/obras_federais. Só lê.
 */
import { useEffect, useRef, useState } from 'react'
import { Desatualizado } from './Desatualizado'
import { Icone } from '../icones'
import { Referente } from './Referente'
import { numBR } from '../lib/numero'

export type Obra = {
  id: string; nome: string; situacao: string; especie?: string; area: string; valor: number; fontes?: string[]; repassador?: string; tomador?: string; executor?: string
  inicio?: string | null; fim_previsto?: string | null; fim_efetivo?: string | null; atrasada?: boolean; cidades?: string[]; populacao?: number | null; empregos?: number | null
  percentual?: number | null; atualizado?: string | null; motivos?: string[]
  /** functions/obras.js: o Estado paga, recebe ou executa */ do_estado?: boolean; /** na prefeitura: quem recebe e executa é outro governo */ de_fora?: boolean
}
type Soma = { quantas: number; valor: number }
export type ObrasFederais = {
  local?: 'estado' | 'cidade'
  total?: Soma & { por_situacao?: Record<string, Soma>; por_area?: Record<string, Soma & { nome: string; paradas: number }>; paradas?: number; valor_parado?: number; atrasadas?: number; em_execucao?: number }
  obras?: Obra[]; cortadas?: number; cidades?: { nome: string; quantas: number; valor: number; paradas: number }[]; parcial?: boolean
  aviso?: string; coletado_em?: number; erro?: string; fonte?: string
}

/** Só este endereço oficial vira botão: o portal do Obrasgov.br no gov.br. */
export const LINK_OBRAS = 'https://www.gov.br/obrasgov/pt-br'

const NOME_AREA: Record<string, string> = { saude: 'Saúde', educacao: 'Educação', 'assistencia-social': 'Assistência Social', 'desporto-e-lazer': 'Esporte e Lazer', saneamento: 'Saneamento',
  habitacao: 'Habitação', transporte: 'Transporte e mobilidade', urbanismo: 'Infraestrutura e Urbanismo', 'seguranca-publica': 'Segurança Pública', outros: 'Outras áreas' }
const parada = (o: Obra) => o.situacao === 'Paralisada' || o.situacao === 'Inacabada'
const FILTROS = [
  { id: 'paradas', nome: 'Paradas', f: parada },
  { id: 'atrasadas', nome: 'Atrasadas', f: (o: Obra) => !!o.atrasada && !parada(o) },
  { id: 'execucao', nome: 'Em execução', f: (o: Obra) => o.situacao === 'Em execução' },
  { id: 'comecar', nome: 'A começar', f: (o: Obra) => o.situacao === 'Cadastrada' },
  { id: 'concluidas', nome: 'Concluídas', f: (o: Obra) => o.situacao === 'Concluída' },
  { id: 'todas', nome: 'Todas', f: (o: Obra) => o.situacao !== 'Cancelada' },
] as const
type FiltroId = (typeof FILTROS)[number]['id']

const reais = (v: number) => (v >= 1e6 ? `R$ ${numBR(v / 1e6, { maximumFractionDigits: 1 })} mi` : numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }))
const cheio = (v: number) => numBR(v, { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const br = (iso?: string | null) => (iso ? iso.split('-').reverse().join('/') : '')
const dia = (t?: number) => (t ? new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '')
const tom = (o: Obra) => (parada(o) ? 'ruim' : o.atrasada ? 'atencao' : o.situacao === 'Concluída' ? 'bom' : 'neutro')

/** Dono 24/12 ("cada um vê o que é seu"): alarme só nas obras do próprio governo; as dos outros ficam na lista, sem alarme. */
const minha = (d: ObrasFederais) => (o: Obra) => (d.local === 'estado' ? !!o.do_estado : !o.de_fora)

export function statusObras(d: ObrasFederais | null | undefined, area: string | null) {
  if (d === undefined) return 'carregando'
  if (!d || !d.obras) return d && d.erro ? 'a busca falhou; tenta de novo no próximo dia útil' : 'aguardando coleta'
  const l = area ? d.obras.filter((o) => o.area === area) : d.obras
  const p = l.filter(minha(d)).filter(parada).length
  return p ? `${p} ${p === 1 ? 'obra parada' : 'obras paradas'}` : `${l.length} ${l.length === 1 ? 'obra' : 'obras'}`
}

function LinhaObra({ o, abrir, calma }: { o: Obra; abrir: (o: Obra) => void; /** obra de outro governo: sem cor de alarme */ calma?: boolean }) {
  const pct = o.percentual
  return (
    <button type="button" className={'ob-linha ' + (calma ? 'neutro' : tom(o))} onClick={() => abrir(o)} aria-label={`${o.nome}: ${o.situacao}${pct != null ? `, ${Math.round(pct)}% feita` : ''}, ${cheio(o.valor)}`}>
      <span className="ob-l-topo"><span className="ob-sit">{o.atrasada && !parada(o) ? 'Atrasada' : o.situacao}</span><small>{NOME_AREA[o.area] ?? o.area}{o.cidades?.length ? ` · ${o.cidades.join(', ')}` : ''}</small></span>
      <b>{o.nome}</b>
      <span className="ob-l-pe">
        {pct != null ? <span className="ob-trilho" aria-hidden="true"><i style={{ width: `${Math.max(2, pct)}%` }} /></span> : <span className="ob-sem">% feito não informado</span>}
        {pct != null && <em>{Math.round(pct)}%</em>}
        <strong>{reais(o.valor)}</strong>
        <Icone n="seta" t={14} />
      </span>
    </button>
  )
}

/** Folha da obra aberta; Esc e o fundo fecham, o foco volta para quem abriu. */
function Folha({ o, fechar }: { o: Obra; fechar: () => void }) {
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
    ['Valor previsto', cheio(o.valor)], ['% feito', o.percentual != null ? `${Math.round(o.percentual)}%${o.atualizado ? ` (informado em ${br(o.atualizado)})` : ''}` : 'não informado'],
    ['Início', br(o.inicio)], ['Fim previsto', br(o.fim_previsto)], ['Fim efetivo', br(o.fim_efetivo)], ['Tipo', o.especie ?? ''],
    ['Quem repassou', o.repassador ?? ''], ['Quem recebeu', o.tomador ?? ''], ['Quem executa', o.executor ?? ''], ['Fonte do dinheiro', (o.fontes ?? []).join(', ')],
    ['Cidade', (o.cidades ?? []).join(', ')], ['População atendida', o.populacao ? numBR(o.populacao) : ''], ['Empregos', o.empregos ? numBR(o.empregos) : ''],
  ] as [string, string][]).filter(([, v]) => v)
  return (
    <div className="cc-fundo" onClick={fechar}>
      <div className="cc-folha ca-folha" role="dialog" aria-modal="true" aria-labelledby="ob-folha-t" tabIndex={-1} ref={caixa} onClick={(e) => e.stopPropagation()}>
        <span className="cc-pega" aria-hidden="true" />
        <div className="cc-folha-cab"><span className="ed-tag">Obra</span><small>Obrasgov.br · {NOME_AREA[o.area] ?? o.area}</small><button type="button" className="dp-bt" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></div>
        <h2 id="ob-folha-t">{o.nome}</h2>
        <p className={'ca-sit ' + tom(o)}><i aria-hidden="true" />{o.situacao}{o.atrasada ? ' · passou do prazo' : ''}</p>
        {o.motivos?.length ? <p className="em-alerta"><Icone n="alerta" t={16} /><span>Motivo informado: {o.motivos.join('; ')}</span></p> : null}
        <div className="ob-ficha">{linhas.map(([k, v]) => <p key={k}><small>{k}</small><b>{v}</b></p>)}</div>
        <p className="cc-quem">Código no Obrasgov: {o.id}</p>
        <a className="primario cc-pncp" href={LINK_OBRAS} target="_blank" rel="noopener noreferrer"><span>Ver o Obrasgov.br no site do governo federal</span><Icone n="seta" t={16} /></a>
      </div>
    </div>
  )
}

export function PainelObras({ d, area, estado }: { d: ObrasFederais | null | undefined; area: string | null; estado: boolean }) {
  const [filtro, setFiltro] = useState<FiltroId>('paradas')
  const [areaSel, setAreaSel] = useState<string | null>(null)
  const [aberta, setAberta] = useState<Obra | null>(null)
  const [mais, setMais] = useState(20)
  const [outros, setOutros] = useState(false)
  if (d === undefined) return null
  if (!d || !d.obras) {
    return (
      <section className="bloco dp-card dp-pagina">
        <div className="dp-tit"><b>Obras federais</b><small>obras com dinheiro da União, paradas primeiro</small></div>
        <p className="dica">{d && d.erro ? 'A busca no Obrasgov.br não deu certo desta vez; ela tenta de novo na próxima coleta automática (dias úteis às 6h).' : 'As obras aparecem aqui depois da primeira coleta automática (dias úteis às 6h).'}</p>
      </section>
    )
  }
  const base = (area ? d.obras.filter((o) => o.area === area) : d.obras)
  // abre nas obras do próprio governo; as das prefeituras (ou de outro governo) ficam a um toque, sem alarme
  const eMinha = minha(d), nOutros = base.filter((o) => !eMinha(o)).length, deOutros = outros && nOutros > 0
  const doDono = base.filter((o) => eMinha(o) !== deOutros)
  const vis = areaSel ? doDono.filter((o) => o.area === areaSel) : doDono
  const paradas = vis.filter(parada)
  const valorParado = paradas.reduce((t, o) => t + o.valor, 0)
  const f = FILTROS.find((x) => x.id === filtro)!
  const lista = vis.filter(f.f)
  const areas = area ? [] : [...new Set(doDono.map((o) => o.area))].map((a) => ({ id: a, n: doDono.filter((o) => o.area === a).length })).sort((a, b) => b.n - a.n)
  const conta = (id: FiltroId) => vis.filter(FILTROS.find((x) => x.id === id)!.f).length
  return (
    <section className="bloco dp-card dp-pagina ob-a">
      <div className="dp-tit"><b>Obras federais</b><small>obras com dinheiro da União{area ? ` · ${NOME_AREA[area] ?? 'da sua área'}` : ''}, as paradas primeiro</small></div>
      {nOutros > 0 && <div className="ob-chips" role="group" aria-label="De quem é a obra">
        <button type="button" className={deOutros ? '' : 'on'} onClick={() => { setOutros(false); setAreaSel(null); setMais(20) }}>{estado ? 'Do Governo do Estado' : 'Da Prefeitura'} · {base.length - nOutros}</button>
        <button type="button" className={deOutros ? 'on' : ''} onClick={() => { setOutros(true); setAreaSel(null); setMais(20) }}>{estado ? 'Das prefeituras e outros' : 'De outros governos'} · {nOutros}</button>
      </div>}
      <div className={'ca-heroi' + (paradas.length && !deOutros ? ' ruim' : '')}>
        <small>{vis.length} {vis.length === 1 ? 'obra' : 'obras'} no Obrasgov.br{areaSel ? ` · ${NOME_AREA[areaSel]}` : ''}</small>
        <span className="ca-heroi-l"><b>{paradas.length ? `${paradas.length} ${paradas.length === 1 ? 'parada' : 'paradas'}` : 'Nenhuma parada'}</b></span>
        <span>{paradas.length ? `${reais(valorParado)} previstos em obras paralisadas ou inacabadas.` : 'Nenhuma obra paralisada ou inacabada.'}</span>
        <span className="em-a-dois"><em><i className="ca-bola" />{conta('execucao')} em execução</em><em><i className="ca-bola atencao" />{conta('atrasadas')} atrasadas</em><em><i className="ca-bola bom" />{conta('concluidas')} concluídas</em></span>
      </div>
      {areas.length > 1 && <div className="ob-chips" role="group" aria-label="Área">
        <button type="button" className={!areaSel ? 'on' : ''} onClick={() => setAreaSel(null)}>Todas as áreas</button>
        {areas.map((a) => <button key={a.id} type="button" className={areaSel === a.id ? 'on' : ''} onClick={() => setAreaSel(a.id)}>{NOME_AREA[a.id] ?? a.id} · {a.n}</button>)}
      </div>}
      <div className="ob-chips ob-situ" role="group" aria-label="Situação">
        {FILTROS.map((x) => <button key={x.id} type="button" className={filtro === x.id ? 'on' : ''} onClick={() => { setFiltro(x.id); setMais(20) }}>{x.nome} · {conta(x.id)}</button>)}
      </div>
      <div className="ob-grid">
        <div className="ob-lista">
          {lista.length ? lista.slice(0, mais).map((o) => <LinhaObra key={o.id} o={o} abrir={setAberta} calma={deOutros} />) : <p className="dica">Nenhuma obra {f.nome.toLowerCase()}{areaSel ? ` em ${NOME_AREA[areaSel]}` : ''}.</p>}
          {lista.length > mais && <button type="button" className="em-a-ano" onClick={() => setMais(mais + 40)}><span><b>Ver mais {Math.min(40, lista.length - mais)}</b><small>{lista.length - mais} ainda não mostradas</small></span><Icone n="seta" t={16} /></button>}
        </div>
        {estado && !area && deOutros && d.cidades?.length ? <div>
          <p className="dp-sec">CIDADES COM MAIS OBRAS PARADAS</p>
          <VerTodos lista={d.cidades} primeiros={12} nome="cidades" art="a">{(vis) => <div className="em-lista">{vis.map((c) => (
            <div key={c.nome} className="em-linha ob-cid"><span><b>{c.nome}</b><small>{c.quantas} obras · {reais(c.valor)}</small></span><strong>{c.paradas} {c.paradas === 1 ? 'parada' : 'paradas'}</strong></div>
          ))}</div>}</VerTodos>
        </div> : null}
      </div>
      {d.aviso && <p className="dica">{d.aviso}{d.parcial ? ' Nesta coleta parte das obras ficou sem o % feito; a próxima completa.' : ''}</p>}
      <Referente d={d as unknown as Record<string, unknown>} />
      <p className="dp-data"><Icone n="relogio" t={13} /><span>Coletado {dia(d.coletado_em)} · Obrasgov.br, Ministério da Gestão · dias úteis às 6h</span></p>
      <Desatualizado d={d} />
      {aberta && <Folha o={aberta} fechar={() => setAberta(null)} />}
    </section>
  )
}
