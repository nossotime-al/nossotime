/* Reenvio das cobranças não vistas em 2 horas, pelo GitHub Actions (.github/workflows/cobrancas.yml). Precisa de FIREBASE_CONTA. */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
// 11/12: no Google Cloud (gcp/rotina.sh) entra com a própria conta-robô do job, sem chave
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: reenvio não rodou.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./cobrancas').reenviar().then((n) => { console.log(`Cobranças reenviadas: ${n}`); process.exit(0) }).catch((x) => { console.error(x); process.exit(1) })
