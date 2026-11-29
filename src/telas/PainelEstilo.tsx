import { useEffect, useState } from 'react'
import { onValue, push, remove } from 'firebase/database'
import { no } from '../lib/firebase'
import { atrasado, ehNucleo, falta, fechado, nomeFormato, numeros, percentual, type Item, type Membro, type Reuniao } from '../lib/modelo'
import { guardarDestaque } from '../lib/visual'
import { iniciais, useAcao } from '../ui'

/*
 * Painel premium (29/11/2026). Três estilos, escolhidos em Configurações (modelo de layout):
 *  4 Noite (padrão), 5 Cartão premium, 6 Briefing. Vale para todos os perfis (Secretário, Gabinete, Assessoria, Setor).
 *  Embaixo do topo de cada estilo seguem os blocos de sempre (reuniões, radar, chamados, Time Operação…)
 *  e "Meus blocos", que o ADM monta (câmeras, painéis, links).
 */

export type EstiloPainel = 'noite' | 'cartao' | 'briefing'
export const estiloDoModelo = (m: string): EstiloPainel | null => (m === '4' ? 'noite' : m === '5' ? 'cartao' : m === '6' ? 'briefing' : null)

const FUSO = 3 * 3600e3
const diaDe = (ms: number) => new Date(ms - FUSO).toISOString().slice(0, 10)
const primeiroNome = (n: string) => (n || '').trim().split(/\s+/)[0] || n

type P = { eu: Membro; itens: Item[]; membros: Membro[]; online: Set<string>; reunioes: Reuniao[]; ir: (h: string) => void; veTudo: boolean; pendentes: number; titulo: string
  /** Convocações que pedem resposta: aparecem dentro de "Precisa de você", como no modelo aprovado. */
  convocacoes?: React.ReactNode }

/** Os itens que o topo já mostra em "Precisa de você" (a lista de baixo não repete). */
export const destaquesDoTopo = (itens: Item[], agora = Date.now()) => contas(itens, agora).prioridades.slice(0, 3).map((i) => i.id)

function contas(itens: Item[], agora: number) {
  const n = numeros(itens, agora)
  const fim = (i: Item) => i.fechamento?.em ?? 0
  const semana = itens.filter((i) => i.status === 'resolvido' && fim(i) > agora - 7 * 86400e3)
  const dias = Array.from({ length: 7 }, (_, k) => diaDe(agora - (6 - k) * 86400e3))
  const serie = dias.map((d) => semana.filter((i) => diaDe(fim(i)) === d).length)
  const ant = itens.filter((i) => i.status === 'resolvido' && fim(i) > agora - 14 * 86400e3 && fim(i) <= agora - 7 * 86400e3).length
  const prioridades = itens.filter((i) => !fechado(i) && (i.nivel === 'urgente' || atrasado(i, agora)))
    .sort((a, b) => Number(atrasado(b, agora)) - Number(atrasado(a, agora)) || Number(b.nivel === 'urgente') - Number(a.nivel === 'urgente') || a.prazo - b.prazo)
  return { ...n, semana: semana.length, serie, ant, prioridades }
}

