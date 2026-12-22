const admin = require('../../functions/node_modules/firebase-admin')
const sem = require('../../functions/pente-fino-filtro.js').sem
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), R = (v) => 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR')
;(async () => {
  for (const [inst, re, ugre] of [['prefeitura-maceio', /amigao/, /saude/], ['governo-de-alagoas', /cepal|edicao impressao/, /regul/], ['governo-de-alagoas', /amigao/, /moderniz/]]) {
    const pagos = (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
    const porMes = {}, nomes = new Set(); let tot = 0, totUg = 0
    for (const [m, x] of Object.entries(pagos)) for (const l of x.linhas || []) if (re.test(sem(l.credor))) { nomes.add(l.credor); tot += l.valor; if (ugre.test(sem(l.ug))) { totUg += l.valor; porMes[m] = (porMes[m] || 0) + l.valor } }
    console.log(`${inst} ${re}: nomes ${[...nomes].join(' / ')} | total ${R(tot)} | no órgão ${ugre}: ${R(totUg)} ${Object.entries(porMes).sort().map(([m, v]) => `${m} ${R(v)}`).join(' | ')}`)
  }
  process.exit(0)
})()
