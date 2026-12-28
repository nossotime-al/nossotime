import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icone } from '../icones'
import { fechado, type Item } from '../lib/modelo'
import { escutarNotificacoes, marcarNotifLida, marcarTodasLidas, prazosDeHoje, quandoCurto, semPendenciaDoFechado, type Notificacao } from '../lib/notificacoes'
import './notificacoes.css'

/*
 * B2-03: sino com contador no topo. Abre a lista clara ("Paula te marcou no comando X", "O prazo de Y vence hoje",
 * "Carlos concluiu Z"); tocar leva ao cartão e a notificação some. "Marcar todas como lidas".
 * Modelo A (gaveta lateral, recomendado). Os cartões com novidade ficam em destaque em Demandas (Caixa.tsx).
 */
export function useNotificacoes(uid: string, itens: Item[]) {
  const [avisos, setAvisos] = useState<Notificacao[]>([])
  const [, setVer] = useState(0)
  useEffect(() => (uid ? escutarNotificacoes(uid, setAvisos) : undefined), [uid])
  useEffect(() => { const f = () => setVer((v) => v + 1); addEventListener('nt-notif', f); return () => removeEventListener('nt-notif', f) }, [])
  const prazos = prazosDeHoje(itens, uid)
  const fechados = itens.filter(fechado).map((i) => i.id).join(',')
  return useMemo(() => semPendenciaDoFechado([...prazos, ...avisos], itens).sort((a, b) => Number(Boolean(a.lido)) - Number(Boolean(b.lido)) || b.em - a.em), [avisos, fechados, JSON.stringify(prazos.map((p) => p.id + p.lido))]) // eslint-disable-line react-hooks/exhaustive-deps
}

const iniciais = (n?: string) => (n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0]).join('').toUpperCase()
/** Etiqueta do tipo (aparência Cockpit mostra como selo). */
const ROTULO: Record<string, string> = { marcacao: 'Marcação', prazo: 'Prazo', concluido: 'Concluído', progresso: 'Andamento', apoio: 'Apoio', cobranca: 'Cobrança', reuniao: 'Reunião', outro: 'Aviso' }
const COR: Record<string, string> = { marcacao: 'azul', prazo: 'vermelho', concluido: 'verde', progresso: 'ouro', apoio: 'cinza', cobranca: 'vermelho', reuniao: 'azul', outro: 'cinza' }

function Linha({ n, abrir }: { n: Notificacao; abrir: () => void }) {
  return (
    <button className={'nt-not' + (n.lido ? '' : ' nl')} data-rotulo={ROTULO[n.tipo] ?? 'Aviso'} data-cor={COR[n.tipo] ?? 'cinza'} onClick={abrir}>
      <span className={'nt-av ' + COR[n.tipo]}>{n.tipo === 'prazo' || n.tipo === 'cobranca' ? <Icone n="relogio" t={16} /> : n.tipo === 'concluido' ? <Icone n="adm" t={16} /> : iniciais(n.quem) || <Icone n="alerta" t={16} />}</span>
      <span className="nt-txt"><span>{n.frase}</span><small>{n.prazo ? 'hoje' : quandoCurto(n.em)}{n.urgente ? ' · urgente' : ''}</small></span>
      {!n.lido && <i className="nt-pt" aria-label="não lida" />}
    </button>
  )
}

export function SinoNotificacoes({ uid, lista, ir }: { uid: string; lista: Notificacao[]; ir: (h: string) => void }) {
  const [aberto, setAberto] = useState(false)
  const naoLidas = lista.filter((n) => !n.lido).length
  useEffect(() => {
    if (!aberto) return
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setAberto(false) }
    addEventListener('keydown', esc); return () => removeEventListener('keydown', esc)
  }, [aberto])
  const abrir = (n: Notificacao) => {
    setAberto(false)
    void marcarNotifLida(uid, n)
    if (n.item) ir('#item/' + n.item); else if (n.reuniao) ir('#reuniao/' + n.reuniao)
  }
  const novas = lista.filter((n) => !n.lido), antes = lista.filter((n) => n.lido).slice(0, 30)
  return (
    <>
      <button className="btn quieto nt-sino" data-visita="sino" aria-label={`Notificações${naoLidas ? `: ${naoLidas} não lidas` : ''}`} title="Notificações" onClick={() => setAberto(true)}>
        <Icone n="alerta" t={20} />{naoLidas > 0 && <b className="nt-cont">{naoLidas > 99 ? '99+' : naoLidas}</b>}
      </button>
      {aberto && createPortal(
        <div className="nt-veu" onClick={() => setAberto(false)}>
          <aside className="nt-gaveta" role="dialog" aria-label="Notificações" onClick={(e) => e.stopPropagation()}>
            <header>
              <h3>Notificações<small className="nt-novas">{naoLidas ? `${naoLidas} ${naoLidas === 1 ? 'nova' : 'novas'} para você` : 'Tudo em dia'}</small></h3>
              {naoLidas > 0 && <button className="nt-link" onClick={() => void marcarTodasLidas(uid, lista)}>Marcar todas como lidas</button>}
              <button className="btn quieto nt-fechar" aria-label="Fechar" onClick={() => setAberto(false)}><Icone n="fechar" t={18} /></button>
            </header>
            <div className="nt-corpo">
              {novas.length > 0 && <p className="nt-sec nt-sec-novas">NOVAS</p>}
              {!lista.length && <p className="dica nt-vazio">Nenhuma notificação nos últimos 7 dias.</p>}
              {novas.map((n) => <Linha key={n.id} n={n} abrir={() => abrir(n)} />)}
              {antes.length > 0 && <p className="nt-sec">JÁ LIDAS</p>}
              {antes.map((n) => <Linha key={n.id} n={n} abrir={() => abrir(n)} />)}
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  )
}
