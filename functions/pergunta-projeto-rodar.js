/* Pergunta à equipe do projeto parado e aviso antes do atraso (dono 23/12): roda de hora em hora na rotina do Google Cloud (gcp/rotina.sh). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: perguntas não rodaram.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
require('./pergunta-projeto').rodar().then((n) => { console.log(`Projetos: ${n.perguntas} perguntas, ${n.avisos} avisos antes do atraso`); process.exit(0) }).catch((x) => { console.error(x); process.exit(1) })
