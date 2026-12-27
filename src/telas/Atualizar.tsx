import { useEffect, useState } from 'react'
import { Icone } from '../icones'
import { createPortal } from 'react-dom'
import { comPrazo } from '../lib/comPrazo'
import './atualizar-anim.css'
import logoClaro from '../assets/nosso-time.svg'
import logoEscuro from '../assets/nosso-time-escuro.svg'

/*
 * Botão Atualizar e aviso de versão nova.
 * Cada publicação gera um número de versão (versao.json). O app confere ao abrir, ao voltar para a tela
 * e a cada 5 minutos; se mudou, mostra "Nova versão disponível". O botão limpa o que ficou guardado e recarrega.
 */
declare const __VERSAO__: string

/** Prazos da troca de versão (27/12, iPhone preso no nome nossotime.): nenhuma espera pode segurar a tela. */
const PRAZO_PREPARO = 1500
const PRAZO_CONFERIR = 5000
const PRAZO_TROCA = 8000

/** Recarrega na versão nova. Se em PRAZO_TROCA a página ainda for a mesma (internet parada), chama aoTravar para devolver a tela. */
export async function atualizarAgora(aoTravar?: () => void) {
  // o que está guardado NÃO é apagado aqui: se a internet parar no meio da troca, é com ele que o app abre
  await comPrazo(navigator.serviceWorker?.getRegistration().then((reg) => reg?.update()), PRAZO_PREPARO, undefined)
  if (aoTravar) setTimeout(aoTravar, PRAZO_TROCA)
  const u = new URL(location.href)
  u.searchParams.set('v', Date.now().toString(36))
  location.replace(u.toString())
}

/** Depois que a versão nova abriu, tira do aparelho os arquivos das versões antigas. */
async function limparVersoesAntigas() {
  try {
    if (!('caches' in window)) return
    const emUso = new Set([...performance.getEntriesByType('resource').map((e) => e.name), ...[...document.querySelectorAll<HTMLScriptElement>('script[src]')].map((e) => e.src)])
    for (const nome of await caches.keys()) {
      const c = await caches.open(nome)
      for (const q of await c.keys()) if (new URL(q.url).searchParams.has('v') || q.url.includes('/versao.json') || (q.url.includes('/assets/') && !emUso.has(q.url))) await c.delete(q)
    }
  } catch { /* fica para a próxima */ }
}

async function versaoPublicada(): Promise<string> {
  const ler = async () => {
    const r = await fetch('./versao.json?t=' + Date.now(), { cache: 'no-store' })
    return r.ok ? String((await r.json()).v || '') : ''
  }
  return comPrazo(ler(), PRAZO_CONFERIR, '')
}

