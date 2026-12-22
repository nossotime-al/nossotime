// TEMPORÁRIO: só lê. Casos fora da escala por área (sem saúde), com o pé do dinheiro.
const admin = require('../../functions/node_modules/firebase-admin')
const fl = require('../../functions/pente-fino-filtro.js'), portal = require('../../functions/pente-fino-portal.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), out = console.log, sem = fl.sem
const SAUDE = /saude|hospit|medic|cateter|reagente|dieta|soro|seringa|luva|curativo|ortes|protese|enteral|farmac|uncisal|hemo/
;(async () => {
  const dados = {}
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) { const [compras, venc, pagos] = await Promise.all(['compras', 'vencedores', 'portal_pagos'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {}))); dados[inst] = { proprios: fl.itensDoPncp(compras, venc), pagos } }
  const referencia = Object.values(dados).flatMap((x) => x.proprios.map((p) => ({ k: p.k, q: p.q, vu: p.vu })))
  for (const inst of Object.keys(dados)) {
    // regra com limites menores só para achar exemplos fora da saúde (contratado ou pago), sem o corte de idade
    const r = fl.foraDaEscala({ proprios: dados[inst].proprios, referencia, pagos: dados[inst].pagos, chaveCredor: portal.chaveCredor }, { agora: Date.parse('2026-12-22') })
    const fora = r.achados.filter((a) => !SAUDE.test(sem(a.titulo + ' ' + a.orgao)))
    out(`\n${inst}: ${r.achados.length} casos, fora da saúde ${fora.length}`)
    for (const a of fora) out(`  [${a.pe}] ${a.orgao} | ${a.titulo.slice(0, 70)} | ${a.quantidade} x R$ ${a.unitario} (normal ${a.normal_q} un a R$ ${a.normal_u}, ${a.comparados}) | contratado ${a.contratado} ${a.vencedor} | pago ${a.pago} | ${a.dia}`)
    // itens fora da saúde que não bateram: mostrar os 10 maiores para ver se há erro ou caso
    const nb = dados[inst].proprios.filter((x) => !SAUDE.test(sem(x.d + ' ' + x.compra.sec_nome)))
    const ag = new Map(); for (const x of nb) { const l = ag.get(x.compra.sec_nome) || 0; ag.set(x.compra.sec_nome, l + 1) }
    out('  itens por órgão fora da saúde: ' + [...ag].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([o, n]) => `${String(o).slice(0, 40)}=${n}`).join('; '))
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
