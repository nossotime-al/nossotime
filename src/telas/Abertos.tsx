import { pedirSenha } from './PedirSenha'
/*
 * Lembrete (antes "Comando aberto"; nome novo do dono 14/12) + lista "Meus lembretes" nas Demandas (Modelo A · Lista institucional, escolhido em 29/11).
 * O chefe não recebe demandas aqui, só cria: por isso só existem Abertos e Resolvidos.
 * Os 3 modelos ficam como opção (Lista = padrão, Quadro por prioridade, Agenda por data).
 */
import { useEffect, useState } from 'react'
import { apagarAberto, criarAberto, escutarAbertos, nomePrioridade, pesoPrioridade, PRIORIDADES, reabrirAberto, resolverAberto, type Aberto, type Prioridade } from '../lib/abertos'
import { diaGrande, type Membro } from '../lib/modelo'
import { FitaDoFormulario, irAoCampo, OpcoesDoFormulario } from './fone/Escolha'
import { useOrbita } from './fone/Orbita'
import { Anexos, EscolherArquivos, useAcao } from '../ui'
import './abertos.css'
import { Ajuda } from './Ajuda'

const diaCampo = (t: number) => new Date(t - 3 * 3600e3).toISOString().slice(0, 10)
const hojeCampo = () => diaCampo(Date.now())
const doDia = (s: string) => Date.parse(s + 'T23:59:00-03:00')
const inicioDia = (n: number) => { const d = new Date(n - 3 * 3600e3); d.setUTCHours(0, 0, 0, 0); return d.getTime() + 3 * 3600e3 }
function quando(n: number) {
  const dias = Math.round((inicioDia(n) - inicioDia(Date.now())) / 864e5)
  if (dias === 0) return 'Hoje'
  if (dias === 1) return 'Amanhã'
  if (dias === -1) return 'Ontem'
  return new Date(n).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Maceio' })
}

const I = {
  ok: <svg viewBox="0 0 24 24" className="ab-i"><path d="M5 12l5 5L20 7" /></svg>,
  cal: <svg viewBox="0 0 24 24" className="ab-i"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  clip: <svg viewBox="0 0 24 24" className="ab-i"><path d="M21 11l-8.5 8.5a5 5 0 01-7-7L14 4a3.3 3.3 0 014.7 4.7L10 17.4a1.7 1.7 0 01-2.4-2.4l7.8-7.8" /></svg>,
  circ: <svg viewBox="0 0 24 24" className="ab-i"><circle cx="12" cy="12" r="9" /><path d="M8 12l3 3 5-6" /></svg>,
}

