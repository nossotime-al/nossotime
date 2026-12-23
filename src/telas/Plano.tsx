/*
 * Plano da gestão (pacotão item 9, peça 1; dono 21/12, desenho Cockpit escolhido, tela grande).
 * Objetivo > programas > projetos. Cada projeto é um Monitoramento do app (abre no cartão de sempre, com etapas e prova).
 * Novo de verdade: o Nosso Time monta a proposta do plano inteiro, o previsto x realizado pela data, o aviso de quantos
 * dias o projeto vai atrasar no ritmo de hoje e o orçamento previsto. No celular fica só o essencial (dono: o celular é
 * para resolver o imediato). Os textos não falam em "IA": quem analisa é o Nosso Time (dono 21/12).
 * Dono 21/12 "Incluir as duas": simular "e se" (arrastar o prazo de um projeto e ver o efeito no objetivo na hora, sem
 * gravar até confirmar) e o resumo para a reunião em três frases. Sem nome de cargo fixo: o Nosso Time tem vários clientes.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Icone } from '../icones'
import { criarItem, montarPlano, registrar } from '../lib/dados'
import { aprovarPlano, arquivarPlano, escutarPlanos, lerProjeto, resumoPlano, simular, type Plano as TPlano, type ProgramaProposto } from '../lib/plano'
import { colocarNaCentral } from '../lib/central'
import { listaCartoes } from '../lib/etapas'
import type { Item, Membro } from '../lib/modelo'
import { sugerirPessoa } from '../lib/responsaveis'
import { rotaItem } from '../lib/foraDoPlano'
import { SeletorPessoa, usePessoas } from './Responsaveis'
import { IndicadorObjetivo, ListaProjetos, PainelProjeto, PromessasGestao, QuadroProjetos, type ExtrasPlano } from './Gestao'
import './plano.css'

const DIA = 864e5
const MES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
const data = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' }).replace('.', '')
const dataCurta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const reais = (v: number) => v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1e3).toLocaleString('pt-BR')} mil`
const NOME_E = { bom: 'No ritmo', reg: 'Atrasando', pes: 'Atrasado' } as const
const seisMeses = () => { const d = new Date(Date.now() + 182 * DIA); return d.toISOString().slice(0, 10) }

/* dono 21/12: voz é função de celular; o Plano é de tela grande, então aqui se escreve (sem microfone) */
function Compositor({ montar, ocupado }: { montar: (objetivo: string, prazo: number) => void; ocupado: boolean }) {
  const [txt, setTxt] = useState('')
  const [prazo, setPrazo] = useState(seisMeses)
  const ok = txt.trim().length >= 8 && Boolean(prazo)
  return (
    <form className="pl-comp" onSubmit={(e) => { e.preventDefault(); if (ok && !ocupado) montar(txt.trim(), new Date(prazo + 'T12:00:00').getTime()) }}>
      <Icone n="alvo" t={18} />
      <input aria-label="Novo objetivo" placeholder="Escreva aqui o novo objetivo" value={txt} onChange={(e) => setTxt(e.target.value)} maxLength={300} disabled={ocupado} />
      <label className="pl-prazo"><span>até</span><input type="date" aria-label="Prazo do objetivo" value={prazo} onChange={(e) => setPrazo(e.target.value)} disabled={ocupado} /></label>
      <button type="submit" className="pl-ir" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Montando…' : 'Montar o plano'}</button>
    </form>
  )
}

