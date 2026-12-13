/*
 * Chamada de voz e vídeo (pedido do dono, 13/12/2026): no suporte (Nosso Time, Time em Campo e Time ADM) e no chat
 * do Nosso Time. Este arquivo é IGUAL nos três apps (src/chamada/nucleo.ts); o que muda de um app para outro fica em
 * src/chamada/app.ts. A trava de cada app confere as regras de segurança deste arquivo.
 *
 * Como funciona:
 *  - Áudio e vídeo vão direto de um aparelho para o outro (WebRTC), criptografados. Nada passa pelo banco.
 *  - O banco (Firebase) só faz o "toque": quem liga grava chamadas/{id} com a oferta, e o aviso em
 *    chamadas_para/{uid} (chat, ou Time ADM ligando para alguém) ou em suporte_chamando/{uid} (cliente ligando
 *    para o suporte: toca para toda a equipe do Time ADM; quem atender primeiro fica com a chamada).
 *  - A chamada já nasce com 3 canais fixos (voz, câmera, tela) e um canal de dados. Ligar a câmera ou mostrar a
 *    tela no meio da chamada só troca o que vai em cada canal: não precisa combinar tudo de novo.
 *  - Mostrar a tela é SEMPRE escolha de quem mostra, a cada chamada, e aparece uma faixa vermelha fixa enquanto
 *    estiver mostrando. No computador (e no iPhone com iOS 27 ou mais novo) dá para mostrar a tela inteira; em
 *    qualquer aparelho dá para mostrar só o app (espelho.ts), com senhas e códigos escondidos.
 */
import {
  get, onChildAdded, onDisconnect, onValue, push, ref, remove, runTransaction, serverTimestamp, set, update,
  type Database, type Unsubscribe,
} from 'firebase/database'

export type Tipo = 'voz' | 'video'
export type Origem = 'suporte' | 'chat'
export type Fase = 'tocando' | 'chamando' | 'conectando' | 'em_curso' | 'encerrada'
export type ModoTela = 'tela' | 'app'
export type Qualidade = 'boa' | 'media' | 'fraca'

/** O que cada app entrega ao núcleo (src/chamada/app.ts). */
export type Adaptador = {
  db: Database
  uid: () => string | null
  nome: () => string
  /** NT = Nosso Time, OP = Time em Campo, ADM = Time ADM */
  app: 'NT' | 'OP' | 'ADM'
  /** passe da pessoa logada, para pedir o servidor de ligação (Cloudflare) quando a rede não deixa ligar direto */
  token?: () => Promise<string | null>
  /** quem é da equipe do Time ADM atende o suporte */
  equipeAdm?: boolean
  /** demonstração e prévia: o outro lado é simulado no próprio aparelho, nada vai para o banco */
  simulado?: boolean
}

/** Para quem a chamada vai. */
export type Destino =
  | { origem: 'suporte'; para: 'suporte'; rotulo?: string; app: string; orgao: string }
  | { origem: 'suporte'; para: string; nome: string }
  | { origem: 'chat'; para: string; nome: string; inst: string; org: string; par: string }

export type EstadoChamada = {
  id: string
  fase: Fase
  souQuemLigou: boolean
  tipo: Tipo
  origem: Origem
  outro: { uid: string; nome: string }
  /** linha de baixo do nome: "Suporte · Time ADM", "Chat", app e órgão do cliente */
  sobre: string
  mic: boolean
  cam: boolean
  frontal: boolean
  podeVirar: boolean
  minha: MediaStream | null
  delaCam: MediaStream | null
  delaTela: MediaStream | null
  dela: { mic: boolean; cam: boolean; tela: ModoTela | null }
  minhaTela: ModoTela | null
  /** o outro lado pediu para ver a minha tela (só o Time ADM pede, só no suporte) */
  pediuTela: boolean
  /** eu pedi para ver a tela e ainda não houve resposta */
  pedi: boolean
  inicio: number | null
  fim: { motivo: string; duracao: number } | null
  qualidade: Qualidade | null
  rede: 'direta' | 'servidor' | null
  minimizada: boolean
  aviso: string
  /** quem atendeu este aparelho (vários aparelhos da mesma pessoa tocam juntos) */
  aqui: boolean
  /** para quem liguei (só em quem ligou): o app usa para anotar chamada não atendida */
  destino?: Destino
}

export const TEMPO_TOQUE = 45_000
const ICE: RTCIceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]
/** Servidor de ligação (TURN da Cloudflare): só entra quando a rede da pessoa não deixa ligar direto.
 *  A função chamadaServidores entrega um acesso que vale algumas horas; sem a conta ligada (ou passado o teto do
 *  mês que o dono marcou no Time ADM) ela devolve vazio e a chamada segue só com a ligação direta. */
