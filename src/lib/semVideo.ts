/**
 * Dono 27/12: "Eu não aceito vídeo no nosso time".
 * Nenhum anexo do Nosso Time aceita vídeo, em nenhum campo e em nenhum aparelho (iPhone, Android, iPad, computador).
 *  - Um vigia só, ligado no início do app, confere todo campo de arquivo antes da tela receber a escolha:
 *    o vídeo sai da lista e a pessoa vê o aviso. Vale também para campos que forem criados depois.
 *  - O envio (enviarArquivo, enviarAnexoChat) recusa vídeo de novo, e as regras do Storage não aceitam vídeo.
 */
export const AVISO_VIDEO = 'O Nosso Time não aceita vídeo. Envie foto ou PDF.'

const EXT_VIDEO = /\.(mp4|m4v|mov|qt|3gp|3g2|avi|mkv|webm|wmv|flv|mpe?g|mts|m2ts|hevc|ogv)$/i

/** vídeo pelo tipo; se o aparelho não diz o tipo (alguns Android e computadores), pela terminação do nome */
export const ehVideo = (f: { type?: string; name?: string }) =>
  /^video\//i.test(f.type ?? '') || (!f.type && EXT_VIDEO.test(f.name ?? ''))

let aberto: HTMLElement | null = null
let tempo: ReturnType<typeof setTimeout> | undefined
export function avisarSemVideo() {
  if (typeof document === 'undefined') return
  if (!aberto) {
    aberto = document.createElement('div')
    aberto.className = 'nt-sem-video'
    aberto.setAttribute('role', 'alert')
    aberto.style.cssText = 'position:fixed;left:50%;top:max(16px,env(safe-area-inset-top));transform:translateX(-50%);z-index:2147483000;'
      + 'max-width:min(92vw,420px);padding:12px 18px;border-radius:16px;background:rgba(15,23,42,.92);color:#fff;'
      + 'font:600 15px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;text-align:center;'
      + 'box-shadow:0 10px 30px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);pointer-events:none'
  }
  aberto.textContent = AVISO_VIDEO
  if (!aberto.isConnected) document.body.appendChild(aberto)
  clearTimeout(tempo)
  tempo = setTimeout(() => { aberto?.parentNode?.removeChild(aberto) }, 5000)
}

/** separa os vídeos de uma lista; avisa se tirou algum */
export function semVideo<T extends { type?: string; name?: string }>(lista: ArrayLike<T> | null | undefined): T[] {
  const todos = Array.from(lista ?? [])
  const bons = todos.filter((f) => !ehVideo(f))
  if (bons.length < todos.length) avisarSemVideo()
  return bons
}

/** o vigia: fase de captura no documento, antes do React ler o campo */
export function ligarSemVideo() {
  if (typeof document === 'undefined' || (window as { __ntSemVideo?: boolean }).__ntSemVideo) return
  ;(window as { __ntSemVideo?: boolean }).__ntSemVideo = true
  let barrado: HTMLInputElement | undefined // campo que só tinha vídeo: o "change" seguinte também não chega à tela
  const conferir = (e: Event) => {
    const c = e.target
    if (!(c instanceof HTMLInputElement) || c.type !== 'file') return
    if (!c.files?.length) { if (barrado === c) { barrado = undefined; e.stopImmediatePropagation() } return }
    const todos = Array.from(c.files)
    const bons = todos.filter((f) => !ehVideo(f))
    if (bons.length === todos.length) return
    avisarSemVideo()
    let trocou = false
    if (bons.length) {
      try { const dt = new DataTransfer(); bons.forEach((f) => dt.items.add(f)); c.files = dt.files; trocou = c.files.length === bons.length } catch { trocou = false }
    }
    if (!trocou) { // só vídeo, ou aparelho sem como trocar a lista: a tela não recebe nada e a pessoa escolhe de novo
      e.stopImmediatePropagation()
      c.value = ''
      if (e.type === 'input') barrado = c
    }
  }
  document.addEventListener('change', conferir, true)
  document.addEventListener('input', conferir, true)
}