/** Formulário do Lembrete (dentro de "Novo comando"). */
export function NovoAberto({ eu, ir, pre }: { eu: Membro; ir: (h: string) => void; pre?: { titulo: string; descricao: string; prioridade: Prioridade; data: number } }) {
  // pre: lembrete montado pela IA no Por voz (14/12); a pessoa confere e toca em Criar lembrete
  const [titulo, setTitulo] = useState(pre?.titulo ?? '')
  const [descricao, setDescricao] = useState(pre?.descricao ?? '')
  const [prioridade, setPrioridade] = useState<Prioridade>(pre?.prioridade ?? 'normal')
  const [data, setData] = useState(() => (pre?.data ? diaCampo(pre.data) : hojeCampo()))
  const [arquivos, setArquivos] = useState<File[]>([])
  // celular (dono 26/12 23h47): nome, data e Criar; o resto em "Mais opções", e o que já foi preenchido não se esconde
  const orbita = useOrbita(), [mais, setMais] = useState(false), [abertos, setAbertos] = useState<string[]>([]), ver = (cheio: boolean, parte: string) => !orbita || abertos.includes(parte) || cheio
  const fita = (cheio: boolean) => (orbita ? { 'data-fita': cheio ? 'cheio' : 'vazio' } : {})
  const { ocupado, executar, Mensagens } = useAcao()
  return (
    <form className={"form ab-form" + (orbita ? ' nv' : '')} onSubmit={(e) => {
      e.preventDefault()
      void executar(async () => {
        if (!titulo.trim()) throw new Error('Escreva o nome.')
        const d = doDia(data); if (!d) throw new Error('Escolha a data.')
        await criarAberto(eu.id, { titulo: titulo.trim().slice(0, 140), descricao: descricao.trim() || undefined, prioridade, data: d }, arquivos)
        ir('#caixa/meus')
      })
    }}>
      <Mensagens />
      {orbita && <FitaDoFormulario />}
      {mais && <OpcoesDoFormulario fechar={() => setMais(false)} escolher={(p) => { setAbertos((l) => [...l, p]); irAoCampo(p) }} opcoes={[{ id: 'descricao', nome: 'Descrição', agora: descricao.trim() ? 'Preenchida' : undefined, icone: 'lapis' }, { id: 'prioridade', nome: 'Prioridade', agora: PRIORIDADES.find((x) => x.p === prioridade)?.nome, icone: 'avisos' }, { id: 'arquivos', nome: 'Anexar foto ou PDF', n: arquivos.length || undefined, icone: 'clipe' }]} />}
      <label className={'campo' + (orbita ? ' nv-tit' : '')} {...fita(Boolean(titulo.trim()))}>Nome{orbita ? <textarea rows={Math.min(4, Math.max(1, Math.ceil(titulo.length / 21)))} value={titulo} onChange={(e) => setTitulo(e.target.value.replace(/\n/g, ' '))} maxLength={140} required placeholder="Escreva aqui" /> : <input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={140} required placeholder="Ex.: Revisar cardápio da merenda" />}</label>
      {ver(Boolean(descricao.trim()), 'descricao') && <label className={'campo ab-resto' + (orbita ? ' nv-desc' : '')} data-parte="descricao" {...fita(Boolean(descricao.trim()))}>Descrição<textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} rows={3} /></label>}
      {ver(prioridade !== 'normal', 'prioridade') && <div className="campo ab-resto" data-parte="prioridade" {...fita(true)}>Prioridade
        <div className="ab-seg">{PRIORIDADES.map((x) => <button type="button" key={x.p} className={'ab-p-' + x.p + (prioridade === x.p ? ' on' : '')} onClick={() => setPrioridade(x.p)}>{x.nome}</button>)}</div>
      </div>}
      <label className={'campo' + (orbita ? ' nv-prazo' : '')} {...fita(Boolean(doDia(data)))}>Data{orbita && Boolean(doDia(data)) && <b className="nv-dia">{diaGrande(doDia(data)!)}</b>}<input type="date" value={data} onChange={(e) => setData(e.target.value)} required /></label>
      {ver(arquivos.length > 0, 'arquivos') && (orbita ? <div className="nv-arq" data-parte="arquivos" {...fita(arquivos.length > 0)}><EscolherArquivos arquivos={arquivos} mudar={setArquivos} /></div> : <EscolherArquivos arquivos={arquivos} mudar={setArquivos} rotulo="Anexo" />)}
      <p className="ab-nota">{I.circ}<span>Sem responsável e sem ninguém marcado. Vai para as suas <b>Demandas</b> e só você fecha como resolvido.</span></p>
      <button className="primario largo" disabled={ocupado}>{ocupado ? 'Criando…' : 'Criar lembrete'}<Ajuda chave="g1-lembrete" /></button>
      {orbita && <button type="button" className="fo-mais nv-mais" aria-haspopup="dialog" onClick={() => setMais(true)}>Mais opções</button>}
    </form>
  )
}

type Vista = 'lista' | 'quadro' | 'agenda'
const VISTAS: { v: Vista; nome: string }[] = [{ v: 'lista', nome: 'Lista' }, { v: 'quadro', nome: 'Quadro' }, { v: 'agenda', nome: 'Agenda' }]
const lerVista = (): Vista => { try { const v = localStorage.getItem('nt-abertos-vista'); if (v === 'quadro' || v === 'agenda') return v } catch { /* */ } return 'lista' }

export function useAbertos(uid: string) {
  const [l, setL] = useState<Aberto[]>([])
  useEffect(() => { if (!uid) { setL([]); return } return escutarAbertos(uid, setL) }, [uid])
  return l
}