const URL_SERVIDORES = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/chamadaServidores'
let servCache: { ate: number; lista: RTCIceServer[] } | null = null
async function servidores(): Promise<RTCIceServer[]> {
  if (servCache && servCache.ate > Date.now()) return [...ICE, ...servCache.lista]
  if (!ad?.token || ad.simulado) return ICE
  try {
    const tk = await ad.token()
    if (!tk) return ICE
    const ctl = new AbortController()
    const t = setTimeout(() => ctl.abort(), 2500)
    const r = await fetch(URL_SERVIDORES, { method: 'POST', headers: { Authorization: `Bearer ${tk}` }, signal: ctl.signal }).finally(() => clearTimeout(t))
    const j = (r.ok ? await r.json() : null) as { iceServers?: RTCIceServer[]; validoPor?: number } | null
    const lista = Array.isArray(j?.iceServers) ? j!.iceServers! : []
    // guarda por pouco tempo: com acesso, até perto de vencer; sem acesso, tenta de novo em 10 minutos
    servCache = { ate: Date.now() + (lista.length ? Math.min((j?.validoPor ?? 3600) * 1000 - 600_000, 3 * 3600e3) : 600_000), lista }
    return [...ICE, ...lista]
  } catch {
    servCache = { ate: Date.now() + 120_000, lista: [] }
    return ICE
  }
}
/** Quanto passou pelo servidor da Cloudflare nesta chamada (o que ele mandou para este aparelho, que é o que ela cobra). */
async function usoServidor(pc: RTCPeerConnection): Promise<number> {
  try {
    const st = await pc.getStats()
    let bytes = 0
    st.forEach((r) => {
      const par = r as RTCIceCandidatePairStats
      if (r.type !== 'candidate-pair' || !par.nominated) return
      const local = st.get(par.localCandidateId) as { candidateType?: string } | undefined
      if (local?.candidateType === 'relay') bytes += par.bytesReceived ?? 0
    })
    return bytes
  } catch { return 0 }
}
/** maior pedaço que vai de uma vez no canal de dados (o espelho do app manda telas grandes em pedaços) */
const PEDACO = 15_000
const APARELHO = (() => {
  try {
    const k = 'chamada-aparelho'
    const v = sessionStorage.getItem(k) || Math.random().toString(36).slice(2, 10)
    sessionStorage.setItem(k, v)
    return v
  } catch { return Math.random().toString(36).slice(2, 10) }
})()

// ------------------------------------------------------------------ o que o aparelho consegue
export const suporte = () => {
  const md = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined
  return {
    chamada: typeof RTCPeerConnection !== 'undefined' && Boolean(md?.getUserMedia),
    /** computador, e iPhone com iOS 27 ou mais novo. Android ainda não deixa o navegador mostrar a tela. */
    telaInteira: Boolean(md && 'getDisplayMedia' in md),
  }
}

/** Mensagem clara para cada recusa do aparelho. Cancelar a escolha da tela não é erro. */
export function motivoMidia(e: unknown, o: 'mic' | 'cam' | 'tela'): string {
  const n = (e as { name?: string })?.name ?? ''
  const oque = o === 'mic' ? 'o microfone' : o === 'cam' ? 'a câmera' : 'a tela'
  if (n === 'NotAllowedError' || n === 'SecurityError') return o === 'tela' ? '' : `O aparelho não liberou ${oque}. Toque no cadeado ao lado do endereço e permita ${oque}.`
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return `Não achei ${oque} neste aparelho.`
  if (n === 'NotReadableError' || n === 'AbortError') return `${o === 'mic' ? 'O microfone' : o === 'cam' ? 'A câmera' : 'A tela'} está em uso por outro app. Feche o outro app e tente de novo.`
  return `Não deu para usar ${oque} agora.`
}

// ------------------------------------------------------------------ central (uma chamada por vez)
type Ouvinte = () => void
const ouvintes = new Set<Ouvinte>()
let atual: EstadoChamada | null = null
let ad: Adaptador | null = null

export const assinar = (f: Ouvinte) => { ouvintes.add(f); return () => { ouvintes.delete(f) } }
export const estadoAtual = () => atual
function mudar(p: Partial<EstadoChamada> | null) {
  atual = p === null ? null : atual ? { ...atual, ...p } : null
  ouvintes.forEach((f) => f())
}

/** Pedidos de toque que chegam (para o app mostrar a tela de "tocando"). */
type Toque = { id: string; de: string; de_nome: string; tipo: Tipo; origem: Origem; em: number; sobre?: string; pool?: boolean }
const toques = new Map<string, Toque>()
const ouvToques = new Set<Ouvinte>()
export const assinarToques = (f: Ouvinte) => { ouvToques.add(f); return () => { ouvToques.delete(f) } }
let toquesCache: Toque[] = []
/** Lista estável (mesma referência até mudar), para o React. */
export const toquesAgora = () => toquesCache
const avisarToques = () => {
  const l = [...toques.values()].filter((t) => Date.now() - t.em < TEMPO_TOQUE).sort((a, b) => a.em - b.em)
  if (l.length !== toquesCache.length || l.some((t, i) => t !== toquesCache[i])) { toquesCache = l; ouvToques.forEach((f) => f()) }
}
export type { Toque }
export const ehSimulado = () => Boolean(ad?.simulado)

// ------------------------------------------------------------------ ligação em andamento
type Sessao = {
  pc: RTCPeerConnection
  dc: RTCDataChannel
  t: { voz: RTCRtpTransceiver; cam: RTCRtpTransceiver; tela: RTCRtpTransceiver }
  fins: (() => void)[]
  telaTrack: MediaStreamTrack | null
  espelho: { parar: () => void } | null
  receber: ((m: unknown) => void) | null
  pedacos: Map<string, string[]>
  ofertaN: number
  stats: number | null
  toque: ReturnType<typeof setTimeout> | null
}
let s: Sessao | null = null

