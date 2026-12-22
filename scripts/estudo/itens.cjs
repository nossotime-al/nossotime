// TEMPORÁRIO (22/12): só lê. Itens com quantidade e preço por unidade (PNCP e contratos) para a regra de bom senso.
const admin = require('../../functions/node_modules/firebase-admin')
const filtro = require('../../functions/pente-fino-filtro.js')
const portal = require('../../functions/pente-fino-portal.js')
const entrada = require('../../functions/pente-fino-entrada.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), sem = filtro.sem, out = console.log
const R = (v) => 'R$ ' + (v >= 100 ? Math.round(v).toLocaleString('pt-BR') : v.toFixed(2).replace('.', ','))
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
const VAZIA = new Set('de da do das dos e para com em o a os as tipo no na nos nas ao um uma ou por sob sobre conforme especificacao especificacoes termo referencia aquisicao contratacao fornecimento servico servicos empresa especializada eventual futura registro precos preco item lote material materiais'.split(' '))
const chave = (d) => sem(d).split(' ').filter((w) => w.length > 2 && !VAZIA.has(w) && !/^\d/.test(w)).slice(0, 2).join(' ')
;(async () => {
  const todos = []
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) {
    const [compras, venc] = await Promise.all(['compras', 'vencedores'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {})))
    let n = 0
    for (const [k, v] of Object.entries(venc)) {
      const c = compras[k] || {}
      for (const it of (v && v.itens) || []) { if (!(it.q > 0 && it.vu > 0 && it.d)) continue; n++; todos.push({ inst, sec: c.sec_nome || '?', obj: c.objeto || '', d: it.d, q: it.q, vu: it.vu, vt: it.vt || it.q * it.vu, dia: c.dia, mod: c.modalidade, k: chave(it.d), id: c.id }) }
    }
    out(`${inst}: ${Object.keys(compras).length} compras no PNCP, ${Object.keys(venc).length} com itens, ${n} itens com quantidade e preço`)
  }
  const g = new Map(); for (const x of todos) { if (!x.k) continue; const l = g.get(x.k) || []; l.push(x); g.set(x.k, l) }
  // 1) preço por unidade >= 3x a mediana do mesmo item (>= 4 outras compras), total >= R$ 30 mil
  const P = []
  for (const l of g.values()) { if (l.length < 5) continue; for (const x of l) { const md = med(l.filter((y) => y !== x).map((y) => y.vu)); if (md > 0 && x.vu >= 3 * md && x.vt >= 30e3) P.push({ x, md, n: l.length }) } }
  P.sort((a, b) => (b.x.vt - b.md * b.x.q) - (a.x.vt - a.md * a.x.q))
  out(`\n1) preço por unidade >= 3x a mediana do mesmo item (>=5 compras), total >= R$ 30 mil: ${P.length} (Estado ${P.filter((p) => p.x.inst[0] === 'g').length}, Maceió ${P.filter((p) => p.x.inst[0] === 'p').length})`)
  for (const p of P.slice(0, 25)) out(`  ${p.x.inst.slice(0, 4)} | ${p.x.sec.slice(0, 45)} | ${p.x.d.slice(0, 70)} | ${p.x.q} x ${R(p.x.vu)} = ${R(p.x.vt)} | normal ${R(p.md)} (${(p.x.vu / p.md).toFixed(1)}x, ${p.n}) | ${p.x.dia} ${p.x.mod}`)
  // 2) quantidade >= 10x a mediana do mesmo item, total >= R$ 100 mil
  const Q = []
  for (const l of g.values()) { if (l.length < 5) continue; for (const x of l) { const md = med(l.filter((y) => y !== x).map((y) => y.q)); if (md > 0 && x.q >= 10 * md && x.vt >= 100e3) Q.push({ x, md, n: l.length }) } }
  Q.sort((a, b) => b.x.vt - a.x.vt)
  out(`\n2) quantidade >= 10x a mediana do mesmo item (>=5 compras), total >= R$ 100 mil: ${Q.length}`)
  for (const p of Q.slice(0, 15)) out(`  ${p.x.inst.slice(0, 4)} | ${p.x.sec.slice(0, 45)} | ${p.x.d.slice(0, 70)} | ${p.x.q} (normal ${p.md}) x ${R(p.x.vu)} = ${R(p.x.vt)}`)
  // 3) os maiores totais de itens comuns (o que parece supérfluo pelo item, para o olho)
  const COMUM = /\b(flor|flores|rosa|rosas|camis|bone|caneca|kit|brinde|lanche|refeic|coffee|buffet|bolo|salgad|doce|chocolat|cesta|bebida|refrigerante|agua mineral|fogos|decorac|ornament|banner|faixa|camiseta|medalha|trofeu|placa|agenda|caneta|bolsa|mochila|chaveiro|show|palco|som|iluminac|tenda|banheiro quimico|cadeira|mesa|toalha|copo|cafe|acucar|perfume|cosmetic|vinho|carne|picanha|whisky|cerveja)/
  const C = todos.filter((x) => COMUM.test(sem(x.d)) && x.vt >= 100e3).sort((a, b) => b.vt - a.vt)
  out(`\n3) itens comuns com total >= R$ 100 mil: ${C.length}`)
  for (const x of C.slice(0, 30)) out(`  ${x.inst.slice(0, 4)} | ${x.sec.slice(0, 45)} | ${x.d.slice(0, 70)} | ${x.q} x ${R(x.vu)} = ${R(x.vt)} | ${x.dia}`)
  // 4) maiores preços unitários de itens comuns (unidade cara)
  const U = todos.filter((x) => COMUM.test(sem(x.d)) && x.vt >= 20e3).sort((a, b) => b.vu - a.vu)
  out(`\n4) itens comuns com preço por unidade mais alto (total >= R$ 20 mil):`)
  for (const x of U.slice(0, 25)) out(`  ${x.inst.slice(0, 4)} | ${x.sec.slice(0, 45)} | ${x.d.slice(0, 70)} | ${x.q} x ${R(x.vu)} = ${R(x.vt)} | ${x.dia}`)
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
