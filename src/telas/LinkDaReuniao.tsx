/*
 * Dono 27/12: "nas reuniões eu não vi o link... só aparece a opção de já entrar na reunião".
 * A reunião marcada mostra, ao lado de "Entrar na reunião online", o botão para copiar o link e mandar aos participantes.
 * Celular com a folha de compartilhar do aparelho: "Mandar link" (WhatsApp, e-mail...). Sem ela, copia.
 * Se o aparelho não deixar copiar, o link aparece num campo, já selecionado, para copiar à mão. Trava: scripts/travas.mjs.
 */
import { useEffect, useRef, useState } from 'react'
import { Icone } from '../icones'
import type { Reuniao } from '../lib/modelo'
import { linkParaMandar } from '../lib/salaVideo'
import { Ajuda } from './Ajuda'

const quandoTxt = (q: number) => new Date(q).toLocaleString('pt-BR', { timeZone: 'America/Maceio', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
/** O texto que vai junto do link quando a pessoa manda pelo celular. */
export const textoDoConvite = (r: Pick<Reuniao, 'assunto' | 'quando'>) => `Reunião: ${r.assunto} · ${quandoTxt(r.quando)}`

export function LinkDaReuniao({ r, className = 'na-bt' }: { r: Pick<Reuniao, 'id' | 'assunto' | 'quando' | 'link'>; className?: string }) {
  const [feito, setFeito] = useState(false), [manual, setManual] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(espera.current), [])
  useEffect(() => { if (manual) campo.current?.select() }, [manual])
  const link = linkParaMandar(r) // dono 27/12: o curto, sem o cliente nem a secretaria
  if (!link) return null
  const celular = typeof navigator !== 'undefined' && typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches
  const pronto = () => { setFeito(true); clearTimeout(espera.current); espera.current = setTimeout(() => setFeito(false), 2500) }
  const copiar = async () => {
    try { await navigator.clipboard.writeText(link); pronto() } catch { setManual(true) }
  }
  const tocar = async () => {
    if (celular) {
      try { await navigator.share({ title: r.assunto, text: textoDoConvite(r), url: link }); return } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return // a pessoa fechou a folha: nada a fazer
      }
    }
    await copiar()
  }
  return (
    <>
      <button type="button" className={className} title={link} onClick={() => void tocar()}>
        <Icone n={feito ? 'ok' : celular ? 'enviar' : 'copiar'} t={17} />
        <span aria-live="polite">{feito ? 'Link copiado' : celular ? 'Mandar link' : 'Copiar link'}</span>
        <Ajuda chave="g6-link-reuniao" />
      </button>
      {manual && <label className="campo link-da-reuniao" style={{ flexBasis: '100%' }}>Link da reunião (toque e copie)<input ref={campo} readOnly value={link} onFocus={(e) => e.currentTarget.select()} style={{ width: '100%' }} /></label>}
    </>
  )
}