const caminho = (id: string, ...r: string[]) => ['chamadas', id, ...r].join('/')
const db = () => ad!.db
const eu = () => ad!.uid() ?? ''

export function configurar(a: Adaptador) {
  ad = a
}

let pararEscuta: Unsubscribe | null = null
/** Escuta os toques para esta pessoa (e, na equipe do Time ADM, os pedidos de suporte). Chame ao entrar na conta. */
export function escutarToques(): () => void {
  pararEscuta?.()
  toques.clear()
  if (!ad || ad.simulado || !eu()) return () => undefined
  const uid = eu()
  const fins: Unsubscribe[] = []
  fins.push(onValue(ref(db(), `chamadas_para/${uid}`), (snap) => {
    const v = (snap.val() ?? {}) as Record<string, Omit<Toque, 'id'>>
    for (const k of [...toques.keys()]) if (!toques.get(k)!.pool) toques.delete(k)
    for (const [id, t] of Object.entries(v)) {
      if (!t || Date.now() - Number(t.em) > TEMPO_TOQUE) { void remove(ref(db(), `chamadas_para/${uid}/${id}`)).catch(() => undefined); continue }
      if (atual?.id === id) continue
      toques.set(id, { ...t, id })
    }
    avisarToques()
  }, () => undefined))
  if (ad.equipeAdm) {
    fins.push(onValue(ref(db(), 'suporte_chamando'), (snap) => {
      const v = (snap.val() ?? {}) as Record<string, { chamada: string; tipo: Tipo; de_nome: string; app?: string; orgao?: string; em: number }>
      for (const k of [...toques.keys()]) if (toques.get(k)!.pool) toques.delete(k)
      for (const [quem, t] of Object.entries(v)) {
        if (!t?.chamada || Date.now() - Number(t.em) > TEMPO_TOQUE || atual?.id === t.chamada) continue
        toques.set(t.chamada, { id: t.chamada, de: quem, de_nome: t.de_nome, tipo: t.tipo, origem: 'suporte', em: Number(t.em), sobre: ['Suporte', t.app, t.orgao].filter(Boolean).join(' · '), pool: true })
      }
      avisarToques()
    }, () => undefined))
  }
  // o toque some sozinho depois do tempo, mesmo sem novidade no banco
  const relogio = setInterval(() => { if (toques.size) avisarToques() }, 5000)
  pararEscuta = () => { fins.forEach((f) => f()); clearInterval(relogio); toques.clear(); avisarToques() }
  return pararEscuta
}

// ------------------------------------------------------------------ mídia
async function pegarMidia(tipo: Tipo, frontal = true): Promise<MediaStream> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador não faz chamada. Use o Chrome, o Safari ou o Edge atualizado.')
  const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio,
      video: tipo === 'video' ? { facingMode: frontal ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } } : false,
    })
  } catch (e) {
    // sem câmera (ou câmera recusada): segue só com a voz, avisando
    if (tipo === 'video') {
      try { const so = await navigator.mediaDevices.getUserMedia({ audio }); mudar({ aviso: motivoMidia(e, 'cam') + ' A chamada segue só com voz.' }); return so } catch { /* cai no erro do microfone */ }
    }
    throw new Error(motivoMidia(e, 'mic'))
  }
}

async function contarCameras() {
  try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').length } catch { return 0 }
}

function montarConexao(id: string, quemSou: 'de' | 'para', midia: MediaStream, ice: RTCIceServer[] = ICE): Sessao {
  const pc = new RTCPeerConnection({ iceServers: ice, bundlePolicy: 'max-bundle' })
  // ordem fixa dos canais, igual nos dois lados: 0 voz, 1 câmera, 2 tela
  const voz = pc.addTransceiver('audio', { direction: 'sendrecv', streams: [midia] })
  const cam = pc.addTransceiver('video', { direction: 'sendrecv', streams: [midia] })
  const tela = pc.addTransceiver('video', { direction: 'sendrecv' })
  void voz.sender.replaceTrack(midia.getAudioTracks()[0] ?? null)
  void cam.sender.replaceTrack(midia.getVideoTracks()[0] ?? null)
  preferirCodecs(cam)
  const dc = pc.createDataChannel('nt', { negotiated: true, id: 0, ordered: true })
  const sess: Sessao = { pc, dc, t: { voz, cam, tela }, fins: [], telaTrack: null, espelho: null, receber: null, pedacos: new Map(), ofertaN: 0, stats: null, toque: null }
  // candidatos de rede: cada lado grava na sua lista e lê a do outro
  pc.onicecandidate = (e) => { if (e.candidate) void push(ref(db(), caminho(id, quemSou === 'de' ? 'ice_de' : 'ice_para')), { c: JSON.stringify(e.candidate.toJSON()) }).catch(() => undefined) }
  sess.fins.push(onChildAdded(ref(db(), caminho(id, quemSou === 'de' ? 'ice_para' : 'ice_de')), (snap) => {
    const c = (snap.val() as { c?: string } | null)?.c
    if (c) void pc.addIceCandidate(JSON.parse(c)).catch(() => undefined)
  }, () => undefined))
  pc.ontrack = (e) => {
    const i = pc.getTransceivers().indexOf(e.transceiver)
    const st = new MediaStream([e.track])
    if (i === 2) mudar({ delaTela: st })
    else if (i === 1) mudar({ delaCam: st })
    else if (i === 0) tocarVoz(e.track)
  }
  pc.onconnectionstatechange = () => {
    const c = pc.connectionState
    if (c === 'connected') {
      if (atual && atual.fase !== 'em_curso') mudar({ fase: 'em_curso', inicio: atual.inicio ?? Date.now(), aviso: '' })
      void lerRede()
      medir()
    } else if (c === 'disconnected') mudar({ aviso: 'A conexão caiu. Tentando voltar…', qualidade: 'fraca' })
    else if (c === 'failed') {
      if (quemSou === 'de' && sess.ofertaN < 3) void reiniciar(id)
      else if (quemSou === 'de') void encerrar('A conexão não voltou.')
    }
  }
  dc.onopen = () => enviarEstado()
  dc.onmessage = (e) => receberDados(String(e.data))
  return sess
}

