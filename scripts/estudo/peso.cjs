// TEMPORÁRIO: só lê. Peso de cada tipo de gasto no órgão comparado com os outros órgãos (dia a dia do robô).
const admin = require('../../functions/node_modules/firebase-admin')
const fl = require('../../functions/pente-fino-filtro.js'), entrada = require('../../functions/pente-fino-entrada.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), out = console.log, sem = fl.sem, R = (v) => 'R$ ' + (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : Math.round(v / 1e3) + ' mil')
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
;(async () => {
  const lf = await entrada.leituraDoFiltro(db, 'governo-de-alagoas')
  const org = new Map(), sub = new Map(), emp = new Map()
  for (const [m, l] of Object.entries(lf.itens)) for (const [o, c, el, s, t, d] of l) {
    if (!(t > 0) || fl.NAO_E_COMPRA.test(sem(`${el} ${s}`))) continue
    org.set(o, (org.get(o) || 0) + t)
    const k = `${o}|${s || el}`; sub.set(k, (sub.get(k) || 0) + t)
    const ke = `${k}|${c}`; emp.set(ke, (emp.get(ke) || 0) + t)
  }
  // fatia de cada tipo no órgão; comparação com a fatia mediana entre os órgãos que têm gasto (de compra) acima de R$ 5 mi
  const grandes = [...org].filter(([, v]) => v >= 5e6).map(([o]) => o)
  const tipos = new Map(); for (const [k, v] of sub) { const [o, s] = k.split('|'); if (!grandes.includes(o)) continue; const l = tipos.get(s) || []; l.push({ o, v, f: v / org.get(o) }); tipos.set(s, l) }
  const A = []
  for (const [s, l] of tipos) {
    for (const x of l) {
      const fatias = grandes.filter((o) => o !== x.o).map((o) => (sub.get(`${o}|${s}`) || 0) / org.get(o))
      const mf = med(fatias), p90 = [...fatias].sort((a, b) => a - b)[Math.floor(fatias.length * 0.9)] || 0
      if (x.v >= 500e3 && x.f >= 0.02 && x.f >= 10 * Math.max(p90, 1e-6)) A.push({ s, ...x, p90, mf, n: fatias.filter((f) => f > 0).length })
    }
  }
  A.sort((a, b) => b.v - a.v)
  out(`ÓRGÃOS ${grandes.length}; casos: tipo de gasto que pesa 10x mais no órgão que em 90% dos outros, >= 2% do órgão e >= R$ 500 mil: ${A.length}`)
  for (const x of A.slice(0, 30)) {
    const top = [...emp].filter(([k]) => k.startsWith(`${x.o}|${x.s}|`)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, v]) => `${k.split('|')[2]} ${R(v)}`).join('; ')
    out(`  ${x.o.slice(0, 50)} | ${x.s.slice(0, 50)} | ${R(x.v)} = ${(x.f * 100).toFixed(1)}% do órgão | nos outros: no máximo ${(x.p90 * 100).toFixed(2)}% em 90% deles (${x.n} órgãos têm esse gasto) | ${top}`)
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
