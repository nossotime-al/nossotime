/* O índice de cada meta, lido de novo depois das coletas (dono 28/12): roda na rotina do Google Cloud (gcp/rotina.sh). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: os índices não rodaram.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./indice-meta').rodar().then((n) => { console.log(`Índices das metas: ${n.metas} conferidos, ${n.mudaram} mudaram`); process.exit(0) }).catch((x) => { console.error(x); process.exit(1) })
