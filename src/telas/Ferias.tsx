/**
 * Sugestão 7 (dono, 14/12): substituto nas férias. A pessoa marca o primeiro e o último dia e escolhe quem fica no
 * seu lugar. Enquanto durar, o que chegar para ela chega também ao substituto (o servidor faz isso sozinho).
 * Desenho A, escolhido pelo dono (14/12): cartão de ausência em Ajustes; marcar e mudar abrem uma folha de baixo.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { acharPessoas } from '../lib/achaPessoa'
import { Icone } from '../icones'
import { ATALHOS, diasFerias, erroFerias, fimDia, inicioDia, isoDia, rotuloDias, situacao, somarDias, type Ferias } from '../lib/ferias'
import { encerrarFerias, escutarFerias, escutarMembros, salvarFerias } from '../lib/dados'
import { nomeTipo, type Membro } from '../lib/modelo'
import './ferias.css'
import { Ajuda } from './Ajuda'

export type Pessoa = { id: string; nome: string; cargo: string; setor?: string }
export type PFerias = {
  eu: { id: string; nome: string; setor?: string }
  ferias: Ferias | null
  /** Quem pode ficar no lugar (sem a própria pessoa). */
  equipe: Pessoa[]
  agora?: number
  salvar: (f: { de: number; ate: number; substituto: string; substituto_nome: string }) => Promise<void>
  encerrar: () => Promise<void>
}

const FUSO = 'America/Maceio'
const curto = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' })
const comSemana = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'short', day: '2-digit', month: '2-digit' }).replace('.', '')
const iniciais = (n: string) => n.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
const primeiro = (n: string) => n.trim().split(/\s+/)[0] || n

/** O que está sendo montado: primeiro dia, último dia e quem fica no lugar. */
function useMontar(p: PFerias) {
  const agora = p.agora ?? Date.now()
  const [de, setDe] = useState(p.ferias ? isoDia(p.ferias.de) : '')
  const [ate, setAte] = useState(p.ferias ? isoDia(p.ferias.ate) : '')
  const [sub, setSub] = useState(p.ferias?.substituto ?? '')
  const [estado, setEstado] = useState<'' | 'salvando' | 'erro'>('')
  const t = { de: de ? inicioDia(de) : NaN, ate: ate ? fimDia(ate) : NaN, substituto: sub }
  const erro = erroFerias(t, p.eu.id, agora)
  const pessoa = p.equipe.find((x) => x.id === sub)
  const dias = Number.isFinite(t.de) && Number.isFinite(t.ate) && t.ate > t.de ? diasFerias(t.de, t.ate) : 0
  async function salvar(depois?: () => void) {
    if (erro || estado === 'salvando' || !pessoa) return
    setEstado('salvando')
    try { await p.salvar({ de: t.de, ate: t.ate, substituto: pessoa.id, substituto_nome: pessoa.nome }) } catch { setEstado('erro'); return }
    setEstado(''); depois?.()
  }
  return { agora, de, setDe, ate, setAte, sub, setSub, estado, erro, pessoa, dias, t, salvar }
}
type M = ReturnType<typeof useMontar>

function Av({ nome, g }: { nome: string; g?: boolean }) { return <span className={'fe-av' + (g ? ' g' : '')} aria-hidden="true">{iniciais(nome)}</span> }

/** Quem fica no lugar: busca + sugestões (mesmo setor primeiro). */
function QuemFica({ p, m, linhas = 5 }: { p: PFerias; m: M; linhas?: number }) {
  const [busca, setBusca] = useState('')
  const id = useId()
  const b = busca.trim()
  const ordem = useMemo(() => [...p.equipe].sort((x, y) => Number(y.setor === p.eu.setor) - Number(x.setor === p.eu.setor) || x.nome.localeCompare(y.nome, 'pt-BR')), [p.equipe, p.eu.setor])
  const lista = (b.length >= 2 ? acharPessoas(ordem, busca, (x) => [x.cargo, x.setor ?? '']) : ordem.slice(0, linhas))
  const mostrar = m.pessoa && !lista.some((x) => x.id === m.pessoa!.id) ? [m.pessoa, ...lista.slice(0, linhas - 1)] : lista.slice(0, b ? 60 : linhas)
  return (
    <div className="fe-quem">
      <label className="fe-busca" htmlFor={id}><Icone n="busca" t={18} /><input id={id} type="search" placeholder="Buscar pelo nome ou setor" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" /></label>
      <div className="fe-pessoas" role="radiogroup" aria-label="Quem fica no seu lugar">
        {mostrar.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={m.sub === x.id} className={'fe-pessoa' + (m.sub === x.id ? ' on' : '')} onClick={() => m.setSub(x.id)}>
            <Av nome={x.nome} /><span><b>{x.nome}</b><small>{x.cargo}{x.setor === p.eu.setor && x.setor ? ' · seu setor' : ''}</small></span><i aria-hidden="true" />
          </button>
        ))}
        {!mostrar.length && <p className="fe-dica">Ninguém com esse nome aqui.</p>}
      </div>
    </div>
  )
}

