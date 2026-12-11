/* Dono 11/12: aviso avulso ao dono (WhatsApp do Nosso Time como tarefa + celular), por exemplo "correção publicada".
 * Roda à mão pelo .github/workflows/aviso-dono.yml com TITULO e TEXTO. Precisa de FIREBASE_CONTA e WHATSAPP_*. */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { avisarDono } = require('./dono-aviso')
const titulo = (process.env.TITULO || '').trim()
const texto = (process.env.TEXTO || '').trim()
if (!titulo || !texto) { console.log('Falta título ou texto.'); process.exit(1) }
avisarDono(titulo, texto, 'aviso-dono').then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
