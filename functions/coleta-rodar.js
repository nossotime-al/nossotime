/*
 * Roda o motor de coleta (coleta.js) fora do Google Cloud: no GitHub Actions, todo dia às 6h de Maceió
 * (.github/workflows/coleta-dados.yml). Caminho sem Cloud Shell: precisa só do segredo FIREBASE_CONTA
 * (chave da conta de serviço do Firebase, em JSON). Uso: node functions/coleta-rodar.js [inst]
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: coleta não rodou.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { rodada } = require('./coleta')
const t0 = Date.now()
console.log('Coleta começou: cada fonte aparece aqui assim que termina.')
rodada(process.argv[2] || '').then((r) => {
  for (const x of r) console.log(`${x.inst}: ok [${x.ok.join(', ')}]${x.falhou.length ? ' · falhou: ' + x.falhou.join(' | ') : ''}`)
  console.log(`Coleta terminou em ${Math.round((Date.now() - t0) / 60000)} min.`)
  // process.exit: uma fonte que passou do limite pode ter deixado um download pendurado; não espera por ele
  process.exit(0)
}).catch((x) => { console.error(x); process.exit(1) })