/** Primeiro e último dia, com atalhos de duração. */
function Datas({ m }: { m: M }) {
  const hoje = isoDia(m.agora)
  const base = m.de || somarDias(hoje, 1)
  return (
    <div className="fe-datas">
      <div className="fe-par">
        <label><span>Primeiro dia</span><input type="date" min={hoje} value={m.de} onChange={(e) => { m.setDe(e.target.value); if (m.ate && e.target.value && m.ate < e.target.value) m.setAte('') }} /></label>
        <Icone n="seta" t={18} />
        <label><span>Último dia</span><input type="date" min={m.de || hoje} value={m.ate} onChange={(e) => m.setAte(e.target.value)} /></label>
      </div>
      <div className="fe-atalhos" role="group" aria-label="Duração">
        {ATALHOS.map((a) => {
          const alvo = somarDias(base, a.n - 1), on = m.de === base && m.ate === alvo
          return <button key={a.n} type="button" aria-pressed={on} className={on ? 'on' : ''} onClick={() => { m.setDe(base); m.setAte(alvo) }}>{a.rot}<small>até {curto(inicioDia(alvo))}</small></button>
        })}
      </div>
    </div>
  )
}

/** A frase que diz o que vai acontecer. */
function Efeito({ m, p }: { m: M; p: PFerias }) {
  if (!m.dias || !m.pessoa) return null
  return (
    <ul className="fe-efeito" aria-live="polite">
      <li><Icone n="avisos" t={18} /><span>De <b>{comSemana(m.t.de)}</b> a <b>{comSemana(m.t.ate)}</b> ({rotuloDias(m.dias)}), o que chegar para você chega também a <b>{primeiro(m.pessoa.nome)}</b>.</span></li>
      <li><Icone n="olho" t={18} /><span>Você continua vendo tudo. Quem mandar comando para você vê que {primeiro(m.pessoa.nome)} recebe junto.</span></li>
      <li><Icone n="relogio" t={18} /><span>No dia {curto(m.t.ate + 1000)} tudo volta ao normal sozinho{p.ferias ? '' : ', sem precisar mexer aqui'}.</span></li>
    </ul>
  )
}

function Salvar({ m, rotulo, depois }: { m: M; rotulo: string; depois?: () => void }) {
  return (
    <>
      <button type="button" className="primario fe-salvar" disabled={!!m.erro || m.estado === 'salvando'} aria-describedby="fe-erro" onClick={() => void m.salvar(depois)}>
        {m.estado === 'salvando' ? <><span className="fe-gira" aria-hidden="true" />Salvando…</> : rotulo}<Ajuda chave="g6-ferias-salvar" />
      </button>
      <p id="fe-erro" className={m.estado === 'erro' ? 'fe-falhou' : 'fe-dica'} role={m.estado === 'erro' ? 'alert' : undefined}>{m.estado === 'erro' ? 'Não salvou. Confira a internet e tente de novo.' : m.erro}</p>
    </>
  )
}

/** Encerrar antes (dois toques). */
function Encerrar({ p, rotulo }: { p: PFerias; rotulo: string }) {
  const [conf, setConf] = useState(false), [indo, setIndo] = useState(false)
  useEffect(() => { if (!conf) return; const t = setTimeout(() => setConf(false), 4000); return () => clearTimeout(t) }, [conf])
  return <button type="button" className={'fe-link' + (conf ? ' conf' : '')} disabled={indo} onClick={async () => { if (!conf) { setConf(true); return } setIndo(true); try { await p.encerrar() } finally { setIndo(false); setConf(false) } }}>{conf ? 'Toque de novo para confirmar' : rotulo}</button>
}

