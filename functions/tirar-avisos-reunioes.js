/*
 * Uma vez só (dono 27/12 22h48: "Sim" ao item 4): tira os avisos das 23 reuniões que foram para a lixeira junto com as metas
 * apagadas no Governo de Alagoas. Só avisos que apontam para uma dessas 23. O registro mostra só contagens.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const B = 'instituicoes/governo-de-alagoas/orgaos/gabinete-governo-de-alagoas'
const IDS = ["-P9a5xGWDV76G-eUbyNf","-P9a5xL8i3dKUv0sB6hf","-P9a5xPuyQXnrFf8FrBD","-P9a5xUjksdPlH7gzpI7","-P9a5xZXgyqdPyIdVFlr","-P9a5xdJhZ5iPqFOBQQ0","-P9a5xi8ZKrNY7mD4QSC","-P9a5xmvMGr_Y_7-eGoD","-P9a5xrnHyCtXZO0SlgU","-P9a5xwWGEU9T4yxmvUX","-P9a5xzcualSUflLzWkL","-P9htbC5knMguV_GIjye","-P9htbGq46EkMCYdybju","-P9htbLdUIOM8-Bnj_Ka","-P9htbOqAU_6nzr4MYzO","-P9htbS0e1Y7GNEIHHpp","-P9htbWuroFAvpHLj3J_","-P9htbacf1kw3oe5rvCz","-P9htbdpRc6B-daTwDja","-P9htbh0jTP4nRyTsV0K","-P9htbkE1HMjH6EDht10","-P9htbnQdR8Xos9MxPRG","-P9htbqdML6OPI0zr63X"]
;(async () => {
  if (IDS.length !== 23) { console.log('Lista errada. Nada foi mexido.'); process.exit(1) }
  const s = new Set(IDS), mud = {}
  const av = (await db.ref(`${B}/avisos`).get()).val() || {}
  for (const [uid, l] of Object.entries(av)) for (const [k, a] of Object.entries(l || {})) if (a && s.has(a.reuniao)) mud[`${B}/avisos/${uid}/${k}`] = null
  const n = Object.keys(mud).length
  if (n) await db.ref().update(mud)
  const depois = (await db.ref(`${B}/avisos`).get()).val() || {}
  let resta = 0
  for (const l of Object.values(depois)) for (const a of Object.values(l || {})) if (a && s.has(a.reuniao)) resta++
  console.log(`Feito: ${n} avisos tirados; sobrou ${resta} apontando para as 23 reuniões.`)
  process.exit(resta ? 1 : 0)
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
