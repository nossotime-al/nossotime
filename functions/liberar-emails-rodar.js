/*
 * Dono 10/12: libera o e-mail de quem foi apagado no Time ADM ANTES da correção (a conta de login tinha ficado viva).
 * Roda à mão pelo GitHub Actions (.github/workflows/liberar-emails.yml). Precisa de FIREBASE_CONTA.
 * SIMULAR=1 só mostra o que faria. O registro do Actions é público: não mostra e-mail, só o código da conta.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const simular = process.env.SIMULAR === '1'
require('./contas').liberarApagadosAntigos({ simular }).then((l) => {
  for (const x of l) console.log(`${x.uid}: ${x.apagada ? (simular ? 'seria apagada' : 'conta de login apagada, e-mail livre') : `mantida (${String(x.motivo).replace(/\(([^)]*)\)/g, '')})`}`)
  const n = l.filter((x) => x.apagada).length
  console.log(`${simular ? 'Simulação: ' : ''}${n} de ${l.length} pessoas apagadas ${simular ? 'teriam' : 'tiveram'} o e-mail liberado.`)
  process.exit(0)
}).catch((x) => { console.error(x.message || x); process.exit(1) })
