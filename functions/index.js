/*
 * Alerta com a tela bloqueada (Diretriz V15, item 9).
 * Quando o app grava um aviso em instituicoes/{inst}/orgaos/{org}/avisos/{uid}/{k},
 * esta função manda a notificação (Firebase Cloud Messaging) para os aparelhos da pessoa,
 * mesmo com o app fechado. Zero IA: só repassa o texto do aviso.
 * Publicação (Cloud Shell): veja functions/LEIA-ME.md
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
admin.initializeApp({ databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })

functions.cloudEvent('avisoPush', async (ev) => {
  let d = ev.data
  if (Buffer.isBuffer(d)) d = d.toString()
  if (typeof d === 'string') { try { d = JSON.parse(d) } catch { d = null } }
  const aviso = d && (d.delta !== undefined ? d.delta : d)
  const caminho = String(ev.ref || ev.subject || '').replace(/^refs\//, '').replace(/^\//, '')
  const p = caminho.split('/') // instituicoes / inst / orgaos / org / avisos / uid / k
  const uid = p[5]
  if (!uid || !aviso || !aviso.titulo) return
  const snap = await admin.database().ref(`push_tokens/${uid}`).get()
  const lista = Object.entries(snap.val() || {}).filter(([, t]) => t && t.token)
  if (!lista.length) return
  const url = aviso.item ? `./#item/${aviso.item}` : aviso.reuniao ? `./#reuniao/${aviso.reuniao}` : './'
  const texto = String(aviso.texto || '')
  const r = await admin.messaging().sendEachForMulticast({
    tokens: lista.map(([, t]) => t.token),
    data: { titulo: String(aviso.titulo), texto, url, urgente: aviso.urgente ? '1' : '', tag: String(aviso.titulo) + texto },
    webpush: { headers: { Urgency: 'high', TTL: '86400' } },
  })
  // aparelho que desinstalou ou tirou a permissão: apaga o registro
  await Promise.all(r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test((x.error && x.error.code) || ''))
    ? admin.database().ref(`push_tokens/${uid}/${lista[i][0]}`).remove() : null))
})
