/*
 * Pacotão item 1 (dono 21/12, "aprovo item 1"): apagar os dois cadastros de vistoriador da conta do dono no Time em Campo
 * (Infraestrutura e Assistência Social do Estado). Mesmo jeito do Time ADM (apagarPessoaOp): guarda a cópia em
 * timeadm/pessoas_apagadas e tira orgaos/{org}/usuarios/{uid}. Não mexe em mais nada. Não mostra e-mail no registro.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta FIREBASE_CONTA'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const ORGS = ['secretaria-de-estado-de-infraestrutura-a', 'secretaria-de-estado-de-assistencia-soci']
;(async () => {
  const uid = (await admin.auth().getUserByEmail('bene.jr84@gmail.com')).uid
  const simular = process.env.SIMULAR === '1'
  for (const org of ORGS) {
    const s = (await db.ref(`orgaos/${org}/usuarios/${uid}`).get()).val()
    if (!s) { console.log(`${org}: sem cadastro do dono (nada a apagar)`); continue }
    console.log(`${org}: cadastro do dono role=${s.role} ativo=${s.ativo}${simular ? ' (simulação: não apagou)' : ''}`)
    if (simular) continue
    await db.ref().update({ [`timeadm/pessoas_apagadas/${org}_${uid}_op`]: { app: 'op', orgao: org, uid, dados: s, apagado_em: Date.now(), por: 'pacotao-item-1' }, [`orgaos/${org}/usuarios/${uid}`]: null })
    const depois = (await db.ref(`orgaos/${org}/usuarios/${uid}`).get()).val()
    console.log(`${org}: ${depois ? 'FALHOU, cadastro continua' : 'apagado (cópia em timeadm/pessoas_apagadas)'}`)
  }
  process.exit(0)
})().catch((e) => { console.log('ERRO', e.message); process.exit(1) })
