/*
 * Simulação: o outro lado da chamada é imitado no próprio aparelho. Usada no modo demonstração (?demo), na
 * prévia e pelo robô. Nada vai para o banco, ninguém recebe ligação.
 */
import { TEMPO_TOQUE, _interno, encerrar, estadoAtual, type Destino, type EstadoChamada, type Tipo } from './nucleo'

/** A chamada de mentira termina sozinha (o robô segue tocando no resto do app sem a bolha por cima). */
const DURACAO = 25_000
const fimSozinho = (id: string) => depois(DURACAO, () => { if (estadoAtual()?.id === id && estadoAtual()?.fase !== 'encerrada') void encerrar('Fim da demonstração.') })

const ctl = { mudar: (p: Partial<EstadoChamada>) => _interno.mudar(p), iniciar: (e: EstadoChamada) => _interno.definir(e) }
const timers = new Set<ReturnType<typeof setTimeout>>()
const depois = (ms: number, f: () => void) => { const t = setTimeout(() => { timers.delete(t); f() }, ms); timers.add(t) }
export const pararSimulacao = () => { timers.forEach(clearTimeout); timers.clear(); pararDesenhos() }

let desenhos: (() => void)[] = []
const pararDesenhos = () => { desenhos.forEach((f) => f()); desenhos = [] }

/** Rosto de mentira para a câmera do outro lado: fundo em movimento, iniciais e um "falando". */
function camFalsa(nome: string): MediaStream | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = 640; c.height = 800
  const g = c.getContext('2d'); if (!g || !c.captureStream) return null
  const ini = nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
  let raf = 0; const t0 = performance.now()
  const desenha = (t: number) => {
    const k = (t - t0) / 1000
    const gr = g.createLinearGradient(0, 0, 640, 800)
    gr.addColorStop(0, `hsl(${215 + Math.sin(k / 3) * 10} 55% 22%)`); gr.addColorStop(1, `hsl(${205 + Math.cos(k / 4) * 12} 60% 12%)`)
    g.fillStyle = gr; g.fillRect(0, 0, 640, 800)
    const r = 120 + Math.abs(Math.sin(k * 6)) * 10 * (Math.sin(k * 0.9) > 0 ? 1 : 0.2)
    g.beginPath(); g.arc(320, 360, r + 18, 0, Math.PI * 2); g.fillStyle = 'rgba(217,166,55,.18)'; g.fill()
    g.beginPath(); g.arc(320, 360, 120, 0, Math.PI * 2); g.fillStyle = '#F6F3EC'; g.fill()
    g.fillStyle = '#0A2540'; g.font = '600 96px Outfit, Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ini, 320, 366)
    g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '500 28px Inter, system-ui, sans-serif'; g.fillText('demonstração', 320, 560)
    raf = requestAnimationFrame(desenha)
  }
  raf = requestAnimationFrame(desenha)
  desenhos.push(() => cancelAnimationFrame(raf))
  return c.captureStream(24)
}

/** Tela de mentira do outro lado (quando o Time ADM pede para ver): um app de celular com um erro na tela. */
function telaFalsa(): MediaStream | null {
  if (typeof document === 'undefined') return null
  const c = document.createElement('canvas'); c.width = 540; c.height = 1080
  const g = c.getContext('2d'); if (!g || !c.captureStream) return null
  let raf = 0; const t0 = performance.now()
  const desenha = (t: number) => {
    const k = (t - t0) / 1000
    g.fillStyle = '#F6F3EC'; g.fillRect(0, 0, 540, 1080)
    g.fillStyle = '#0A2540'; g.fillRect(0, 0, 540, 150)
    g.fillStyle = '#D9A637'; g.font = '700 40px Outfit, Inter, sans-serif'; g.textAlign = 'left'; g.fillText('Nosso Time', 36, 92)
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#fff'; g.beginPath(); g.roundRect(30, 190 + i * 150, 480, 124, 22); g.fill()
      g.fillStyle = '#0A2540'; g.font = '600 30px Inter, sans-serif'; g.fillText(['Tarefas de hoje', 'Vistoria · Rua A', 'Equipe da manhã', 'Relatório', 'Avisos'][i]!, 60, 262 + i * 150)
    }
    g.fillStyle = '#B42318'; g.beginPath(); g.roundRect(30, 940, 480, 96, 20); g.fill()
    g.fillStyle = '#fff'; g.font = '600 28px Inter, sans-serif'; g.fillText('Não deu para salvar a foto.', 60, 998)
    // dedo de quem mostra, mexendo
    const x = 270 + Math.sin(k * 1.4) * 120, y = 600 + Math.cos(k * 1.1) * 200
    g.beginPath(); g.arc(x, y, 30, 0, Math.PI * 2); g.fillStyle = 'rgba(217,166,55,.55)'; g.fill()
    raf = requestAnimationFrame(desenha)
  }
  raf = requestAnimationFrame(desenha)
  desenhos.push(() => cancelAnimationFrame(raf))
  return c.captureStream(12)
}

