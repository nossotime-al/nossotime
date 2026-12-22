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
  const pago = new Map(); for (const m of Object.keys(pagosC).filter((m) => m >= '2025-12')) for (const l of pagosC[m].linhas || []) { if (filtro.NAO_E_COMPRA.test(sem(l.credor)) || NAO_EMPRESA.test(sem(l.credor))) continue; const kc = portal.chaveCredor(l.credor); pago.set(kc, (pago.get(kc) || 0) + (l.valor || 0)) }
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
const NAO_EMPRESA = /folha|inativ|pension|fundo financeiro|fundo garantidor|previd|programa |cartao|rolagem|estagiar|pagserv|^fl |bolsa|auxilio|beneficio|consignad|imposto|receita federal|inss|pasep|tesouro|secretaria|prefeitura|municipio|governo|estado de alagoas|fundo de |fundo municipal|fundo estadual|fundo nacional/
async function estado2(inst) {
  out(`\n===== ${inst} =====`)
  const pc = await entrada.leituraDoComputador(db, inst)
  const contratos = ((pc && pc.todos) || []).map((c) => (c.valor === undefined ? portal.contratoAL(c) : c))
  const pagosC = (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
  const ms = Object.keys(pagosC).filter((m) => m >= '2025-12').sort()
  const ex = ((pagosC[ms.at(-2)] || {}).linhas || [])[0]; out(`\nPAGOS exemplo ${ms.at(-1)}: ${JSON.stringify(ex)} | meses ${ms.join(',')} | linhas/mês ${ms.map((m) => (pagosC[m].linhas || []).length).join(',')}`)
  const idx = (await db.ref(`pentefino_cache/${inst}/portal_itens_indice`).get()).val() || {}
  out(`itens índice: ${JSON.stringify(idx)}`)
  // A' salto com pagos (órgão|empresa)
  const ser = new Map()
  for (const m of ms) for (const l of pagosC[m].linhas || []) { if (filtro.NAO_E_COMPRA.test(sem(l.credor)) || NAO_EMPRESA.test(sem(l.credor))) continue; const k = `${l.ug || l.orgao || '?'}|${l.credor}`; const s = ser.get(k) || {}; s[m] = (s[m] || 0) + (l.valor || 0); ser.set(k, s) }
  const A = []
  for (const [k, s] of ser) { const mm = ms.filter((m) => m < ms.at(-1)); const vals = mm.map((m) => s[m] || 0); for (const m of Object.keys(s)) { const outros = mm.filter((x) => x !== m).map((x) => s[x] || 0); const md = med(outros); const mean = outros.reduce((a, b) => a + b, 0) / Math.max(1, outros.length); if (outros.filter((v) => v > 0).length >= 4 && s[m] >= 4 * Math.max(md, mean) && s[m] - mean >= 500e3) A.push({ k, m, v: s[m], md: mean, vezes: s[m] / mean }) } }
  A.sort((a, b) => (b.v - b.md) - (a.v - a.md))
  out(`\nA') salto: mês da empresa no órgão >= 4x a média dos outros meses (>=4 meses com pagamento), >= R$ 500 mil a mais: ${A.length} casos, ${new Set(A.map((x) => x.k)).size} empresas`)
  for (const x of A.slice(0, 14)) out(`  ${x.k} | ${x.m}: ${R(x.v)} contra média ${R(x.md)} (${x.vezes.toFixed(1)}x)`)
  // G concentração: empresa leva >= 40% do que o órgão pagou a empresas (órgão >= R$ 10 mi), >= R$ 5 mi
  const porOrg = new Map(); for (const [k, s] of ser) { const [o, c] = k.split('|'); const t = Object.values(s).reduce((a, b) => a + b, 0); const g = porOrg.get(o) || { t: 0, l: [] }; g.t += t; g.l.push([c, t]); porOrg.set(o, g) }
  const G = []; for (const [o, g] of porOrg) { if (g.t < 10e6) continue; for (const [c, t] of g.l) if (t >= 0.4 * g.t && t >= 5e6) G.push({ o, c, t, p: t / g.t }) }
  G.sort((a, b) => b.p - a.p)
  out(`\nG) uma empresa leva >= 40% do que o órgão pagou a empresas desde dez/2025 (órgão >= R$ 10 mi): ${G.length}`)
  for (const x of G.slice(0, 12)) out(`  ${x.o} | ${x.c} | ${R(x.t)} = ${(x.p * 100).toFixed(0)}%`)
  // F mesma empresa, mesmo objeto, contrato novo muito mais caro que o anterior
  const grp = new Map()
  for (const c of contratos) { if (!(c.valor > 0) || !c.objeto) continue; const k = `${portal.chaveCredor(c.credor)}|${portal.objetoChave ? portal.objetoChave(c.objeto) : sem(c.objeto).slice(0, 40)}`; const l = grp.get(k) || []; l.push(c); grp.set(k, l) }
  const F = []
  for (const l of grp.values()) { if (l.length < 2) continue; l.sort((a, b) => String(a.assinado || a.ini || a.ano).localeCompare(String(b.assinado || b.ini || b.ano))); for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; const d = String(b.assinado || b.ini || ''); if (d < '2025-01' ) continue; if (b.valor >= 2 * a.valor && b.valor - a.valor >= 1e6) F.push({ a, b }) } }
  F.sort((x, y) => (y.b.valor - y.a.valor) - (x.b.valor - x.a.valor))
  out(`\nF) mesma empresa e mesmo objeto: contrato novo (desde 2025) >= 2x o anterior e >= R$ 1 mi a mais: ${F.length}`)
  for (const x of F.slice(0, 10)) out(`  ${x.b.orgao} | ${String(x.b.credor).slice(0, 45)} | ${String(x.b.objeto).slice(0, 70)} | ${R(x.a.valor)} (${x.a.assinado || x.a.ano}) -> ${R(x.b.valor)} (${x.b.assinado || x.b.ini})`)
  // B' pago acima do contratado, só empresas com contrato no mesmo período e que não são concessionária/fundo
  const vig = contratos.filter((c) => c.valor > 0 && (!c.fim || c.fim >= '2025-12-01') && (c.assinado || c.ini || '9') <= '2026-12-31')
  const contr = new Map(); for (const c of vig) { const kc = portal.chaveCredor(c.credor); contr.set(kc, (contr.get(kc) || 0) + c.valor) }
  const pago = new Map(); for (const m of ms) for (const l of pagosC[m].linhas || []) { if (filtro.NAO_E_COMPRA.test(sem(l.credor)) || NAO_EMPRESA.test(sem(l.credor))) continue; const kc = portal.chaveCredor(l.credor); pago.set(kc, (pago.get(kc) || 0) + (l.valor || 0)) }
  const B = [...pago].filter(([c, p]) => contr.get(c) > 0 && p >= 2 * contr.get(c) && p - contr.get(c) >= 2e6).map(([c, p]) => ({ c, p, ct: contr.get(c) })).sort((a, b) => b.p / b.ct - a.p / a.ct)
  out(`\nB') pago desde dez/2025 >= 2x a soma dos contratos vigentes da empresa e >= R$ 2 mi a mais: ${B.length}`)
  for (const x of B.slice(0, 12)) out(`  ${x.c} | pago ${R(x.p)} | contratos ${R(x.ct)} (${(x.p / x.ct).toFixed(1)}x)`)
}
async function maceio2() {
  const inst = 'prefeitura-maceio'
  const f = (await db.ref(`pentefino/${inst}/filtro`).get()).val() || {}
  out(`\nMACEIÓ filtro chaves: ${Object.keys(f).join(', ')}; absurdo 1: ${JSON.stringify((f.absurdos || [])[0]).slice(0, 900)}`)
  const pg = (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
  const ms = Object.keys(pg).sort(); out(`Maceió pagos meses: ${ms.join(',')}; exemplo: ${JSON.stringify(((pg[ms.at(-1)] || {}).linhas || [])[0])}`)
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
;(async () => { for (const i of ['governo-de-alagoas', 'prefeitura-maceio']) { try { await estado2(i) } catch (x) { out('estado2: ' + x.stack) } } process.exit(0) })()
