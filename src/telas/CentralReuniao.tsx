/*
 * Central, aba Reunião (dono 23/12, Modelo A). A pauta vem pronta, do mais grave ao menos, com o que a pessoa levou por conta
 * própria no começo. Cada assunto se apresenta na tela inteira, um por vez. Decisão da reunião não é função nova: é um comando
 * com responsável e prazo (chega para a pessoa como sempre), marcado com da_reuniao; por isso a tela sabe sozinha se foi cumprida.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { ORG } from '../lib/firebase'
import { criarItem, criarReuniao, mudarReuniao, escutarComandosFora, escutarSecretarias, escutarSecretariosDe, type SecretarioInst } from '../lib/dados'
import { doCampo, paraCampo, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { DIA, riscosDe, type ProjetoG } from '../lib/gestao'
import { cobrancaPronta, diasSemNovidade, ehMonitoramento, fasesNoTempo, lerDecisao, montarPauta, porQue, separarDecisoes, situacaoProjeto } from '../lib/arvore'
import { Barra, Fases } from './CentralArvore'
import { CabeNaTela } from './CabeNaTela'
import { Paginas, useTelaFixa } from './TelaFixa'
import './central-arvore.css'

const curta = (t: number) => new Date(t).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '')
const quando = (t: number) => { const d = new Date(t); return `${d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` }
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
const isoLocal = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString().slice(0, 10)

type Fora = Item & { org?: string; org_nome?: string }
export function CentralReuniao({ eu, projs, itens, reunioes, membros, ir, topo, exemplo }: { eu: Membro; projs: ProjetoG[]; itens: Item[]; reunioes: Reuniao[]; membros: Membro[]; ir: (h: string) => void; topo: boolean; exemplo: boolean }) {
  const agora = Date.now()
  const doPlano = reunioes.filter(ehMonitoramento)
  // a reunião de hoje continua sendo "a reunião" até o fim do dia
  const d0 = new Date(agora); d0.setHours(0, 0, 0, 0)
  const proxima = doPlano.filter((r) => r.status !== 'encerrada' && (r.status === 'ativa' || r.quando >= d0.getTime())).sort((a, b) => a.quando - b.quando)[0]
  const ultima = doPlano.filter((r) => r.status === 'encerrada' && r.id !== proxima?.id).sort((a, b) => b.quando - a.quando)[0]
  const pauta = useMemo(() => montarPauta(projs, riscosDe(projs), ultima?.quando ?? 0), [projs, ultima?.quando])
  const fixa = useTelaFixa()
  const [k, setK] = useState(0)
  const [tela, setTela] = useState(false)
  const [data, setData] = useState<string | null>(null)
  const [marcando, setMarcando] = useState(false)
  const [erro, setErro] = useState('')
  // o topo decide com os secretários: eles entram na lista, e o que foi mandado para a pasta deles volta para cá
  const [secs, setSecs] = useState<{ org: string; nome: string }[]>([])
  const [secretarios, setSecretarios] = useState<SecretarioInst[]>([])
  const [fora, setFora] = useState<Fora[]>([])
  const deFora = topo && !exemplo
  useEffect(() => (deFora ? escutarSecretarias((l) => setSecs(l.filter((s) => s.org !== ORG))) : undefined), [deFora])
  useEffect(() => (secs.length ? escutarSecretariosDe(secs, (l) => setSecretarios(l)) : undefined), [secs])
  useEffect(() => (secs.length ? escutarComandosFora(eu.id, secs, setFora) : undefined), [secs, eu.id])
  const dec = separarDecisoes<Fora>([...itens, ...fora], agora)
  const x = pauta[Math.min(k, pauta.length - 1)]
  const cumpridas = dec.antes.filter((i) => lerDecisao(i, agora).k === 'cumprida').length
  const texto = pauta.map((y, n) => `${n + 1}. ${y.i.titulo}: ${porQue(y).causa} ${porQue(y).seNada}${y.i.responsavel_nome ? ` (responde: ${y.i.responsavel_nome})` : ''}`).join('\n')
  // o dia e a hora são de quem chama a reunião (dono 23/12 19h30): o campo abre vazio, sem sugestão nossa
  const marcar = async () => {
    setErro('')
    const q = data ? doCampo(data) : NaN
    if (!(q > Date.now())) { setErro(data ? 'Escolha um dia e uma hora que ainda não passaram.' : 'Escolha o dia e a hora.'); return }
    setMarcando(true)
    try {
      if (proxima) await mudarReuniao(proxima.id, { quando: q })
      else await criarReuniao(eu, { assunto: 'Reunião de monitoramento dos projetos', pauta: `Pauta montada pelo Nosso Time, do mais grave ao menos:\n${texto}`, quando: q, local: '', link: '' }, [])
      setData(null)
    } catch (e) { setErro((e as Error).message || 'Não deu para marcar agora.') } finally { setMarcando(false) }
  }
  const noDia = data ? reunioes.filter((r) => r.status !== 'encerrada' && r.id !== proxima?.id && (r.criador === eu.id || (r.participantes?.[eu.id] && r.participantes[eu.id].status !== 'recusado')) && paraCampo(r.quando).slice(0, 10) === data.slice(0, 10)).sort((a, b) => a.quando - b.quando) : []
  const pessoas = useMemo(() => [...membros.filter((m) => m.ativo && m.id !== eu.id && !m.dono).map((m) => ({ m, org: undefined as string | undefined, r: m.nome })), ...secretarios.filter((m) => m.id !== eu.id).map((m) => ({ m: m as Membro, org: m.org as string | undefined, r: `${m.nome}, ${m.org_nome}` }))], [membros, secretarios, eu.id])
  return (
    <div className="ca-reun" inert={exemplo}>
      <section className="gs-card ca-reun-p" aria-label="Pauta">
        <h2>Pauta</h2>
        <p className="gs-mut">{proxima ? `Reunião marcada: ${quando(proxima.quando)}.` : 'Do mais grave ao menos.'}</p>
        {!pauta.length && <p className="gs-mut">Nenhum projeto fora do ritmo. Para tratar de um projeto mesmo assim, toque em “Levar à reunião” na aba Gestão.</p>}
        <Paginas niveis={1} ver={x?.i.id} nome="Páginas da pauta"><ol>{pauta.map((y, n) => { const s = situacaoProjeto(y, agora); return <li key={y.i.id}><button type="button" className={y === x ? 'on' : ''} aria-current={y === x ? 'true' : undefined} onClick={() => setK(n)}><i>{n + 1}</i><span><b>{y.i.titulo}</b><small className={'e-' + s.e}>{s.t}{y.i.plano?.pauta && y.i.plano.pauta.em > (ultima?.quando ?? 0) ? `, levado por ${y.i.plano.pauta.por}` : ''}</small></span></button></li> })}</ol></Paginas>
        {data !== null && <form className="ca-marcar" onSubmit={(e) => { e.preventDefault(); void marcar() }}>
          <label>Dia e hora<input type="datetime-local" value={data} min={paraCampo(agora)} onChange={(e) => { setData(e.target.value); setErro('') }} autoFocus required /></label>
          {noDia.length > 0 && <p className="gs-mut">Nesse dia você já tem: {noDia.map((r) => `${hora(r.quando)}, ${r.assunto}`).join('; ')}.</p>}
          <div className="ca-acoes"><button className="gs-prim" disabled={marcando} aria-busy={marcando}>{marcando ? 'Salvando…' : proxima ? 'Salvar' : 'Marcar'}</button><button type="button" className="gs-link" onClick={() => { setData(null); setErro('') }}>Cancelar</button></div>
        </form>}
        {erro && <p className="erro" role="alert">{erro}</p>}
        {data === null && <div className="ca-acoes">
          {proxima ? <><button type="button" className="gs-sec" onClick={() => ir('#reuniao/' + proxima.id)}>Abrir a reunião e a ata</button>{proxima.criador === eu.id && proxima.status !== 'ativa' && <button type="button" className="gs-link" onClick={() => setData(paraCampo(proxima.quando))}>Mudar dia e hora</button>}</>
            : <button type="button" className="gs-sec" onClick={() => setData('')} disabled={!pauta.length}>Marcar reunião</button>}
          {ultima && <button type="button" className="gs-link" onClick={() => ir('#reuniao/' + ultima.id)}>Ata da última, {curta(ultima.quando)}</button>}
        </div>}
      </section>
      <section className="gs-card ca-reun-a" aria-label="Assunto">
        {x ? <><div className="ca-reun-topo"><span className="gs-mut">Assunto {pauta.indexOf(x) + 1} de {pauta.length}</span><button type="button" className="gs-prim" onClick={() => setTela(true)}><Icone n="tv" t={16} />Apresentar na tela</button></div>
          {fixa ? <CabeNaTela key={x.i.id}><Assunto x={x} /></CabeNaTela> : <Assunto x={x} />}
          <div className="ca-reun-n"><button type="button" className="gs-sec" disabled={x === pauta[0]} onClick={() => setK(pauta.indexOf(x) - 1)}>Anterior</button><button type="button" className="gs-sec" disabled={x === pauta[pauta.length - 1]} onClick={() => setK(pauta.indexOf(x) + 1)}>Próximo</button></div></>
          : <div className="gs-vazio-c"><Icone n="alvo" t={30} /><b>Tudo no ritmo</b><span className="gs-mut">Quando um projeto sair do ritmo, ele entra aqui sozinho.</span></div>}
      </section>
      <div className="ca-reun-d">
        <section className="gs-card" aria-label="Decidido hoje">
          <h2>Decidido hoje</h2>
          {!dec.hoje.length && <p className="gs-mut">Escreva o que ficou decidido. Vira um comando para o responsável, com prazo.</p>}
          {dec.hoje.length > 0 && <Paginas niveis={0} nome="Páginas do que foi decidido hoje">{dec.hoje.map((i) => <Decisao key={i.id} i={i} ir={ir} />)}</Paginas>}
          <Decidir eu={eu} pessoas={pessoas} sobre={x} reuniao={proxima} />
        </section>
        <section className="gs-card" aria-label="Prometido antes">
          <h2>Prometido antes</h2>
          {dec.antes.length > 0 && <p className="gs-mut">{cumpridas} de {dec.antes.length} {cumpridas === 1 ? 'cumprida' : 'cumpridas'}.</p>}
          {!dec.antes.length && <p className="gs-mut">As decisões das reuniões passadas aparecem aqui, com o que foi cumprido e o que venceu.</p>}
          {dec.antes.length > 0 && <Paginas niveis={0} nome="Páginas do que foi prometido antes">{dec.antes.slice(0, 12).map((i) => <Decisao key={i.id} i={i} ir={ir} />)}</Paginas>}
        </section>
      </div>
      {tela && x && <Apresentar pauta={pauta} k={pauta.indexOf(x)} mudar={setK} fechar={() => setTela(false)} />}
    </div>
  )
}

function Decisao({ i, ir }: { i: Fora; ir: (h: string) => void }) {
  const s = lerDecisao(i), quem = i.responsavel_nome || Object.values(i.participantes ?? {})[0]?.nome || 'sem responsável'
  return <button type="button" className="ca-linha ca-dec" onClick={() => ir(i.org ? `#fora/${i.org}/${i.id}` : '#item/' + i.id)}><span><b>{i.titulo}</b><small>{quem}, até {curta(i.prazo)}</small></span><em className={'e-' + s.e}>{s.t}</em></button>
}

function Decidir({ eu, pessoas, sobre, reuniao }: { eu: Membro; pessoas: { m: Membro; org?: string; r: string }[]; sobre?: ProjetoG; reuniao?: Reuniao }) {
  const [t, setT] = useState('')
  const [quem, setQuem] = useState('')
  const [ate, setAte] = useState(() => isoLocal(Date.now() + 7 * DIA))
  const [ocupado, setOcupado] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; t: string } | null>(null)
  const p = pessoas.find((y) => (y.org ?? '') + '/' + y.m.id === quem)
  const prazo = ate ? new Date(ate + 'T18:00:00').getTime() : 0
  const ok = t.trim().length >= 5 && Boolean(p) && prazo > Date.now()
  const guardar = async () => {
    if (!ok || !p || ocupado) return
    setOcupado(true); setMsg(null)
    try {
      await criarItem(eu, { tipo: 'comando', nivel: 'normal', formato: 'simples', titulo: t.trim().slice(0, 120), descricao: `Decidido na reunião de monitoramento${sobre ? `, sobre ${sobre.i.titulo}` : ''}.${t.trim().length > 120 ? '\n' + t.trim() : ''}`, prazo, responsaveis: [p.m.id],
        da_reuniao: { ...(reuniao ? { id: reuniao.id, assunto: reuniao.assunto } : {}), em: Date.now(), ...(sobre ? { sobre: sobre.i.id } : {}) } }, [p.m], [], p.org)
      setMsg({ ok: true, t: `Enviado para ${p.m.nome}.` }); setT('')
    } catch (e) { setMsg({ ok: false, t: (e as Error).message || 'Não deu para guardar agora.' }) } finally { setOcupado(false) }
  }
  return (
    <form className="ca-decidir" onSubmit={(e) => { e.preventDefault(); void guardar() }}>
      <textarea rows={2} aria-label="O que foi decidido" placeholder="O que foi decidido" value={t} onChange={(e) => setT(e.target.value)} maxLength={600} disabled={ocupado} />
      <div><select aria-label="Responsável" value={quem} onChange={(e) => setQuem(e.target.value)} disabled={ocupado}><option value="">Quem vai fazer</option>{pessoas.map((y) => <option key={(y.org ?? '') + y.m.id} value={(y.org ?? '') + '/' + y.m.id}>{y.r}</option>)}</select>
        <input type="date" aria-label="Até quando" value={ate} min={isoLocal(Date.now())} onChange={(e) => setAte(e.target.value)} disabled={ocupado} /></div>
      {msg && <p className={msg.ok ? 'ca-aviso' : 'erro'} role="status">{msg.t}</p>}
      <button type="submit" className="gs-prim" disabled={!ok || ocupado} aria-busy={ocupado}>{ocupado ? 'Enviando…' : 'Guardar e avisar'}</button>
    </form>
  )
}

/** Um assunto: os números grandes, por que está assim, o que acontece se nada mudar e o que perguntar. */
function Assunto({ x }: { x: ProjetoG }) {
  const agora = Date.now(), s = situacaoProjeto(x, agora), pq = porQue(x, agora), fases = fasesNoTempo(x, agora)
  return (
    <div className="ca-ass">
      <h3>{x.i.titulo}</h3>
      <p className="gs-mut">{x.plano.objetivo}</p>
      <div className="ca-ass-n"><div><strong className={'e-' + s.e}>{x.l.feito}%</strong><small>feito</small></div><div><strong>{x.l.previsto}%</strong><small>devia estar hoje</small></div><Barra feito={x.l.feito} devia={x.l.previsto} e={s.e} /></div>
      {fases.length > 0 && <Fases x={x} fases={fases} agora={agora} atraso={x.l.atraso ?? 0} />}
      <div className="ca-ass-3">
        <div><small>Por que está assim</small><p>{pq.causa}</p></div>
        <div><small>Se nada mudar</small><p>{pq.seNada ? <b className={'e-' + pq.e}>{pq.seNada.replace(/^Se nada mudar, t/, 'T')}</b> : 'Termina no prazo.'}</p></div>
        <div><small>Pergunte a {(x.i.responsavel_nome ?? 'quem responde').split(/[ ,(]/)[0] || 'quem responde'}</small><p>{pergunta(x)}</p></div>
      </div>
    </div>
  )
}
const pergunta = (x: ProjetoG) => { const p = cobrancaPronta(x).match(/[^.]*\?$/)?.[0].trim() ?? ''; return diasSemNovidade(x) > 7 ? `Por que não há notícia? ${p}` : p }

/** Tela inteira para mostrar na reunião: um assunto por vez, com as setas do teclado; Esc fecha. */
function Apresentar({ pauta, k, mudar, fechar }: { pauta: ProjetoG[]; k: number; mudar: (n: number) => void; fechar: () => void }) {
  const ir = useCallback((n: number) => mudar(Math.max(0, Math.min(pauta.length - 1, n))), [mudar, pauta.length])
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar(); else if (e.key === 'ArrowRight' || e.key === 'PageDown') ir(k + 1); else if (e.key === 'ArrowLeft' || e.key === 'PageUp') ir(k - 1) }
    addEventListener('keydown', f); return () => removeEventListener('keydown', f)
  }, [k, ir, fechar])
  // fora da Central, para cobrir a tela toda em qualquer navegador
  return createPortal(
    <div className="ca-tela ca" role="dialog" aria-modal="true" aria-label="Apresentação da reunião">
      <header><span>Assunto {k + 1} de {pauta.length}</span><button type="button" className="gs-sec" autoFocus onClick={fechar}><Icone n="fechar" t={16} />Fechar</button></header>
      <main><CabeNaTela key={k}><Assunto x={pauta[k]} /></CabeNaTela></main>
      <footer><button type="button" className="gs-sec" disabled={k === 0} onClick={() => ir(k - 1)}>Anterior</button><button type="button" className="gs-prim" disabled={k === pauta.length - 1} onClick={() => ir(k + 1)}>Próximo</button></footer>
    </div>, document.body)
}
