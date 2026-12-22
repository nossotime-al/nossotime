// TEMPORÁRIO: só lê. Regra "fora da escala" com o histórico: previsto, contratado e pago.
const admin = require('../../functions/node_modules/firebase-admin')
const sem = require('../../functions/pente-fino-filtro.js').sem
const portal = require('../../functions/pente-fino-portal.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), out = console.log
const R = (v) => 'R$ ' + (v >= 100 ? Math.round(v).toLocaleString('pt-BR') : (v || 0).toFixed(2).replace('.', ','))
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
const VAZIA = new Set('de da do das dos e para com em o a os as tipo no na nos nas ao um uma ou por sob sobre conforme natural material embalagem'.split(' '))
const chave = (d) => sem(d).split(' ').filter((w) => w.length > 2 && !VAZIA.has(w) && !/^\d/.test(w)).slice(0, 2).join(' ')
const SERVICO = /servic|obra|engenharia|manutenc|locac|assistenc|software|saas|licenc|consultor|curso|reforma|instalac|gravac|degravac|monitor|cessao|show|artistic|pavimenta|construc|limpeza|vigilanc|transporte|seguro|treinament|capacitac|evento|hosped|passage/
const tokens = (t) => new Set(sem(t).split(' ').filter((w) => w.length >= 5 && !/secretaria|municipal|estado|alagoas|maceio|fundo|gestao|desenvolvimento|publica|publicos/.test(w)))
;(async () => {
  const todos = [], pagosPor = {}
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) {
    const [compras, venc, pagos] = await Promise.all(['compras', 'vencedores', 'portal_pagos'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {})))
    const pm = new Map()
    for (const [m, x] of Object.entries(pagos)) for (const l of x.linhas || []) { const k = portal.chaveCredor(l.credor); const a = pm.get(k) || []; a.push({ m, ug: l.ug, v: l.valor }); pm.set(k, a) }
    pagosPor[inst] = pm
    for (const [k, v] of Object.entries(venc)) { const c = compras[k] || {}; for (const it of (v && v.itens) || []) if (it.q > 1 && it.vu > 0 && it.d && !SERVICO.test(sem(it.d))) todos.push({ inst, c, v, it, k: chave(it.d), vt: it.q * it.vu }) }
  }
  const g = new Map(); for (const x of todos) { if (!x.k) continue; const l = g.get(x.k) || []; l.push(x); g.set(x.k, l) }
  const achados = []
  for (const l of g.values()) { if (l.length < 5) continue; for (const x of l) {
    const outros = l.filter((y) => y !== x); const mq = med(outros.map((y) => y.it.q)), mu = med(outros.map((y) => y.it.vu))
    const sinais = []; if (mq > 0 && x.it.q >= 10 * mq && x.vt >= 100e3) sinais.push(`quantidade ${Math.round(x.it.q / mq)}x o normal (${Math.round(mq)})`); if (mu > 0 && x.it.vu >= 3 * mu && x.vt >= 50e3) sinais.push(`preço ${(x.it.vu / mu).toFixed(1)}x o normal (${R(mu)})`)
    if (!sinais.length) continue
    // histórico: contratado (homologado da compra e vencedores) e pago pelo órgão à empresa vencedora
    const venc = [...new Set((x.v.res || []).map((r) => r.nome))]; const tk = tokens(x.c.sec_nome)
    let pagoOrg = 0, pagoTot = 0; const meses = {}
    for (const n of venc) for (const p of pagosPor[x.inst].get(portal.chaveCredor(n)) || []) { pagoTot += p.v; if ([...tokens(p.ug)].some((w) => tk.has(w))) { pagoOrg += p.v; meses[p.m] = (meses[p.m] || 0) + p.v } }
    const contratado = x.c.homologado || 0, previsto = x.c.estimado || 0
    const idadeMeses = (Date.parse('2026-12-22') - Date.parse(x.c.dia || '2026-12-22')) / (30 * 864e5)
    let pe = !venc.length ? 'só previsto (sem vencedor no PNCP)' : pagoOrg >= Math.min(0.3 * x.vt, 1e6) ? 'PAGO' : idadeMeses < 4 ? 'contratado, pagamento ainda não começou ou pequeno' : 'NÃO BATE: contratado grande, pago pequeno (número do PNCP suspeito)'
    if (contratado && previsto && contratado < 0.1 * previsto && pe !== 'PAGO') pe = 'NÃO BATE: contratado muito abaixo do previsto (previsto com erro)'
    achados.push({ x, sinais, venc, pagoOrg, pagoTot, meses, contratado, previsto, pe })
  } }
  const cont = {}; for (const a of achados) { const k = `${a.x.inst.slice(0, 4)} ${a.pe.split(':')[0].split(',')[0]}`; cont[k] = (cont[k] || 0) + 1 }
  out(`ACHADOS ${achados.length} ${JSON.stringify(cont)}`)
  for (const pe of ['PAGO', 'contratado', 'NÃO BATE', 'só previsto']) {
    const l = achados.filter((a) => a.pe.startsWith(pe)).sort((a, b) => b.x.vt - a.x.vt)
    out(`\n### ${pe} (${l.length})`)
    for (const a of l.slice(0, pe === 'PAGO' ? 15 : 8)) out(`  ${a.x.inst.slice(0, 4)} | ${String(a.x.c.sec_nome).slice(0, 40)} | ${a.x.it.d.slice(0, 60)} | ${a.x.it.q} x ${R(a.x.it.vu)} = ${R(a.x.vt)} | ${a.sinais.join('; ')} | ${a.x.c.modalidade} ${a.x.c.dia} | contratado ${R(a.contratado)} com ${a.venc.join('/').slice(0, 40)} | pago pelo órgão ${R(a.pagoOrg)} (${Object.keys(a.meses).length} meses), à empresa no total ${R(a.pagoTot)}`)
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
