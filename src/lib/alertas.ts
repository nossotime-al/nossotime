/*
 * Alertas no aparelho (Manual v17.2): sem bloqueio de tela e sem vibração contínua.
 * A permissão só é pedida no toque do usuário em "Ativar Alertas" (regra da Apple para o iPhone).
 * Urgente vibra forte (quando o aparelho permite). Som e vibração podem ser desligados em Ajustes.
 */
const ua = navigator.userAgent
export const ehIos = /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
export const instalado = () => matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true

export const suportado = () => 'Notification' in window && 'serviceWorker' in navigator
export const ativos = () => suportado() && Notification.permission === 'granted'
export const bloqueados = () => suportado() && Notification.permission === 'denied'

const ler = (k: string, padrao: boolean) => { try { const v = localStorage.getItem('nt-' + k); return v == null ? padrao : v === '1' } catch { return padrao } }
const gravar = (k: string, v: boolean) => { try { localStorage.setItem('nt-' + k, v ? '1' : '0') } catch { /* sem armazenamento */ } }
export const prefs = {
  get vibrar() { return ler('vibrar', true) }, set vibrar(v: boolean) { gravar('vibrar', v) },
  get som() { return ler('som', true) }, set som(v: boolean) { gravar('som', v) },
}

export async function ativarAlertas() {
  if (!suportado()) throw new Error(ehIos && !instalado()
    ? 'No iPhone, os alertas só funcionam com o app instalado na Tela de Início. Instale e abra pelo ícone.'
    : 'Este navegador não mostra alertas.')
  const p = await Notification.requestPermission()
  if (p !== 'granted') throw new Error('Os alertas foram bloqueados. Libere as notificações deste site nos ajustes do aparelho.')
  await alertar('Alertas ativados', 'Você vai ser avisado de Comandos, Tarefas, cobranças e reuniões.')
}

export function vibrar(urgente = false) {
  if (!prefs.vibrar || !('vibrate' in navigator)) return
  try { navigator.vibrate(urgente ? [500, 150, 500, 150, 700] : [180]) } catch { /* sem vibração */ }
}

let audio: AudioContext | null = null
export function tocar(urgente = false) {
  if (!prefs.som) return
  try {
    audio ??= new AudioContext()
    const notas = urgente ? [880, 660, 880] : [660]
    notas.forEach((f, i) => {
      const o = audio!.createOscillator(), g = audio!.createGain()
      o.frequency.value = f; o.connect(g); g.connect(audio!.destination)
      const t = audio!.currentTime + i * 0.22
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
      o.start(t); o.stop(t + 0.21)
    })
  } catch { /* sem som */ }
}

/** Mostra o alerta do sistema (se permitido), vibra e toca. */
export async function alertar(titulo: string, corpo: string, urgente = false, url = './', tag = titulo + corpo) {
  vibrar(urgente); tocar(urgente)
  if (!ativos()) return
  try {
    const reg = await navigator.serviceWorker.ready
    await reg.showNotification(titulo, { body: corpo, icon: './icones/icone-192.png', badge: './icones/aviso-badge.png', tag, data: { url }, requireInteraction: false } as NotificationOptions)
  } catch { /* segue sem alerta do sistema */ }
}

/*
 * Dono 27/12 (avisos repetidos): com o Nosso Time aberto em várias abas ou janelas, só a primeira avisa.
 * Guarda no aparelho os últimos avisos já mostrados.
 */
const CHAVE_VISTOS = 'nt-avisos-vistos'
export function primeiraVezNoAparelho(id: string): boolean {
  try {
    const l: string[] = JSON.parse(localStorage.getItem(CHAVE_VISTOS) || '[]')
    if (l.includes(id)) return false
    localStorage.setItem(CHAVE_VISTOS, JSON.stringify([...l, id].slice(-100)))
    return true
  } catch { return true }
}

/* ---------------------------------------------------------------- instalar como aplicativo */
type Pedido = Event & { prompt: () => Promise<void>; userChoice: Promise<unknown> }
let pedido: Pedido | null = null
export function registrarAplicativo() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e as Pedido })
}
export const podeInstalar = () => Boolean(pedido)
export async function instalar() { if (!pedido) return false; const p = pedido; pedido = null; await p.prompt(); return true }
export function passosInstalacao(): string {
  if (ehIos) return 'No Safari, toque em Compartilhar (o quadrado com a seta para cima) e depois em “Adicionar à Tela de Início”.'
  if (/android/i.test(ua) && /SamsungBrowser/.test(ua)) return 'No navegador Samsung, toque no menu ☰ e depois em “Adicionar página a” › “Tela inicial”.'
  if (/android/i.test(ua)) return 'Toque nos três pontinhos ⋮ do navegador e depois em “Instalar app” ou “Adicionar à tela inicial”.'
  return 'No Chrome ou no Edge, clique no ícone de instalar na barra de endereço.'
}