/** VP8/H.264 primeiro: funcionam em todos os aparelhos (o iPhone antigo não tem VP9). */
function preferirCodecs(t: RTCRtpTransceiver) {
  try {
    const caps = RTCRtpReceiver.getCapabilities?.('video')?.codecs
    if (!caps || !t.setCodecPreferences) return
    const peso = (m: string) => (/vp8/i.test(m) ? 0 : /h264/i.test(m) ? 1 : /vp9/i.test(m) ? 2 : 3)
    t.setCodecPreferences([...caps].sort((a, b) => peso(a.mimeType) - peso(b.mimeType)))
  } catch { /* navegador sem escolha de codec */ }
}

let saidaVoz: HTMLAudioElement | null = null
function tocarVoz(track: MediaStreamTrack) {
  if (typeof document === 'undefined') return
  if (!saidaVoz) { saidaVoz = document.createElement('audio'); saidaVoz.autoplay = true; saidaVoz.setAttribute('playsinline', ''); saidaVoz.className = 'rr-block'; document.body.appendChild(saidaVoz) }
  saidaVoz.srcObject = new MediaStream([track])
  void saidaVoz.play().catch(() => mudar({ aviso: 'Toque na tela para ouvir.' }))
}
export function destravarSom() { void saidaVoz?.play().catch(() => undefined); if (atual?.aviso === 'Toque na tela para ouvir.') mudar({ aviso: '' }) }

// ------------------------------------------------------------------ canal de dados (estado, pedidos, espelho do app)
type Dado =
  | { t: 'estado'; mic: boolean; cam: boolean; tela: ModoTela | null }
  | { t: 'pede_tela' } | { t: 'nao_tela' }
  | { t: 'rr'; e: unknown }
  | { t: 'pc'; k: string; i: number; n: number; d: string }

function mandar(d: Dado) {
  if (!s || s.dc.readyState !== 'open') return false
  const txt = JSON.stringify(d)
  if (txt.length <= PEDACO) { s.dc.send(txt); return true }
  const k = Math.random().toString(36).slice(2, 8)
  const n = Math.ceil(txt.length / PEDACO)
  for (let i = 0; i < n; i++) s.dc.send(JSON.stringify({ t: 'pc', k, i, n, d: txt.slice(i * PEDACO, (i + 1) * PEDACO) }))
  return true
}
/** Quantos bytes ainda esperam para sair (o espelho segura quando a rede está lenta). */
export const filaDados = () => (s?.dc.readyState === 'open' ? s.dc.bufferedAmount : Infinity)
export const enviarEspelho = (e: unknown) => mandar({ t: 'rr', e })
export function aoReceberEspelho(f: ((e: unknown) => void) | null) { if (s) s.receber = f }

function receberDados(txt: string) {
  let d: Dado
  try { d = JSON.parse(txt) as Dado } catch { return }
  if (d.t === 'pc') {
    const l = s!.pedacos.get(d.k) ?? Array<string>(d.n)
    l[d.i] = d.d; s!.pedacos.set(d.k, l)
    if (l.filter((x) => x !== undefined).length === d.n) { s!.pedacos.delete(d.k); receberDados(l.join('')) }
    return
  }
  if (d.t === 'estado') {
    // os canais de câmera e tela existem desde o começo; o que diz se aparecem é este estado
    mudar({ dela: { mic: d.mic, cam: d.cam, tela: d.tela }, ...(d.tela ? { pedi: false } : {}) })
  } else if (d.t === 'pede_tela') {
    if (!atual?.minhaTela) mudar({ pediuTela: true, minimizada: false })
  } else if (d.t === 'nao_tela') {
    mudar({ pedi: false, aviso: `${atual?.outro.nome ?? 'A pessoa'} preferiu não mostrar a tela agora.` })
  } else if (d.t === 'rr') {
    s?.receber?.(d.e)
  }
}
function enviarEstado() {
  if (atual) mandar({ t: 'estado', mic: atual.mic, cam: atual.cam, tela: atual.minhaTela })
}