/* --------------------------------------------------------------- proposta para o chefe aprovar */
function Proposta({ p, eu, membros, topo, voltar }: { p: TPlano; eu: Membro; membros: Membro[]; topo: boolean; voltar: () => void }) {
  const [progs, setProgs] = useState<ProgramaProposto[]>(() => p.proposta?.programas ?? [])
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const total = progs.reduce((s, x) => s + x.projetos.length, 0)
  const tirar = (a: number, b: number) => { setQuem([]); setProgs((l) => l.map((x, i) => (i === a ? { ...x, projetos: x.projetos.filter((_, j) => j !== b) } : x)).filter((x) => x.projetos.length)) }
  const renomear = (a: number, b: number, t: string) => setProgs((l) => l.map((x, i) => (i === a ? { ...x, projetos: x.projetos.map((y, j) => (j === b ? { ...y, titulo: t } : y)) } : x)))
  // dono 23/12: ao aprovar, aparece quem vai cuidar de cada projeto (segundo passo); só então os projetos são criados e a equipe avisada
  const [passo, setPasso] = useState<'plano' | 'quem'>('plano')
  const pessoas = usePessoas(eu, membros, topo)
  const [quem, setQuem] = useState<string[]>([])
  const alto = useRef<HTMLElement>(null)
  const irPara = (x: 'plano' | 'quem') => { setPasso(x); setErro(''); requestAnimationFrame(() => { alto.current?.scrollIntoView({ block: 'start' }); alto.current?.dispatchEvent(new Event('pg-inicio', { bubbles: true })) }) }
  const escolherQuem = () => { setQuem((q) => (q.length === total ? q : progs.flatMap((x) => x.projetos.map((y) => sugerirPessoa(y.responsavel, pessoas))))); irPara('quem') }
  const faltam = quem.filter((x) => !x).length, unica = [...new Set(quem.filter(Boolean))]
  const aprovar = async () => {
    setOcupado(true); setErro('')
    try {
      const lista = progs.map((x) => ({ ...x, projetos: x.projetos.map((y) => ({ ...y, titulo: y.titulo.trim() || 'Projeto' })) }))
      const ids = await aprovarPlano(p, eu, lista, async (titulo, descricao, prazo, k) => {
        // chefe de outra pasta: o projeto nasce lá, para ele marcar as etapas (a Central do topo lê de volta)
        const m = pessoas.find((x) => x.id === quem[k]), org = m?.org
        const id = await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'monitoramento', titulo, descricao, prazo, responsaveis: quem[k] ? [quem[k]] : [] }, m ? [m] : [], [], org)
        return { id, org }
      })
      // cada projeto entra na Central de quem aprovou, pelo mesmo "Colocar na central" (nada de função repetida)
      const nomes = lista.flatMap((x) => x.projetos.map((y) => y.titulo))
      ids.forEach((id, k) => !pessoas.find((x) => x.id === quem[k])?.org && colocarNaCentral({ tipo: 'item', ref: id, nome: nomes[k], origem: 'Plano da gestão' }, { v: 0, txt: '0%', e: 'bom' }, eu.nome))
      voltar()
    } catch (x) { setErro((x as Error).message || 'Não deu para aprovar agora.') } finally { setOcupado(false) }
  }
  if (passo === 'quem') {
    let k = -1
    return (
      <section className="pl-prop" aria-label="Responsáveis pelos projetos" ref={alto}>
        <div className="pl-alerta pl-neutro"><Icone n="pessoa" t={18} /><div><b>Quem vai cuidar de cada projeto?</b><span>A pessoa recebe o projeto no celular e no WhatsApp, marca as etapas com texto ou foto e responde quando o Nosso Time perguntar.</span></div></div>
        {!pessoas.length && <p className="pl-mut">Ainda não há outras pessoas da equipe cadastradas aqui. Você pode cuidar do projeto ou escolher depois.</p>}
        {progs.map((pr, a) => (
          <div key={a} className="pl-painel">
            <p className="pl-rot">{pr.nome}</p>
            {pr.projetos.map((j, b) => { k++; const n = k; return (
              <div key={b} className="pl-quem">
                <div><b>{j.titulo}</b><span className="pl-mut">{dataCurta(j.inicio)} a {dataCurta(j.fim)}{j.responsavel ? ` · sugestão: ${j.responsavel}` : ''}</span></div>
                <SeletorPessoa eu={eu} pessoas={pessoas} valor={quem[n] ?? ''} rotulo={`Responsável por ${j.titulo}`} trava={ocupado} mudar={(id) => setQuem((q) => q.map((v, i) => (i === n ? id : v)))} />
              </div>
            ) })}
          </div>
        ))}
        {faltam > 0 && unica.length === 1 && <button type="button" className="pl-sec pl-todos" disabled={ocupado} onClick={() => setQuem((q) => q.map((v) => v || unica[0]))}>Pôr {unica[0] === eu.id ? 'você' : pessoas.find((m) => m.id === unica[0])?.nome} {faltam === 1 ? 'no que falta' : `nos ${faltam} que faltam`}</button>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        <div className="pl-acoes">
          <button type="button" className={faltam ? 'pl-sec' : 'pl-ir'} onClick={() => void aprovar()} disabled={ocupado} aria-busy={ocupado}>{ocupado ? 'Criando os projetos…' : !faltam ? 'Concluir e avisar a equipe' : faltam === total ? 'Escolher depois e concluir' : `Concluir com ${faltam} sem responsável`}</button>
          <button type="button" className="pl-sec" onClick={() => irPara('plano')} disabled={ocupado}>Voltar</button>
        </div>
      </section>
    )
  }
  return (
    <section className="pl-prop" aria-label="Proposta do plano" ref={alto}>
      <div className="pl-alerta pl-neutro"><Icone n="alvo" t={18} /><div><b>Proposta do Nosso Time</b><span>{progs.length} {progs.length === 1 ? 'programa' : 'programas'} · {total} {total === 1 ? 'projeto' : 'projetos'}. Nada vale antes de você aprovar: ajuste o nome ou tire o que não quiser.</span></div></div>
      {progs.map((pr, a) => (
        <div key={a} className="pl-painel">
          <p className="pl-rot">{pr.nome}</p>
          {pr.projetos.map((j, b) => {
            const etapas = Object.values(j.cartoes).reduce((s, c) => s + Object.keys(c.etapas ?? {}).length, 0)
            return (
              <div key={b} className="pl-prop-l">
                <input aria-label="Nome do projeto" value={j.titulo} onChange={(e) => renomear(a, b, e.target.value)} maxLength={90} disabled={ocupado} />
                <span className="pl-mut">{j.responsavel || 'Responsável a definir'} · {dataCurta(j.inicio)} a {dataCurta(j.fim)} · {Object.keys(j.cartoes).length} {Object.keys(j.cartoes).length === 1 ? 'fase' : 'fases'}, {etapas} {etapas === 1 ? 'etapa' : 'etapas'}{j.orcamento ? ` · ${reais(j.orcamento)}` : ''}</span>
                {j.por_que && <small className="pl-mut">{j.por_que}</small>}
                <button type="button" className="pl-x" aria-label={`Tirar ${j.titulo}`} onClick={() => tirar(a, b)} disabled={ocupado}><Icone n="fechar" t={16} /></button>
              </div>
            )
          })}
        </div>
      ))}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pl-acoes">
        <button type="button" className="pl-ir" onClick={escolherQuem} disabled={!total || ocupado}>{`Aprovar o plano (${total} ${total === 1 ? 'projeto' : 'projetos'})`}</button>
        <button type="button" className="pl-sec" onClick={() => void arquivarPlano(p).then(voltar)} disabled={ocupado}>Descartar</button>
      </div>
    </section>
  )
}

