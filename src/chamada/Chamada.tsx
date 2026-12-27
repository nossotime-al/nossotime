/*
 * Telas da chamada (igual nos três apps). A mesma estrutura ganha um desenho diferente em cada aparência
 * (chamada.css): Aurora, Cockpit e Marca. A aparência é lida do próprio app (data-ap, data-tema ou data-linha).
 *
 * Peças:
 *  - <CamadaChamada/>: fica uma vez na raiz do app. Mostra a chamada tocando, a chamada em curso, a bolha
 *    (chamada minimizada) e a faixa vermelha de tela compartilhada.
 *  - <BotoesLigar/>: os botões de voz e vídeo, para o suporte e para o chat.
 */
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent as KE, type PointerEvent as PE, type RefObject } from 'react'
import { Ajuda } from '../telas/Ajuda'
import {
  alternarCam, alternarMic, assinar, assinarToques, atender, destravarSom, ehSimulado, encerrar, estadoAtual, fecharResumo,
  ligar, limparAviso, minimizar, mostrarTela, pararTela, pedirTela, recusar, recusarPedidoTela, suporte, toquesAgora,
  virarCamera, type Destino, type EstadoChamada, type Tipo, type Toque,
} from './nucleo'

export type Aparencia = 'aurora' | 'cockpit' | 'marca'

// ------------------------------------------------------------------ aparência do app
function lerAparencia(): Aparencia {
  const h = document.documentElement.dataset
  const v = h.ap || h.tema || ({ '1': 'aurora', '2': 'cockpit', '3': 'marca' } as Record<string, string>)[h.linha ?? ''] || 'marca'
  return v === 'aurora' || v === 'cockpit' ? v : 'marca'
}
function useAparencia(): Aparencia {
  return useSyncExternalStore((f) => {
    const o = new MutationObserver(f)
    o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-ap', 'data-tema', 'data-linha'] })
    return () => o.disconnect()
  }, lerAparencia, () => 'marca')
}

const useChamada = () => useSyncExternalStore(assinar, estadoAtual, () => null)
const useToques = () => useSyncExternalStore(assinarToques, toquesAgora, () => [] as Toque[])

// ------------------------------------------------------------------ ícones (traço 1.8, 24px)
const I = {
  fone: <path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z" />,
  desligar: <path d="M3 15.5c4.9-4.6 13.1-4.6 18 0l-2.4 2.6-3.4-1.4v-2.6a12 12 0 0 0-6.4 0v2.6l-3.4 1.4z" />,
  video: <><rect x="2.5" y="6" width="13" height="12" rx="2.5" /><path d="m15.5 10.5 6-3.5v10l-6-3.5" /></>,
  semVideo: <><path d="M10 6h3.5A2 2 0 0 1 15.5 8v4M15.5 15.5V16a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2" /><path d="m15.5 10.5 6-3.5v10l-3-1.75M3 3l18 18" /></>,
  mic: <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>,
  semMic: <><path d="M15 9.5V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.5 2.6M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.6 2.8M12 18v3M3 3l18 18" /></>,
  tela: <><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8 21h8M12 17v4M12 13V8m-2.5 2.5L12 8l2.5 2.5" /></>,
  pararTela: <><rect x="2.5" y="4" width="19" height="13" rx="2" /><path d="M8 21h8M12 17v4M9.5 8l5 5m0-5-5 5" /></>,
  virar: <><path d="M4 8h3l1.5-2h7L17 8h3v11H4z" /><path d="M9.5 13.5a2.5 2.5 0 0 0 4.6 1.3M14.5 12.5a2.5 2.5 0 0 0-4.6-1.3M14.5 10v2.5H12M9.5 16v-2.5H12" /></>,
  olho: <><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>,
  minimizar: <path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7" />,
  ampliar: <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />,
  fechar: <path d="M6 6l12 12M18 6 6 18" />,
  celular: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18.5h2" /></>,
  alerta: <><path d="M12 3 2 20h20z" /><path d="M12 10v4M12 17v.01" /></>,
}
function Ic({ n, t = 22 }: { n: keyof typeof I; t?: number }) {
  return <svg className="ch-ic" width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{I[n]}</svg>
}