/* ================================================================= cartão de ausência (desenho A) */
export function CartaoFerias(p: PFerias) {
  const m = useMontar(p)
  const folha = useRef<HTMLDialogElement>(null)
  const s = situacao(p.ferias, m.agora), f = p.ferias
  const abrir = () => folha.current?.showModal()
  const fechar = () => folha.current?.close()
  const falta = f ? (s === 'agora' ? diasFerias(m.agora, f.ate) : diasFerias(m.agora, f.de) - 1) : 0
  return (
    <section className="fe fe-a" aria-label="Férias e substituto">
      {(s === 'agora' || s === 'marcada') && f ? (
        <div className={'fea-cartao ' + s}>
          <div className="fea-topo">
            <span className="fea-estado"><i aria-hidden="true" />{s === 'agora' ? 'Você está de férias' : 'Férias marcadas'}</span>
            <span className="fea-conta">{s === 'agora' ? `volta em ${rotuloDias(falta)}` : `começa em ${rotuloDias(Math.max(falta, 1))}`}</span>
          </div>
          <p className="fea-datas"><b>{comSemana(f.de)}</b><Icone n="seta" t={20} /><b>{comSemana(f.ate)}</b></p>
          <div className="fea-sub"><Av nome={f.substituto_nome} g /><span><small>Fica no seu lugar</small><b>{f.substituto_nome}</b></span></div>
          <p className="fea-nota">{s === 'agora' ? 'O que chega para você chega também a ' : 'Nesses dias, o que chegar para você vai também a '}{primeiro(f.substituto_nome)}.</p>
          <div className="fea-acoes">
            <button type="button" className="quieto" onClick={abrir}><Icone n="lapis" t={16} />Mudar</button>
            <Encerrar p={p} rotulo={s === 'agora' ? 'Voltei antes' : 'Desmarcar'} />
          </div>
        </div>
      ) : (
        <button type="button" className="fea-vazio" onClick={abrir}>
          <span className="fea-ico" aria-hidden="true"><Icone n="agenda" t={26} /></span>
          <span><b>Marcar férias<Ajuda chave="g6-ferias-marcar" /></b><small>Escolha os dias e quem recebe seus comandos enquanto você estiver fora.</small></span>
          <em aria-hidden="true">›</em>
        </button>
      )}
      <dialog ref={folha} className="fe-folha" aria-labelledby="fea-t" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
        <div className="fe-folha-in">
          <span className="fe-pegador" aria-hidden="true" />
          <header><h2 id="fea-t">{f ? 'Mudar as férias' : 'Marcar férias'}</h2><button type="button" className="fe-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></header>
          <h3>Quando</h3>
          <Datas m={m} />
          <h3>Quem fica no seu lugar</h3>
          <QuemFica p={p} m={m} />
          <Efeito m={m} p={p} />
          <Salvar m={m} rotulo={m.pessoa && m.dias ? `Salvar · ${primeiro(m.pessoa.nome)} recebe junto` : 'Salvar'} depois={fechar} />
        </div>
      </dialog>
    </section>
  )
}

/** Em Configurações: lê o órgão (membros e férias) e liga o cartão ao banco. */
export function BlocoFerias({ eu }: { eu: Membro }) {
  const [membros, setMembros] = useState<Membro[]>([])
  const [todas, setTodas] = useState<Record<string, Ferias>>({})
  const [agora, setAgora] = useState(() => Date.now())
  useEffect(() => escutarMembros(setMembros), [])
  useEffect(() => escutarFerias(setTodas), [])
  // o cartão troca sozinho de "marcadas" para "de férias" e para vazio quando os dias chegam
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60000); return () => clearInterval(t) }, [])
  const equipe = useMemo(() => membros.filter((m) => m.ativo && m.id !== eu.id && !m.visitante)
    .map((m) => ({ id: m.id, nome: m.nome, cargo: m.setor_nome && m.tipo === 'setor' ? m.setor_nome : nomeTipo(m.tipo), setor: m.setor_id })), [membros, eu.id])
  const minhas = todas[eu.id] ?? null
  return (
    <CartaoFerias key={minhas ? `${minhas.em}` : 'nada'} eu={{ id: eu.id, nome: eu.nome, setor: eu.setor_id }} ferias={minhas} equipe={equipe} agora={agora}
      salvar={(f) => salvarFerias(eu, f)} encerrar={() => (minhas ? encerrarFerias(eu, minhas) : Promise.resolve())} />
  )
}
