/*
 * Um aparelho = uma pessoa (correção 08/12, pedido do dono).
 * O token de notificação é do navegador/celular, não da conta. Quem entra com duas contas no mesmo aparelho
 * (ex.: Secretário da SEMED e, depois, a Governança do Estado) ficava com o MESMO token gravado nas duas contas,
 * e o aparelho recebia as notificações das duas, mesmo com só uma aberta.
 * Aqui o token vale só para a última conta que o registrou nele (o app regrava a cada abertura, campo "em").
 */
const admin = require('firebase-admin')

let cache = null // { em, dono: Map(idDoAparelho -> { uid, em }) }

async function ultimoDono() {
  if (cache && Date.now() - cache.em < 60e3) return cache.dono
  const todos = (await admin.database().ref('push_tokens').get()).val() || {}
  const dono = new Map()
  for (const [uid, l] of Object.entries(todos)) {
    for (const [id, t] of Object.entries(l || {})) {
      if (!t || !t.token) continue
      const em = Number(t.em) || 0
      const atual = dono.get(id)
      if (!atual || em > atual.em) dono.set(id, { uid, em })
    }
  }
  cache = { em: Date.now(), dono }
  return dono
}

/** Os aparelhos da pessoa (mesmo formato de push_tokens/{uid}), sem os que hoje estão com outra conta. */
async function tokensDe(uid) {
  const meus = (await admin.database().ref(`push_tokens/${uid}`).get()).val() || {}
  const dono = await ultimoDono().catch(() => new Map())
  return Object.fromEntries(Object.entries(meus).filter(([id]) => { const d = dono.get(id); return !d || d.uid === uid }))
}

module.exports = { tokensDe }