// ------------------------------------------------------------------ pequenos
const iniciais = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('') || '?'
const relogio = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); const h = Math.floor(s / 3600); const m = Math.floor((s % 3600) / 60); const r = s % 60; return (h ? `${h}:${String(m).padStart(2, '0')}` : String(m).padStart(2, '0')) + ':' + String(r).padStart(2, '0') }
function useAgora(ativo: boolean) {
  const [t, setT] = useState(() => Date.now())
  useEffect(() => { if (!ativo) return; const i = setInterval(() => setT(Date.now()), 500); return () => clearInterval(i) }, [ativo])
  return t
}

function Video({ stream, espelhar, mudo, rotulo, ajuste = 'cover' }: { stream: MediaStream | null; espelhar?: boolean; mudo?: boolean; rotulo: string; ajuste?: 'cover' | 'contain' }) {
  const r = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = r.current; if (!v) return
    if (v.srcObject !== stream) v.srcObject = stream
    if (stream) void v.play().catch(() => undefined)
  }, [stream])
  return <video ref={r} className={`ch-video${espelhar ? ' ch-espelho' : ''}`} style={{ objectFit: ajuste }} autoPlay playsInline muted={mudo ?? true} aria-label={rotulo} />
}

/** Avatar grande com anel (pulsa enquanto toca, mexe com a voz quando conectado). */
function Rosto({ nome, pulsando }: { nome: string; pulsando?: boolean }) {
  return (
    <div className={`ch-rosto${pulsando ? ' ch-pulsa' : ''}`} aria-hidden="true">
      <span className="ch-anel" /><span className="ch-anel ch-anel2" />
      <span className="ch-ini">{iniciais(nome)}</span>
    </div>
  )
}

// ------------------------------------------------------------------ som do toque (sem arquivo: gerado na hora)
function useToque(tipo: 'entrando' | 'saindo' | null) {
  useEffect(() => {
    if (!tipo) return
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    let ctx: AudioContext | null = null
    try { ctx = AC ? new AC() : null } catch { ctx = null }
    let vivo = true
    const tom = (f: number, ini: number, dur: number, vol: number) => {
      if (!ctx) return
      const o = ctx.createOscillator(); const g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = f
      g.gain.setValueAtTime(0, ctx.currentTime + ini)
      g.gain.linearRampToValueAtTime(vol, ctx.currentTime + ini + 0.03)
      g.gain.setValueAtTime(vol, ctx.currentTime + ini + dur - 0.05)
      g.gain.linearRampToValueAtTime(0, ctx.currentTime + ini + dur)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + ini); o.stop(ctx.currentTime + ini + dur + 0.02)
    }
    const ciclo = () => {
      if (!vivo) return
      if (tipo === 'entrando') { tom(880, 0, 0.18, 0.12); tom(1175, 0.22, 0.18, 0.12); tom(880, 0.6, 0.18, 0.12); tom(1175, 0.82, 0.18, 0.12); navigator.vibrate?.([300, 200, 300]) }
      else tom(440, 0, 1.2, 0.05)
    }
    ciclo()
    const i = setInterval(ciclo, tipo === 'entrando' ? 2400 : 3600)
    return () => { vivo = false; clearInterval(i); navigator.vibrate?.(0); void ctx?.close().catch(() => undefined) }
  }, [tipo])
}

/** Tela acesa durante a chamada (celular não apaga no meio da conversa). */
function useTelaAcesa(ativo: boolean) {
  useEffect(() => {
    if (!ativo || !('wakeLock' in navigator)) return
    let trava: WakeLockSentinel | null = null
    let vivo = true
    const pedir = () => { void navigator.wakeLock.request('screen').then((t) => { if (vivo) trava = t; else void t.release() }).catch(() => undefined) }
    pedir()
    const volta = () => { if (document.visibilityState === 'visible') pedir() }
    document.addEventListener('visibilitychange', volta)
    return () => { vivo = false; document.removeEventListener('visibilitychange', volta); void trava?.release().catch(() => undefined) }
  }, [ativo])
}

