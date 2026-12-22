// TEMPORÁRIO: só lê o que o robô do computador do dono já mandou.
const admin = require('../../functions/node_modules/firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), b = 'pentefino_cache/governo-de-alagoas'
const t = (ms) => ms ? new Date(ms - 3 * 3600e3).toISOString().slice(5, 16).replace('T', ' ') : '-'
const R = (v) => 'R$ ' + (v / 1e6).toFixed(1).replace('.', ',') + ' mi'
;(async () => {
  const it = (await db.ref(`${b}/portal_itens`).get()).val() || {}
  for (const m of Object.keys(it).sort()) { const l = it[m].itens || []; console.log(`ITENS ${m} | ${t(it[m].em)} | ${l.length} linhas | ${R(l.reduce((s, x) => s + (x[4] || 0), 0))} | ${it[m].completo ? 'completo' : 'parcial'}`) }
  const pg = (await db.ref(`${b}/portal_pagos`).get()).val() || {}
  for (const m of Object.keys(pg).sort()) { const l = pg[m].linhas || []; console.log(`PAGOS ${m} | ${t(pg[m].em)} | ${l.length} linhas | ${R(l.reduce((s, x) => s + (x.valor || 0), 0))}`) }
  for (const k of ['portal_contratos', 'portal_diretas', 'portal_atas']) { const em = (await db.ref(`${b}/${k}/em`).get()).val(); const p = (await db.ref(`${b}/${k}/partes`).get()).val() || {}; console.log(`LISTA ${k} | ${t(em)} | ${Object.values(p).flat().filter(Boolean).length} linhas`) }
  const ls = (await db.ref(`${b}/portal_listas`).get()).val() || {}
  for (const [n, x] of Object.entries(ls)) console.log(`LISTA ${n} | ${t(x.em)} | ${x.n || 0} linhas`)
  process.exit(0)
})()
