// TEMPORÁRIO (22/12, dono: "muito fraca a coleta de gastos absurdos"): só lê o banco e imprime contas para propor regras.
// Não grava nada. Fica só no ramo claude/absurdos-estudo.
const admin = require('../../functions/node_modules/firebase-admin')
const filtro = require('../../functions/pente-fino-filtro.js')
const portal = require('../../functions/pente-fino-portal.js')
const entrada = require('../../functions/pente-fino-entrada.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const R = (v) => 'R$ ' + Math.round(v).toLocaleString('pt-BR')
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
const sem = filtro.sem
const out = (t) => console.log(t)
async function estado() {
  const inst = 'governo-de-alagoas'
  const lf = await entrada.leituraDoFiltro(db, inst)
  const pc = await entrada.leituraDoComputador(db, inst)
  const contratos = ((pc && pc.todos) || []).map((c) => (c.valor === undefined ? portal.contratoAL(c) : c))
  const pagosC = (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
  const meses = Object.keys(lf.itens).filter((m) => m >= '2025-12').sort()
  out(`ESTADO: ${meses.length} meses de itens (${meses[0]}..${meses.at(-1)}), ${contratos.length} contratos, ${Object.keys(pagosC).length} meses de pagos`)
  const atuais = (await db.ref(`pentefino/${inst}`).get()).val() || {}
  const abs = (atuais.filtro && atuais.filtro.absurdos) || atuais.absurdos || []
  const porRegra = {}; for (const a of abs) porRegra[a.regra] = (porRegra[a.regra] || 0) + 1
  out(`hoje em Gastos absurdos: ${abs.length} ${JSON.stringify(porRegra)}`)
  for (const a of abs.slice(0, 25)) out(`  [${a.regra}] ${R(a.valor || 0)} | ${a.orgao} | ${String(a.titulo).slice(0, 90)} | ${a.palavra || ''}`)
  // série por órgão+empresa e por órgão+empresa+subelemento
  const ser = new Map(), serSub = new Map(), primeiro = new Map(), porSubOrg = new Map()
  for (const m of meses) for (const [o, c, el, sub, t] of lf.itens[m]) {
    if (filtro.NAO_E_COMPRA.test(sem(`${el} ${sub}`))) continue
    const k = `${o}|${c}`; const s = ser.get(k) || {}; s[m] = (s[m] || 0) + t; ser.set(k, s)
    const ks = `${o}|${c}|${sub || el}`; const s2 = serSub.get(ks) || {}; s2[m] = (s2[m] || 0) + t; serSub.set(ks, s2)
    const kc = portal.chaveCredor(c); if (!primeiro.has(kc)) primeiro.set(kc, m)
    const ko = `${sub || el}`; const mo = porSubOrg.get(ko) || new Map(); mo.set(o, (mo.get(o) || 0) + t); porSubOrg.set(ko, mo)
  }
  // A) salto repentino: um mês da empresa no órgão >= 5x a mediana dos outros meses dela (>=3 meses), e >= R$ 300 mil a mais
  const A = []
  for (const [k, s] of ser) {
    const ms = Object.keys(s); if (ms.length < 4) continue
    for (const m of ms) { const outros = ms.filter((x) => x !== m).map((x) => s[x]); const md = med(outros); if (md > 0 && s[m] >= 5 * md && s[m] - md >= 300e3) A.push({ k, m, v: s[m], md, vezes: s[m] / md }) }
  }
  A.sort((a, b) => (b.v - b.md) - (a.v - a.md))
  out(`\nA) salto repentino da empresa no órgão (>=5x a mediana dos outros meses, >= R$ 300 mil a mais): ${A.length} casos, ${new Set(A.map((x) => x.k)).size} empresas`)
  for (const x of A.slice(0, 8)) out(`  ${x.k} | ${x.m}: ${R(x.v)} contra ${R(x.md)} por mês (${x.vezes.toFixed(1)}x)`)
  // A2) empresa que aparece do nada e já recebe muito
  const totC = new Map(); for (const [k, s] of ser) { const c = portal.chaveCredor(k.split('|')[1]); totC.set(c, (totC.get(c) || 0) + Object.values(s).reduce((a, b) => a + b, 0)) }
  const A2 = [...totC].filter(([c, t]) => primeiro.get(c) >= '2026-03' && t >= 2e6).sort((a, b) => b[1] - a[1])
  out(`\nA2) empresa que só aparece a partir de mar/2026 e já recebeu >= R$ 2 mi: ${A2.length}`)
  for (const [c, t] of A2.slice(0, 8)) out(`  ${c} | desde ${primeiro.get(c)} | ${R(t)}`)
  // B) pago acima do contratado: pago à empresa desde dez/2025 x soma dos contratos dela vigentes no período
  const vig = contratos.filter((c) => c.valor > 0 && (!c.fim || c.fim >= '2025-12-01'))
  const contr = new Map(); for (const c of vig) { const kc = portal.chaveCredor(c.credor); contr.set(kc, (contr.get(kc) || 0) + c.valor) }
  const pago = new Map(); for (const m of Object.keys(pagosC).filter((m) => m >= '2025-12')) for (const l of pagosC[m].linhas || []) { if (filtro.NAO_E_COMPRA.test(sem(l.credor))) continue; const kc = portal.chaveCredor(l.credor); pago.set(kc, (pago.get(kc) || 0) + (l.valor || 0)) }
  const B = [...pago].filter(([c, p]) => contr.get(c) > 0 && p >= 1.5 * contr.get(c) && p - contr.get(c) >= 1e6).map(([c, p]) => ({ c, p, ct: contr.get(c) })).sort((a, b) => (b.p - b.ct) - (a.p - a.ct))
  out(`\nB) empresa recebeu >= 1,5x o que tem de contrato vigente e >= R$ 1 mi a mais: ${B.length}`)
  for (const x of B.slice(0, 8)) out(`  ${x.c} | pago ${R(x.p)} | contratos ${R(x.ct)} (${(x.p / x.ct).toFixed(1)}x)`)
  // C) fora da realidade do órgão: órgão gasta num subelemento >= 10x a mediana dos outros órgãos (>=5 órgãos), >= R$ 1 mi
  const C = []
  for (const [sub, mo] of porSubOrg) {
    if (mo.size < 6) continue
    for (const [o, v] of mo) { const outros = [...mo].filter(([x]) => x !== o).map(([, y]) => y); const md = med(outros); if (md > 0 && v >= 10 * md && v - md >= 1e6) C.push({ sub, o, v, md, n: mo.size }) }
  }
  C.sort((a, b) => b.v / b.md - a.v / a.md)
  out(`\nC) órgão gasta num tipo de despesa >= 10x a mediana dos outros órgãos (>=6 órgãos), >= R$ 1 mi: ${C.length}`)
  for (const x of C.slice(0, 10)) out(`  ${x.o} | ${x.sub} | ${R(x.v)} contra ${R(x.md)} (${(x.v / x.md).toFixed(0)}x, ${x.n} órgãos)`)
  // D) preço por unidade mais forte: >=3x a mediana com >=4 parecidos (hoje 5x com >=5)
  const cq = []
  for (const c of contratos) { if (!(c.valor >= 50e3) || !c.objeto) continue; const q = filtro.quantidadeDoObjeto(c.objeto); if (q) cq.push({ c, q, u: c.valor / q.q }) }
  const g = new Map(); for (const x of cq) { const l = g.get(x.q.chave2) || []; l.push(x); g.set(x.q.chave2, l) }
  const D = []
  for (const l of g.values()) { if (l.length < 5) continue; for (const x of l) { const md = med(l.filter((y) => y !== x).map((y) => y.u)); if (md > 0 && x.u >= 3 * md) D.push({ x, md, n: l.length }) } }
  D.sort((a, b) => b.x.u / b.md - a.x.u / a.md)
  out(`\nD) preço por unidade >= 3x a mediana do mesmo item (>=5 contratos), contratos >= R$ 50 mil: ${D.length} (com quantidade lida: ${cq.length})`)
  for (const y of D.slice(0, 10)) out(`  ${y.x.c.orgao} | ${String(y.x.c.objeto).slice(0, 80)} | ${y.x.q.q} ${y.x.q.item} a ${R(y.x.u)} contra ${R(y.md)} (${(y.x.u / y.md).toFixed(1)}x, ${y.n})`)
  // E) contrato gigante para o órgão: contrato >= 20x a mediana dos contratos do próprio órgão e >= R$ 5 mi
  const porOrg = new Map(); for (const c of contratos.filter((c) => c.valor > 0 && (c.assinado || c.ini || '') >= '2025-01')) { const l = porOrg.get(c.orgao) || []; l.push(c); porOrg.set(c.orgao, l) }
  const E = []
  for (const [o, l] of porOrg) { if (l.length < 10) continue; const md = med(l.map((c) => c.valor)); for (const c of l) if (c.valor >= 20 * md && c.valor >= 5e6) E.push({ o, c, md }) }
  E.sort((a, b) => b.c.valor / b.md - a.c.valor / a.md)
  out(`\nE) contrato >= 20x a mediana dos contratos do próprio órgão (desde 2025) e >= R$ 5 mi: ${E.length}`)
  for (const y of E.slice(0, 8)) out(`  ${y.o} | ${R(y.c.valor)} contra ${R(y.md)} | ${String(y.c.objeto).slice(0, 80)} | ${String(y.c.credor).slice(0, 50)}`)
}
async function maceio() {
  const inst = 'prefeitura-maceio'
  const c = (await db.ref(`pentefino_cache/${inst}`).get()).val() || {}
  out(`\nMACEIÓ cache: ${Object.keys(c).map((k) => `${k}:${JSON.stringify(c[k]).length}`).join(', ')}`)
  const atuais = (await db.ref(`pentefino/${inst}`).get()).val() || {}
  out(`chaves pentefino/${inst}: ${Object.keys(atuais).join(', ')}`)
  const abs = (atuais.filtro && atuais.filtro.absurdos) || atuais.absurdos || []
  const porRegra = {}; for (const a of abs) porRegra[a.regra] = (porRegra[a.regra] || 0) + 1
  out(`hoje em Gastos absurdos: ${abs.length} ${JSON.stringify(porRegra)}`)
  for (const a of abs.slice(0, 10)) out(`  [${a.regra}] ${R(a.valor || 0)} | ${a.orgao} | ${String(a.titulo).slice(0, 90)} | ${a.palavra || ''}`)
}
;(async () => { try { await estado() } catch (x) { out('estado: ' + x.stack) } try { await maceio() } catch (x) { out('maceio: ' + x.stack) } process.exit(0) })()
