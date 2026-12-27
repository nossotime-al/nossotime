/*
 * Passe da sala de vídeo (dono 27/12 9h44 e 9h48): só entra quem está logado no Nosso Time e pode entrar naquela reunião.
 *  - Chefes e gabinetes entram em qualquer sala da secretaria deles; Prefeito, Governador, vices e gabinetes deles, em todas.
 *  - Servidor só entra na reunião para a qual foi convidado. Pedir para participar não é convite.
 * O link sozinho não abre nada: o Jitsi (8x8) só aceita o passe assinado aqui, que vale para uma sala só e por pouco tempo.
 * POST { inst, org, id, aparelho } com o crachá (ID token) no Authorization. Devolve { passe, conta, sala, moderador }.
 *
 * O plano grátis da 8x8 conta aparelhos por mês. O teto (VIDEO_LIMITE, 25) é conferido aqui: passou dele, aparelho novo não entra,
 * para nunca virar conta. Quem já entrou no mês continua entrando.
 * A chave particular (VIDEO_CHAVE, em base64) nasce ao publicar e só existe nesta função; a conta e o número da chave, que são públicos, em sala-video.json.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')

const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site']
const NUCLEO = ['secretario', 'gabinete', 'prefeito', 'vice_prefeito', 'gabinete_prefeito']
const MIN = 6e4, DURA_S = 3 * 3600
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

/** A mesma conta de src/lib/salaVideo.ts (salaAberta): as travas conferem as duas juntas. */
const salaAberta = (r, agora) => r.status !== 'encerrada' && ['online', 'dois'].includes(r.modo) && r.quando > agora - 12 * 60 * MIN
  && (r.status === 'ativa' || (r.quando <= agora + 10 * MIN && r.quando >= agora - 90 * MIN))
/** m = a pessoa nesta secretaria (ou nada); topo = vê todas as secretarias. */
function podeEntrar(r, uid, m, topo) {
  if (topo) return true
  if (!m || m.ativo !== true) return false
  if (NUCLEO.includes(m.tipo) || r.criador === uid || (r.ata_de && r.ata_de.id === uid)) return true
  const p = r.participantes && r.participantes[uid]
  return Boolean(p) && p.status !== 'pedido'
}
/** O nome da sala lá fora não diz o assunto nem o cliente. */
const nomeDaSala = (inst, org, id) => 'nt-' + crypto.createHash('sha256').update(`${inst}/${org}/${id}`).digest('hex').slice(0, 40)
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
function assinar({ conta, kid, chave }, { sala, uid, nome, moderador, agora }) {
  const s = Math.floor(agora / 1000), nao = 'false'
  const corpo = b64({ alg: 'RS256', kid, typ: 'JWT' }) + '.' + b64({
    aud: 'jitsi', iss: 'chat', sub: conta, room: sala, nbf: s - 30, exp: s + DURA_S,
    context: { user: { id: uid, name: nome, moderator: moderador ? 'true' : 'false' }, features: { livestreaming: nao, recording: nao, transcription: nao, 'outbound-call': nao, 'sip-outbound-call': nao, 'send-groupchat': 'true' }, room: { regex: false } },
  })
  return corpo + '.' + crypto.createSign('RSA-SHA256').update(corpo).sign(chave, 'base64url')
}

/** Conta o aparelho no mês; devolve false se o teto do mês já foi atingido e este é novo. */
async function contarAparelho(db, mes, chave, dados, limite) {
  let coube = true
  await db.ref(`video_uso/${mes}`).transaction((v) => {
    v = v || {}; coube = true
    if (v[chave]) return v
    if (Object.keys(v).length >= limite) { coube = false; return v }
    return { ...v, [chave]: dados }
  })
  return coube
}

async function passe(db, u, b, agora = Date.now()) {
  const { inst, org, id, aparelho } = b
  if (![inst, org, id, aparelho].every(idOk)) throw erro(400, 'Pedido inválido.')
  if (u.espelho && u.espelho.adm !== true) throw erro(403, 'Na entrada como outra pessoa não dá para entrar na sala.')
  const O = `instituicoes/${inst}/orgaos/${org}`
  const [sr, sm] = await Promise.all([db.ref(`${O}/reunioes/${id}`).get(), db.ref(`${O}/membros/${u.uid}`).get()])
  const r = sr.val(), m = sm.val()
  const topo = await require('./ia').ehTopoDados(u, inst, org)
  // quem não pode entrar não fica sabendo se a reunião existe
  if (!r || !podeEntrar(r, u.uid, m, topo)) throw erro(403, 'Só entra nesta sala quem foi convidado para a reunião.')
  if (!salaAberta(r, agora)) throw erro(409, r.status === 'encerrada' ? 'Esta reunião já foi encerrada.' : 'A sala ainda não está aberta.')
  const cfg = { ...require('./sala-video.json'), chave: Buffer.from(process.env.VIDEO_CHAVE || '', 'base64').toString() }
  if (!cfg.conta || !cfg.kid || !cfg.chave) throw erro(503, 'A videoconferência ainda não foi ligada.')
  const mes = new Date(agora - 3 * 36e5).toISOString().slice(0, 7), quem = crypto.createHash('sha256').update(`${u.uid}/${aparelho}`).digest('hex').slice(0, 24)
  if (!await contarAparelho(db, mes, quem, { inst, org, em: agora }, Number(process.env.VIDEO_LIMITE) || 25)) throw erro(429, 'O limite de aparelhos deste mês na videoconferência foi atingido.')
  // a primeira pessoa a entrar começa a reunião: sem isso a sala sumiria da lista no meio da conversa
  if (r.status === 'agendada') await db.ref(`${O}/reunioes/${id}/status`).set('ativa')
  const nome = String((m && m.nome) || (await db.ref(`instituicoes/${inst}/orgaos/${(await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val() || org}/membros/${u.uid}/nome`).get()).val() || u.name || 'Nosso Time').slice(0, 80)
  const moderador = topo || NUCLEO.includes(m && m.tipo) || r.criador === u.uid, sala = nomeDaSala(inst, org, id)
  return { passe: assinar(cfg, { sala, uid: u.uid, nome, moderador, agora }), conta: cfg.conta, sala, moderador }
}

async function tratar(req, res) {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no app.' })
    return res.json(await passe(admin.database(), u, req.body || {}))
  } catch (e) {
    if (!e.codigo) console.error('passeVideo', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'Não deu para abrir a sala agora. Tente de novo em instantes.' })
  }
}
functions.http('passeVideo', tratar)

module.exports = { passe, podeEntrar, salaAberta, nomeDaSala, assinar }
