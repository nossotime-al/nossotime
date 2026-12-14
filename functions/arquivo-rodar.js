/* Sugestão 10 (14/12): guarda à parte o histórico dos cartões fechados há mais de 90 dias. Roda às 03h na rotina do Google Cloud (gcp/rotina.sh). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: arquivo não rodou.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./arquivo').rodar().then((n) => { console.log(`Arquivo: ${n.guardados} guardados, ${n.devolvidos} devolvidos, ${n.conferencia_falhou} com cópia que não conferiu (nada tirado)`); process.exit(n.conferencia_falhou ? 1 : 0) }).catch((x) => { console.error(x); process.exit(1) })
