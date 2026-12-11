/* Sonda (só leitura, 11/12): roda a coleta nova inteira de Maceió em paralelo, sem gravar nada, e mede o tempo. */
const admin = require('firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const real = admin.database()
const soLer = (p) => ({ get: () => real.ref(p).get(), set: async () => undefined, update: async () => undefined, push: async () => ({ key: 'x' }), remove: async () => undefined, child: (c) => soLer(`${p}/${c}`), transaction: async () => ({ committed: false }) })
admin.database = () => ({ ref: soLer })
admin.messaging = () => { throw new Error('sem avisos na sonda') }
require.cache[require.resolve('./alertas')] = { id: 'alertas', filename: require.resolve('./alertas'), loaded: true, exports: { gerarAlertas: async () => 0 } }
const c = require('./coleta')
;(async () => {
  const inst = 'prefeitura-maceio'
  const clientes = Object.values((await real.ref('timeadm/clientes').get()).val() || {}).filter((x) => x && x.id && c.instituicaoDe(x) === inst)
  const t0 = Date.now()
  const r = await c.coletarInstituicao(inst, clientes, Date.now(), null, {})
  console.log(`\nCOLETA TERMINOU EM ${((Date.now() - t0) / 60000).toFixed(1)} MIN`)
  console.log('TEMPOS', JSON.stringify(r.tempos))
  console.log('OK', r.ok.join(', '))
  console.log('FALHOU', r.falhou.join('\n  '))
  process.exit(0)
})().catch((x) => { console.error(x); process.exit(1) })
