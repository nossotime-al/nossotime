/*
 * Login único (pedido do dono): quem já entrou no Nosso Time ou no Time em Campo
 * toca em "⇄ Ir para o outro" e entra direto, sem digitar a senha de novo.
 * 1) O app de origem manda o crachá de quem está logado (ID token) e recebe um passe:
 *    um código aleatório que vale UMA vez e por 2 minutos (guardado em passes/, que ninguém lê pelo app).
 * 2) O app de destino troca o passe por uma entrada (custom token) e o passe é apagado na hora.
 * O passe vai depois do # do endereço, que não é enviado a nenhum servidor.
 * Entrada do dono como outra pessoa (espelho.js): o passe leva a marca "espelho" e a entrada sai com ela
 * (custom claim). Passe de uma entrada vencida não vale; "Ir para o outro" de dentro da entrada mantém a marca e o prazo.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const crypto = require('crypto')

const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site', 'https://nossotime.site', 'https://timeoperacao.site', 'https://www.nossotime.site', 'https://www.timeoperacao.site', 'https://timeemcampo.site', 'https://www.timeemcampo.site', 'https://timeresolve.site', 'https://www.timeresolve.site']
const VALIDADE = 120e3

functions.http('passeUnico', async (req, res) => {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  const passes = admin.database().ref('passes')
  try {
    const codigo = req.body && typeof req.body.codigo === 'string' ? req.body.codigo.replace(/[^a-f0-9]/g, '') : ''
    if (codigo) {
      let uid = null
      let espelho = null
      await passes.child(codigo).transaction((v) => {
        uid = v && v.uid && v.em > Date.now() - VALIDADE ? v.uid : null
        espelho = uid && v.espelho ? v.espelho : null
        return null
      })
      if (!uid) return res.status(410).json({ erro: 'passe vencido ou já usado' })
      if (espelho) {
        if (!(Number(espelho.ate) > Date.now())) return res.status(410).json({ erro: 'a entrada como outra pessoa terminou' })
        return res.json({ token: await admin.auth().createCustomToken(uid, { espelho }), espelho })
      }
      return res.json({ token: await admin.auth().createCustomToken(uid) })
    }
    const id = (req.get('Authorization') || '').replace(/^Bearer /, '')
    const u = await admin.auth().verifyIdToken(id, true)
    const novo = crypto.randomBytes(24).toString('hex')
    const passe = { uid: u.uid, em: Date.now() }
    if (u.espelho) {
      // de dentro da entrada como outra pessoa: o passe continua marcado e com o mesmo prazo
      if (!(Number(u.espelho.ate) > Date.now())) return res.status(401).json({ erro: 'a entrada como outra pessoa terminou' })
      passe.espelho = u.espelho
    }
    await passes.child(novo).set(passe)
    // limpa passes velhos que ninguém usou
    // sem orderByChild('em'): sem índice nas regras o servidor dava erro e o passe não saía; a lista é pequena (vale 2 min)
    const todos = (await passes.limitToFirst(200).get()).val() || {}
    const velhos = Object.keys(todos).filter((k) => !(todos[k] && todos[k].em > Date.now() - VALIDADE)).slice(0, 50)
    if (velhos.length) await passes.update(Object.fromEntries(velhos.map((k) => [k, null])))
    return res.json({ codigo: novo })
  } catch {
    return res.status(401).json({ erro: 'não autorizado' })
  }
})
