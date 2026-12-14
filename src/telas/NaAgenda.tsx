import { useEffect, useRef, useState, type ReactNode } from 'react'
import { aparelho, arquivoIcs, linkGoogle, nomeArquivo, type Aparelho, type Evento } from '../lib/naAgenda'
import { Icone } from '../icones'
import './naAgenda.css'

/*
 * Sugestão 11 (14/12): pôr compromissos da Agenda Oficial e reuniões na agenda do celular.
 * Desenho A escolhido por José (14/12): botão de calendário em cada compromisso e na reunião abre uma folha
 * com o dia em destaque e as duas agendas, a do aparelho primeiro.
 * Nada sai do app sem o toque da pessoa; o Google só recebe o que ela mesma abrir.
 */

export type Via = 'google' | 'arquivo'

/** abre o Google Agenda preenchido, ou entrega o arquivo .ics (iPhone, Outlook e outros) */
export function entregar(eventos: Evento[], via: Via) {
  if (!eventos.length) return
  if (via === 'google') { window.open(linkGoogle(eventos[0]), '_blank', 'noopener,noreferrer'); return }
  const blob = new Blob([arquivoIcs(eventos)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = eventos.length === 1 ? nomeArquivo(eventos[0].titulo) : 'agenda-nosso-time.ics'; a.rel = 'noopener'
  document.body.appendChild(a); a.click(); document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** o aparelho decide a ordem: no iPhone o Calendário vem primeiro, nos outros o Google */
const meuAparelho = () => aparelho(navigator.userAgent, navigator.maxTouchPoints)

/** as duas saídas, a do aparelho primeiro */
export function saidas(ap: Aparelho): { via: Via; nome: string; sub: string; icone: 'agenda' | 'celular' }[] {
  const g = { via: 'google' as const, nome: 'Google Agenda', sub: 'Abre o Google Agenda já preenchido, é só salvar', icone: 'agenda' as const }
  const i = { via: 'arquivo' as const, nome: ap === 'iphone' ? 'Calendário do iPhone' : 'iPhone, Outlook e outros', sub: 'Com aviso 30 minutos antes', icone: 'celular' as const }
  return ap === 'iphone' ? [i, g] : [g, i]
}

const fmt = (ms: number, o: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleString('pt-BR', o)
const horaTxt = (e: Evento) => fmt(e.inicio, { weekday: 'long', hour: '2-digit', minute: '2-digit' }).replace(/^./, (c) => c.toUpperCase())

function IconeMais({ t = 18 }: { t?: number }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /><path d="M12 13v5M9.5 15.5h5" /></svg>
}
function Certo({ t = 16 }: { t?: number }) {
  return <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path className="na-risco" d="m5 12.5 4.5 4.5L19 7.5" /></svg>
}

function Dia({ e }: { e: Evento }) {
  return <span className="na-dia" aria-hidden="true"><small>{fmt(e.inicio, { month: 'short' }).replace('.', '')}</small><b>{fmt(e.inicio, { day: '2-digit' })}</b></span>
}

/** folha de baixo no celular, cartão no meio na tela grande. <dialog> nativo: prende o foco, Esc fecha, o fundo fica inerte. */
function Folha({ aberta, fechar, rotulo, children }: { aberta: boolean; fechar: () => void; rotulo: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current; if (!d) return
    if (aberta && !d.open) d.showModal()
    if (!aberta && d.open) d.close()
  }, [aberta])
  return (
    <dialog ref={ref} className="na-folha" aria-label={rotulo} onClose={fechar} onClick={(e) => { if (e.target === e.currentTarget) fechar() }}>
      <div className="na-folha-corpo"><span className="na-alca" aria-hidden="true" />{children}</div>
    </dialog>
  )
}

/** linha de saída com estado: tocou, vira "Pronto" com o risco animado */
function Saida({ s, feito, tocar }: { s: ReturnType<typeof saidas>[number]; feito: boolean; tocar: () => void }) {
  return (
    <button type="button" className={'na-saida' + (feito ? ' feito' : '')} onClick={tocar}>
      <span className="na-saida-ic">{feito ? <Certo t={20} /> : <Icone n={s.icone} t={20} />}</span>
      <span className="na-saida-tx"><strong>{feito ? 'Pronto' : s.nome}</strong><small>{feito ? (s.via === 'google' ? 'Confira e toque em Salvar no Google Agenda' : 'Toque em Adicionar na agenda do celular') : s.sub}</small></span>
      <span className="na-seta" aria-hidden="true">›</span>
    </button>
  )
}

/* ───────────── A · Folha ───────────── */

/** modo 'icone': botão redondo no fim da linha da agenda. modo 'botao': botão com texto dentro da reunião. */
export function NaAgendaA({ evento, modo = 'icone' }: { evento: Evento; modo?: 'icone' | 'botao' }) {
  const [ap] = useState(meuAparelho)
  const [aberta, setAberta] = useState(false)
  const [feito, setFeito] = useState<Via | ''>('')
  const tocar = (v: Via) => { if (feito === v) return; entregar([evento], v); setFeito(v); setTimeout(() => setAberta(false), 1400) }
  return (
    <>
      {modo === 'icone'
        ? <button type="button" className="na-ic" aria-label={`Pôr na agenda do celular: ${evento.titulo}`} title="Pôr na agenda do celular" onClick={() => { setFeito(''); setAberta(true) }}><IconeMais /></button>
        : <button type="button" className="na-bt" onClick={() => { setFeito(''); setAberta(true) }}><IconeMais t={17} />Pôr na minha agenda</button>}
      <Folha aberta={aberta} fechar={() => setAberta(false)} rotulo="Pôr na agenda do celular">
        <div className="na-ev"><Dia e={evento} /><span><strong>{evento.titulo}</strong><small>{horaTxt(evento)}{evento.local ? ` · ${evento.local}` : ''}</small></span></div>
        <p className="na-folha-t">Pôr na agenda do celular</p>
        <div className="na-saidas">{saidas(ap).map((s) => <Saida key={s.via} s={s} feito={feito === s.via} tocar={() => tocar(s.via)} />)}</div>
        <button type="button" className="quieto largo na-fechar" onClick={() => setAberta(false)}>Fechar</button>
      </Folha>
    </>
  )
}
