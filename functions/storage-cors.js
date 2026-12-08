/*
 * B2-01: libera a LEITURA das fotos e PDFs do Storage pelos sites do Time ADM, Nosso Time e Time em Campo.
 * Sem isso o navegador não deixa o Time ADM (nem o Time em Campo em outro aparelho) baixar as fotos para
 * montar o PDF, e o "Baixar tudo" não consegue salvar os PDFs já enviados como arquivo.
 * Só GET/HEAD: não muda quem pode ler (continua valendo o link com token do Firebase), só de qual site.
 * Roda uma vez, na finalização: GitHub > Actions > "Liberar Storage para os sites" > Run (usa FIREBASE_CONTA).
 */
const admin = require('firebase-admin')
const cors = require('../firebase/storage-cors.json')

const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(conta), storageBucket: process.env.BUCKET || 'timeoperacao-eb6d2.firebasestorage.app' })

// 07/12: Time em Campo ganhou domínio novo. Também libera os sites no login (Firebase Auth > Domínios autorizados),
// sem tirar nenhum dos que já estão lá.
const DOMINIOS = ['timeemcampo.site', 'www.timeemcampo.site', 'timeresolve.site', 'www.timeresolve.site', 'timeoperacao.site', 'www.timeoperacao.site', 'nossotime.site', 'www.nossotime.site', 'timeadm.site', 'www.timeadm.site']
async function liberarLogin() {
  const { access_token: t } = await admin.app().options.credential.getAccessToken()
  const url = `https://identitytoolkit.googleapis.com/admin/v2/projects/${conta.project_id}/config`
  const h = { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }
  const r = await fetch(url, { headers: h })
  if (!r.ok) throw new Error(`ler domínios do login: ${r.status} ${await r.text()}`)
  const atuais = (await r.json()).authorizedDomains || []
  const todos = [...new Set([...atuais, ...DOMINIOS])]
  if (todos.length === atuais.length) { console.log('Login: domínios já liberados:', atuais.join(', ')); return }
  const p = await fetch(url + '?updateMask=authorizedDomains', { method: 'PATCH', headers: h, body: JSON.stringify({ authorizedDomains: todos }) })
  if (!p.ok) throw new Error(`gravar domínios do login: ${p.status} ${await p.text()}`)
  console.log('Login: domínios liberados agora:', ((await p.json()).authorizedDomains || []).join(', '))
}

admin.storage().bucket().setCorsConfiguration(cors)
  .then(() => admin.storage().bucket().getMetadata())
  .then(([m]) => console.log('CORS do Storage gravado:', JSON.stringify(m.cors)))
  .then(liberarLogin)
  .catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