// ------------------------------------------------------------------ ligar
function estadoInicial(p: Pick<EstadoChamada, 'id' | 'fase' | 'souQuemLigou' | 'tipo' | 'origem' | 'outro' | 'sobre'>, minha: MediaStream | null): EstadoChamada {
  return {
    ...p, mic: true, cam: Boolean(minha?.getVideoTracks().length), frontal: true, podeVirar: false,
    minha, delaCam: null, delaTela: null, dela: { mic: true, cam: p.tipo === 'video', tela: null }, minhaTela: null,
    pediuTela: false, pedi: false, inicio: null, fim: null, qualidade: null, rede: null, minimizada: false, aviso: '', aqui: true,
  }
}

/** Liga para alguém (ou para o suporte). Devolve o id da chamada. */
export async function ligar(destino: Destino, tipo: Tipo): Promise<string> {
  if (!ad) throw new Error('Chamada não configurada.')
  if (atual && atual.fase !== 'encerrada') throw new Error('Você já está numa chamada.')
  if (ad.simulado) {
    const { simularLigacao } = await import('./simulacao')
    return simularLigacao(destino, tipo)
  }
  const uid = eu()
  if (!uid) throw new Error('Entre na sua conta para ligar.')
  if (!suporte().chamada) throw new Error('Este navegador não faz chamada. Use o Chrome, o Safari ou o Edge atualizado.')
  const id = push(ref(db(), 'chamadas')).key!
  const pool = destino.para === 'suporte'
  const nomeOutro = pool ? 'Time ADM' : (destino as { nome: string }).nome
  const sobre = destino.origem === 'chat' ? 'Chat' : pool ? 'Suporte' : 'Suporte · Time ADM'
  atual = { ...estadoInicial({ id, fase: 'chamando', souQuemLigou: true, tipo, origem: destino.origem, outro: { uid: pool ? '' : destino.para, nome: nomeOutro }, sobre }, null), destino }
  mudar({})
  try {
    const midia = await pegarMidia(tipo)
    if (atual?.id !== id) { midia.getTracks().forEach((t) => t.stop()); return id }
    mudar({ minha: midia, cam: midia.getVideoTracks().length > 0, podeVirar: (await contarCameras()) > 1 })
    const ice = await servidores()
    if (atual?.id !== id) { midia.getTracks().forEach((t) => t.stop()); return id }
    s = montarConexao(id, 'de', midia, ice)
    const oferta = await s.pc.createOffer()
    await s.pc.setLocalDescription(oferta)
    const base: Record<string, unknown> = {
      de: uid, de_nome: ad.nome(), de_app: ad.app, para: destino.para, para_nome: nomeOutro,
      origem: destino.origem, tipo, status: 'chamando', criada_em: serverTimestamp(),
      oferta: { type: oferta.type, sdp: oferta.sdp ?? '', n: 0 },
    }
    if (destino.origem === 'chat') Object.assign(base, { inst: destino.inst, org: destino.org, par: destino.par })
    await set(ref(db(), caminho(id)), base)
    await onDisconnect(ref(db(), caminho(id))).update({ status: 'encerrada', fim_em: serverTimestamp(), fim_motivo: 'caiu' })
    const aviso = { de: uid, de_nome: ad.nome(), tipo, origem: destino.origem, em: serverTimestamp() }
    if (pool) {
      const d = destino as { app: string; orgao: string }
      await set(ref(db(), `suporte_chamando/${uid}`), { chamada: id, tipo, de_nome: ad.nome(), app: d.app, orgao: d.orgao, em: serverTimestamp() })
      await onDisconnect(ref(db(), `suporte_chamando/${uid}`)).remove()
    } else {
      await set(ref(db(), `chamadas_para/${destino.para}/${id}`), aviso)
    }
    acompanhar(id, 'de')
    s.toque = setTimeout(() => { if (atual?.id === id && atual.fase === 'chamando') void encerrar('Ninguém atendeu.', 'perdida') }, TEMPO_TOQUE)
    return id
  } catch (e) {
    await encerrar((e as Error).message || 'Não deu para ligar.', 'falhou')
    throw e
  }
}

/** Fica de olho na chamada no banco: resposta, recusa, fim. */
function acompanhar(id: string, quemSou: 'de' | 'para') {
  if (!s) return
  let respostaN = -1
  s.fins.push(onValue(ref(db(), caminho(id)), (snap) => {
    const c = snap.val() as null | { status: string; para: string; para_nome?: string; aparelho?: string; resposta?: { type: RTCSdpType; sdp: string; n: number }; oferta?: { type: RTCSdpType; sdp: string; n: number }; fim_motivo?: string }
    if (!s || atual?.id !== id) return
    if (!c) { void encerrar('A chamada foi encerrada.'); return }
    if (quemSou === 'de') {
      if (c.para && c.para !== 'suporte' && atual.outro.uid !== c.para) mudar({ outro: { uid: c.para, nome: c.para_nome || atual.outro.nome } })
      if (c.resposta && c.resposta.n > respostaN && c.resposta.n === s.ofertaN) {
        respostaN = c.resposta.n
        if (atual.fase === 'chamando') mudar({ fase: 'conectando' })
        if (s.toque) { clearTimeout(s.toque); s.toque = null }
        void s.pc.setRemoteDescription({ type: c.resposta.type, sdp: c.resposta.sdp }).catch(() => undefined)
      }
      if (c.status === 'recusada') void encerrar(`${atual.outro.nome} não pôde atender.`, 'recusada', false)
      if (c.status === 'ocupado') void encerrar(`${atual.outro.nome} está em outra chamada.`, 'ocupado', false)
    } else {
      // quem atendeu: ofertas novas (a rede voltou e o outro lado combinou de novo)
      if (c.aparelho && c.aparelho !== APARELHO) { void encerrar('Atendida em outro aparelho.', undefined, false); return }
      if (c.oferta && c.oferta.n > s.ofertaN) void responderOferta(id, c.oferta)
    }
    if (c.status === 'encerrada' || c.status === 'perdida') void encerrar(c.fim_motivo === 'caiu' ? 'A conexão de quem estava na chamada caiu.' : 'Chamada encerrada.', undefined, false)
  }, () => undefined))
}

