/**
 * Configurações › Avisos dos robôs (dono 15/12): o celular que recebe no WhatsApp os avisos dos robôs (coleta, vigias, publicação).
 * Só o dono vê. Fica separado da entrada em 2 etapas: trocar aqui não muda como ele entra no app.
 * Desenho A (cartão do canal), escolhido pelo dono em 15/12.
 */
import { useEffect, useId, useRef, useState } from 'react'
import { mascaraWhats, normalizarWhats } from '../lib/perfil'
import './avisos-dono.css'

export type UltimoAviso = { em: number; titulo: string; ok: boolean }
export type PAvisoDono = {
  fone: string // +55DDNNNNNNNNN, ou '' quando não tem
  ultimo?: UltimoAviso | null
  salvar: (fone: string) => Promise<void>
  testar: () => Promise<boolean>
  agora?: number
}

const FUSO = 'America/Maceio'
const quando = (ms: number, agora = Date.now()) => {
  const d = (x: number) => new Date(x).toLocaleDateString('pt-BR', { timeZone: FUSO })
  const h = new Date(ms).toLocaleTimeString('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
  return d(ms) === d(agora) ? `hoje, ${h}` : d(ms) === d(agora - 864e5) ? `ontem, ${h}` : `${d(ms).slice(0, 5)}, ${h}`
}
/** Só celular: DDD + 9 + 8 números. */
export const celularValido = (t: string) => /^\+55\d{2}9\d{8}$/.test(normalizarWhats(t))

/** Estado do campo: máscara, conferência, salvar e testar. */
function useCampo(p: PAvisoDono) {
  const [txt, setTxt] = useState(mascaraWhats(p.fone))
  const [tocou, setTocou] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [teste, setTeste] = useState<'' | 'indo' | 'chegou' | 'falhou'>('')
  const [erro, setErro] = useState('')
  const [salvo, setSalvo] = useState(false)
  useEffect(() => { setTxt(mascaraWhats(p.fone)) }, [p.fone])
  const valido = celularValido(txt)
  const mudou = normalizarWhats(txt) !== p.fone
  const problema = !txt.trim() ? 'Escreva o celular com DDD.' : !valido ? 'Confira: DDD e 9 números, começando com 9.' : ''
  async function salvar() {
    setTocou(true); setErro('')
    if (problema) return false
    setSalvando(true)
    try { await p.salvar(normalizarWhats(txt)); setSalvo(true); setTimeout(() => setSalvo(false), 2600); return true }
    catch { setErro('Não salvou. Confira a internet e tente de novo.'); return false }
    finally { setSalvando(false) }
  }
  async function testar() {
    setTeste('indo')
    try { setTeste((await p.testar()) ? 'chegou' : 'falhou') } catch { setTeste('falhou') }
  }
  const mudar = (t: string) => { setTxt(mascaraWhats(t)); setErro('') }
  return { txt, mudar, valido, mudou, problema: tocou ? problema : '', salvando, salvar, teste, testar, erro, salvo, setTocou }
}

const Gira = () => <span className="ad-gira" aria-hidden="true" />
const IcoZap = ({ t = 22 }: { t?: number }) => (
  <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 20l1.3-3.9A8 8 0 1 1 8 18.9L4 20Z" /><path d="M9 9.5c.3 2.3 2.2 4.2 4.5 4.5l1-1.1 1.8.8-.4 1.6c-3.7.2-7.3-3.4-7.1-7.1l1.6-.4.8 1.8L9 9.5Z" />
  </svg>
)
const IcoOk = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
const IcoLapis = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m14 6 4 4" /></svg>
const IcoSino = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>
const IcoEnvia = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 3 10 14" /><path d="m21 3-7 18-4-7-7-4 18-7Z" /></svg>

/** Campo do celular com máscara, teclado de números e conferência acessível. */
function Campo({ c, rotulo, auto }: { c: ReturnType<typeof useCampo>; rotulo: string; auto?: boolean }) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (auto) ref.current?.focus() }, [auto])
  return (
    <div className={'ad-campo' + (c.problema ? ' erro' : c.valido ? ' ok' : '')}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="ad-campo-cx">
        <span className="ad-ddi" aria-hidden="true">+55</span>
        <input ref={ref} id={id} type="tel" inputMode="numeric" autoComplete="tel-national" placeholder="(82) 99999-1234" value={c.txt}
          aria-invalid={Boolean(c.problema)} aria-describedby={id + 'd'} onChange={(e) => c.mudar(e.target.value)} onBlur={() => c.txt && c.setTocou(true)}
          onKeyDown={(e) => { if (e.key === 'Enter') void c.salvar() }} />
        <span className="ad-campo-ok" aria-hidden="true">{c.valido && <IcoOk />}</span>
      </div>
      <small id={id + 'd'} className="ad-campo-d" aria-live="polite">{c.erro || c.problema || 'Só você vê este número. Os robôs usam só para os avisos.'}</small>
    </div>
  )
}