/** Mantém o foco dentro da janela da chamada enquanto ela está aberta. */
function useFocoPreso(ref: RefObject<HTMLElement | null>, ativo: boolean) {
  useEffect(() => {
    if (!ativo) return
    const el = ref.current; if (!el) return
    const antes = document.activeElement as HTMLElement | null
    const primeiro = el.querySelector<HTMLElement>('[data-foco]') ?? el.querySelector<HTMLElement>('button:not([disabled])')
    primeiro?.focus({ preventScroll: true })
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const l = [...el.querySelectorAll<HTMLElement>('button:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null)
      if (!l.length) return
      const a = l[0]!, z = l[l.length - 1]!
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    el.addEventListener('keydown', tecla)
    return () => { el.removeEventListener('keydown', tecla); if (antes && document.contains(antes)) antes.focus({ preventScroll: true }) }
  }, [ref, ativo])
}

// ------------------------------------------------------------------ botões de ligar
type PropsLigar = { destino: Destino; className?: string; rotulos?: boolean; voz?: string; video?: string; desativado?: boolean }
export function BotoesLigar({ destino, className = '', rotulos = false, voz = 'Ligar', video = 'Vídeo', desativado }: PropsLigar) {
  const ap = useAparencia()
  const c = useChamada()
  const [erro, setErro] = useState('')
  const [indo, setIndo] = useState<Tipo | null>(null)
  const pode = suporte().chamada
  const ocupado = Boolean(c && c.fase !== 'encerrada')
  const quem = destino.para === 'suporte' ? 'o suporte' : (destino as { nome: string }).nome
  const ir = async (t: Tipo) => {
    setErro(''); setIndo(t)
    try { await ligar(destino, t) } catch (e) { setErro((e as Error).message) } finally { setIndo(null) }
  }
  useEffect(() => { if (!erro) return; const i = setTimeout(() => setErro(''), 6000); return () => clearTimeout(i) }, [erro])
  if (!pode) return null
  return (
    <span className={`ch-ligar ch-${ap}${rotulos ? ' ch-com-rotulo' : ''} ${className}`}>
      <button type="button" className="ch-ligar-b" onClick={() => void ir('voz')} disabled={desativado || ocupado || indo !== null} aria-label={`Ligar por voz para ${quem}`} title={`Ligar por voz para ${quem}`} aria-busy={indo === 'voz'}>
        <Ic n="fone" t={20} />{rotulos && <span>{voz}</span>}
      </button>
      <button type="button" className="ch-ligar-b" onClick={() => void ir('video')} disabled={desativado || ocupado || indo !== null} aria-label={`Chamada de vídeo com ${quem}`} title={`Chamada de vídeo com ${quem}`} aria-busy={indo === 'video'}>
        <Ic n="video" t={20} />{rotulos && <span>{video}</span>}
      </button>
      {erro && <span className="ch-ligar-erro" role="status">{erro}</span>}
    </span>
  )
}

// ------------------------------------------------------------------ camada global
type PropsCamada = { /** Time ADM: pode pedir para ver a tela do cliente */ equipeAdm?: boolean }
export function CamadaChamada({ equipeAdm = false }: PropsCamada) {
  const ap = useAparencia()
  const c = useChamada()
  const toques = useToques()
  const tocando = !c || c.fase === 'encerrada' ? toques[0] ?? null : null
  useToque(tocando ? 'entrando' : c?.fase === 'chamando' ? 'saindo' : null)
  useTelaAcesa(Boolean(c && c.fase !== 'encerrada'))
  return (
    <div className={`ch-raiz ch-${ap} rr-block`} data-chamada="">
      {c?.minhaTela && <FaixaTela c={c} />}
      {tocando && <Tocando t={tocando} />}
      {c && (c.minimizada && c.fase !== 'encerrada' ? <Bolha c={c} /> : <Janela c={c} equipeAdm={equipeAdm} ap={ap} />)}
    </div>
  )
}

/** Faixa vermelha fixa: aparece SEMPRE que a pessoa estiver mostrando a tela (trava 2 confere). */
function FaixaTela({ c }: { c: EstadoChamada }) {
  return (
    <div className="ch-faixa" role="status" aria-live="polite">
      <span className="ch-faixa-ponto" aria-hidden="true" />
      <span className="ch-faixa-txt">{c.minhaTela === 'app' ? 'Mostrando este app para ' : 'Mostrando sua tela para '}<strong>{c.outro.nome}</strong></span>
      <button type="button" className="ch-faixa-parar" onClick={() => void pararTela()}>Parar</button>
    </div>
  )
}

function Tocando({ t }: { t: Toque }) {
  const ref = useRef<HTMLDivElement>(null)
  const tit = useId()
  const [indo, setIndo] = useState(false)
  useFocoPreso(ref, true)
  const ir = async (video: boolean) => { setIndo(true); destravarSom(); try { await atender(t.id, video) } finally { setIndo(false) } }
  useEffect(() => {
    // na captura: o Esc é da chamada e não fecha também a janela do app que está atrás
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); void recusar(t.id) } }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [t.id])
  return (
    <div className="ch-tocando" ref={ref} role="alertdialog" aria-modal="true" aria-labelledby={tit} aria-describedby={tit + 'd'}>
      <div className="ch-tocando-cartao">
        <Rosto nome={t.de_nome} pulsando />
        <div className="ch-tocando-txt">
          <span className="ch-sobre">{t.sobre ?? (t.origem === 'chat' ? 'Chat' : 'Suporte')}</span>
          <strong id={tit}>{t.de_nome}</strong>
          <span id={tit + 'd'}>{t.tipo === 'video' ? 'Chamada de vídeo' : 'Chamada de voz'}</span>
        </div>
        <div className="ch-tocando-acoes">
          <button type="button" className="ch-b ch-vermelho" onClick={() => void recusar(t.id)} disabled={indo}>
            <span className="ch-b-ic"><Ic n="desligar" /></span><span className="ch-b-rot">{t.pool ? 'Agora não' : 'Recusar'}</span>
          </button>
          {t.tipo === 'video' && (
            <button type="button" className="ch-b ch-neutro" onClick={() => void ir(false)} disabled={indo}>
              <span className="ch-b-ic"><Ic n="semVideo" /></span><span className="ch-b-rot">Só voz</span>
            </button>
          )}
          <button type="button" className="ch-b ch-verde" data-foco="" onClick={() => void ir(t.tipo === 'video')} disabled={indo} aria-busy={indo}>
            <span className="ch-b-ic"><Ic n={t.tipo === 'video' ? 'video' : 'fone'} /></span><span className="ch-b-rot">Atender</span>
          </button>
        </div>
      </div>
    </div>
  )
}

