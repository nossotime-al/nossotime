import { useEffect, useState } from 'react'
import { Icone } from '../icones'
import { createPortal } from 'react-dom'

/*
 * Botão 🔄 Atualizar e aviso de versão nova.
 * Cada publicação gera um número de versão (versao.json). O app confere ao abrir, ao voltar para a tela
 * e a cada 5 minutos; se mudou, mostra "Nova versão disponível". O botão limpa o que ficou guardado e recarrega.
 */
declare const __VERSAO__: string

export async function atualizarAgora() {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    await reg?.update().catch(() => {})
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
  } catch { /* segue para recarregar */ }
  const u = new URL(location.href)
  u.searchParams.set('v', Date.now().toString(36))
  location.replace(u.toString())
}

async function versaoPublicada(): Promise<string> {
  try {
    const r = await fetch('./versao.json?t=' + Date.now(), { cache: 'no-store' })
    if (!r.ok) return ''
    return String((await r.json()).v || '')
  } catch { return '' }
}

export function useVersaoNova() {
  const [nova, setNova] = useState(false)
  useEffect(() => {
    let vivo = true
    const conferir = () => void versaoPublicada().then((v) => { if (vivo && v && v !== __VERSAO__) setNova(true) })
    // tira o "?v=" da barra depois de atualizar
    if (new URL(location.href).searchParams.has('v')) { const u = new URL(location.href); u.searchParams.delete('v'); history.replaceState(history.state, '', u.toString()) }
    conferir()
    const vis = () => { if (document.visibilityState === 'visible') conferir() }
    document.addEventListener('visibilitychange', vis)
    const t = setInterval(conferir, 5 * 60 * 1000)
    return () => { vivo = false; document.removeEventListener('visibilitychange', vis); clearInterval(t) }
  }, [])
  return nova
}

/* ------------------------------------------------------------------------------------------------
 * "Seu dia em números" (escolhido pelo dono em 29/11/2026): ao tocar em 🔄, enquanto o app atualiza,
 * os números da tela em que a pessoa está aparecem grandes, um por vez, contando até o valor de agora.
 * Cada tela chama definirNumeros([...]) com os seus próprios dados; sem dados, mostra só "Atualizando".
 * ---------------------------------------------------------------------------------------------- */
export type Cena = { rotulo: string; numero: number; sufixo?: string; cor?: string; texto?: string; serie?: number[] }
let cenasAtuais: Cena[] = []
let cenasJson = ''
/** Pode ser chamada a cada desenho da tela: só grava quando os números mudam. */
export function definirNumeros(cenas: Cena[]) {
  const novas = cenas.filter((c) => Number.isFinite(c.numero)).slice(0, 3)
  const j = JSON.stringify(novas)
  if (j === cenasJson) return
  cenasAtuais = novas; cenasJson = j
  try { localStorage.setItem('nt-numeros', j) } catch { /* */ }
}
function cenasGuardadas(): Cena[] {
  if (cenasAtuais.length) return cenasAtuais
  try { return (JSON.parse(localStorage.getItem('nt-numeros') || '[]') as Cena[]).slice(0, 3) } catch { return [] }
}
const POR_CENA = 1500

const CSS_NUM = `
.sdn{position:fixed;inset:0;z-index:2147483000;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;color:#E8EEF8;
font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:radial-gradient(500px 420px at 50% 30%,#16397a,transparent 70%),linear-gradient(170deg,#061630,#030914);animation:sdn-in .3s ease both}
@keyframes sdn-in{from{opacity:0}}
.sdn-c{display:flex;flex-direction:column;align-items:center;animation:sdn-c .45s cubic-bezier(.2,1,.3,1) both}
@keyframes sdn-c{from{opacity:0;transform:translateY(16px) scale(.96)}}
.sdn-l{font-size:12px;letter-spacing:.22em;text-transform:uppercase;font-weight:700;color:#8FA6CC}
.sdn-n{font:200 clamp(96px,26vw,170px)/1 Outfit,Inter,system-ui,sans-serif;margin-top:14px;font-variant-numeric:tabular-nums}
.sdn-t{font-size:15px;color:#A8B8D0;margin-top:12px;max-width:300px;line-height:1.45}
.sdn-s{width:min(300px,80vw);height:70px;margin-top:22px}
.sdn-s path.l{stroke-dasharray:600;stroke-dashoffset:600;animation:sdn-d 1.1s .15s ease forwards}
@keyframes sdn-d{to{stroke-dashoffset:0}}
.sdn-dots{position:absolute;bottom:max(56px,env(safe-area-inset-bottom));display:flex;gap:6px}
.sdn-dots span{width:7px;height:7px;border-radius:7px;background:rgba(255,255,255,.25);transition:width .3s,background .3s}
.sdn-dots span.on{width:22px;background:#4FB3F2}
.sdn-ok{margin-top:14px;font-weight:700;color:#4fe3a1;animation:sdn-c .4s ease both}
@media (prefers-reduced-motion:reduce){.sdn,.sdn *{animation:none!important}.sdn-s path.l{stroke-dashoffset:0}}`