/* --------------------------------------------------------------- plano valendo (Cockpit) */
type Proj = { i: Item; programa: string; l: ReturnType<typeof lerProjeto>; ini: number; orc?: number }
function Valendo({ p, itens, eu, ir, extras }: { p: TPlano; itens: Item[]; eu: Membro; ir: (h: string) => void; extras?: ExtrasPlano }) {
  // Central da gestão (dono 22/12, Sala de Situação): três jeitos de ver o mesmo plano e o painel do projeto ao lado
  const [vista, setVista] = useState<'linha' | 'quadro' | 'lista'>('linha')
  const [selId, setSelId] = useState<string | null>(null)
  const doProjeto = extras?.projs.filter((x) => x.plano.id === p.id) ?? []
  const selG = doProjeto.find((x) => x.i.id === selId) ?? doProjeto.find((x) => x.l.e === 'pes') ?? doProjeto[0]
  const abrirProjeto = (id: string) => (extras ? setSelId(id) : ir('#item/' + id))
  const agora = Date.now()
  const projs: Proj[] = useMemo(() => {
    const ids = new Map<string, string>()
    for (const pr of Object.values(p.programas ?? {})) for (const id of Object.keys(pr.itens ?? {})) ids.set(id, pr.nome)
    return itens.filter((i) => ids.has(i.id) && i.status !== 'cancelado').map((i) => ({ i, programa: ids.get(i.id)!, l: lerProjeto(i, agora), ini: i.plano?.inicio ?? i.criado_em, orc: i.plano?.orcamento }))
  }, [p, itens, agora])
  // simular "e se": os prazos mudados ficam só aqui na tela até "Confirmar"
  const [simulando, setSimulando] = useState(() => { try { const v = sessionStorage.getItem('nt-plano-simular') === '1'; sessionStorage.removeItem('nt-plano-simular'); return v } catch { return false } })
  const [mud, setMud] = useState<Record<string, number>>({})
  const [gravando, setGravando] = useState(false)
  const [erro, setErro] = useState('')
  const [resumo, setResumo] = useState<string[] | null>(null)
  const [copiado, setCopiado] = useState(false)
  if (!projs.length) return <p className="pl-mut pl-vazio">Os projetos deste plano estão sendo criados ou foram cancelados.</p>
  const sim = simular(projs.map((x) => ({ id: x.i.id, titulo: x.i.titulo, inicio: x.ini, prazo: x.i.prazo, feito: x.l.feito })), p.prazo, mud, agora)
  const simDe = new Map(sim.projetos.map((y) => [y.id, y]))
  const prazoDe = (x: Proj) => (simulando ? simDe.get(x.i.id)!.prazo : x.i.prazo)
  // na simulação o projeto é lido de novo com o prazo novo (mesma conta de sempre, só a data muda)
  const leitura = (x: Proj) => (simulando && mud[x.i.id] ? lerProjeto({ ...x.i, prazo: mud[x.i.id] }, agora) : x.l)
  const media = (k: 'feito' | 'previsto') => Math.round(projs.reduce((s, x) => s + leitura(x)[k], 0) / projs.length)
  const orcTotal = projs.reduce((s, x) => s + (x.orc ?? 0), 0)
  const risco = projs.filter((x) => leitura(x).e !== 'bom').sort((a, b) => (leitura(b).atraso ?? 0) - (leitura(a).atraso ?? 0))
  const pior = risco[0]
  const ini = Math.min(...projs.map((x) => x.ini))
  const fim = Math.max(p.prazo, ...projs.map((x) => Math.max(x.i.prazo, prazoDe(x)))) + (simulando ? 60 * DIA : 0)
  const meses: number[] = []
  for (let d = new Date(new Date(ini).getFullYear(), new Date(ini).getMonth(), 1); d.getTime() <= fim; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) meses.push(d.getTime())
  if (meses.length > 1 && meses[0] < ini) meses.shift() // mês que começou antes do plano não encavala no seguinte
  const pos = (t: number) => `${Math.max(0, Math.min(100, ((t - ini) / (fim - ini || 1)) * 100))}%`
  const programas = [...new Set(projs.map((x) => x.programa))]
  const proximas = projs.flatMap((x) => {
    const e = listaCartoes(x.i.etapas).flatMap((c) => c.etapas).find((y) => !y.feito)
    return e ? [{ x, texto: e.texto }] : []
  }).sort((a, b) => (b.x.l.atraso ?? 0) - (a.x.l.atraso ?? 0)).slice(0, 3)
  const mudados = projs.filter((x) => mud[x.i.id] && mud[x.i.id] !== x.i.prazo)
  const sairSim = () => { setSimulando(false); setMud({}); setErro('') }
  const confirmar = async () => {
    setGravando(true); setErro('')
    try {
      for (const x of mudados) await registrar(x.i, eu, { tipo: 'comentario', texto: `Prazo mudado no Plano da gestão: de ${data(x.i.prazo)} para ${data(mud[x.i.id])}.`, de: x.i.prazo, para: mud[x.i.id] }, { prazo: mud[x.i.id] })
      sairSim()
    } catch (e) { setErro((e as Error).message || 'Não deu para gravar os prazos agora.') } finally { setGravando(false) }
  }
  const abrirResumo = () => {
    const prox = proximas[0]
    setCopiado(false)
    setResumo(resumoPlano(p.objetivo, p.prazo, projs.map((x) => ({ titulo: x.i.titulo, ...x.l })), prox && { texto: prox.texto, projeto: prox.x.i.titulo }, agora))
  }
  const copiar = () => { if (resumo) void navigator.clipboard?.writeText(resumo.join(' ')).then(() => setCopiado(true), () => setCopiado(false)) }
  const efeito = sim.folga >= 0
    ? `O objetivo fica pronto em ${data(sim.pronto)}, ${sim.folga} ${sim.folga === 1 ? 'dia' : 'dias'} antes do prazo.`
    : `O objetivo passa ${-sim.folga} ${sim.folga === -1 ? 'dia' : 'dias'} do prazo: fica pronto em ${data(sim.pronto)}.`
  return (
    <>
      <div className="pl-ferr" role="toolbar" aria-label="Ferramentas do plano">
        {extras && <span className="pl-vistas" role="tablist" aria-label="Jeito de ver">{(['linha', 'quadro', 'lista'] as const).map((v) => <button key={v} type="button" role="tab" aria-selected={vista === v} className={vista === v ? 'on' : ''} onClick={() => { setVista(v); if (v !== 'linha') setSimulando(false) }}>{v === 'linha' ? 'Linha do tempo' : v === 'quadro' ? 'Quadro' : 'Lista'}</button>)}</span>}
        <button type="button" className={'pl-sec' + (simulando ? ' on' : '')} aria-pressed={simulando} onClick={() => { setVista('linha'); if (simulando) sairSim(); else setSimulando(true) }}><Icone n="relogio" t={16} />{simulando ? 'Sair da simulação' : 'Simular "e se"'}</button>
        <button type="button" className="pl-sec" onClick={abrirResumo}><Icone n="documento" t={16} />Resumo para a reunião</button>
      </div>
      {resumo && (
        <section className="pl-painel pl-resumo" aria-label="Resumo para a reunião">
          <p className="pl-rot">RESUMO PARA A REUNIÃO · NOSSO TIME</p>
          {resumo.map((f, k) => <p key={k}>{f}</p>)}
          <div className="pl-acoes">
            <button type="button" className="pl-ir" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar o resumo'}</button>
            <button type="button" className="pl-sec" onClick={() => setResumo(null)}>Fechar</button>
          </div>
        </section>
      )}
      {simulando && (
        <div className={'pl-alerta pl-sim' + (sim.folga < 0 ? ' ruim' : '')} role="status" aria-live="polite">
          <Icone n="relogio" t={18} />
          <div><b>Simulação: nada é gravado até você confirmar</b><span>{mudados.length ? efeito : 'Arraste o fim da barra de um projeto para mudar o prazo e ver o efeito no objetivo.'}</span></div>
          {mudados.length > 0 && <div className="pl-acoes"><button type="button" className="pl-ir" onClick={() => void confirmar()} disabled={gravando} aria-busy={gravando}>{gravando ? 'Gravando…' : `Confirmar ${mudados.length} ${mudados.length === 1 ? 'prazo' : 'prazos'}`}</button><button type="button" className="pl-sec" onClick={() => setMud({})} disabled={gravando}>Desfazer</button></div>}
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="pl-kpis">
        <button type="button" className="pl-kpi" onClick={() => document.getElementById('pl-linha')?.scrollIntoView({ behavior: 'smooth' })}><small>FEITO</small><b className="pl-ouro">{media('feito')}%</b><span>devia estar em {media('previsto')}%</span></button>
        <button type="button" className="pl-kpi" onClick={() => document.getElementById('pl-fin')?.scrollIntoView({ behavior: 'smooth' })}><small>ORÇAMENTO PREVISTO</small><b className="pl-acento">{orcTotal ? reais(orcTotal) : '—'}</b><span>soma dos projetos deste objetivo</span></button>
        <button type="button" className="pl-kpi" onClick={() => document.getElementById('pl-linha')?.scrollIntoView({ behavior: 'smooth' })}><small>{simulando ? 'OBJETIVO PRONTO EM' : 'PROJETOS'}</small><b className={simulando ? (sim.folga < 0 ? 'pl-ruim' : 'pl-bom') : ''}>{simulando ? dataCurta(sim.pronto) : projs.length}</b><span>{simulando ? (sim.folga < 0 ? `${-sim.folga} dias depois do prazo` : `${sim.folga} dias de folga`) : `${programas.length} ${programas.length === 1 ? 'programa' : 'programas'}`}</span></button>
        <button type="button" className="pl-kpi" onClick={() => pior && ir(rotaItem(pior.i))} disabled={!pior}><small>EM RISCO</small><b className={risco.length ? 'pl-ruim' : 'pl-bom'}>{risco.length}</b><span>{risco.length ? 'atraso previsto' : 'todos no ritmo'}</span></button>
      </div>
      {pior && !simulando && (
        <button type="button" className="pl-alerta" onClick={() => ir(rotaItem(pior.i))}>
          <Icone n="alerta" t={18} />
          <div><b>Risco previsto pelo Nosso Time</b><span>{pior.l.atraso ? `No ritmo de hoje, ${pior.i.titulo} atrasa ${pior.l.atraso} ${pior.l.atraso === 1 ? 'dia' : 'dias'}.` : `${pior.i.titulo} está fora do ritmo.`} Feito {pior.l.feito}%, o previsto para hoje é {pior.l.previsto}%.</span></div>
          <Icone n="seta" t={16} />
        </button>
      )}
      <div className={extras ? 'pl-com-painel' : ''}>
      <div>
      {extras && vista === 'quadro' && <QuadroProjetos projs={doProjeto} sel={selG?.i.id ?? null} escolher={setSelId} />}
      {extras && vista === 'lista' && <ListaProjetos projs={doProjeto} sel={selG?.i.id ?? null} escolher={setSelId} />}
      {(!extras || vista === 'linha') && <div className="pl-grade">
        <section id="pl-linha" className={'pl-painel pl-linha' + (simulando ? ' simulando' : '')} aria-label="Linha do tempo">
          <div className="pl-meses"><span className="pl-rot">LINHA DO TEMPO</span><div>{meses.map((m) => <span key={m} style={{ left: pos(m) }}>{MES[new Date(m).getMonth()]}</span>)}</div></div>
          {programas.map((pr) => (
            <div key={pr}>
              <p className="pl-prog">{pr}</p>
              {projs.filter((x) => x.programa === pr).map((x) => {
                const l = leitura(x), pz = prazoDe(x), mexido = simulando && pz !== x.i.prazo
                const nome = <span className="pl-nome"><i className={'pl-bola e-' + l.e} /><b>{x.i.titulo}</b><small>{l.feito}% · prev. {l.previsto}%{mexido ? ` · prazo ${dataCurta(pz)}` : ''}</small></span>
                const trilho = (
                  <span className="pl-trilho">
                    {mexido && <span className="pl-barra pl-fantasma" style={{ left: pos(x.ini), width: `calc(${pos(x.i.prazo)} - ${pos(x.ini)})` }} />}
                    {!mexido && extras && (() => { const b = doProjeto.find((y) => y.i.id === x.i.id)?.base; return b && Math.abs(b - x.i.prazo) > DIA ? <span className="pl-barra pl-base" title={`Prazo combinado no começo: ${data(b)}`} style={{ left: pos(x.ini), width: `calc(${pos(b)} - ${pos(x.ini)})` }} /> : null })()}
                    <span className={'pl-barra' + (mexido ? ' mexida' : '')} style={{ left: pos(x.ini), width: `calc(${pos(pz)} - ${pos(x.ini)})` }}><span className={'pl-feito e-' + l.e} style={{ width: `${Math.max(4, l.feito)}%` }} /></span>
                  </span>
                )
                const est = <span className={'pl-est e-' + l.e}>{NOME_E[l.e]}{l.atraso ? ` · +${l.atraso}d` : ''}</span>
                if (!simulando) return (
                  <button key={x.i.id} type="button" className={'pl-linha-l' + (extras && selG?.i.id === x.i.id ? ' sel' : '')} onClick={() => abrirProjeto(x.i.id)} aria-label={`${x.i.titulo}: ${l.feito}% feito, previsto ${l.previsto}%, ${NOME_E[l.e]}`}>{nome}{trilho}{est}</button>
                )
                const min = Math.max(agora + DIA, x.ini + 7 * DIA)
                return (
                  <div key={x.i.id} className="pl-linha-l">
                    {nome}
                    <span className="pl-arrasto">
                      {trilho}
                      <input type="range" aria-label={`Prazo de ${x.i.titulo}`} aria-valuetext={data(pz)} min={min} max={fim} step={DIA} value={Math.min(fim, Math.max(min, pz))}
                        style={{ left: pos(min), width: `calc(100% - ${pos(min)})` }}
                        onChange={(e) => { const v = Number(e.target.value); setMud((m) => ({ ...m, [x.i.id]: v })) }} />
                    </span>
                    {est}
                  </div>
                )
              })}
            </div>
          ))}
          {simulando && <span className="pl-meta" style={{ left: `calc(var(--pl-nome) + (100% - var(--pl-nome) - var(--pl-est)) * ${(Math.max(0, Math.min(1, (p.prazo - ini) / (fim - ini || 1)))).toFixed(4)})` }}><i>prazo do objetivo</i></span>}
          <span className="pl-hoje" style={{ left: `calc(var(--pl-nome) + (100% - var(--pl-nome) - var(--pl-est)) * ${(Math.max(0, Math.min(1, (agora - ini) / (fim - ini || 1)))).toFixed(4)})` }}><i>hoje</i></span>
        </section>
        {!extras && <section id="pl-fin" className="pl-painel pl-fin" aria-label="Orçamento previsto por projeto">
          <p className="pl-rot">ORÇAMENTO PREVISTO POR PROJETO</p>
          {projs.map((x) => (
            <button key={x.i.id} type="button" className="pl-fin-l" onClick={() => ir(rotaItem(x.i))}>
              <b>{x.i.titulo}</b>
              <span className="pl-mut">{x.orc ? reais(x.orc) : 'sem orçamento previsto'} · prazo {dataCurta(prazoDe(x))}</span>
              <span className="pl-trilho2"><span style={{ width: `${orcTotal && x.orc ? Math.round((x.orc / orcTotal) * 100) : 0}%` }} /></span>
            </button>
          ))}
        </section>}
      </div>}
      {proximas.length > 0 && (
        <section className="pl-painel" aria-label="Próximas entregas">
          <p className="pl-rot">PRÓXIMAS ENTREGAS</p>
          <div className="pl-entregas">
            {proximas.map(({ x, texto }) => (
              <button key={x.i.id} type="button" className="pl-entrega" onClick={() => ir(rotaItem(x.i))}>
                <b>{texto}</b><span className="pl-mut">{x.i.titulo}</span>
                <span className="pl-entrega-p"><span>prazo {dataCurta(x.i.prazo)}</span><span className={'e-' + x.l.e}>{x.l.atraso ? `atrasa ${x.l.atraso} dias` : 'no ritmo'}</span></span>
              </button>
            ))}
          </div>
        </section>
      )}
      </div>
      {extras && selG && <aside className="pl-painel pl-lado" aria-label="Projeto selecionado"><PainelProjeto key={selG.i.id} x={selG} extras={extras} ir={ir} /></aside>}
      </div>
      {extras && <div className="pl-extras"><IndicadorObjetivo p={p} extras={extras} ir={ir} /><PromessasGestao extras={extras} /></div>}
    </>
  )
}

/* --------------------------------------------------------------- tela */
export function PlanoTela({ eu, itens, nomeOrg, ir, embutido, extras, membros = [], topo = false }: { eu: Membro; membros?: Membro[]; topo?: boolean; itens: Item[]; nomeOrg: string; ir: (h: string) => void; embutido?: boolean; extras?: ExtrasPlano }) {
  const [planos, setPlanos] = useState<TPlano[] | null>(null)
  // a Situação da Central abre o objetivo tocado direto aqui
  const [sel, setSel] = useState(() => { try { const v = sessionStorage.getItem('nt-plano-sel') ?? ''; sessionStorage.removeItem('nt-plano-sel'); return v } catch { return '' } })
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => escutarPlanos(setPlanos), [])
  const ativos = (planos ?? []).filter((p) => p.estado !== 'arquivado')
  const p = ativos.find((x) => x.id === sel) ?? ativos[0]
  const montar = async (objetivo: string, prazo: number, pid?: string) => {
    setOcupado(true); setErro('')
    try { const r = await montarPlano(objetivo, prazo, pid); setSel(r.pid) } catch (x) { setErro((x as Error).message) } finally { setOcupado(false) }
  }
  return (
    <div className={'pl' + (embutido ? ' pl-embutido' : '')} data-tela="plano">
      <header className="pl-cab">
        <div>
          <small className="pl-sup">PLANO DA GESTÃO · {nomeOrg.toUpperCase()}</small>
          <h1>{p ? p.objetivo : 'Objetivos, programas e projetos'}</h1>
          {p && <span className="pl-mut">até {data(p.prazo)} · {Math.max(0, Math.ceil((p.prazo - Date.now()) / DIA))} dias</span>}
        </div>
        <Compositor montar={(o, d) => void montar(o, d)} ocupado={ocupado} />
      </header>
      {ativos.length > 1 && (
        <div className="pl-objs" role="tablist" aria-label="Objetivos">
          {ativos.map((x) => <button key={x.id} type="button" role="tab" aria-selected={x.id === p?.id} className={x.id === p?.id ? 'on' : ''} onClick={() => setSel(x.id)}>{x.objetivo}</button>)}
        </div>
      )}
      {erro && <p className="erro" role="alert">{erro}</p>}
      {planos === null ? <p className="pl-mut pl-vazio">Carregando…</p>
        : !p ? (
          <div className="pl-painel pl-vazio-c">
            <Icone n="alvo" t={28} />
            <b>Escreva o primeiro objetivo da gestão</b>
            <span className="pl-mut">Por exemplo: "reduzir a fila da mamografia em 6 meses". O Nosso Time propõe os programas, os projetos e as etapas; você aprova antes de valer.</span>
          </div>
        )
        : p.estado === 'montando' ? <div className="pl-painel pl-vazio-c"><span className="pl-pulso" aria-hidden="true" /><b>O Nosso Time está montando o plano…</b><span className="pl-mut">Leva menos de um minuto. Pode sair desta tela.</span></div>
        : p.estado === 'erro' ? <div className="pl-painel pl-vazio-c"><b>{p.erro || 'Não deu para montar o plano agora.'}</b><button type="button" className="pl-ir" onClick={() => void montar(p.objetivo, p.prazo, p.id)} disabled={ocupado}>Tentar de novo</button></div>
        : p.estado === 'proposta' ? <Proposta key={p.id + p.em} p={p} eu={eu} membros={membros} topo={topo} voltar={() => setSel(p.id)} />
        : <Valendo key={p.id} p={p} itens={itens} eu={eu} ir={ir} extras={extras} />}
    </div>
  )
}
