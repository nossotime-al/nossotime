/*
 * A voz e a imagem pelo Jitsi da 8x8 (lib-jitsi-meet), sem a tela do Jitsi. Segue o exemplo oficial github.com/jitsi/ljm-jaas-example.
 * O passe vem da função passeVideo, que confere no servidor quem pode entrar. A biblioteca só é baixada quando alguém entra numa sala.
 */
import { getAuth } from 'firebase/auth'
import { chegouRecado, lerSala, mudar, mudarPessoa, tirarPessoa, type Ligacao, type Pedido } from './motor'

const URL_PASSE = 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/passeVideo', LIB = 'https://8x8.vc/libs/lib-jitsi-meet.min.js'
/* eslint-disable @typescript-eslint/no-explicit-any */
type Trilha = { getType: () => 'audio' | 'video'; getVideoType: () => string; isLocal: () => boolean; isMuted: () => boolean; getParticipantId: () => string; getOriginalStream: () => MediaStream; mute: () => Promise<void>; unmute: () => Promise<void>; dispose: () => Promise<void>; on: (e: string, f: () => void) => void }

const aparelho = () => { const novo = crypto.randomUUID(); try { const a = localStorage.getItem('nt-video-aparelho'); if (a) return a; localStorage.setItem('nt-video-aparelho', novo) } catch { /* sem armazenamento: vale só agora */ } return novo }
async function pedirPasse(p: Pedido): Promise<{ passe: string; conta: string; sala: string }> {
  const u = getAuth().currentUser
  if (!u) throw new Error('Entre de novo no app.')
  const r = await fetch(URL_PASSE, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${await u.getIdToken()}` }, body: JSON.stringify({ inst: p.inst, org: p.org, id: p.id, aparelho: aparelho() }) })
    .catch(() => { throw new Error('Sem conexão. Confira a internet e tente de novo.') })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(j.erro || 'Não deu para abrir a sala agora. Tente de novo em instantes.')
  return j
}
let baixando: Promise<any> | null = null
const biblioteca = () => (baixando ??= new Promise<any>((ok, falha) => {
  const s = document.createElement('script'); s.src = LIB; s.async = true
  s.onload = () => ok((window as any).JitsiMeetJS); s.onerror = () => { baixando = null; s.remove(); falha(new Error('Não deu para abrir a sala. Confira a internet e tente de novo.')) }
  document.head.append(s)
}))
const cancelou = () => Object.assign(new Error('cancelou'), { name: 'cancelou' })

export async function ligar(p: Pedido, vivo: () => boolean): Promise<Ligacao> {
  const [d, J] = await Promise.all([pedirPasse(p), biblioteca()])
  if (!vivo()) throw cancelou()
  const raiz = `8x8.vc/${d.conta}`, op = {
    hosts: { domain: '8x8.vc', muc: `conference.${d.conta}.8x8.vc`, focus: 'focus.8x8.vc' },
    serviceUrl: `wss://${raiz}/xmpp-websocket?room=${d.sala}`, websocketKeepAliveUrl: `https://${raiz}/_unlock?room=${d.sala}`, conferenceRequestUrl: `https://${raiz}/conference-request/v1?room=${d.sala}`,
    constraints: { video: { height: { ideal: 720, max: 720, min: 180 }, width: { ideal: 1280, max: 1280, min: 320 } } }, channelLastN: 25, p2p: { enabled: true }, disableThirdPartyRequests: true,
  }
  J.init(op); J.setLogLevel(J.logLevels.ERROR)
  const E = J.events, minhas: { audio?: Trilha; video?: Trilha; desktop?: Trilha } = {}
  let frente = true, con: any, conf: any, saiu = false, dentro = false
  const criar = async (devices: string[]): Promise<Trilha[]> => J.createLocalTracks({ devices, facingMode: frente ? 'user' : 'environment' })
  const guardar = (t: Trilha) => { minhas[t.getType() === 'audio' ? 'audio' : t.getVideoType() === 'desktop' ? 'desktop' : 'video'] = t }
  const eu = () => conf?.myUserId?.() ?? 'eu'
  const mostrarMinhas = () => mudarPessoa(eu(), { mic: Boolean(minhas.audio && !minhas.audio.isMuted()), cam: Boolean(minhas.video && !minhas.video.isMuted()), video: minhas.video && !minhas.video.isMuted() ? minhas.video.getOriginalStream() : null })
  // sem câmera ou sem microfone (ou negado) a pessoa entra do mesmo jeito, só ouvindo e vendo
  for (const [quer, qual] of [[p.mic, 'audio'], [p.cam, 'video']] as const) if (quer) await criar([qual]).then((l) => l.forEach(guardar), () => mudar({ aviso: qual === 'audio' ? 'Você entrou sem microfone. Libere o microfone para falar.' : 'Você entrou sem câmera. Libere a câmera para aparecer.' }))
  const soltar = () => Promise.all(Object.values(minhas).map((t) => t?.dispose().catch(() => undefined)))
  if (!vivo()) { await soltar(); throw cancelou() }

  const trilha = (t: Trilha, veio: boolean) => {
    if (t.isLocal()) return
    const id = t.getParticipantId(), s = veio ? t.getOriginalStream() : null
    if (t.getType() === 'audio') mudarPessoa(id, { som: s, mic: veio && !t.isMuted() })
    else if (t.getVideoType() === 'desktop') mudarPessoa(id, { tela: veio && !t.isMuted() ? s : null })
    else mudarPessoa(id, { video: s, cam: veio && !t.isMuted() })
  }
  const pessoaNova = (id: string, u: any) => { const q = u?.getIdentity?.()?.user; mudar((s) => ({ pessoas: [...s.pessoas.filter((x) => x.id !== id), { id, uid: q?.id, nome: q?.name || u?.getDisplayName?.() || 'Convidado', mic: false, cam: false }] })) }

  await new Promise<void>((ok, falha) => {
    const prazo = setTimeout(() => falha(new Error('A sala demorou para responder. Tente de novo.')), 25000)
    const caiu = () => { clearTimeout(prazo); if (saiu) return; if (dentro) mudar({ fase: 'fora', erro: 'A ligação com a sala caiu. Entre de novo.' }); else falha(new Error('Não deu para entrar na sala agora. Tente de novo.')); void fechar() }
    con = new J.JitsiConnection(null, d.passe, op)
    con.addEventListener(E.connection.CONNECTION_FAILED, caiu)
    con.addEventListener(E.connection.CONNECTION_DISCONNECTED, caiu)
    con.addEventListener(E.connection.CONNECTION_ESTABLISHED, () => {
      conf = con.initJitsiConference(d.sala, op)
      const C = E.conference
      conf.on(C.USER_JOINED, pessoaNova)
      conf.on(C.USER_LEFT, tirarPessoa)
      conf.on(C.TRACK_ADDED, (t: Trilha) => trilha(t, true))
      conf.on(C.TRACK_REMOVED, (t: Trilha) => trilha(t, false))
      conf.on(C.TRACK_MUTE_CHANGED, (t: Trilha) => { if (t.isLocal()) { mostrarMinhas(); if (t === minhas.audio) mudar({ mic: !t.isMuted() }) } else trilha(t, true) })
      conf.on(C.DOMINANT_SPEAKER_CHANGED, (id: string) => mudar({ falando: id }))
      conf.on(C.MESSAGE_RECEIVED, (id: string, texto: string) => { const x = lerSala().pessoas.find((q) => q.id === id); if (id !== eu()) chegouRecado({ nome: x?.nome ?? 'Convidado', meu: false, texto: String(texto).slice(0, 1000), em: Date.now() }) })
      conf.on(C.CONNECTION_INTERRUPTED, () => mudar({ fase: 'voltando' }))
      conf.on(C.CONNECTION_RESTORED, () => mudar({ fase: 'dentro' }))
      conf.on(C.KICKED, () => { mudar({ fase: 'fora', erro: 'Você foi retirado da sala.' }); void fechar() })
      conf.on(C.CONFERENCE_FAILED, (qual: string) => { if (!/restarted|reservation|chatError|settingsError/i.test(String(qual))) caiu() })
      conf.on(C.CONFERENCE_JOINED, () => {
        clearTimeout(prazo); dentro = true
        mudar((s) => ({ fase: 'dentro', inicio: Date.now(), mic: Boolean(minhas.audio), cam: Boolean(minhas.video), pessoas: [{ id: eu(), uid: p.uid, nome: p.nome, eu: true, mic: false, cam: false }, ...s.pessoas.filter((x) => x.id !== eu())] })); mostrarMinhas(); ok()
      })
      conf.setDisplayName(p.nome)
      for (const t of Object.values(minhas)) if (t) void conf.addTrack(t)
      conf.join(); conf.setSenderVideoConstraint(720); conf.setReceiverConstraints({ lastN: 25, defaultConstraints: { maxHeight: 360 } })
    })
    con.connect()
  }).catch(async (e) => { await fechar(); throw e })

  async function fechar() {
    if (saiu) return
    saiu = true; await soltar(); await conf?.leave().catch(() => undefined); await con?.disconnect()
  }
  const liga = async (tipo: 'audio' | 'video', sim: boolean) => {
    const t = minhas[tipo]
    if (t) await (sim ? t.unmute() : t.mute())
    else if (sim) { const [n] = await criar([tipo]); guardar(n); await conf.addTrack(n) }
    mudar(tipo === 'audio' ? { mic: sim } : { cam: sim }); mostrarMinhas()
  }
  const paraTela = async () => { const t = minhas.desktop; if (!t) return; minhas.desktop = undefined; mudar({ mostrando: false }); mudarPessoa(eu(), { tela: null }); await conf.removeTrack(t).catch(() => undefined); await t.dispose() }
  return {
    mic: (s) => liga('audio', s), cam: (s) => liga('video', s),
    tela: async (s) => {
      if (!s) return paraTela()
      const [t] = await criar(['desktop']).catch((e) => { throw /cancel|denied|permission/i.test(String(e?.name) + String(e?.message)) ? cancelou() : e })
      minhas.desktop = t; t.on(E.track.LOCAL_TRACK_STOPPED, () => void paraTela())
      await conf.addTrack(t); mudar({ mostrando: true }); mudarPessoa(eu(), { tela: t.getOriginalStream() })
    },
    virar: async () => { const v = minhas.video; if (!v) return; frente = !frente; await conf.removeTrack(v); await v.dispose(); minhas.video = undefined; const [n] = await criar(['video']); guardar(n); await conf.addTrack(n); mostrarMinhas() },
    recado: (t) => { conf.sendTextMessage(t); chegouRecado({ nome: p.nome, meu: true, texto: t, em: Date.now() }) },
    sair: fechar,
  }
}