/** Chamada minimizada: bolha que dá para arrastar, para usar o app (e mostrá-lo) durante a chamada. */
function Bolha({ c }: { c: EstadoChamada }) {
  const agora = useAgora(c.fase === 'em_curso')
  const [pos, setPos] = useState<{ x: number; y: number } | null>(() => { try { return JSON.parse(sessionStorage.getItem('ch-bolha') ?? 'null') } catch { return null } })
  const arrasto = useRef<{ dx: number; dy: number; moveu: boolean } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  const prender = useCallback((x: number, y: number) => {
    const w = ref.current?.offsetWidth ?? 180, h = ref.current?.offsetHeight ?? 64
    return { x: Math.min(Math.max(8, x), window.innerWidth - w - 8), y: Math.min(Math.max(8, y), window.innerHeight - h - 8) }
  }, [])
  useEffect(() => { const f = () => setPos((p) => (p ? prender(p.x, p.y) : p)); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [prender])
  const baixo = (e: PE) => {
    if ((e.target as HTMLElement).closest('button')) return
    const r = ref.current!.getBoundingClientRect()
    arrasto.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, moveu: false }
    ref.current!.setPointerCapture(e.pointerId)
  }
  const move = (e: PE) => { const a = arrasto.current; if (!a) return; a.moveu = true; setPos(prender(e.clientX - a.dx, e.clientY - a.dy)) }
  const solta = () => {
    const a = arrasto.current; arrasto.current = null
    if (!a?.moveu || !ref.current) return
    // gruda no lado mais perto
    const r = ref.current.getBoundingClientRect()
    const p = prender(r.left + r.width / 2 < window.innerWidth / 2 ? 8 : window.innerWidth, r.top)
    setPos(p); try { sessionStorage.setItem('ch-bolha', JSON.stringify(p)) } catch { /* sem guardar */ }
  }
  const tecla = (e: KE) => {
    const passo = e.shiftKey ? 48 : 16
    const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key]
    if (!d || !ref.current) return
    e.preventDefault(); const r = ref.current.getBoundingClientRect(); setPos(prender(r.left + d[0]!, r.top + d[1]!))
  }
  const video = c.dela.tela && c.delaTela ? c.delaTela : c.dela.cam && c.delaCam ? c.delaCam : null
  return (
    <div ref={ref} className={`ch-bolha${c.minhaTela ? ' ch-bolha-tela' : ''}`} style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
      onPointerDown={baixo} onPointerMove={move} onPointerUp={solta} onPointerCancel={solta} onKeyDown={tecla}
      role="region" aria-label={`Chamada com ${c.outro.nome}, minimizada. Use as setas para mover.`} tabIndex={0}>
      <div className="ch-bolha-mini">{video ? <Video stream={video} rotulo={`Vídeo de ${c.outro.nome}`} /> : <span className="ch-ini">{iniciais(c.outro.nome)}</span>}</div>
      <div className="ch-bolha-txt"><strong>{c.outro.nome}</strong><span aria-live="off">{c.fase === 'em_curso' && c.inicio ? relogio(agora - c.inicio) : c.fase === 'chamando' ? 'Chamando…' : 'Conectando…'}</span></div>
      <button type="button" className="ch-bolha-b" onClick={alternarMic} aria-pressed={!c.mic} aria-label={c.mic ? 'Desligar microfone' : 'Ligar microfone'}><Ic n={c.mic ? 'mic' : 'semMic'} t={18} /></button>
      <button type="button" className="ch-bolha-b" onClick={() => minimizar(false)} aria-label="Abrir a chamada"><Ic n="ampliar" t={18} /></button>
      <button type="button" className="ch-bolha-b ch-vermelho" onClick={() => void encerrar()} aria-label="Encerrar a chamada"><Ic n="desligar" t={18} /></button>
    </div>
  )
}

