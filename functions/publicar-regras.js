/*
 * Finalização: publica as regras do banco (firebase/database.rules.json, Time Operação + Nosso Time) no projeto
 * timeoperacao-eb6d2. Roda pelo GitHub Actions "Publicar regras e funções" (usa o segredo FIREBASE_CONTA),
 * sozinho a cada mudança das regras no main. Antes de gravar, guarda as regras que estavam no ar
 * (artefato "regras-anteriores" da rodada), para voltar se precisar.
 */
const fs = require('node:fs')
const path = require('node:path')
const admin = require('firebase-admin')

const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(conta), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })

const novas = fs.readFileSync(path.join(__dirname, '../firebase/database.rules.json'), 'utf8')
JSON.parse(novas) // arquivo quebrado não sobe
;(async () => {
  const antes = await admin.database().getRules()
  fs.writeFileSync(path.join(__dirname, 'regras-anteriores.json'), antes)
  await admin.database().setRules(novas)
  console.log(`Regras publicadas (${novas.length} caracteres; antes ${antes.length}).`)
  process.exit(0)
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
