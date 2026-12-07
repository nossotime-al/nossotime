/*
 * Finalização: publica as regras do banco (firebase/database.rules.json, Time em Campo + Nosso Time) no projeto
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
  // B3-04: regras do Storage (firebase/storage.rules) também, guardando as anteriores para voltar se precisar
  try {
    const bucket = 'timeoperacao-eb6d2.firebasestorage.app'
    const fonte = fs.readFileSync(path.join(__dirname, '../firebase/storage.rules'), 'utf8')
    const sr = admin.securityRules()
    const atual = await sr.getStorageRuleset(bucket).catch(() => null)
    if (atual) fs.writeFileSync(path.join(__dirname, 'regras-anteriores-storage.rules'), atual.source.map((f) => f.content).join('\n'))
    if (atual && atual.source.some((f) => f.content.trim() === fonte.trim())) console.log('Regras do Storage já estavam no ar.')
    else { await sr.releaseStorageRulesetFromSource(fonte, bucket); console.log('Regras do Storage publicadas.') }
  } catch (e) { console.error('Regras do Storage NÃO publicadas:', e.message); process.exitCode = 1 }
  process.exit(process.exitCode ?? 0)
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
