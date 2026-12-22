// Só leitura: entrada do Time ADM no Time em Campo (dono 22/12). Não grava nada.
const admin = require('firebase-admin')
const L = []; const log = (...a) => { L.push(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ').slice(0, 1500)); console.log(...a) }
;(async () => {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const db = admin.database()
  const tok = (await admin.app().options.credential.getAccessToken()).access_token
  const raso = async (c) => Object.keys((await (await fetch(`https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/${c}.json?shallow=true&access_token=${tok}`)).json()) || {})
  const esp = (await db.ref('seguranca/espelho').orderByChild('em').limitToLast(12).once('value')).val() || {}
  for (const [k, e] of Object.entries(esp)) log('espelho', k, new Date(e.em).toISOString(), e.app, e.org, e.inst || '', e.alvo_nome, e.papel)
  for (const o of await raso('orgaos')) {
    const c = (await db.ref(`orgaos/${o}/config`).once('value')).val() || {}
    const n = (await raso(`orgaos/${o}/unidades`)).length
    log('orgao', o, '|', c.nome || '', '|', c.sigla || '', '| grupo', c.grupo || c.instituicao || c.prefeitura || '', '| unidades', n, '| ativo', c.ativo ?? c.status ?? '')
  }
  const dono = (await admin.auth().getUserByEmail('bene.jr84@gmail.com')).uid
  log('usuarios_orgao do dono', (await db.ref(`usuarios_orgao/${dono}`).once('value')).val())
  const cli = (await db.ref('timeadm/clientes').once('value')).val() || {}
  for (const [k, c] of Object.entries(cli)) log('cliente', k, c.nome || '', c.status || '', c.grupo || c.prefeitura || '', c.modelo || '')
  require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n'))
  process.exit(0)
})().catch((x) => { L.push('ERRO ' + x.message); require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n')); process.exit(1) })
