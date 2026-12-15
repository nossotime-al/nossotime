/*
 * Vigia da coleta (dono 15/12), ver vigia-coleta.js.
 *  - node vigia-coleta-rodar.js          confere e avisa o dono (GitHub, de hora em hora: .github/workflows/vigia-coleta.yml)
 *  - node vigia-coleta-rodar.js --batida  só marca que a rotina do Google rodou nesta hora (gcp/rotina.sh)
 * O registro do GitHub é público: só escreve o título do problema, nunca telefone ou dado de cliente.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: vigia não rodou.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
;(async () => {
  if (process.argv.includes('--batida')) {
    await admin.database().ref('coleta_status/rotina_google').set(Date.now())
    console.log('vigia: batida da rotina marcada')
    process.exit(0)
  }
  const { vigiar } = require('./vigia-coleta')
  const { avisarDono } = require('./dono-aviso')
  const p = await vigiar({ db: () => admin.database(), avisar: avisarDono })
  // aviso novo deixa a rodada vermelha no GitHub (mais um sinal, além do celular e do WhatsApp)
  process.exit(p.length ? 1 : 0)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
