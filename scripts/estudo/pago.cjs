// TEMPORÁRIO: só lê. Em que pé está o dinheiro dos casos fora da escala (previsto, homologado, pago).
const admin = require('../../functions/node_modules/firebase-admin')
const filtro = require('../../functions/pente-fino-filtro.js')
const portal = require('../../functions/pente-fino-portal.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), sem = filtro.sem, out = console.log
const R = (v) => 'R$ ' + Math.round(v || 0).toLocaleString('pt-BR')
const casos = [['prefeitura-maceio', /agua mineral/, 1e6], ['governo-de-alagoas', /publicacao impressao de jornal/, 1e6], ['governo-de-alagoas', /placas paineis em vidro/, 1e6], ['governo-de-alagoas', /gravacao degravacao/, 1e6], ['governo-de-alagoas', /agua mineral/, 1e5], ['governo-de-alagoas', /refeicoes lanches salgados/, 1e5]]
;(async () => {
  for (const [inst, re, q0] of casos) {
    const [compras, venc, pagos] = await Promise.all(['compras', 'vencedores', 'portal_pagos'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {})))
    for (const [k, v] of Object.entries(venc)) for (const it of (v && v.itens) || []) {
      if (!re.test(sem(it.d)) || !(it.q * it.vu >= q0)) continue
      const c = compras[k] || {}
      out(`\n${inst} | ${c.sec_nome} | ${c.modalidade} srp=${c.srp} | publicada ${c.dia} | ${c.id}`)
      out(`  objeto: ${String(c.objeto).slice(0, 200)}`)
      out(`  item: ${it.d.slice(0, 90)} | ${it.q} x ${it.vu} = ${R(it.q * it.vu)} | compra estimada ${R(c.estimado)} homologada ${R(c.homologado)}`)
      out(`  vencedores: ${JSON.stringify((v.res || []).slice(0, 5))}`)
      for (const r of v.res || []) {
        const kc = portal.chaveCredor(r.nome); let tot = 0; const por = []
        for (const [m, x] of Object.entries(pagos)) for (const l of x.linhas || []) if (portal.chaveCredor(l.credor) === kc) { tot += l.valor; por.push(`${m} ${String(l.ug).slice(0, 30)} ${R(l.valor)}`) }
        out(`  pago a ${r.nome} desde dez/2025: ${R(tot)} ${por.slice(0, 14).join(' | ')}`)
      }
    }
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
