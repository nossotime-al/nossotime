import { AltoDaJanela } from './fone/Completa'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { cobrancasPendentes, verCobranca } from '../lib/dados'
import type { Item, Membro } from '../lib/modelo'
import { Icone } from '../icones'
import { Ajuda } from './Ajuda'
import './cobranca.css'

/*
 * Cobrança séria · Modelo A (dono, 06/12): janela vermelha no meio da tela, por cima de tudo, para quem foi cobrado.
 * Só sai com "Vi a cobrança" ou com uma resposta (rápida ou escrita), que vai para o histórico e avisa quem cobrou.
 * Quem cobrou vê a hora em que cada um viu (StatusCobrancas).
 */
const hora = (n: number) => new Date(n).toLocaleTimeString('pt-BR', { timeZone: 'America/Maceio', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
const quandoFoi = (n: number) => {
  const d = new Date(n), hoje = new Date()
  const mesmo = d.toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) === hoje.toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
  return mesmo ? `hoje, ${hora(n)}` : `${d.toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })}, ${hora(n)}`
}
const sobrePrazo = (i: Item) => {
  const dias = Math.floor((Date.now() - i.prazo) / 864e5)
  if (i.prazo > Date.now()) return `prazo ${new Date(i.prazo).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio', day: '2-digit', month: '2-digit' })}`
  return dias < 1 ? 'prazo vence hoje' : dias === 1 ? 'prazo vencido ontem' : `prazo vencido há ${dias} dias`
}
const RAPIDAS = ['Entrego hoje', 'Entrego amanhã', 'Preciso de apoio']

export function JanelaCobranca({ eu, itens, ir }: { eu: Membro; itens: Item[]; ir: (h: string) => void }) {
  const [feitas, setFeitas] = useState<string[]>([])
  const [escrever, setEscrever] = useState(false)
  const [texto, setTexto] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const lista = cobrancasPendentes(itens, eu.id).filter((x) => !feitas.includes(x.cid))
  if (!lista.length) return null
  const { item, cid, c } = lista[0]
  const responder = async (r?: string) => {
    setOcupado(true); setErro('')
    try { await verCobranca(item, cid, eu, r); setFeitas((f) => [...f, cid]); setEscrever(false); setTexto('') }
    catch (e) { setErro((e as Error).message || 'Não deu certo. Tente de novo.') } finally { setOcupado(false) }
  }
  const quem = c.assinatura || c.nome
  return createPortal(
    <div className="cb-veu" role="alertdialog" aria-modal="true" aria-labelledby="cb-tit">
      <div className="cb-jan"><AltoDaJanela gesto="preocupado" />
        <header>
          <span className="cb-tag"><Icone n="relogio" t={18} /> COBRANÇA{c.n > 1 ? ` · ${c.n}ª VEZ` : ''}{lista.length > 1 ? ` · 1 de ${lista.length}` : ''}</span>
          <h3 id="cb-tit"><button className="cb-abrir" onClick={() => ir('#item/' + item.id)}>{item.titulo}</button></h3>
          <small>{quem} · {quandoFoi(c.em)} · {sobrePrazo(item)}</small>
        </header>
        <div className="cb-corpo">
          <p className="cb-msg">{c.texto}</p>
          {!escrever ? <>
            <small className="cb-rot">Responder agora (vai para o histórico):</small>
            <div className="cb-chips">
              {RAPIDAS.map((r) => <button key={r} disabled={ocupado} onClick={() => void responder(r)}>{r}</button>)}
              <button disabled={ocupado} onClick={() => setEscrever(true)}>Explicar...</button>
            </div>
          </> : <div className="cb-escrever">
            <textarea autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: termino hoje às 16h, falta a pintura." />
            <div className="cb-linha"><button className="cb-sec" onClick={() => setEscrever(false)}>Voltar</button><button className="cb-pri" disabled={ocupado || !texto.trim()} onClick={() => void responder(texto)}>Enviar resposta <Ajuda chave="g7-cob-enviar" /></button></div>
          </div>}
          {!escrever && <button className="cb-pri cb-vi" disabled={ocupado} onClick={() => void responder()}>Vi a cobrança <Ajuda chave="vi-cobranca" /></button>}
          {erro && <p className="erro">{erro}</p>}
          <p className="cb-nota">A janela só sai quando você der retorno. {c.nome.split(' ')[0]} vê a hora em que você viu.</p>
        </div>
      </div>
    </div>, document.body)
}

/** Para quem cobrou (e quem está no item): cada cobrança com quem já viu, a hora e a resposta. */
export function StatusCobrancas({ item }: { item: Item }) {
  const l = Object.entries(item.cobrancas ?? {}).sort((a, b) => b[1].em - a[1].em)
  if (!l.length) return null
  return (
    <section className="bloco cb-status">
      <h2>Cobranças ({l.length})</h2>
      {l.map(([cid, c]) => {
        const para = Object.entries(c.para ?? {})
        const viram = para.filter(([u]) => c.vistas?.[u]).length
        return (
          <div key={cid} className="cb-st">
            <div className="cb-st-cab"><b>{c.n}ª cobrança · {c.nome.split(' ')[0]}</b><small>{quandoFoi(c.em)}{c.reenviada ? ' · reenviada no celular' : ''}</small></div>
            <p>"{c.texto}"</p>
            {para.map(([u, nome]) => {
              const v = c.vistas?.[u]
              return <div key={u} className="cb-st-li"><span>{nome}</span>{v ? <em className="ok">Vista às {hora(v.em)}{v.resposta ? ` · "${v.resposta}"` : ''}</em> : <em className="no">Ainda não vista</em>}</div>
            })}
            {para.length > 0 && viram < para.length && <small className="cb-st-nota">Se ninguém vir em 2 horas, o celular avisa de novo.</small>}
          </div>
        )
      })}
    </section>
  )
}

/** Números para relatório e ficha: total de cobranças e tempo médio até a pessoa ver. */
export function resumoCobrancas(itens: Item[], uid?: string) {
  let total = 0, vistas = 0, soma = 0, semVer = 0
  for (const i of itens) for (const c of Object.values(i.cobrancas ?? {})) for (const u of Object.keys(c.para ?? {})) {
    if (uid && u !== uid) continue
    total++
    const v = c.vistas?.[u]
    if (v) { vistas++; soma += Math.max(0, v.em - c.em) } else semVer++
  }
  const media = vistas ? Math.round(soma / vistas / 60000) : 0
  return { total, semVer, mediaMin: media, mediaTexto: !vistas ? '—' : media < 60 ? `${media} min` : `${Math.floor(media / 60)}h${String(media % 60).padStart(2, '0')}` }
}
