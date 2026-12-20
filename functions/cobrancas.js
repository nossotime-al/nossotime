/*
 * Cobrança séria (dono, 06/12): se alguém cobrado não viu a cobrança em 2 horas, avisa de novo (uma vez).
 * Grava um aviso novo em orgaos/{org}/avisos/{uid}; a função avisoPush manda para o celular (prioridade alta)
 * e para o WhatsApp (ligado só na finalização). Marca cobrancas/{cid}/reenviada com a hora.
 * Roda pelo GitHub Actions a cada 30 min (.github/workflows/cobrancas.yml) ou pela função HTTP reenviarCobrancas.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')

const { instituicaoDe } = require('./coleta')
const H = 3600e3
async function reenviar(agora = Date.now()) {
  const db = admin.database()
  // instituições pelos clientes do Time ADM (sem baixar o banco inteiro)
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((c) => c && c.id && c.status !== 'suspenso' && !c.demo)
  const insts = [...new Set(clientes.map(instituicaoDe))]
  let n = 0
  for (const inst of insts) {
    const orgs = Object.keys((await db.ref(`instituicoes/${inst}/config/orgaos`).get()).val() || {})
    const gab = (await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val()
    if (gab && !orgs.includes(gab)) orgs.push(gab)
    for (const org of orgs) {
      const base = `instituicoes/${inst}/orgaos/${org}`
      const snap = await db.ref(`${base}/itens`).orderByChild('ultima_cobranca').startAt(agora - 26 * H).get()
      const itens = snap.val() || {}
      for (const [id, i] of Object.entries(itens)) {
        if (['resolvido', 'cancelado', 'rejeitado'].includes(i.status)) continue
        for (const [cid, c] of Object.entries(i.cobrancas || {})) {
          if (c.reenviada || !c.em || agora - c.em < 2 * H) continue
          const faltam = Object.keys(c.para || {}).filter((u) => !(c.vistas || {})[u])
          const m = { [`${base}/itens/${id}/cobrancas/${cid}/reenviada`]: agora }
          for (const u of faltam) {
            m[`${base}/avisos/${u}/${db.ref().push().key}`] = { titulo: `COBRANÇA: ${i.titulo}`, texto: `${c.nome} cobrou há mais de 2 horas e você ainda não viu: "${c.texto}"`, item: id, urgente: true, em: agora }
            n++
          }
          await db.ref().update(m)
        }
      }
    }
  }
  return n
}
module.exports = { reenviar }

functions.http('reenviarCobrancas', async (_req, res) => {
  if (!admin.apps.length) admin.initializeApp()
  const n = await reenviar()
  res.json({ ok: true, reenviados: n })
})
