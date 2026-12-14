/*
 * Microfone igual ao do Time em Campo (dono 14/12: "No time em campo funciona como eu quero"):
 * o pedido sai direto do toque e o microfone fica aberto e é reaproveitado; assim o iPhone pergunta
 * uma vez e não a cada gravação. Só é solto depois de 5 minutos sem gravar ou quando a pessoa sai da página.
 */
let fluxo: MediaStream | null = null
let soltar: ReturnType<typeof setTimeout> | undefined
const vivo = (m: MediaStream | null) => !!m && m.getAudioTracks().some((t) => t.readyState === 'live')
export async function pegarFluxo(): Promise<MediaStream> {
  clearTimeout(soltar)
  if (vivo(fluxo)) return fluxo!
  fluxo = await navigator.mediaDevices.getUserMedia({ audio: true })
  return fluxo
}
export function soltarAgora() { clearTimeout(soltar); fluxo?.getTracks().forEach((t) => t.stop()); fluxo = null }
export function soltarDepois() { clearTimeout(soltar); soltar = setTimeout(soltarAgora, 5 * 60 * 1000) }
if (typeof window !== 'undefined') window.addEventListener('pagehide', soltarAgora)

