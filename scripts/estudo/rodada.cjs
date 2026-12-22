const admin = require('../../functions/node_modules/firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), t = (ms) => ms ? new Date(ms).toISOString().slice(11, 19) + 'Z' : '-'
;(async () => {
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) {
    const [g, v, c, ref] = await Promise.all([`pentefino_cache/${inst}/gravado_em`, `pentefino_cache/${inst}/vencedores`, `pentefino/${inst}/coletado_em`, `pentefino_referencia/${inst}/em`].map((k) => db.ref(k).get().then((s) => s.val())))
    const vs = Object.values(v || {}); const v2 = vs.filter((x) => x && x.v === 2).length
    const f = (await db.ref(`pentefino/${inst}/filtro/total_absurdos`).get()).val()
    console.log(`R ${inst}: cache gravado ${t(g)} | vencedores ${vs.length}, lidos de novo ${v2} | pente-fino coletado ${t(c)} | referência ${t(ref)} | absurdos ${f}`)
  }
  const r = (await db.ref('pentefino_rodada').get()).val() || {}; console.log('R rodada ' + JSON.stringify(Object.fromEntries(Object.entries(r).map(([k, x]) => [k, typeof x === 'number' ? t(x) : x]))).slice(0, 400))
  process.exit(0)
})()