async function reiniciar(id: string) {
  if (!s) return
  s.ofertaN += 1
  const n = s.ofertaN
  const oferta = await s.pc.createOffer({ iceRestart: true })
  await s.pc.setLocalDescription(oferta)
  await update(ref(db(), caminho(id)), { oferta: { type: oferta.type, sdp: oferta.sdp ?? '', n } }).catch(() => undefined)
}

async function responderOferta(id: string, o: { type: RTCSdpType; sdp: string; n: number }) {
  if (!s) return
  s.ofertaN = o.n
  await s.pc.setRemoteDescription({ type: o.type, sdp: o.sdp })
  const r = await s.pc.createAnswer()
  await s.pc.setLocalDescription(r)
  await update(ref(db(), caminho(id)), { resposta: { type: r.type, sdp: r.sdp ?? '', n: o.n } })
}

// ------------------------------------------------------------------ atender e recusar
export async function atender(id: string, comVideo: boolean) {
  if (!ad) return
  const t = toques.get(id)
  if (!t) throw new Error('A chamada já terminou.')
  if (ad.simulado) { const { simAtender } = await import('./simulacao'); return simAtender(id, comVideo) }
  if (atual && atual.fase !== 'encerrada') { await recusar(id, 'ocupado'); return }
  const uid = eu()
  const tipo: Tipo = comVideo && t.tipo === 'video' ? 'video' : 'voz'
  atual = estadoInicial({ id, fase: 'conectando', souQuemLigou: false, tipo: t.tipo, origem: t.origem, outro: { uid: t.de, nome: t.de_nome }, sobre: t.sobre ?? (t.origem === 'chat' ? 'Chat' : 'Suporte') }, null)
  toques.delete(id); avisarToques(); mudar({})
  try {
    // só um atende: o primeiro aparelho (ou a primeira pessoa da equipe, no suporte) fica com a chamada.
    // Lê antes, para a troca já partir do que está no banco (sem um primeiro passo em branco).
    await get(ref(db(), caminho(id))).catch(() => undefined)
    const r = await runTransaction(ref(db(), caminho(id)), (c: null | Record<string, unknown>) => {
      if (!c) return c
      if (c.status !== 'chamando') return undefined
      if (c.para === 'suporte' && ad!.equipeAdm) return { ...c, para: uid, para_nome: ad!.nome(), status: 'atendida', aparelho: APARELHO }
      if (c.para !== uid) return undefined
      return { ...c, status: 'atendida', aparelho: APARELHO }
    })
    if (!r.committed) throw new Error('Essa chamada já foi atendida ou terminou.')
    const c = r.snapshot.val() as { oferta: { type: RTCSdpType; sdp: string; n: number } }
    if (t.pool) void remove(ref(db(), `suporte_chamando/${t.de}`)).catch(() => undefined)
    else void remove(ref(db(), `chamadas_para/${uid}/${id}`)).catch(() => undefined)
    const midia = await pegarMidia(tipo)
    mudar({ minha: midia, cam: midia.getVideoTracks().length > 0, podeVirar: (await contarCameras()) > 1 })
    s = montarConexao(id, 'para', midia, await servidores())
    await onDisconnect(ref(db(), caminho(id))).update({ status: 'encerrada', fim_em: serverTimestamp(), fim_motivo: 'caiu' })
    await responderOferta(id, c.oferta)
    await update(ref(db(), caminho(id)), { atendida_em: serverTimestamp() })
    acompanhar(id, 'para')
  } catch (e) {
    await encerrar((e as Error).message || 'Não deu para atender.', 'falhou')
  }
}

export async function recusar(id: string, como: 'recusada' | 'ocupado' = 'recusada') {
  const t = toques.get(id)
  toques.delete(id); avisarToques()
  if (!ad || ad.simulado || !t) return
  const uid = eu()
  if (t.pool) return // no suporte, "agora não" só cala o toque neste aparelho; outra pessoa da equipe ainda pode atender
  await update(ref(db(), caminho(id)), { status: como, fim_em: serverTimestamp() }).catch(() => undefined)
  await remove(ref(db(), `chamadas_para/${uid}/${id}`)).catch(() => undefined)
}

