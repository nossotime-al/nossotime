/*
 * Primeira rodada da lixeira (dono 28/12): só conta o que passou de 30 dias e marca que a contagem foi feita;
 * a partir daí a função limparLixeira apaga sozinha todo dia às 3h. Registro só com números.
 * Uso (GitHub Actions, depois de publicar): node functions/lixeira-rodar.js  (precisa de FIREBASE_CONTA)
 */
const admin = require('firebase-admin')
const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(conta), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com', storageBucket: 'timeoperacao-eb6d2.firebasestorage.app' })
require('./lixeira').rodarDeVerdade(admin, { soContar: true }).then((r) => {
  console.log(`Nosso Time: ${r.nosso_time.itens} itens com mais de 30 dias, ${r.nosso_time.arquivos} anexos só deles, ${r.nosso_time.guardados} anexos usados em outro lugar (ficam)`)
  console.log(`Time em Campo: ${r.time_em_campo.itens} itens com mais de 30 dias, ${r.time_em_campo.arquivos} arquivos só deles, ${r.time_em_campo.guardados} usados em outro lugar (ficam)`)
  console.log('Só contei. A limpeza apaga a partir da próxima rodada das 3h.')
  process.exit(0)
}).catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
