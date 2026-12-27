/**
 * Dono 27/12: quem recebe o comando pede para fazer em etapas; quem mandou aprova ou nega. Mesmo desenho do "Pedir mais prazo"
 * (MaisPrazo.tsx, desenho A): botão no comando, folha que sobe para escrever, cartão de decisão para quem mandou.
 */
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../icones'
import { isoDoPrazo, prazoDoDia } from '../lib/maisPrazo'
import { erroEtapas, lerPedidas, limparPedidas, MAX_ETAPAS, type EtapaPedida, type PedidoEtapas } from '../lib/pedirEtapas'
import { Ajuda } from './Ajuda'
import { DoisToques } from './Etapas'
import './mais-prazo.css'
import './pedir-etapas.css'

export type PPedirEtapas = {
  prazo: number; agora?: number
  pedido?: PedidoEtapas | null
  /** Resposta "não" ao último pedido, para quem pediu. */
  negada?: { nome: string; texto?: string }
  quemDecide: string
  podePedir: boolean; podeDecidir: boolean; souQuemPediu: boolean
  pedir: (l: EtapaPedida[]) => Promise<void>
  decidir: (aprovar: boolean, texto: string) => Promise<void>
  retirar: () => Promise<void>
}
const FUSO = 'America/Maceio'
const curto = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' })
const quandoFoi = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const iniciais = (n: string) => n.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
const primeiro = (n: string) => n.trim().split(/\s+/)[0] || n
type Linha = EtapaPedida & { k: number }
/** O campo cresce com o texto: nada fica cortado no celular. */
const cresce = (el: HTMLTextAreaElement | null) => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px` } }
type Estado = '' | 'enviando' | 'erro'

/** As etapas pedidas, em ordem, com o dia de cada uma. */
const Lista = ({ p }: { p: PedidoEtapas }) => <ol className="pe-lista">{lerPedidas(p).map((e, k) => <li key={e.id}><i aria-hidden="true">{k + 1}</i><span>{e.texto}</span>{e.prazo && <small>até {curto(e.prazo)}</small>}</li>)}</ol>

/** Aprovar num toque; negar pede o motivo. */
function Decidir({ decidir }: Pick<PPedirEtapas, 'decidir'>) {
  const [nega, setNega] = useState(false), [texto, setTexto] = useState(''), [estado, setEstado] = useState<Estado>('')
  const campo = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (nega) campo.current?.focus() }, [nega])
  const ir = async (ok: boolean) => {
    setEstado('enviando')
    try { await decidir(ok, ok ? '' : texto.trim()) } catch { setEstado('erro') }
  }
  const falhou = estado === 'erro' && <p className="mp-falhou" role="alert">Não deu para salvar. Tente de novo.</p>
  if (nega) return (
    <div className="mp-decidir negar">
      <textarea ref={campo} rows={2} maxLength={500} value={texto} placeholder="Por que não em etapas? (obrigatório)" onChange={(e) => setTexto(e.target.value)} aria-label="Motivo para negar" />
      {falhou}
      <div className="mp-dupla">
        <button type="button" className="quieto" onClick={() => { setNega(false); setTexto('') }}>Voltar</button>
        <button type="button" className="perigo" disabled={texto.trim().length < 5 || estado === 'enviando'} onClick={() => void ir(false)}>{estado === 'enviando' ? 'Salvando…' : 'Negar o pedido'}</button>
      </div>
    </div>
  )
  return (
    <div className="mp-decidir">
      {falhou}
      <div className="mp-dupla">
        <button type="button" className="quieto mp-negar" disabled={estado === 'enviando'} onClick={() => setNega(true)}>Negar</button>
        <button type="button" className="primario mp-aprovar" disabled={estado === 'enviando'} onClick={() => void ir(true)}>{estado === 'enviando' ? <><i className="mp-gira" aria-hidden="true" />Salvando…</> : 'Aprovar'}</button>
      </div>
    </div>
  )
}

export function PedirEtapas(x: PPedirEtapas) {
  const agora = x.agora ?? Date.now(), prox = useRef(3), folha = useRef<HTMLDialogElement>(null), lista = useRef<HTMLOListElement>(null)
  const [linhas, setLinhas] = useState<Linha[]>([{ k: 1, texto: '' }, { k: 2, texto: '' }]), [estado, setEstado] = useState<Estado>(''), [motivo, setMotivo] = useState('')
  const erro = erroEtapas(linhas, x.prazo, agora), n = limparPedidas(linhas).length, ped = x.pedido, vencido = x.prazo <= agora
  const mudar = (k: number, m: Partial<EtapaPedida>) => setLinhas(linhas.map((l) => (l.k === k ? { ...l, ...m } : l)))
  const mais = () => { if (linhas.length >= MAX_ETAPAS) return; setLinhas([...linhas, { k: prox.current++, texto: '' }]); setTimeout(() => lista.current?.querySelector<HTMLTextAreaElement>('li:last-child textarea')?.focus()) }
  const abrir = () => { setEstado(''); folha.current?.showModal() }, fechar = () => folha.current?.close()
  async function enviar() {
    if (erro || estado === 'enviando') return
    setEstado('enviando')
    try { await x.pedir(linhas.map(({ texto, prazo }) => ({ texto, prazo }))) } catch (e) { setMotivo((e as Error).message); setEstado('erro'); return }
    setEstado(''); setLinhas([{ k: prox.current++, texto: '' }, { k: prox.current++, texto: '' }]); fechar()
  }
  if (!ped && !x.podePedir) return null
  return (
    <div className="mp mp-a pe">
      {ped && (x.podeDecidir
        ? <section className="mpa-card pe-card" aria-label="Pedido para fazer em etapas">
            <header><span className="mp-av" aria-hidden="true">{iniciais(ped.nome)}</span><div><small>Pedido de etapas · {quandoFoi(ped.em)}</small><h3>{ped.nome} pede para fazer em <em>{lerPedidas(ped).length} etapas</em></h3></div></header>
            <Lista p={ped} />
            <p className="mp-dica">O prazo do comando continua {curto(x.prazo)}.</p>
            <Decidir decidir={x.decidir} />
          </section>
        : <section className="pe-espera"><p className="mpa-aguarda" role="status"><i aria-hidden="true" /><span>{x.souQuemPediu ? 'Você pediu' : `${primeiro(ped.nome)} pediu`} para fazer em {lerPedidas(ped).length} etapas · aguardando {primeiro(x.quemDecide)}</span>{x.souQuemPediu && <DoisToques rotulo="Retirar o pedido" texto="Retirar" conf="Retirar o pedido?" acao={() => void x.retirar().catch(() => undefined)} />}</p><Lista p={ped} /></section>)}
      {!ped && x.podePedir && <>
        {x.negada && <p className="pe-negada"><b>{primeiro(x.negada.nome)} não aprovou as etapas.</b>{x.negada.texto ? ` ${x.negada.texto}` : ''}</p>}
        <div className="mpa-linha"><button type="button" className="mpa-pedir" onClick={abrir}><Icone n="demandas" t={16} />{x.negada ? 'Pedir etapas de novo' : 'Pedir para fazer em etapas'}<Ajuda chave="g3-pedir-etapas" /></button></div>
      </>}
      <dialog ref={folha} className="mpa-folha" aria-labelledby="pe-tit" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
        <div className="mpa-folha-in">
          <i className="mpa-pega" aria-hidden="true" />
          <header><h3 id="pe-tit">Fazer em etapas</h3><button type="button" className="mp-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></header>
          <p className="mpa-hoje">Prazo do comando: <b>{curto(x.prazo)}</b>. {vencido ? 'Ele já passou: para pôr data nas etapas, peça mais prazo.' : 'A data de cada etapa é opcional.'}</p>
          <ol className="pe-campos" ref={lista}>
            {linhas.map((l, k) => (
              <li key={l.k}>
                <i aria-hidden="true">{k + 1}</i>
                <textarea rows={1} ref={cresce} value={l.texto} maxLength={200} disabled={estado === 'enviando'} placeholder={k === 0 ? 'O que você faz primeiro?' : 'E depois?'} aria-label={`Etapa ${k + 1}`} onChange={(e) => mudar(l.k, { texto: e.target.value.replace(/\n/g, ' ') })}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (k === linhas.length - 1) mais(); else lista.current?.querySelectorAll<HTMLTextAreaElement>('textarea')[k + 1]?.focus() } }} />
                {!vencido && <label className={'pe-dia' + (l.prazo ? ' on' : '')}><Icone n="agenda" t={16} /><span>{l.prazo ? curto(l.prazo) : 'Data'}</span>
                  <input type="date" min={isoDoPrazo(agora)} max={isoDoPrazo(x.prazo)} value={l.prazo ? isoDoPrazo(l.prazo) : ''} disabled={estado === 'enviando'} aria-label={`Data da etapa ${k + 1}`} onChange={(e) => { const t = e.target.value ? prazoDoDia(e.target.value, x.prazo) : NaN; mudar(l.k, { prazo: Number.isFinite(t) ? t : undefined }) }} /></label>}
                {linhas.length > 2 && <button type="button" className="pe-tira" aria-label={`Tirar a etapa ${k + 1}`} disabled={estado === 'enviando'} onClick={() => setLinhas(linhas.filter((y) => y.k !== l.k))}><Icone n="fechar" t={16} /></button>}
              </li>
            ))}
          </ol>
          {linhas.length < MAX_ETAPAS && <button type="button" className="pe-mais" disabled={estado === 'enviando'} onClick={mais}><Icone n="mais" t={16} />Mais uma etapa</button>}
          <p className="mp-dica" aria-live="polite">{n && erro ? erro : `${x.quemDecide} recebe o pedido e aprova ou nega.`}</p>
          {estado === 'erro' && <p className="mp-falhou" role="alert">{motivo || 'Não deu para enviar. Confira a internet e tente de novo.'}</p>}
          <button type="button" className="primario mp-enviar" disabled={Boolean(erro) || estado === 'enviando'} onClick={() => void enviar()}>{estado === 'enviando' ? <><i className="mp-gira" aria-hidden="true" />Enviando…</> : <><Icone n="enviar" t={17} />Enviar a {primeiro(x.quemDecide)}</>}</button>
        </div>
      </dialog>
    </div>
  )
}