/** "Meus comandos abertos" nas Demandas: Abertos e Resolvidos (sem "Recebidos"). */
export function MeusAbertos({ eu, lista }: { eu: Membro; lista: Aberto[] }) {
  const [aba, setAba] = useState<'abertos' | 'resolvidos'>('abertos')
  // dono 26/12 23h29: Lista, Quadro e Agenda só na tela grande; no celular os lembretes têm um jeito só, por data
  const orbita = useOrbita(), [guardada, setVista] = useState<Vista>(lerVista), vista: Vista = orbita ? 'lista' : guardada
  const [aberto, setAberto] = useState('')
  const { ocupado, executar, Mensagens } = useAcao()
  const abertos = lista.filter((a) => !a.resolvido_em).sort((a, b) => pesoPrioridade(a.prioridade) - pesoPrioridade(b.prioridade) || a.data - b.data)
  const resolvidos = lista.filter((a) => a.resolvido_em).sort((a, b) => (b.resolvido_em ?? 0) - (a.resolvido_em ?? 0))
  const mostrar = aba === 'abertos' ? abertos : resolvidos
  const mudarVista = (v: Vista) => { setVista(v); try { localStorage.setItem('nt-abertos-vista', v) } catch { /* */ } }

  const linha = (a: Aberto) => {
    const atras = !a.resolvido_em && inicioDia(a.data) < inicioDia(Date.now())
    return (
      <div key={a.id} className={'ab-item ab-p-' + a.prioridade + (aberto === a.id ? ' aberto' : '')}>
        <button type="button" className="ab-corpo" onClick={() => setAberto(aberto === a.id ? '' : a.id)}>
          <b>{a.titulo}</b>
          <span className="ab-mt"><span className="ab-pd">{nomePrioridade(a.prioridade)}</span><span className={atras ? 'ab-atr' : ''}>{I.cal}{quando(a.data)}{atras ? ' · atrasado' : ''}</span>{a.anexos?.length ? <span>{I.clip}{a.anexos.length}</span> : null}</span>
        </button>
        {a.resolvido_em
          ? <button type="button" className="ab-acao" disabled={ocupado} onClick={() => void executar(() => reabrirAberto(eu.id, a.id))}>Reabrir</button>
          : <button type="button" className="ab-acao ab-ok" disabled={ocupado} onClick={() => void executar(() => resolverAberto(eu.id, a.id))}>{I.ok}Resolvido</button>}
        {aberto === a.id && (
          <div className="ab-det">
            {a.descricao ? <p>{a.descricao}</p> : <p className="ab-sem">Sem descrição.</p>}
            <Anexos lista={a.anexos} titulo={a.titulo} />
            <small>Criado em {new Date(a.criado_em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}{a.resolvido_em ? ` · resolvido em ${new Date(a.resolvido_em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}` : ''}</small>
            <button type="button" className="mini quieto" disabled={ocupado} onClick={() => void pedirSenha(`Apagar o lembrete "${a.titulo}".`).then((ok) => { if (ok) void executar(() => apagarAberto(eu.id, a.id)) })}>Apagar</button>
          </div>
        )}
      </div>
    )
  }

  let corpo
  if (!mostrar.length) corpo = <p className="dica">{aba === 'abertos' ? orbita ? 'Nenhum lembrete. Peça um ao Timi.' : 'Nenhum lembrete. Crie um em Novo › Lembrete.' : 'Nada resolvido ainda.'}</p>
  else if (vista === 'quadro') corpo = PRIORIDADES.slice().reverse().map((p) => {
    const it = mostrar.filter((a) => a.prioridade === p.p); if (!it.length) return null
    return <div key={p.p}><div className={'ab-sec ab-p-' + p.p}><span className="ab-pd">{p.nome}</span><span>{it.length}</span></div><div className="ab-caixa">{it.map(linha)}</div></div>
  })
  else if (vista === 'agenda') {
    const hoje = inicioDia(Date.now())
    const grupos: [string, (a: Aberto) => boolean][] = [['Atrasado', (a) => a.data < hoje], ['Hoje', (a) => inicioDia(a.data) === hoje], ['Esta semana', (a) => a.data >= hoje + 864e5 && a.data < hoje + 7 * 864e5], ['Mais adiante', (a) => a.data >= hoje + 7 * 864e5]]
    corpo = grupos.map(([n, f]) => {
      const it = (aba === 'abertos' ? mostrar.slice().sort((a, b) => a.data - b.data) : mostrar).filter(f); if (!it.length) return null
      return <div key={n}><div className="ab-sec"><span>{n}</span><span>{it.length}</span></div><div className="ab-caixa">{it.map(linha)}</div></div>
    })
  } else corpo = <div className="ab-caixa">{mostrar.map(linha)}</div>

  return (
    <section className="ab">
      <Mensagens />
      {!orbita && <div className="ab-topo">
        <div className="ab-chips">
          <button className={aba === 'abertos' ? 'on' : ''} onClick={() => setAba('abertos')}>Abertos · {abertos.length}</button>
          <button className={aba === 'resolvidos' ? 'on' : ''} onClick={() => setAba('resolvidos')}>Resolvidos · {resolvidos.length}</button>
        </div>
        <div className="ab-vistas" role="group" aria-label="Modelo">{VISTAS.map((x) => <button key={x.v} className={vista === x.v ? 'on' : ''} onClick={() => mudarVista(x.v)}>{x.nome}</button>)}</div>
      </div>}
      <div className="ab-sec"><span>Meus lembretes</span>{orbita ? resolvidos.length > 0 && <button type="button" className="ab-feitos" onClick={() => setAba(aba === 'abertos' ? 'resolvidos' : 'abertos')}>{aba === 'abertos' ? `Feitos (${resolvidos.length})` : 'Abertos'}</button> : <span>{vista === 'agenda' ? 'por data' : 'por prioridade'}</span>}</div>
      {corpo}
      {!orbita && mostrar.length > 0 && <p className="ab-dica">Toque num item para ver descrição e anexos</p>}
    </section>
  )
}