function Conta({ ate }: { ate: number }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    let raf = 0; const t0 = performance.now(), dur = 900
    const passo = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(ate * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo); return () => cancelAnimationFrame(raf)
  }, [ate])
  return <>{(Number.isInteger(ate) ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('pt-BR')}</>
}

function Serie({ vals, cor }: { vals: number[]; cor: string }) {
  const max = Math.max(1, ...vals), w = 300, h = 70
  const pts = vals.map((x, i) => [(i / Math.max(1, vals.length - 1)) * w, h - 6 - (x / max) * (h - 14)])
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ')
  return (
    <svg className="sdn-s" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
      <defs><linearGradient id="sdn-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={cor} stopOpacity=".4" /><stop offset="1" stopColor={cor} stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L${w} ${h} L0 ${h}Z`} fill="url(#sdn-g)" />
      <path className="l" d={d} fill="none" stroke={cor} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 6px ${cor})` }} />
    </svg>
  )
}

export function SeuDiaEmNumeros({ cenas }: { cenas: Cena[] }) {
  const [k, setK] = useState(0)
  useEffect(() => {
    if (!cenas.length) return
    const t = setInterval(() => setK((x) => Math.min(cenas.length - 1, x + 1)), POR_CENA)
    return () => clearInterval(t)
  }, [cenas.length])
  const c = cenas[k]
  const ultima = k === cenas.length - 1
  return createPortal(
    <div className="sdn" role="status" aria-live="polite">
      <style>{CSS_NUM}</style>
      {c ? (
        <div className="sdn-c" key={k}>
          <div className="sdn-l">{c.rotulo}</div>
          <div className="sdn-n" style={{ color: c.cor ?? '#4FB3F2', textShadow: `0 0 40px ${(c.cor ?? '#4FB3F2')}55` }}><Conta ate={c.numero} />{c.sufixo ?? ''}</div>
          {c.texto && <div className="sdn-t">{c.texto}</div>}
          {c.serie && c.serie.length > 1 && <Serie vals={c.serie} cor={c.cor ?? '#4FB3F2'} />}
          {ultima && <div className="sdn-ok" style={{ animationDelay: '.6s' }}>✓ atualizando o seu painel…</div>}
        </div>
      ) : (
        <div className="sdn-c"><div className="sdn-l">Atualizando</div><div className="sdn-n" style={{ color: '#4FB3F2' }}><Icone n="atualizar" t={64} className="gira" /></div></div>
      )}
      {cenas.length > 1 && <div className="sdn-dots">{cenas.map((_, i) => <span key={i} className={i === k ? 'on' : ''} />)}</div>}
    </div>,
    document.body,
  )
}

/** Mostra os números e, enquanto isso, limpa o que ficou guardado; recarrega no fim. */
export function useAtualizarComNumeros() {
  const [cenas, setCenas] = useState<Cena[] | null>(null)
  const iniciar = () => {
    if (cenas) return
    const cs = cenasGuardadas()
    setCenas(cs)
    setTimeout(() => void atualizarAgora(), Math.max(1200, cs.length * POR_CENA + 300))
  }
  return { ativo: Boolean(cenas), iniciar, Tela: () => (cenas ? <SeuDiaEmNumeros cenas={cenas} /> : null) }
}

export function BotaoAtualizar({ className = '' }: { className?: string }) {
  const { ativo, iniciar, Tela } = useAtualizarComNumeros()
  return (
    <>
      <button type="button" className={'btn-atualizar ' + className} title="Atualizar o app" aria-label="Atualizar o app" onClick={iniciar}>
        <span className={ativo ? 'gira' : ''} style={{ display: 'inline-flex' }}><Icone n="atualizar" t={20} /></span>
      </button>
      <Tela />
    </>
  )
}

export function AvisoVersao() {
  const nova = useVersaoNova()
  const { iniciar, Tela } = useAtualizarComNumeros()
  return (
    <>
      <Tela />
      {nova && (
        <button type="button" className="aviso-versao" onClick={iniciar}>
          ✨ Nova versão disponível · <b>Atualizar</b>
        </button>
      )}
    </>
  )
}
