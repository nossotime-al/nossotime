// TEMPORÁRIO: só lê. Conta o que a regra nova põe em Gastos absurdos nos dados de verdade (sem gravar nada).
const admin = require('../../functions/node_modules/firebase-admin')
const fl = require('../../functions/pente-fino-filtro.js'), portal = require('../../functions/pente-fino-portal.js'), entrada = require('../../functions/pente-fino-entrada.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), out = console.log, R = (v) => 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR')
;(async () => {
  const dados = {}
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) { const [compras, venc, pagos] = await Promise.all(['compras', 'vencedores', 'portal_pagos'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {}))); dados[inst] = { proprios: fl.itensDoPncp(compras, venc), pagos } }
  const referencia = Object.values(dados).flatMap((x) => x.proprios.map((p) => ({ k: p.k, q: p.q, vu: p.vu })))
  for (const inst of Object.keys(dados)) {
    const lf = await entrada.leituraDoFiltro(db, inst); const pc = await entrada.leituraDoComputador(db, inst)
    const contratos = ((pc && pc.todos) || []).map((c) => (c.valor === undefined ? portal.contratoAL(c) : c))
    const r = fl.filtrar({ ...(lf || {}), contratos, pncp: { proprios: dados[inst].proprios, referencia, pagos: dados[inst].pagos, chaveCredor: portal.chaveCredor } }, { tipo: inst[0] === 'g' ? 'estado' : 'municipio' }, { agora: Date.now() })
    const por = {}; for (const a of r.absurdos) { const k = a.regra + (a.pe ? ':' + a.pe : '') + ((a.sinais || 1) > 1 ? ':2+' : ''); por[k] = (por[k] || 0) + 1 }
    out(`\n${inst}: Gastos absurdos ${r.total_absurdos} ${JSON.stringify(por)} | número do PNCP que não bate: ${r.escala_nao_bate} | sem vencedor antigo: ${r.escala_sem_vencedor}`)
    for (const a of r.absurdos.slice(0, 16)) out(`  [${a.regra}${a.pe ? ':' + a.pe : ''} s${a.sinais || 1}] ${R(a.valor)} | ${String(a.orgao).slice(0, 40)} | ${String(a.titulo).slice(0, 70)} | ${String(a.detalhe).slice(0, 260)}`)
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