function BotaoTeste({ c, primario }: { c: ReturnType<typeof useCampo>; primario?: boolean }) {
  return (
    <button type="button" className={'ad-teste' + (primario ? ' primario' : '') + (c.teste ? ' ' + c.teste : '')} disabled={c.teste === 'indo'} onClick={() => void c.testar()} aria-live="polite">
      {c.teste === 'indo' ? <><Gira />Mandando…</> : c.teste === 'chegou' ? <><IcoOk />A Meta aceitou: confira o WhatsApp</> : c.teste === 'falhou' ? 'Não saiu. Tentar de novo' : <><IcoEnvia />Mandar aviso de teste</>}
    </button>
  )
}

/* Cartão do canal (desenho A) */
export function AvisoDono(p: PAvisoDono) {
  const c = useCampo(p)
  const [editando, setEditando] = useState(!p.fone)
  const salvar = async () => { if (await c.salvar()) setEditando(false) }
  if (!p.fone) return (
    <div className="ad ad-a">
      <div className="ad-a-vazio" role="alert">
        <i className="ad-a-ico alerta"><IcoSino /></i>
        <span><b>Os avisos dos robôs não chegam a você</b><small>Falha na coleta, na publicação ou nos vigias fica sem aviso no WhatsApp até você pôr o celular.</small></span>
      </div>
      <Campo c={c} rotulo="Celular para os avisos" auto />
      <button type="button" className="primario ad-salvar" disabled={c.salvando} onClick={() => void salvar()}>{c.salvando ? <><Gira />Salvando…</> : 'Salvar celular'}</button>
    </div>
  )
  return (
    <div className="ad ad-a">
      <article className="ad-a-cartao" aria-label="Canal dos avisos">
        <header>
          <i className="ad-a-ico"><IcoZap /></i>
          <span className="ad-a-estado"><i aria-hidden="true" />Avisos ligados</span>
        </header>
        <p className="ad-a-num">{mascaraWhats(p.fone)}</p>
        <p className="ad-a-sub">Coleta de dados, vigias e publicações avisam aqui quando algo falha.</p>
        {p.ultimo && <p className={'ad-a-ult' + (p.ultimo.ok ? '' : ' falhou')}><span>Último aviso</span><b>{p.ultimo.titulo}</b><small>{quando(p.ultimo.em, p.agora)}{p.ultimo.ok ? '' : ' · não chegou'}</small></p>}
        <div className="ad-a-acoes">
          <BotaoTeste c={c} primario />
          <button type="button" className="ad-link" aria-expanded={editando} onClick={() => setEditando(!editando)}><IcoLapis />Trocar número</button>
        </div>
        {c.salvo && <p className="ad-salvo" role="status"><IcoOk />Número trocado.</p>}
      </article>
      <div className={'ad-a-edita' + (editando ? ' aberto' : '')} hidden={!editando}>
        <Campo c={c} rotulo="Novo celular" auto={editando} />
        <div className="ad-linha">
          <button type="button" className="quieto" onClick={() => { c.mudar(p.fone); setEditando(false) }}>Cancelar</button>
          <button type="button" className="primario" disabled={c.salvando || !c.mudou} onClick={() => void salvar()}>{c.salvando ? <><Gira />Salvando…</> : 'Salvar'}</button>
        </div>
      </div>
    </div>
  )
}