async function minhaMidia(tipo: Tipo): Promise<MediaStream | null> {
  // na demonstração a câmera de verdade só liga se a pessoa permitir; sem ela, a chamada segue só na tela
  try { return await navigator.mediaDevices?.getUserMedia?.({ audio: true, video: tipo === 'video' ? { facingMode: 'user' } : false }) ?? null } catch { return null }
}

function base(id: string, p: Partial<EstadoChamada> & Pick<EstadoChamada, 'souQuemLigou' | 'tipo' | 'origem' | 'outro' | 'sobre' | 'fase'>): EstadoChamada {
  return {
    id, mic: true, cam: p.tipo === 'video', frontal: true, podeVirar: false, minha: null, delaCam: null, delaTela: null,
    dela: { mic: true, cam: p.tipo === 'video', tela: null }, minhaTela: null, pediuTela: false, pedi: false, inicio: null, fim: null,
    qualidade: null, rede: null, minimizada: false, aviso: '', aqui: true, ...p,
  }
}

export async function simularLigacao(destino: Destino, tipo: Tipo): Promise<string> {
  const c = ctl
  const id = 'demo-' + Date.now().toString(36)
  const nome = destino.para === 'suporte' ? 'Time ADM' : (destino as { nome: string }).nome
  const sobre = destino.origem === 'chat' ? 'Chat' : destino.para === 'suporte' ? 'Suporte' : 'Suporte · Time ADM'
  c.iniciar(base(id, { fase: 'chamando', souQuemLigou: true, tipo, origem: destino.origem, outro: { uid: 'demo', nome: destino.para === 'suporte' ? 'Suporte do Time ADM' : nome }, sobre }))
  const m = await minhaMidia(tipo)
  if (estadoAtual()?.id !== id) { m?.getTracks().forEach((t) => t.stop()); return id }
  c.mudar({ minha: m, cam: Boolean(m?.getVideoTracks().length) })
  depois(2600, () => {
    if (estadoAtual()?.id !== id) return
    c.mudar({ fase: 'conectando', outro: { uid: 'demo', nome: destino.para === 'suporte' ? 'Ana · Time ADM' : nome } })
    depois(900, () => { if (estadoAtual()?.id === id) { c.mudar({ fase: 'em_curso', inicio: Date.now(), delaCam: tipo === 'video' ? camFalsa(nome) : null, qualidade: 'boa', rede: 'direta' }); fimSozinho(id) } })
  })
  return id
}

/** Faz tocar uma chamada de mentira neste aparelho (prévia do Time ADM e do chat). */
export function simularToque(de_nome: string, tipo: Tipo, sobre: string, origem: 'suporte' | 'chat' = 'suporte') {
  const id = 'demo-in-' + Date.now().toString(36)
  _interno.toques.set(id, { id, de: 'demo', de_nome, tipo, origem, em: Date.now(), sobre, pool: origem === 'suporte' })
  avisar()
  depois(TEMPO_TOQUE, () => { _interno.toques.delete(id); avisar() })
  return id
}
const avisar = () => _interno.avisarToques()

export async function simAtender(id: string, comVideo: boolean) {
  const t = _interno.toques.get(id); if (!t) return
  _interno.toques.delete(id); avisar()
  const tipo: Tipo = comVideo && t.tipo === 'video' ? 'video' : 'voz'
  ctl.iniciar(base(id, { fase: 'conectando', souQuemLigou: false, tipo: t.tipo, origem: t.origem, outro: { uid: 'demo', nome: t.de_nome }, sobre: t.sobre ?? 'Suporte' }))
  _interno.mudar({})
  const m = await minhaMidia(tipo)
  _interno.mudar({ minha: m, cam: Boolean(m?.getVideoTracks().length) })
  depois(700, () => { if (estadoAtual()?.id === id) { _interno.mudar({ fase: 'em_curso', inicio: Date.now(), delaCam: t.tipo === 'video' ? camFalsa(t.de_nome) : null, qualidade: 'boa', rede: 'direta' }); fimSozinho(id) } })
}

/** O Time ADM pediu para ver a tela: o cliente de mentira aceita e mostra o app. */
export function simPedirTela() {
  depois(1800, () => { const a = estadoAtual(); if (a?.fase === 'em_curso') _interno.mudar({ pedi: false, dela: { ...a.dela, tela: 'app' }, delaTela: telaFalsa() }) })
}
/** O outro lado (Time ADM de mentira) pede para ver a minha tela. */
export function simPedidoDeTela() {
  depois(1200, () => { if (estadoAtual()?.fase === 'em_curso' && !estadoAtual()?.minhaTela) _interno.mudar({ pediuTela: true, minimizada: false }) })
}
