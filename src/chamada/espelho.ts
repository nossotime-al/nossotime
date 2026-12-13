/*
 * "Mostrar só este app": para o aparelho que não deixa o navegador mostrar a tela (Android, iPhone antes do iOS 27).
 * Não é vídeo: manda pelo canal de dados da chamada o desenho do app (rrweb), e o outro lado remonta o app como
 * está na tela de quem mostra, ao vivo. Gasta bem menos internet que vídeo e fica nítido.
 *
 * Proteção (trava 3 confere estas opções):
 *  - toda caixa de texto vai mascarada (maskAllInputs): senhas, códigos e o que a pessoa digita não aparecem;
 *  - campos e blocos marcados data-privado, e a própria janela da chamada (rr-block), não são enviados;
 *  - nada do que é mostrado fica guardado: o outro lado só vê enquanto a pessoa estiver mostrando.
 */
import { aoReceberEspelho, enviarEspelho, filaDados } from './nucleo'

/** Se a rede estiver lenta e a fila passar disso, descarta o atraso e manda o app inteiro de novo. */
const FILA_MAX = 1_500_000

export async function gravarApp(): Promise<{ parar: () => void }> {
  const { record } = await import('rrweb')
  let fila: unknown[] = []
  let esperando = false
  let refazer = false
  const descarregar = () => {
    esperando = false
    if (filaDados() > FILA_MAX) {
      // rede atrasada: joga fora o que está velho e recomeça com o app inteiro quando liberar
      fila = []
      refazer = true
      agendar(400)
      return
    }
    if (refazer) { refazer = false; record.takeFullSnapshot(true); return }
    const l = fila; fila = []
    for (const e of l) if (!enviarEspelho(e)) return
  }
  const agendar = (ms = 60) => { if (!esperando) { esperando = true; setTimeout(descarregar, ms) } }
  const parar = record({
    emit(e) { fila.push(e); agendar() },
    maskAllInputs: true,
    maskInputOptions: { password: true, email: true, tel: true, text: true, textarea: true, number: true, search: true },
    blockClass: 'rr-block',
    blockSelector: '[data-privado], [autocomplete="one-time-code"], input[type="password"], .rr-block',
    maskTextSelector: '[data-privado-texto]',
    inlineImages: false,
    collectFonts: false,
    recordCanvas: false,
    sampling: { mousemove: 80, scroll: 120, input: 'last', media: 800 },
    checkoutEveryNms: 60_000,
  })
  return { parar: () => { try { parar?.() } catch { /* já parado */ } fila = [] } }
}

/** Quem vê: remonta o app do outro lado dentro de `alvo`, ao vivo. Devolve a função que para. */
export async function verApp(alvo: HTMLElement): Promise<() => void> {
  const { Replayer } = await import('rrweb')
  let r: InstanceType<typeof Replayer> | null = null
  const ajustar = () => {
    const quadro = alvo.querySelector('iframe') as HTMLIFrameElement | null
    const caixa = alvo.querySelector('.replayer-wrapper') as HTMLElement | null
    if (!quadro || !caixa) return
    const w = Number(quadro.getAttribute('width')) || quadro.offsetWidth
    const h = Number(quadro.getAttribute('height')) || quadro.offsetHeight
    if (!w || !h) return
    const k = Math.min(alvo.clientWidth / w, alvo.clientHeight / h, 1)
    caixa.style.transform = `scale(${k})`
    caixa.style.transformOrigin = 'top left'
    caixa.style.left = `${(alvo.clientWidth - w * k) / 2}px`
    caixa.style.top = `${(alvo.clientHeight - h * k) / 2}px`
  }
  const obs = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(ajustar) : null
  obs?.observe(alvo)
  aoReceberEspelho((e) => {
    if (!r) {
      r = new Replayer([], { root: alvo, liveMode: true, mouseTail: { strokeStyle: '#D9A637', lineWidth: 3, duration: 600 }, UNSAFE_replayCanvas: false, showWarning: false, showDebug: false, insertStyleRules: ['* { scroll-behavior: auto !important }'] })
      r.startLive()
    }
    try { r.addEvent(e as never) } catch { /* evento fora de ordem: o próximo app inteiro corrige */ }
    if ((e as { type?: number }).type === 4) requestAnimationFrame(ajustar)
  })
  return () => { aoReceberEspelho(null); obs?.disconnect(); try { r?.destroy() } catch { /* já parado */ } r = null; alvo.replaceChildren() }
}