function Anel({ pct, tam = 132, cor = ['#1F4FD1', '#4FB3F2'] }: { pct: number; tam?: number; cor?: [string, string] }) {
  const r = tam / 2 - 10, C = 2 * Math.PI * r, id = 'pe' + cor[1].slice(1)
  return (
    <svg viewBox={`0 0 ${tam} ${tam}`} width={tam} height={tam} className="pe-anel">
      <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={cor[0]} /><stop offset="1" stopColor={cor[1]} /></linearGradient></defs>
      <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="currentColor" strokeOpacity=".1" strokeWidth="11" />
      {pct > 0 && <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={`url(#${id})`} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${(C * Math.min(100, pct)) / 100} ${C}`} transform={`rotate(-90 ${tam / 2} ${tam / 2})`} className="pe-arco" />}
    </svg>
  )
}

function Faixa({ vals }: { vals: number[] }) {
  const max = Math.max(1, ...vals), w = 350, h = 44
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * w, h - 4 - (v / max) * (h - 10)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="pe-faixa">
      <defs><linearGradient id="pef" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".35" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill="url(#pef)" /><path d={d} fill="none" stroke="currentColor" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

function Prioridade({ i, n, ir, agora }: { i: Item; n?: number; ir: (h: string) => void; agora: number }) {
  const atr = atrasado(i, agora)
  const quem = i.responsavel_nome || Object.values(i.participantes ?? {}).map((p) => primeiroNome(p.nome)).join(', ')
  return (
    <button className={'pe-pri ' + (atr ? 'atr' : 'urg')} onClick={() => ir('#item/' + i.id)}>
      {n != null && <span className="pe-num">{n}</span>}
      <span className="pe-pri-t">
        <small>{atr ? falta(i.prazo, agora).toUpperCase() : 'URGENTE · ' + falta(i.prazo, agora).toUpperCase()}</small>
        <b>{i.titulo}</b>
        <em>{nomeFormato(i)}{quem ? ' · ' + quem : ''}{i.formato !== 'simples' ? ` · ${percentual(i)}%` : ''}</em>
      </span>
      <span className="pe-pri-acao">{atr ? '✍️ Cobrar' : 'Abrir'}</span>
    </button>
  )
}

export function TopoPainel({ eu, itens, membros, online, reunioes, ir, veTudo, pendentes, titulo, estilo, convocacoes }: P & { estilo: EstiloPainel }) {
  const agora = Date.now()
  const c = contas(itens, agora)
  const hora = Number(new Date(agora - FUSO).getUTCHours())
  const saud = hora < 12 ? 'Bom dia' : hora < 18 ? 'Boa tarde' : 'Boa noite'
  const nome = eu.tipo === 'setor' ? `${eu.setor_nome ?? ''} · ${primeiroNome(eu.nome)}` : primeiroNome(eu.nome)
  const dataTxt = new Date(agora).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'long', day: 'numeric', month: 'long' })
  const precisa = pendentes + Math.min(3, c.prioridades.length)
  const on = membros.filter((m) => m.ativo && online.has(m.id) && m.id !== eu.id)
  const hoje = diaDe(agora)
  const agenda = reunioes.filter((r) => r.status !== 'encerrada' && diaDe(r.quando) >= hoje && r.quando > agora - 3 * 3600e3).sort((a, b) => a.quando - b.quando).slice(0, 3)
  const variacao = c.ant ? Math.round(((c.semana - c.ant) / c.ant) * 100) : 0
  const papel = ehNucleo(eu.tipo) ? titulo : eu.setor_nome || 'Setor'

  // guarda o destaque para a tela de Atualizar "Destaque do dia"
  useEffect(() => {
    guardarDestaque({ numero: String(c.semana), rotulo: c.semana === 1 ? 'entrega na semana' : 'entregas na semana', texto: variacao > 0 ? `Sua equipe está ${variacao}% mais rápida que na semana passada.` : c.atrasados ? `${c.atrasados} ${c.atrasados === 1 ? "atrasado espera" : "atrasados esperam"} por você.` : 'Tudo dentro do prazo. Continue assim!', nome: primeiroNome(eu.nome) })
  }, [c.semana, variacao, c.atrasados, eu.nome])

  const lista = c.prioridades.slice(0, 3)
  /** Tudo no topo é tocável: cada número abre a lista por trás dele. */
  const vai = (h: string) => ({
    role: 'button' as const, tabIndex: 0, className: 'pe-clic',
    onClick: () => ir(h),
    onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ir(h) } },
  })
  const Online = () => on.length ? (
    <div className="pe-online">{on.slice(0, 6).map((m) => <button key={m.id} className="pe-av" onClick={() => ir('#chat/' + m.id)}><i>{iniciais(m.nome)}</i>{primeiroNome(m.nome)}</button>)}{on.length > 6 && <button className="pe-av" onClick={() => ir('#chat')}><i>+{on.length - 6}</i>mais</button>}</div>
  ) : <p className="dica">Ninguém online agora.</p>

  if (estilo === 'cartao') return (
    <div className="pe pe-cartao">
      <p className="pe-ola">{saud},<b>{papel === 'Secretário' || papel === 'Prefeito' ? `${papel} ${primeiroNome(eu.nome)}` : nome}</b></p>
      <div {...vai('#caixa/abertos')} className="pe-cx pe-clic">
        <div className="pe-cx-t"><span>{veTudo ? 'RITMO DA SECRETARIA' : 'MEU RITMO'} · SEMANA</span><i /></div>
        <b>{c.pct}<sup>%</sup></b>
        <p>das demandas dentro do prazo{variacao ? ` · ${variacao > 0 ? '▲' : '▼'} ${Math.abs(variacao)}% de entregas` : ''}</p>
        <div className="pe-chips"><span {...vai('#caixa/fechados')} onClick={(e) => { e.stopPropagation(); ir('#caixa/fechados') }}>{c.semana} entregas</span><span>{c.andamento} em andamento</span></div>
      </div>
      <div className="pe-grade">
        <button onClick={() => ir('#caixa/atrasados')}><i className="v">⏰</i><span><b className="verm">{c.atrasados}</b>Atrasados</span></button>
        <button onClick={() => ir('#caixa/abertos')}><i className="a">◔</i><span><b>{c.andamento - c.atrasados}</b>Em andamento</span></button>
        <button onClick={() => ir('#chat')}><i className="g">●</i><span><b>{on.length}</b>Online agora</span></button>
        <button onClick={() => ir('#reunioes')}><i className="o">◷</i><span><b>{agenda.length}</b>Reuniões</span></button>
      </div>
      {!agenda.length && convocacoes}
      {agenda.length > 0 && <><div className="pe-sec"><h3>Sua agenda</h3><a href="#reunioes">Reuniões ›</a></div>
        <div className="pe-agenda">{agenda.map((r) => <button key={r.id} onClick={() => ir('#reuniao/' + r.id)}><time>{new Date(r.quando - FUSO).toISOString().slice(11, 16)}</time><span><b>{r.assunto}</b><small>{diaDe(r.quando) === hoje ? 'hoje' : new Date(r.quando).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', weekday: 'short', day: 'numeric' })}{r.local ? ' · ' + r.local : r.link ? ' · online' : ''} · {r.criador_nome}</small></span>{r.participantes?.[eu.id]?.status === 'convidado' ? <em className="pe-ciente">{r.criador_tipo === 'secretario' ? 'Ciente' : 'Responder'}</em> : <em>Ver</em>}</button>)}</div></>}
      <div className="pe-sec"><h3>Equipe online</h3><a href="#chat">Chat ›</a></div><Online />
      {lista.length > 0 && <><div className="pe-sec"><h3>Pedem sua atenção</h3><a href="#caixa/atrasados">Caixa ›</a></div>{lista.map((i) => <Prioridade key={i.id} i={i} ir={ir} agora={agora} />)}</>}
    </div>
  )

  if (estilo === 'briefing') return (
    <div className="pe pe-brief">
      <h1 {...vai(precisa ? '#caixa/atrasados' : '#caixa/abertos')} className="pe-big pe-clic">{saud}, <b>{primeiroNome(eu.nome)}</b>.<br />{precisa ? <><em>{precisa === 1 ? '1 coisa' : `${precisa} coisas`}</em> {precisa === 1 ? 'precisa' : 'precisam'} de você agora.</> : <>Tudo em dia por aqui. <em>Bom trabalho.</em></>}</h1>
      <p className="pe-data">{dataTxt} · {papel}</p>
      {convocacoes}
      {lista.map((i, k) => <Prioridade key={i.id} i={i} n={k + 1} ir={ir} agora={agora} />)}
      <div className="pe-lbl"><span>{veTudo ? 'Pulso da secretaria' : 'Meu pulso'}</span><span>semana</span></div>
      <div className="pe-pulso">
        <div {...vai('#caixa/abertos')}><Anel pct={c.pct} tam={70} /><b>{c.pct}%</b><span>no prazo</span></div>
        <div {...vai('#caixa/fechados')}><Anel pct={Math.min(100, c.semana * 5)} tam={70} cor={['#18a36a', '#4fe3a1']} /><b>{c.semana}</b><span>entregas</span></div>
        <div {...vai('#caixa/atrasados')}><Anel pct={c.andamento ? Math.min(100, (c.atrasados / c.andamento) * 100) : 0} tam={70} cor={['#b5841f', '#f3d27a']} /><b>{c.atrasados}</b><span>atrasados</span></div>
      </div>
      <div {...vai('#chat')} className="pe-lbl pe-clic"><span>Equipe online</span><span>{on.length}</span></div><Online />
    </div>
  )

  // Noite (padrão)
  return (
    <div className="pe pe-noite">
      <p className="pe-ola">{saud}, <b>{nome}</b><small>{dataTxt}{precisa ? ` · ${precisa} ${precisa === 1 ? 'coisa pede' : 'coisas pedem'} você` : ' · tudo em dia'}</small></p>
      <div className="pe-heroi">
        <div {...vai('#caixa/abertos')} className="pe-anel-c pe-clic"><Anel pct={c.pct} /><span><b>{c.pct}<sup>%</sup></b>no prazo</span></div>
        <div className="pe-st">
          <button onClick={() => ir('#caixa/atrasados')}><span>Atrasados</span><b className="verm">{c.atrasados}</b></button>
          <button onClick={() => ir('#caixa/abertos')}><span>Em andamento</span><b>{c.andamento}</b></button>
          <button onClick={() => ir('#caixa/fechados')}><span>Entregas na semana</span><b className="verde">{c.semana}</b></button>
        </div>
      </div>
      <div {...vai('#caixa/fechados')} className="pe-lbl pe-clic"><span>Entregas nos últimos 7 dias</span>{variacao !== 0 && <span className="az">{variacao > 0 ? '+' : ''}{variacao}%</span>}</div>
      <div {...vai('#caixa/fechados')} className="pe-faixa-c pe-clic"><Faixa vals={c.serie} /></div>
      {(lista.length > 0 || pendentes > 0) && <><div {...vai('#caixa/atrasados')} className="pe-lbl pe-clic"><span>Precisa de você agora</span><span className="verm">{precisa}</span></div>{convocacoes}{lista.map((i) => <Prioridade key={i.id} i={i} ir={ir} agora={agora} />)}</>}
      <div {...vai('#chat')} className="pe-lbl pe-clic"><span>Equipe online</span><span className="verde">● {on.length}</span></div><Online />
    </div>
  )
}

/* ------------------------------------------------------------------ Meus blocos (câmeras, painéis, links) */

export type Bloco = { id: string; titulo: string; url: string; tipo: 'video' | 'pagina' | 'link'; quem: 'todos' | 'nucleo'; criado_em: number }

/** Só endereços https. YouTube vira o link de incorporar. Nunca guarda senha: só links oficiais de compartilhamento. */
export function urlSegura(u: string): string {
  try {
    const x = new URL(u.trim())
    if (x.protocol !== 'https:' || x.username || x.password) return ''
    if (/(^|\.)youtube\.com$/.test(x.hostname) && x.searchParams.get('v')) return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.searchParams.get('v')!)}?autoplay=1&mute=1`
    if (x.hostname === 'youtu.be') return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(x.pathname.slice(1))}?autoplay=1&mute=1`
    return x.toString()
  } catch { return '' }
}

export function useBlocos() {
  const [bs, setBs] = useState<Bloco[]>([])
  useEffect(() => onValue(no('config', 'blocos'), (s) => setBs(Object.entries((s.val() ?? {}) as Record<string, Omit<Bloco, 'id'>>).map(([id, b]) => ({ ...b, id })).sort((a, b) => a.criado_em - b.criado_em)), () => setBs([])), [])
  return bs
}

export function MeusBlocos({ eu }: { eu: Membro }) {
  const bs = useBlocos().filter((b) => b.quem === 'todos' || ehNucleo(eu.tipo))
  const [grande, setGrande] = useState('')
  if (!bs.length) return (eu.adm || eu.dono) ? <section className="bloco pe-blocos"><h2>Meus blocos</h2><a className="pe-add" href="#ajustes">＋ Adicionar bloco<small>câmeras, painéis, links e mais</small></a></section> : null
  return (
    <section className="bloco pe-blocos">
      <h2>Meus blocos</h2>
      <div className="pe-blocos-g">
        {bs.map((b) => {
          const u = urlSegura(b.url); if (!u) return null
          if (b.tipo === 'link') return <a key={b.id} className="pe-blink" href={u} target="_blank" rel="noopener noreferrer"><i>🔗</i><span><b>{b.titulo}</b><small>{new URL(u).hostname}</small></span>›</a>
          return (
            <div key={b.id} className={'pe-bvideo' + (grande === b.id ? ' grande' : '')}>
              <div className="pe-bvideo-t"><b className="pe-clic" role="button" tabIndex={0} onClick={() => setGrande(grande === b.id ? '' : b.id)} onKeyDown={(e) => { if (e.key === 'Enter') setGrande(grande === b.id ? '' : b.id) }}>{b.tipo === 'video' ? '📹' : '📊'} {b.titulo}</b>{b.tipo === 'video' && <span className="pe-vivo">● AO VIVO</span>}<button className="mini quieto" onClick={() => setGrande(grande === b.id ? '' : b.id)}>{grande === b.id ? 'menor' : 'ampliar'}</button><a className="mini" href={u} target="_blank" rel="noopener noreferrer">↗</a></div>
              <iframe src={u} title={b.titulo} loading="lazy" referrerPolicy="no-referrer" allow="autoplay; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />
            </div>
          )
        })}
      </div>
      {(eu.adm || eu.dono) && <a className="pe-add" href="#ajustes">＋ Adicionar bloco<small>câmeras, painéis, links e mais</small></a>}
    </section>
  )
}

export function BlocosAdm() {
  const bs = useBlocos()
  const [titulo, setTitulo] = useState('')
  const [url, setUrl] = useState('')
  const [tipo, setTipo] = useState<Bloco['tipo']>('video')
  const [quem, setQuem] = useState<Bloco['quem']>('todos')
  const { ocupado, executar, setAviso, Mensagens } = useAcao()
  return (
    <section className="bloco">
      <h2>Meus blocos do painel (ADM)</h2>
      <p className="dica">Coloque no painel de todos: câmeras das unidades, painéis e links. Use só o <b>link oficial de compartilhar ou incorporar</b> (começa com https). Nunca cole login nem senha: o Nosso Time não guarda senha de outros sistemas. Se a câmera só abre com senha, fale com o suporte para montarmos um acesso seguro.</p>
      <Mensagens />
      {bs.map((b) => <div key={b.id} className="linha-botoes"><span style={{ flex: 1 }}>{b.tipo === 'video' ? '📹' : b.tipo === 'pagina' ? '📊' : '🔗'} <b>{b.titulo}</b> <small className="sub">· {b.quem === 'nucleo' ? 'só Núcleo' : 'todos'}</small></span><button className="mini perigo quieto" disabled={ocupado} onClick={() => void executar(() => remove(no('config', 'blocos', b.id)))}>Tirar</button></div>)}
      <input placeholder="Nome do bloco (ex.: Câmeras · UBS Jacintinho)" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <input placeholder="Link https de compartilhar ou incorporar" value={url} onChange={(e) => setUrl(e.target.value)} style={{ marginTop: 8 }} />
      <div className="linha-botoes">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as Bloco['tipo'])} style={{ flex: 1 }}><option value="video">📹 Câmera / vídeo ao vivo</option><option value="pagina">📊 Painel ou página</option><option value="link">🔗 Só um link (abre fora)</option></select>
        <select value={quem} onChange={(e) => setQuem(e.target.value as Bloco['quem'])} style={{ flex: 1 }}><option value="todos">Todos veem</option><option value="nucleo">Só o Núcleo (Secretário, Gabinete, Assessoria)</option></select>
      </div>
      <button className="primario largo" disabled={ocupado || !titulo.trim() || !url.trim() || bs.length >= 20} onClick={() => void executar(async () => {
        if (!urlSegura(url)) throw new Error('Use um link que comece com https:// e sem usuário ou senha dentro dele.')
        await push(no('config', 'blocos'), { titulo: titulo.trim().slice(0, 80), url: url.trim().slice(0, 500), tipo, quem, criado_em: Date.now() })
        setTitulo(''); setUrl(''); setAviso('Bloco adicionado ao painel.')
      })}>＋ Adicionar bloco</button>
    </section>
  )
}
