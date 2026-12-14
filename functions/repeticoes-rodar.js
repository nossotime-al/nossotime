/* Comandos que se repetem (sugestão 3, 14/12): roda de hora em hora na rotina do Google Cloud (gcp/rotina.sh). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: repetições não rodaram.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./repeticoes').rodar().then((n) => { console.log(`Repetições: ${n.criados} criados, ${n.parados} parados`); process.exit(0) }).catch((x) => { console.error(x); process.exit(1) })
