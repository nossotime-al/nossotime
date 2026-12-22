/* Ver pente-fino-conferir.js. node pente-fino-conferir-rodar.js DESDE_MS (GitHub, depois do job de São Paulo). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: conferência não rodou.'); process.exit(0) }
const URL_DB = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: URL_DB })
;(async () => {
  const desde = Number(process.argv[2]) || Date.now() - 2 * 3600e3
  const { access_token: tok } = await admin.app().options.credential.getAccessToken()
  const r = await fetch(`${URL_DB}/pentefino.json?shallow=true`, { headers: { Authorization: `Bearer ${tok}` } })
  const insts = Object.keys((await r.json()) || {})
  const vigias = {}
  for (const inst of insts) {
    const [portal, lugar] = await Promise.all(['portal', 'lugar'].map((k) => admin.database().ref(`pentefino/${inst}/${k}`).get().then((s) => s.val())))
    vigias[inst] = { portal, lugar }
  }
  const { problemasDaRodada } = require('./pente-fino-conferir')
  const ps = problemasDaRodada(vigias, desde)
  for (const inst of insts) { const p = vigias[inst].portal; if (p) console.log(`${inst}: portal ${p.ok ? `ok, ${p.meses_pagos || 0} meses de pagamentos, ${p.contratos || 0} contratos` : `fechado (${p.motivo || p.erro})`}`) }
  const lidos = insts.filter((i) => vigias[i].portal && vigias[i].portal.tentado_em >= desde).length
  if (!ps.length) { console.log(lidos ? `conferência: os ${lidos} portais lidos nesta rodada abriram` : 'conferência: nenhum portal foi lido nesta rodada'); process.exit(lidos ? 0 : 1) }
  const { avisarDono } = require('./dono-aviso')
  for (const p of ps) { console.log(`aviso: ${p.titulo}`); await avisarDono(p.titulo, p.detalhe, 'pente-fino-portal').catch((e) => console.log('aviso falhou:', String(e.message).slice(0, 120))) }
  process.exit(1)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