// ------------------------------------------------------------------ durante a chamada
export function alternarMic() {
  if (!atual) return
  const mic = !atual.mic
  atual.minha?.getAudioTracks().forEach((t) => { t.enabled = mic })
  mudar({ mic }); enviarEstado()
}

export async function alternarCam() {
  if (!atual) return
  if (atual.cam) {
    atual.minha?.getVideoTracks().forEach((t) => { t.stop(); atual!.minha!.removeTrack(t) })
    await s?.t.cam.sender.replaceTrack(null)
    mudar({ cam: false, minha: atual.minha ? new MediaStream(atual.minha.getTracks()) : null }); enviarEstado()
    return
  }
  try {
    const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: atual.frontal ? 'user' : 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } })
    const track = v.getVideoTracks()[0]
    await s?.t.cam.sender.replaceTrack(track)
    const m = new MediaStream([...(atual.minha?.getAudioTracks() ?? []), track])
    mudar({ cam: true, minha: m, podeVirar: (await contarCameras()) > 1 }); enviarEstado()
  } catch (e) { mudar({ aviso: motivoMidia(e, 'cam') }) }
}

export async function virarCamera() {
  if (!atual?.cam) return
  const frontal = !atual.frontal
  try {
    atual.minha?.getVideoTracks().forEach((t) => t.stop())
    const v = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { exact: frontal ? 'user' : 'environment' } } })
    const track = v.getVideoTracks()[0]
    await s?.t.cam.sender.replaceTrack(track)
    mudar({ frontal, minha: new MediaStream([...(atual.minha?.getAudioTracks() ?? []), track]) })
  } catch (e) { mudar({ aviso: motivoMidia(e, 'cam') }) }
}

/**
 * Mostrar a minha tela. SÓ é chamado pelo toque da própria pessoa na folha "Mostrar sua tela?" (trava 2 confere).
 * modo 'tela': o navegador pede para escolher tela, janela ou aba. modo 'app': espelho só do app (espelho.ts).
 */
export async function mostrarTela(modo: ModoTela) {
  if (!atual || atual.fase !== 'em_curso' || atual.minhaTela) return
  mudar({ pediuTela: false })
  if (ad?.simulado && !s) { mudar({ minhaTela: modo, minimizada: modo === 'app' }); return }
  if (modo === 'tela') {
    let st: MediaStream
    try {
      st = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: { ideal: 12, max: 15 } }, audio: false })
    } catch (e) {
      const m = motivoMidia(e, 'tela')
      mudar({ aviso: m || 'Você não escolheu nenhuma tela. Se quiser, mostre só o app.' })
      return
    }
    const track = st.getVideoTracks()[0]
    try { track.contentHint = 'detail' } catch { /* sem dica */ }
    // o botão "Parar compartilhamento" do próprio navegador também para aqui
    track.onended = () => { void pararTela() }
    s!.telaTrack = track
    await s!.t.tela.sender.replaceTrack(track)
  } else {
    const { gravarApp } = await import('./espelho')
    s!.espelho = await gravarApp()
  }
  mudar({ minhaTela: modo, minimizada: modo === 'app' ? true : atual.minimizada }); enviarEstado()
}

export async function pararTela() {
  if (!atual?.minhaTela) return
  if (!s) { mudar({ minhaTela: null }); return }
  if (s.telaTrack) { s.telaTrack.onended = null; s.telaTrack.stop(); s.telaTrack = null; await s.t.tela.sender.replaceTrack(null).catch(() => undefined) }
  s.espelho?.parar(); s.espelho = null
  mudar({ minhaTela: null }); enviarEstado()
}

/** Time ADM: pede para ver a tela. Quem decide é a pessoa do outro lado. */
export function pedirTela() {
  if (!atual || atual.fase !== 'em_curso' || atual.dela.tela) return
  if (ad?.simulado) { mudar({ pedi: true, aviso: '' }); void import('./simulacao').then((m) => m.simPedirTela()); return }
  if (mandar({ t: 'pede_tela' })) mudar({ pedi: true, aviso: '' })
}
export function recusarPedidoTela() { mudar({ pediuTela: false }); mandar({ t: 'nao_tela' }) }

export const minimizar = (sim = true) => mudar({ minimizada: sim })
export const limparAviso = () => mudar({ aviso: '' })