export function useVersaoNova() {
  const [nova, setNova] = useState(false)
  useEffect(() => {
    let vivo = true
    const conferir = () => void versaoPublicada().then((v) => { if (vivo && v && v !== __VERSAO__) setNova(true) })
    // tira o "?v=" da barra depois de atualizar
    if (new URL(location.href).searchParams.has('v')) { const u = new URL(location.href); u.searchParams.delete('v'); history.replaceState(history.state, '', u.toString()); setTimeout(() => void limparVersoesAntigas(), 15000) }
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
let cenasJson = ''
/** Pode ser chamada a cada desenho da tela: só grava quando os números mudam. */
export function definirNumeros(cenas: Cena[]) {
  const novas = cenas.filter((c) => Number.isFinite(c.numero)).slice(0, 3)
  const j = JSON.stringify(novas)
  if (j === cenasJson) return
  cenasJson = j
  try { localStorage.setItem('nt-numeros', j) } catch { /* */ }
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

/*
 * Atualizar com a animação de cada aparência (dono 14/12: "tá muito fraco"; cada tema com a sua animação,
 * igual ao Time em Campo). Enquanto lê: véu do tema, anel contando 0-100% e as 3 partes ganhando o visto.
 * No fim: explosão do tema. Substitui o "Seu dia em números".
 * Dono 14/12 ("tem um delay na atualização e na entrada"): recarregar o app inteiro fazia a tela de entrada (só o logo)
 * aparecer enquanto o login e os dados voltavam. Os dados do Nosso Time já chegam ao vivo, então o app só recarrega quando
 * saiu uma versão nova; sem versão nova, a camada sai e a tela volta na hora, sem passar pela entrada.
 */
const LENDO = 2400
/** Depois da leitura: visto do tema (VISTO), o nome nossotime. (MARCA) e a saída da camada (SAIDA). Dono 14/12: o nome aparece no final. */
const VISTO = 1300
const MARCA = 1600
const SAIDA = 600
type Fase = 'lendo' | 'feito' | 'marca' | 'saindo'
const ETAPAS = ['Comandos e tarefas', 'Reuniões e agenda', 'Painel e números']
const PONTOS = [28, 58, 86]
const temaAtual = (): 'au' | 'ck' | 'mc' => { const a = document.documentElement.dataset.ap; return a === 'aurora' ? 'au' : a === 'cockpit' ? 'ck' : 'mc' }

function usePorcento(feito: boolean) {
  const [v, setV] = useState(0)
  useEffect(() => {
    if (feito) { setV(100); return }
    let raf = 0; const t0 = performance.now()
    const passo = (t: number) => { const k = Math.min(1, (t - t0) / LENDO); setV(Math.round(92 * (1 - Math.pow(1 - k, 2.2)))); if (k < 1) raf = requestAnimationFrame(passo) }
    raf = requestAnimationFrame(passo); return () => cancelAnimationFrame(raf)
  }, [feito])
  return v
}

export function AnimacaoAtualizar({ fase }: { fase: Fase }) {
  const feito = fase !== 'lendo'
  const [tema] = useState(temaAtual)
  const pct = usePorcento(feito)
  const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  useEffect(() => { document.body.dataset.atu = fase }, [fase])
  useEffect(() => () => { delete document.body.dataset.atu }, [])
  const visto = <svg viewBox="0 0 24 24" aria-hidden="true"><path className="aa-visto" d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  const titulo = feito ? (tema === 'ck' ? 'SINCRONIZADO' : tema === 'mc' ? 'Tudo em dia' : 'Tudo atualizado') : (tema === 'ck' ? 'LENDO DADOS' : 'Atualizando')
  return createPortal(
    <div className={`aa aa-${tema} ${feito ? 'aa-feito' : 'aa-lendo'}${fase === 'marca' || fase === 'saindo' ? ' aa-marca' : ''}${fase === 'saindo' ? ' aa-saindo' : ''}`} role="status" aria-live="polite">
      <i className="aa-fundo" />
      {tema === 'ck' && <><i className="aa-grade" /><i className="aa-scan" /></>}
      {tema === 'mc' && <i className="aa-brilho" />}
      <div className="aa-centro">
        <div className="aa-roda">
          {tema === 'au' && <><i className="aa-onda" /><i className="aa-onda o2" /><i className="aa-onda o3" /></>}
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <defs><linearGradient id={`aa-g-${tema}`} x1="0" y1="0" x2="1" y2="1">
              <stop className="aa-s1" offset="0" /><stop className="aa-s2" offset=".5" /><stop className="aa-s3" offset="1" />
            </linearGradient></defs>
            <circle className="aa-trilho" cx="60" cy="60" r="52" />
            <circle className="aa-anel" cx="60" cy="60" r="52" stroke={`url(#aa-g-${tema})`} style={{ strokeDashoffset: 327 * (1 - pct / 100) }} />
          </svg>
          {tema === 'ck' && <i className="aa-radar" />}
          {feito && <i className="aa-raios">{Array.from({ length: 12 }, (_, i) => <b key={i} style={{ transform: `rotate(${i * 30}deg)` }} />)}</i>}
          <div className="aa-meio">{feito ? <span className="aa-ok">{visto}</span> : tema === 'mc' ? <span className="aa-nt">nt<em>.</em></span> : <span className="aa-pct">{pct}<small>%</small></span>}</div>
        </div>
        <strong className="aa-tit" key={titulo}>{titulo}</strong>
        <ul className="aa-etapas">
          {ETAPAS.map((e, i) => {
            const ok = feito || pct >= PONTOS[i]
            return <li key={e} className={ok ? 'ok' : pct >= PONTOS[i] - 26 ? 'lendo' : ''}>
              <i>{ok ? visto : null}</i><span>{tema === 'ck' ? e.toUpperCase() : e}</span>{tema === 'ck' && <em>{ok ? 'OK' : '...'}</em>}
            </li>
          })}
        </ul>
        <small className="aa-hora">{feito ? `atualizado às ${hora}` : tema === 'mc' ? `${pct}%` : 'buscando dados novos'}</small>
      </div>
      {(fase === 'marca' || fase === 'saindo') && (
        <div className="aa-logo"><img src={tema === 'au' ? logoClaro : logoEscuro} alt="nossotime." /><i className="aa-linha" /></div>
      )}
    </div>,
    document.body,
  )
}

/**
 * Mostra a animação do tema. Enquanto ela roda, confere se saiu versão nova: com versão nova (ou pelo aviso de
 * versão nova, sempre = true), limpa o que ficou guardado e recarrega com a camada ainda na tela; sem versão nova,
 * a camada sai e a tela volta entrando, sem recarregar (os dados já chegam ao vivo).
 */
export function useAtualizarComNumeros(sempre = false) {
  const [fase, setFase] = useState<Fase | ''>('')
  const sair = () => { setFase('saindo'); setTimeout(() => setFase(''), SAIDA) }
  const iniciar = () => {
    if (fase) return
    setFase('lendo')
    const conferida = sempre ? Promise.resolve(true) : versaoPublicada().then((v) => Boolean(v && v !== __VERSAO__)).catch(() => false)
    void navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {})
    setTimeout(() => {
      setFase('feito')
      setTimeout(() => {
        setFase('marca')
        setTimeout(() => void conferida.then((nova) => {
          // versão nova: recarrega com o nome ainda na tela (a página nova abre com o mesmo nome no meio)
          // e, se a página nova não vier (internet parada), devolve a tela em vez de ficar presa no nome
          if (nova) { void atualizarAgora(sair); return }
          sair()
        }), MARCA)
      }, VISTO)
    }, LENDO)
  }
  // elemento (não um componente novo a cada desenho), para a animação não recomeçar quando muda a fase
  return { ativo: Boolean(fase), iniciar, tela: fase ? <AnimacaoAtualizar fase={fase} /> : null }
}

export function BotaoAtualizar({ className = '' }: { className?: string }) {
  const { ativo, iniciar, tela } = useAtualizarComNumeros()
  return (
    <>
      <button type="button" data-visita="atualizar" className={'btn-atualizar ' + className} title="Atualizar o app" aria-label="Atualizar o app" onClick={iniciar}>
        <span className={ativo ? 'gira' : ''} style={{ display: 'inline-flex' }}><Icone n="atualizar" t={20} /></span>
      </button>
      {tela}
    </>
  )
}

export function AvisoVersao() {
  const nova = useVersaoNova()
  const { iniciar, tela } = useAtualizarComNumeros(true)
  return (
    <>
      {tela}
      {nova && (
        <button type="button" className="aviso-versao" onClick={iniciar}>
          <Icone n="atualizar" t={16} /> Nova versão disponível · <b>Atualizar</b>
        </button>
      )}
    </>
  )
}
