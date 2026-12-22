// TEMPORÁRIO: só lê. Refaz o que a função penteFino faz ao abrir a Saúde de Maceió como Time ADM, para achar o erro.
const admin = require('../../functions/node_modules/firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const pf = require('../../functions/pente-fino.js'), marcas = require('../../functions/pente-fino-marcas.js')
const db = admin.database()
;(async () => {
  const inst = 'prefeitura-maceio'
  const orgs = (await db.ref(`instituicoes/${inst}/orgaos`).get()).val() || {}
  const v0 = (await db.ref(`pentefino/${inst}`).get()).val()
  console.log('pentefino tamanho', JSON.stringify(v0).length, 'itens', (v0.itens || []).length)
  for (const [id, o] of Object.entries(orgs)) {
    const nome = (o && o.config && o.config.nome) || ''
    if (!/sa[uú]de|semed|educa|gabinete/i.test(nome)) continue
    for (const area of [null, 'x']) {
      try {
        const u = { uid: 'teste', espelho: true }
        const c = area === null ? { quem: 'topo', area: null } : await pf.cargo(db, { uid: 'ninguem', email: '' }, inst, id).catch((e) => ({ erro: e.message })) || { quem: 'pasta', area: 'saude' }
        const v = pf.recortar(v0, c.area === undefined ? 'saude' : c.area)
        const m = await marcas.lerDoCliente(db, inst, { quem: c.quem || 'pasta', uid: u.uid, v })
        const s = JSON.stringify({ ...v, ...m })
        console.log('OK', id, nome.slice(0, 40), JSON.stringify(c), 'bytes', s.length)
      } catch (e) { console.log('ERRO', id, nome.slice(0, 40), e.stack.split('\n').slice(0, 5).join(' | ')) }
    }
  }
  process.exit(0)
})().catch((x) => { console.log('ERRO GERAL', x.stack); process.exit(0) })
