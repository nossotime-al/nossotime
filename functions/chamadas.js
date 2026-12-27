/*
 * Chamada de voz e vídeo (13/12, pedido do dono): o celular toca mesmo com o app fechado.
 * Quando alguém liga (chat, ou o Time ADM ligando para um cliente), o app grava chamadas_para/{uid}/{id}.
 * Esta função confere a chamada de verdade em chamadas/{id} (quem ligou, para quem, ainda tocando)
 * e manda a notificação para os aparelhos da pessoa. Vale só 45 segundos: depois disso a chamada já acabou.
 * Não manda nada da conversa: só "Fulano está ligando por vídeo".
 */
const admin = require('firebase-admin')
const { semIngles, semInglesDados, semInglesWhats } = require('./sem-ingles')
const { tokensDe } = require('./aparelhos')

const TEMPO = 45 // segundos, igual ao toque no app (TEMPO_TOQUE)

function lerEvento(ev) {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  return d || {}
}

async function chamadaPush(ev) {
  const p = String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '').split('/') // chamadas_para / uid / id
  const uid = p[1], id = p[2]
  if (!uid || !id || p[0] !== 'chamadas_para') return
  const c = (await admin.database().ref(`chamadas/${id}`).get()).val()
  // só toca se a chamada existe, é mesmo para esta pessoa e ainda está tocando
  if (!c || c.para !== uid || c.status !== 'chamando') return
  const criada = Number(c.criada_em) || Date.now()
  if (Date.now() - criada > TEMPO * 1000) return
  const nome = String(c.de_nome || 'Alguém').slice(0, 60)
  const tipo = c.tipo === 'video' ? 'vídeo' : 'voz'
  const titulo = c.origem === 'suporte' ? `Suporte do Time ADM ligando por ${tipo}` : `${nome} está ligando por ${tipo}`
  const texto = 'Toque para abrir e atender.'
  const lista = Object.entries(await tokensDe(uid)).filter(([, t]) => t && t.token)
  if (!lista.length) return
  const r = await admin.messaging().sendEachForMulticast({
    tokens: lista.map(([, t]) => t.token),
    data: semInglesDados({ titulo, texto, url: './', urgente: '1', tag: `chamada-${id}` }),
    webpush: { headers: { Urgency: 'high', TTL: String(TEMPO) } },
  })
  await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
    ? admin.database().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
}

/* Limpeza: chamada encerrada há mais de 1 dia some do banco (o resumo de quem ligou e quanto durou
 * fica só na mensagem de chamada não atendida). Roda junto com a chamada nova, sem robô à parte. */
async function limparAntigas() {
  const corte = Date.now() - 24 * 3600e3
  const s = await admin.database().ref('chamadas').orderByChild('criada_em').endAt(corte).limitToFirst(200).get()
  const apagar = {}
  s.forEach((x) => { apagar[x.key] = null })
  if (Object.keys(apagar).length) await admin.database().ref('chamadas').update(apagar)
}

/* ------------------------------------------------------------------ servidor de ligação (Cloudflare)
 * Quando a rede da pessoa (empresa, 4G) não deixa ligar direto, a chamada passa pelo servidor TURN da Cloudflare.
 * Esta função entrega um acesso que vale 4 horas, só para quem está logado num dos apps.
 * Sem CF_TURN_KEY_ID e CF_TURN_TOKEN (conta ainda não criada) devolve lista vazia: a chamada segue só direta.
 * Teto do mês (dono, 13/12): chamadas_config/limite_gb, marcado no Time ADM. Sem valor, o teto é 1.000 GB, que é o
 * que a Cloudflare dá de graça; passou do teto, devolve vazio e nada mais é cobrado até o mês seguinte.
 */
const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeresolve.site', 'https://www.timeresolve.site', 'https://timeadm.site', 'https://www.timeadm.site']
const VALIDADE = 4 * 3600 // segundos
const GRATIS_GB = 1000
const GB = 1e9
const mesAtual = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }).slice(0, 7)

async function chamadaServidores(req, res) {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const tk = String(req.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  try { await admin.auth().verifyIdToken(tk) } catch { return res.status(401).json({ iceServers: [] }) }
  const id = process.env.CF_TURN_KEY_ID, chave = process.env.CF_TURN_TOKEN
  if (!id || !chave) return res.json({ iceServers: [], motivo: 'sem_conta' })
  const [lim, tot] = await Promise.all([
    admin.database().ref('chamadas_config/limite_gb').get(),
    admin.database().ref(`chamadas_uso_total/${mesAtual()}/b`).get(),
  ])
  const teto = (typeof lim.val() === 'number' ? lim.val() : GRATIS_GB) * GB
  if ((Number(tot.val()) || 0) >= teto) return res.json({ iceServers: [], motivo: 'teto' })
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: VALIDADE }), signal: AbortSignal.timeout(4000),
    })
    if (!r.ok) throw new Error('cloudflare ' + r.status)
    const j = await r.json()
    const lista = (Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [])
      // só os servidores de passagem (TURN); a ligação direta o app já tem. Porta 53 os navegadores bloqueiam.
      .map((x) => ({ ...x, urls: [].concat(x.urls || []).filter((u) => /^turns?:/.test(u) && !/:53(\?|$)/.test(u)) }))
      .filter((x) => x.urls.length && x.username && x.credential)
    return res.json({ iceServers: lista, validoPor: VALIDADE })
  } catch (e) {
    console.error('chamadaServidores', e.message)
    return res.json({ iceServers: [], motivo: 'falhou' })
  }
}

/** Soma do mês para o contador do Time ADM: cada chamada anotada em chamadas_uso entra uma vez em chamadas_uso_total. */
async function chamadaUso(ev) {
  const p = String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '').split('/') // chamadas_uso / mes / k
  const mes = p[1], k = p[2]
  if (p[0] !== 'chamadas_uso' || !/^20\d\d-[01]\d$/.test(mes || '') || !k) return
  const v = (await admin.database().ref(`chamadas_uso/${mes}/${k}`).get()).val()
  const b = v && Number(v.b)
  if (!Number.isFinite(b) || b <= 0 || b > 2e10) return
  const app = ['NT', 'OP', 'ADM'].includes(v.app) ? v.app : 'NT'
  await admin.database().ref(`chamadas_uso_total/${mes}`).transaction((t) => {
    const n = t || { b: 0, chamadas: 0, apps: {} }
    n.b = (Number(n.b) || 0) + b
    n.chamadas = (Number(n.chamadas) || 0) + 1
    n.apps = n.apps || {}
    n.apps[app] = (Number(n.apps[app]) || 0) + b
    return n
  })
}

module.exports = { chamadaPush, limparAntigas, lerEvento, chamadaServidores, chamadaUso }