// ------------------------------------------------------------------ janela da chamada
function Janela({ c, equipeAdm, ap }: { c: EstadoChamada; equipeAdm: boolean; ap: Aparencia }) {
  const ref = useRef<HTMLDivElement>(null)
  const tit = useId()
  const agora = useAgora(c.fase === 'em_curso')
  const [folhaTela, setFolhaTela] = useState(false)
  const aberto = c.fase !== 'encerrada'
  useFocoPreso(ref, true)
  // o pedido do Time ADM abre a folha de escolha; quem decide é a pessoa
  useEffect(() => { if (c.pediuTela) setFolhaTela(true) }, [c.pediuTela])
  useEffect(() => { if (c.minhaTela || c.fase !== 'em_curso') setFolhaTela(false) }, [c.minhaTela, c.fase])
  useEffect(() => { if (!c.aviso) return; const i = setTimeout(limparAviso, 7000); return () => clearTimeout(i) }, [c.aviso])
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement
      if (alvo.closest('input, textarea, [contenteditable="true"]')) return
      if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation()
        if (folhaTela) { setFolhaTela(false); if (c.pediuTela) recusarPedidoTela(); return }
        if (c.fase === 'encerrada') fecharResumo()
        else if (c.fase === 'chamando' && c.souQuemLigou) void encerrar('Chamada cancelada.')
        else minimizar(true)
      } else if (aberto && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'm' || e.key === 'M') { e.preventDefault(); e.stopPropagation(); alternarMic() }
        if ((e.key === 'v' || e.key === 'V') && c.fase === 'em_curso') { e.preventDefault(); e.stopPropagation(); void alternarCam() }
      }
    }
    window.addEventListener('keydown', k, true)
    return () => window.removeEventListener('keydown', k, true)
  }, [c.fase, c.souQuemLigou, c.pediuTela, folhaTela, aberto])

  const tela = c.dela.tela ? c.dela.tela : null
  const espelhoReal = tela === 'app' && !ehSimulado()
  const camDela = c.dela.cam && c.delaCam
  const estado = c.fase === 'chamando' ? 'Chamando…' : c.fase === 'conectando' ? 'Conectando…' : c.fase === 'em_curso' ? (c.inicio ? relogio(agora - c.inicio) : '') : c.fim?.motivo ?? 'Chamada encerrada'
  const podeMostrar = c.fase === 'em_curso' && !c.minhaTela
  const ehAdmNoSuporte = equipeAdm && c.origem === 'suporte'

  return (
    <div ref={ref} className={`ch-janela ch-f-${c.fase}${tela ? ' ch-com-tela' : ''}${c.minhaTela ? ' ch-mostrando' : ''}`} role="dialog" aria-modal="true" aria-labelledby={tit} onClick={destravarSom}>
      <div className="ch-fundo" aria-hidden="true" />
      {ap === 'cockpit' && <span className="ch-cantos" aria-hidden="true" />}

      <header className="ch-topo">
        <div className="ch-quem">
          <span className="ch-sobre">{c.sobre}</span>
          <strong id={tit}>{c.outro.nome}</strong>
        </div>
        <div className="ch-medidores">
          <span className={`ch-tempo${c.fase === 'em_curso' ? '' : ' ch-tempo-fraco'}`} aria-live={c.fase === 'em_curso' ? 'off' : 'polite'}>{estado}</span>
          {c.fase === 'em_curso' && c.qualidade && (
            <span className={`ch-q ch-q-${c.qualidade}`} title={c.rede === 'servidor' ? 'Ligação passando por servidor' : 'Ligação direta'}>
              <span className="ch-q-barras" aria-hidden="true"><i /><i /><i /></span>
              <span className="ch-q-txt">{c.qualidade === 'boa' ? 'Boa' : c.qualidade === 'media' ? 'Média' : 'Fraca'}</span>
            </span>
          )}
        </div>
        {aberto && (
          <button type="button" className="ch-topo-b" onClick={() => minimizar(true)} aria-label="Minimizar e continuar usando o app" title="Minimizar (Esc)"><Ic n="minimizar" t={20} /></button>
        )}
      </header>

      <main className="ch-palco">
        {tela ? (
          <div className="ch-tela-dela" aria-label={`Tela de ${c.outro.nome}`}>
            {espelhoReal ? <EspelhoDela /> : <Video stream={c.delaTela} rotulo={`Tela de ${c.outro.nome}`} ajuste="contain" />}
            <span className="ch-etiqueta">{tela === 'app' ? `App de ${c.outro.nome}` : `Tela de ${c.outro.nome}`}</span>
          </div>
        ) : camDela ? (
          <Video stream={c.delaCam} rotulo={`Câmera de ${c.outro.nome}`} />
        ) : (
          <div className="ch-centro"><Rosto nome={c.outro.nome} pulsando={c.fase === 'chamando' || c.fase === 'conectando'} />{!c.dela.mic && c.fase === 'em_curso' && <span className="ch-mudo">Microfone de {c.outro.nome.split(' ')[0]} desligado</span>}</div>
        )}
        {tela && camDela && <div className="ch-pip ch-pip-dela"><Video stream={c.delaCam} rotulo={`Câmera de ${c.outro.nome}`} /></div>}
        {c.cam && c.minha && aberto && <div className="ch-pip ch-pip-eu"><Video stream={c.minha} espelhar={c.frontal} rotulo="Sua câmera" /></div>}
        {c.minhaTela && <div className="ch-aviso-tela" role="note"><Ic n="tela" t={18} /> {c.outro.nome} está vendo {c.minhaTela === 'app' ? 'este app' : 'a sua tela'}. Minimize para usar o app.</div>}
        {c.pedi && <div className="ch-aviso" role="status">Pedido enviado. {c.outro.nome.split(' ')[0]} escolhe se mostra a tela.</div>}
        {c.aviso && <div className="ch-aviso" role="status">{c.aviso}</div>}
      </main>

      {aberto ? (
        <nav className="ch-controles" aria-label="Controles da chamada">
          <Controle ic={c.mic ? 'mic' : 'semMic'} rot={c.mic ? 'Microfone' : 'Sem som'} ativo={!c.mic} onClick={alternarMic} dica="Ligar ou desligar o microfone (M)" />
          <Controle ic={c.cam ? 'video' : 'semVideo'} rot={c.cam ? 'Câmera' : 'Sem câmera'} ativo={!c.cam} onClick={() => void alternarCam()} disabled={c.fase !== 'em_curso'} dica="Ligar ou desligar a câmera (V)" />
          {c.podeVirar && c.cam && <Controle ic="virar" rot="Virar" onClick={() => void virarCamera()} dica="Trocar entre a câmera da frente e a de trás" />}
          {c.minhaTela
            ? <Controle ic="pararTela" rot="Parar tela" ativo onClick={() => void pararTela()} dica="Parar de mostrar a tela" />
            : <Controle ic="tela" rot="Mostrar tela" onClick={() => setFolhaTela(true)} disabled={!podeMostrar} dica="Mostrar a sua tela" />}
          {ehAdmNoSuporte && !tela && <Controle ic="olho" rot={c.pedi ? 'Pedido' : 'Pedir tela'} onClick={pedirTela} disabled={c.fase !== 'em_curso' || c.pedi} dica="Pedir para ver a tela do cliente" />}
          <button type="button" className="ch-b ch-vermelho ch-encerrar" onClick={() => void encerrar()} aria-label={c.fase === 'chamando' ? 'Cancelar a chamada' : 'Encerrar a chamada'}>
            <span className="ch-b-ic"><Ic n="desligar" /></span><span className="ch-b-rot">{c.fase === 'chamando' ? 'Cancelar' : 'Encerrar'}</span>
          </button>
          <Ajuda chave="g3-ch-controles" />
        </nav>
      ) : (
        <div className="ch-resumo">
          <span>{c.fim?.duracao ? `Durou ${relogio(c.fim.duracao)}` : ''}</span>
          <button type="button" className="ch-b ch-neutro" data-foco="" onClick={fecharResumo}><span className="ch-b-rot">Fechar</span></button>
        </div>
      )}

      {folhaTela && <FolhaTela c={c} fechar={() => setFolhaTela(false)} />}
    </div>
  )
}

