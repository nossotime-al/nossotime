/**
 * Sugestão 6 (dono, 14/12, desenho A "prazo na mão"): pedir mais prazo.
 * Quem está no comando pede uma nova data com justificativa; quem mandou aprova ou nega; tudo fica no histórico.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import { diasEntre, erroPedido, isoDoPrazo, MIN_MOTIVO, moverDias, prazoDoDia, resumoPrazo, rotuloDias, SUGESTOES, type PassoPrazo, type PedidoPrazo } from '../lib/maisPrazo'
import './mais-prazo.css'

export type PMaisPrazo = {
  prazo: number; criadoEm: number; agora?: number
  pedido?: PedidoPrazo | null
  historico: PassoPrazo[]
  /** Nome de quem decide (quem mandou). */
  quemDecide: string
  podePedir: boolean; podeDecidir: boolean; souQuemPediu: boolean
  pedir: (para: number, motivo: string) => Promise<void>
  decidir: (aprovar: boolean, texto: string) => Promise<void>
  retirar: () => Promise<void>
  /** dono 27/12: o balão do Timi pediu para abrir o pedido; muda a cada toque */
  abrirJa?: number
}

const FUSO = 'America/Maceio'
const curto = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit' })
const semana = (t: number) => new Date(t).toLocaleDateString('pt-BR', { timeZone: FUSO, weekday: 'short' }).replace('.', '')
const longo = (t: number) => `${semana(t)}, ${curto(t)}`
const hora = (t: number) => new Date(t).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' })
const quandoFoi = (t: number) => new Date(t).toLocaleString('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const iniciais = (n: string) => n.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
const primeiro = (n: string) => n.trim().split(/\s+/)[0] || n

/** Estado do pedido que está sendo montado (data + justificativa). */
function usePedido(prazo: number, agora: number) {
  const [para, setPara] = useState<number>(NaN)
  const [motivo, setMotivo] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'erro'>('')
  const erro = erroPedido({ de: prazo, para, motivo }, agora)
  const dias = Number.isFinite(para) ? diasEntre(prazo, para) : 0
  return { para, setPara, motivo, setMotivo, estado, setEstado, erro, dias, limpar: () => { setPara(NaN); setMotivo(''); setEstado('') } }
}
type Ped = ReturnType<typeof usePedido>

async function enviarPedido(p: Ped, pedir: PMaisPrazo['pedir'], depois?: () => void) {
  if (p.erro || p.estado === 'enviando') return
  p.setEstado('enviando')
  try { await pedir(p.para, p.motivo.trim()) } catch { p.setEstado('erro'); return }
  p.limpar(); depois?.()
}

/** Atalhos de dias + data livre. */
function Atalhos({ p, prazo, agora }: { p: Ped; prazo: number; agora: number }) {
  return (
    <div className="mp-atalhos" role="group" aria-label="Quantos dias a mais">
      {SUGESTOES.map((s) => {
        const alvo = moverDias(prazo, s.n), on = Number.isFinite(p.para) && diasEntre(prazo, p.para) === s.n
        return <button key={s.n} type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={alvo <= agora} onClick={() => p.setPara(alvo)}>{s.rot}<small>{curto(alvo)}</small></button>
      })}
      <label className={'mp-outra' + (Number.isFinite(p.para) && !SUGESTOES.some((s) => s.n === p.dias) ? ' on' : '')}>
        <Icone n="agenda" t={16} /><span>Outra data</span>
        <input type="date" min={isoDoPrazo(moverDias(Math.max(prazo, agora), 1))} value={Number.isFinite(p.para) ? isoDoPrazo(p.para) : ''} onChange={(e) => p.setPara(e.target.value ? prazoDoDia(e.target.value, prazo) : NaN)} aria-label="Escolher outra data" />
      </label>
    </div>
  )
}

/** Justificativa com contador. */
function Motivo({ p, rotulo = 'Por que precisa de mais prazo?' }: { p: Ped; rotulo?: string }) {
  const id = useId(), falta = Math.max(0, MIN_MOTIVO - p.motivo.trim().length)
  return (
    <div className="mp-motivo">
      <label htmlFor={id}>{rotulo}</label>
      <textarea id={id} rows={3} maxLength={500} value={p.motivo} placeholder="Ex.: o fornecedor só entrega as peças na segunda" onChange={(e) => p.setMotivo(e.target.value)} disabled={p.estado === 'enviando'} aria-describedby={id + 'd'} />
      <small id={id + 'd'} aria-live="polite" className={falta ? '' : 'ok'}>{falta ? `Justificativa obrigatória · faltam ${falta} letras` : 'Justificativa pronta'}</small>
    </div>
  )
}

function BotaoEnviar({ p, pedir, depois, quemDecide }: { p: Ped; pedir: PMaisPrazo['pedir']; depois?: () => void; quemDecide: string }) {
  return (
    <>
      {p.estado === 'erro' && <p className="mp-falhou" role="alert">Não deu para enviar. Confira a internet e tente de novo.</p>}
      <button type="button" className="primario mp-enviar" disabled={Boolean(p.erro) || p.estado === 'enviando'} aria-disabled={Boolean(p.erro)} onClick={() => void enviarPedido(p, pedir, depois)}>
        {p.estado === 'enviando' ? <><i className="mp-gira" aria-hidden="true" />Enviando…</> : <><Icone n="enviar" t={17} />{p.dias > 0 ? `Pedir +${rotuloDias(p.dias)} a ${primeiro(quemDecide)}` : `Enviar a ${primeiro(quemDecide)}`}</>}
      </button>
    </>
  )
}

/** Aprovar (nota opcional) ou negar (motivo obrigatório), em dois toques. */
function Decidir({ decidir, dias }: { decidir: PMaisPrazo['decidir']; dias: number }) {
  const [modo, setModo] = useState<'' | 'negar'>('')
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<'' | 'enviando' | 'erro'>('')
  const campo = useRef<HTMLTextAreaElement>(null)
  useEffect(() => { if (modo) campo.current?.focus() }, [modo])
  const ir = async (ok: boolean) => {
    setEstado('enviando')
    try { await decidir(ok, texto.trim()) } catch { setEstado('erro'); return }
    setEstado(''); setModo(''); setTexto('')
  }
  if (modo === 'negar') return (
    <div className="mp-decidir negar">
      <textarea ref={campo} rows={2} maxLength={500} value={texto} placeholder="Por que não dá para esticar? (obrigatório)" onChange={(e) => setTexto(e.target.value)} aria-label="Motivo para negar" />
      {estado === 'erro' && <p className="mp-falhou" role="alert">Não deu para salvar. Tente de novo.</p>}
      <div className="mp-dupla">
        <button type="button" className="quieto" onClick={() => { setModo(''); setTexto('') }}>Voltar</button>
        <button type="button" className="perigo" disabled={texto.trim().length < 5 || estado === 'enviando'} onClick={() => void ir(false)}>{estado === 'enviando' ? 'Salvando…' : 'Negar o pedido'}</button>
      </div>
    </div>
  )
  return (
    <div className="mp-decidir">
      {estado === 'erro' && <p className="mp-falhou" role="alert">Não deu para salvar. Tente de novo.</p>}
      <div className="mp-dupla">
        <button type="button" className="quieto mp-negar" disabled={estado === 'enviando'} onClick={() => setModo('negar')}>Negar</button>
        <button type="button" className="primario mp-aprovar" disabled={estado === 'enviando'} onClick={() => void ir(true)}>{estado === 'enviando' ? <><i className="mp-gira" aria-hidden="true" />Salvando…</> : <><Icone n="seta" t={16} />Aprovar +{rotuloDias(dias)}</>}</button>
      </div>
    </div>
  )
}

function Retirar({ retirar }: { retirar: PMaisPrazo['retirar'] }) {
  const [conf, setConf] = useState(false)
  useEffect(() => { if (!conf) return; const t = setTimeout(() => setConf(false), 4000); return () => clearTimeout(t) }, [conf])
  return <button type="button" className={'mp-link' + (conf ? ' conf' : '')} onClick={() => (conf ? void retirar() : setConf(true))}>{conf ? 'Retirar o pedido?' : 'Retirar'}</button>
}

/** Lista do que já aconteceu com o prazo. */
function Linhas({ h }: { h: PassoPrazo[] }) {
  const T = { pedido: 'pediu', aprovado: 'aprovou', negado: 'negou', retirado: 'retirou o pedido' }
  return (
    <ol className="mp-hist">
      {[...h].reverse().map((x, k) => (
        <li key={k} className={'mp-h-' + x.tipo}>
          <i aria-hidden="true" />
          <p><b>{x.nome}</b> {T[x.tipo]}{x.de && x.para && x.tipo !== 'retirado' ? <> {x.tipo === 'pedido' ? '' : 'o prazo '}de {curto(x.de)} para <b>{curto(x.para)}</b> (+{rotuloDias(diasEntre(x.de, x.para))})</> : null}<small>{quandoFoi(x.em)}</small></p>
          {x.texto && <q>{x.texto}</q>}
        </li>
      ))}
    </ol>
  )
}

/* ============================== A · Prazo na mão ============================== */
/** Fica no resumo: botão ao lado do prazo, folha que sobe de baixo para pedir, e cartão de decisão no alto para quem mandou. */
export function PrazoA(x: PMaisPrazo) {
  const agora = x.agora ?? Date.now()
  const p = usePedido(x.prazo, agora)
  const folha = useRef<HTMLDialogElement>(null)
  const [verHist, setVerHist] = useState(false)
  const r = resumoPrazo(x.historico, x.prazo)
  const abrir = () => { p.limpar(); if (!folha.current?.open) folha.current?.showModal() }
  const fechar = () => folha.current?.close()
  useEffect(() => { if (x.abrirJa && !x.pedido && x.podePedir) abrir() }, [x.abrirJa])
  const ped = x.pedido
  return (
    <div className="mp mp-a">
      {ped && x.podeDecidir && (
        <section className="mpa-card" aria-label="Pedido de mais prazo">
          <header><span className="mp-av" aria-hidden="true">{iniciais(ped.nome)}</span><div><small>Pedido de mais prazo · {quandoFoi(ped.em)}</small><h3>{ped.nome} pede <em>+{rotuloDias(diasEntre(ped.de, ped.para))}</em></h3></div></header>
          <div className="mpa-de-para"><span><small>Hoje</small><s>{longo(ped.de)}</s></span><Icone n="seta" t={18} /><span className="novo"><small>Pedido</small><b>{longo(ped.para)}</b></span></div>
          <q>{ped.motivo}</q>
          <Decidir decidir={x.decidir} dias={diasEntre(ped.de, ped.para)} />
        </section>
      )}
      <div className="mpa-linha">
        {ped && !x.podeDecidir && (
          <span className="mpa-aguarda" role="status"><i aria-hidden="true" />{x.souQuemPediu ? 'Você pediu' : `${primeiro(ped.nome)} pediu`} +{rotuloDias(diasEntre(ped.de, ped.para))} (até {curto(ped.para)}) · aguardando {primeiro(x.quemDecide)}{x.souQuemPediu && <Retirar retirar={x.retirar} />}</span>
        )}
        {!ped && x.podePedir && <button type="button" className="mpa-pedir" onClick={abrir}><Icone n="relogio" t={16} />Pedir mais prazo<Ajuda chave="g3-pedir-prazo" /></button>}
        {r.vezes > 0 && <button type="button" className="mp-link" aria-expanded={verHist} onClick={() => setVerHist(!verHist)}>Esticado {r.vezes}× · original {curto(r.original)}</button>}
      </div>
      {verHist && x.historico.length > 0 && <Linhas h={x.historico} />}
      <dialog ref={folha} className="mpa-folha" aria-labelledby="mpa-tit" onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
        <div className="mpa-folha-in">
          <i className="mpa-pega" aria-hidden="true" />
          <header><h3 id="mpa-tit">Pedir mais prazo</h3><button type="button" className="mp-x" aria-label="Fechar" onClick={fechar}><Icone n="fechar" t={18} /></button></header>
          <p className="mpa-hoje">Prazo de hoje: <b>{longo(x.prazo)} às {hora(x.prazo)}</b></p>
          <Atalhos p={p} prazo={x.prazo} agora={agora} />
          <div className={'mpa-previa' + (p.dias > 0 ? ' on' : '')} aria-live="polite">
            {p.dias > 0 ? <><s>{curto(x.prazo)}</s><Icone n="seta" t={16} /><b>{longo(p.para)}</b><em>+{rotuloDias(p.dias)}</em></> : <span>Escolha quantos dias a mais</span>}
          </div>
          <Motivo p={p} />
          <p className="mp-dica">{x.quemDecide} recebe o pedido e aprova ou nega. Fica no histórico do comando.</p>
          <BotaoEnviar p={p} pedir={x.pedir} depois={fechar} quemDecide={x.quemDecide} />
        </div>
      </dialog>
    </div>
  )
}