// ------------------------------------------------------------------ qualidade da conexão
async function lerRede() {
  if (!s) return
  try {
    const st = await s.pc.getStats()
    let par: RTCIceCandidatePairStats | undefined
    st.forEach((r) => { if (r.type === 'candidate-pair' && (r as RTCIceCandidatePairStats).nominated && (r as RTCIceCandidatePairStats).state === 'succeeded') par = r as RTCIceCandidatePairStats })
    if (!par) return
    const local = st.get(par.localCandidateId) as { candidateType?: string } | undefined
    const remoto = st.get(par.remoteCandidateId) as { candidateType?: string } | undefined
    mudar({ rede: local?.candidateType === 'relay' || remoto?.candidateType === 'relay' ? 'servidor' : 'direta' })
  } catch { /* sem estatística */ }
}
function medir() {
  if (!s || s.stats) return
  let perdidosAntes = 0, recebidosAntes = 0
  s.stats = window.setInterval(async () => {
    if (!s) return
    try {
      const st = await s.pc.getStats()
      let rtt = 0, perdidos = 0, recebidos = 0
      st.forEach((r) => {
        if (r.type === 'candidate-pair' && (r as RTCIceCandidatePairStats).nominated) rtt = ((r as RTCIceCandidatePairStats).currentRoundTripTime ?? 0) * 1000
        if (r.type === 'inbound-rtp') { perdidos += (r as RTCInboundRtpStreamStats).packetsLost ?? 0; recebidos += (r as RTCInboundRtpStreamStats).packetsReceived ?? 0 }
      })
      const dp = perdidos - perdidosAntes, dr = recebidos - recebidosAntes
      perdidosAntes = perdidos; recebidosAntes = recebidos
      const perda = dr + dp > 0 ? dp / (dr + dp) : 0
      const q: Qualidade = rtt > 450 || perda > 0.08 ? 'fraca' : rtt > 220 || perda > 0.025 ? 'media' : 'boa'
      if (q !== atual?.qualidade) mudar({ qualidade: q })
      if (atual?.aviso === 'A conexão caiu. Tentando voltar…' && s.pc.connectionState === 'connected') mudar({ aviso: '' })
    } catch { /* sem estatística */ }
  }, 2000)
}

// ------------------------------------------------------------------ encerrar
let encerrando = false
export async function encerrar(motivo = 'Chamada encerrada.', status: 'encerrada' | 'perdida' | 'recusada' | 'ocupado' | 'falhou' = 'encerrada', gravar = true) {
  if (!atual || encerrando) return
  encerrando = true
  const c = atual
  const sess = s
  s = null
  try {
    sess?.fins.forEach((f) => f())
    if (sess?.toque) clearTimeout(sess.toque)
    if (sess?.stats) clearInterval(sess.stats)
    // antes de fechar: quanto passou pelo servidor da Cloudflare (vai para o contador de gastos do Time ADM)
    const uso = sess && ad && !ad.simulado ? await Promise.race([usoServidor(sess.pc), new Promise<number>((r) => setTimeout(() => r(0), 800))]) : 0
    sess?.espelho?.parar()
    sess?.telaTrack?.stop()
    try { sess?.dc.close() } catch { /* já fechado */ }
    try { sess?.pc.close() } catch { /* já fechado */ }
    c.minha?.getTracks().forEach((t) => t.stop())
    if (ad?.simulado) void import('./simulacao').then((m) => m.pararSimulacao())
    if (saidaVoz) saidaVoz.srcObject = null
    const duracao = c.inicio ? Date.now() - c.inicio : 0
    mudar({ fase: 'encerrada', fim: { motivo, duracao }, minha: null, delaCam: null, delaTela: null, minhaTela: null, minimizada: false })
    if (ad && !ad.simulado && eu()) {
      const id = c.id
      if (gravar) {
        const st = status === 'falhou' ? 'encerrada' : status
        // a oferta e os candidatos de rede só servem durante a chamada: saem do banco no fim
        await update(ref(db(), caminho(id)), { status: st, fim_em: serverTimestamp(), oferta: null, resposta: null, ice_de: null, ice_para: null }).catch(() => undefined)
      } else {
        await update(ref(db(), caminho(id)), { oferta: null, resposta: null, ice_de: null, ice_para: null }).catch(() => undefined)
      }
      await onDisconnect(ref(db(), caminho(id))).cancel().catch(() => undefined)
      if (c.souQuemLigou) {
        if (c.origem === 'suporte' && !c.outro.uid) {
          await remove(ref(db(), `suporte_chamando/${eu()}`)).catch(() => undefined)
          await onDisconnect(ref(db(), `suporte_chamando/${eu()}`)).cancel().catch(() => undefined)
        } else if (c.outro.uid) await remove(ref(db(), `chamadas_para/${c.outro.uid}/${id}`)).catch(() => undefined)
      }
      if (uso > 0) {
        const mes = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }).slice(0, 7)
        await set(ref(db(), `chamadas_uso/${mes}/${eu()}_${id}`), { b: Math.min(Math.round(uso), 2e10), em: serverTimestamp(), app: ad.app }).catch(() => undefined)
      }
      aoTerminar?.(c, status, duracao)
    }
  } finally {
    encerrando = false
  }
  setTimeout(() => { if (atual?.id === c.id && atual.fase === 'encerrada') mudar(null) }, 2600)
}
export const fecharResumo = () => { if (atual?.fase === 'encerrada') mudar(null) }

/** O app pode anotar a chamada (ex.: chamada perdida no suporte vira mensagem na conversa). */
let aoTerminar: ((c: EstadoChamada, status: string, duracao: number) => void) | null = null
export function quandoTerminar(f: typeof aoTerminar) { aoTerminar = f }

/** Fecha a chamada se a página for fechada ou recarregada. */
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (atual && atual.fase !== 'encerrada') void encerrar('Chamada encerrada.') })

/** Uso interno da simulação e dos testes. */
export const _interno = { mudar, definir(e: EstadoChamada) { atual = e; mudar({}) }, get sessao() { return s }, set adaptador(a: Adaptador | null) { ad = a }, reset() { atual = null; s = null; toques.clear() }, toques, avisarToques }
export { APARELHO }
