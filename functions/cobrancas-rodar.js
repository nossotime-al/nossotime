/* Reenvio das cobranças não vistas em 2 horas, pelo GitHub Actions (.github/workflows/cobrancas.yml). Precisa de FIREBASE_CONTA. */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: reenvio não rodou.'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./cobrancas').reenviar().then((n) => { console.log(`Cobranças reenviadas: ${n}`); process.exit(0) }).catch((x) => { console.error(x); process.exit(1) })
