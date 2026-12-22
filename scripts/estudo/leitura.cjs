// TEMPORÁRIO: só lê o que o robô do computador do dono já mandou hoje.
const admin = require('../../functions/node_modules/firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), b = 'pentefino_cache/governo-de-alagoas'
const t = (ms) => ms ? new Date(ms - 3 * 3600e3).toISOString().slice(11, 16) : '-'
;(async () => {
  const idx = (await db.ref(`${b}/portal_itens_indice`).get()).val() || {}
  console.log('ITENS: ' + Object.keys(idx).sort().map((m) => `${m} ${t(idx[m].em)}${idx[m].completo ? ' completo' : ''}`).join(' | '))
  const pg = (await db.ref(`${b}/portal_pagos`).get()).val() || {}
  console.log('PAGOS: ' + Object.keys(pg).sort().map((m) => `${m} ${t(pg[m].em)} ${pg[m].por || ''}`).join(' | '))
  for (const k of ['portal_contratos/em', 'portal_diretas/em', 'portal_atas/em', 'pentefino_rodada/leitura_nova']) console.log(k + ': ' + t((await db.ref(k.startsWith('pentefino_rodada') ? k : `${b}/${k}`).get()).val()))
  const v = (await db.ref('pentefino_robo/versao').get()).val(); console.log('versao: ' + (v ? v.versao.slice(0, 12) : '-'))
  process.exit(0)
})()
