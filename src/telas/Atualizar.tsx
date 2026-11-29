import { useEffect, useState } from 'react'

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

export function BotaoAtualizar({ className = '' }: { className?: string }) {
  const [girando, setGirando] = useState(false)
  return (
    <button type="button" className={'btn-atualizar ' + className} title="Atualizar o app" aria-label="Atualizar o app"
      onClick={() => { setGirando(true); void atualizarAgora() }}>
      <span className={girando ? 'gira' : ''}>🔄</span>
    </button>
  )
}

export function AvisoVersao() {
  const nova = useVersaoNova()
  if (!nova) return null
  return (
    <button type="button" className="aviso-versao" onClick={() => void atualizarAgora()}>
      ✨ Nova versão disponível · <b>Atualizar</b>
    </button>
  )
}