function Controle({ ic, rot, onClick, ativo, disabled, dica }: { ic: keyof typeof I; rot: string; onClick: () => void; ativo?: boolean; disabled?: boolean; dica: string }) {
  return (
    <button type="button" className={`ch-b ch-ctl${ativo ? ' ch-ativo' : ''}`} onClick={onClick} disabled={disabled} aria-pressed={ativo ?? false} title={dica}>
      <span className="ch-b-ic"><Ic n={ic} /></span><span className="ch-b-rot">{rot}</span>
    </button>
  )
}

/** "Mostrar sua tela?": a escolha é sempre da pessoa, a cada chamada. */
function FolhaTela({ c, fechar }: { c: EstadoChamada; fechar: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const tit = useId()
  const sup = suporte()
  useFocoPreso(ref, true)
  const nao = () => { if (c.pediuTela) recusarPedidoTela(); fechar() }
  const escolher = (m: 'tela' | 'app') => { fechar(); void mostrarTela(m) }
  return (
    <div className="ch-folha-fundo" onClick={(e: { target: EventTarget; currentTarget: EventTarget }) => { if (e.target === e.currentTarget) nao() }}>
      <div className="ch-folha" ref={ref} role="dialog" aria-modal="true" aria-labelledby={tit}>
        <span className="ch-folha-alca" aria-hidden="true" />
        <h2 id={tit}>{c.pediuTela ? `${c.outro.nome} pediu para ver a sua tela` : 'Mostrar a sua tela?'}</h2>
        <p>{c.outro.nome} vai ver o que aparece na tela enquanto você mostrar. Senhas e códigos ficam escondidos. Você pode parar quando quiser.</p>
        <div className="ch-folha-ops">
          {sup.telaInteira && (
            <button type="button" className="ch-op" data-foco="" onClick={() => escolher('tela')}>
              <span className="ch-op-ic"><Ic n="tela" /></span>
              <span className="ch-op-txt"><strong>Mostrar a tela</strong><small>Você escolhe a tela, a janela ou a aba</small></span>
            </button>
          )}
          <button type="button" className="ch-op" data-foco={sup.telaInteira ? undefined : ''} onClick={() => escolher('app')}>
            <span className="ch-op-ic"><Ic n="celular" /></span>
            <span className="ch-op-txt"><strong>Mostrar só este app</strong><small>{sup.telaInteira ? 'Só o app aparece, o resto do aparelho não' : 'Este aparelho não deixa mostrar a tela inteira; o app aparece ao vivo'}</small></span>
          </button>
        </div>
        <button type="button" className="ch-folha-nao" onClick={nao}>Agora não</button>
      </div>
    </div>
  )
}

/** Mostra, ao vivo, o app de quem está mostrando "só este app". */
function EspelhoDela() {
  const ref = useRef<HTMLDivElement>(null)
  const [pronto, setPronto] = useState(false)
  useEffect(() => {
    let parar: (() => void) | null = null
    let vivo = true
    void import('./espelho').then(({ verApp }) => verApp(ref.current!)).then((f) => { if (vivo) { parar = f; setPronto(true) } else f() })
    return () => { vivo = false; parar?.() }
  }, [])
  return <div className="ch-espelho-dela" ref={ref} aria-busy={!pronto}>{!pronto && <span className="ch-carregando">Abrindo o app…</span>}</div>
}

