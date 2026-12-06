/*
 * B2-01: libera a LEITURA das fotos e PDFs do Storage pelos sites do Time ADM, Nosso Time e Time Operação.
 * Sem isso o navegador não deixa o Time ADM (nem o Time Operação em outro aparelho) baixar as fotos para
 * montar o PDF, e o "Baixar tudo" não consegue salvar os PDFs já enviados como arquivo.
 * Só GET/HEAD: não muda quem pode ler (continua valendo o link com token do Firebase), só de qual site.
 * Roda uma vez, na finalização: GitHub > Actions > "Liberar Storage para os sites" > Run (usa FIREBASE_CONTA).
 */
const admin = require('firebase-admin')
const cors = require('../firebase/storage-cors.json')

const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(conta), storageBucket: process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app' })

admin.storage().bucket().setCorsConfiguration(cors)
  .then(() => admin.storage().bucket().getMetadata())
  .then(([m]) => console.log('CORS do Storage gravado:', JSON.stringify(m.cors)))
  .catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
