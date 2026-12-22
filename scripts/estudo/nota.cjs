// TEMPORÁRIO: só lê. Nota que soma os sinais de cada empresa num órgão, só com dinheiro pago.
const admin = require('../../functions/node_modules/firebase-admin')
const fl = require('../../functions/pente-fino-filtro.js'), portal = require('../../functions/pente-fino-portal.js'), entrada = require('../../functions/pente-fino-entrada.js')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), out = console.log, sem = fl.sem, R = (v) => 'R$ ' + (v >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' mi' : Math.round(v || 0).toLocaleString('pt-BR'))
const NAO_EMPRESA = /folha|inativ|pension|fundo financeiro|fundo garantidor|previd|programa |cartao|rolagem|estagiar|pagserv|^fl |bolsa|auxilio|beneficio|consignad|imposto|receita federal|inss|seguro social|pasep|tesouro|secretaria|prefeitura|municipio|governo|estado de alagoas|fundo de |fundo muni|fundo estadual|fundo nacional|ministerio|verba|equatorial|energia|saneamento|casal|brk|correios|banco|caixa economica/
;(async () => {
  const dados = {}
  for (const inst of ['governo-de-alagoas', 'prefeitura-maceio']) { const [compras, venc, pagos] = await Promise.all(['compras', 'vencedores', 'portal_pagos'].map((k) => db.ref(`pentefino_cache/${inst}/${k}`).get().then((s) => s.val() || {}))); dados[inst] = { proprios: fl.itensDoPncp(compras, venc), pagos } }
  const referencia = Object.values(dados).flatMap((x) => x.proprios.map((p) => ({ k: p.k, q: p.q, vu: p.vu })))
  for (const inst of Object.keys(dados)) {
    const { pagos } = dados[inst]
    const ms = Object.keys(pagos).filter((m) => m >= '2025-12').sort()
    const pc = await entrada.leituraDoComputador(db, inst)
    const contratos = ((pc && pc.todos) || []).map((c) => (c.valor === undefined ? portal.contratoAL(c) : c))
    const casos = new Map() // empresa|órgão
    const caso = (ug, credor) => { const k = `${portal.chaveCredor(credor)}|${sem(ug)}`; let c = casos.get(k); if (!c) { c = { ug, credor, sinais: [], pago: 0, meses: {} }; casos.set(k, c) } return c }
    const porEmp = new Map()
    for (const m of ms) for (const l of pagos[m].linhas || []) {
      if (!(l.valor > 0) || NAO_EMPRESA.test(sem(l.credor)) || fl.NAO_E_COMPRA.test(sem(l.credor))) continue
      const c = caso(l.ug, l.credor); c.pago += l.valor; c.meses[m] = (c.meses[m] || 0) + l.valor; c.quase = (c.quase || 0) + (l.quase || 0)
      const kc = portal.chaveCredor(l.credor); porEmp.set(kc, (porEmp.get(kc) || 0) + l.valor)
    }
    // totais por órgão (para a fatia)
    const porOrg = new Map(); for (const c of casos.values()) porOrg.set(sem(c.ug), (porOrg.get(sem(c.ug)) || 0) + c.pago)
    // contratos vigentes por empresa
    const contr = new Map(); for (const x of contratos) if (x.valor > 0 && (!x.fim || x.fim >= '2025-12-01')) { const kc = portal.chaveCredor(x.credor); contr.set(kc, (contr.get(kc) || 0) + x.valor) }
    for (const c of casos.values()) {
      const vals = ms.slice(0, -1).map((m) => c.meses[m] || 0)
      for (const m of Object.keys(c.meses)) { const outros = ms.slice(0, -1).filter((x) => x !== m).map((x) => c.meses[x] || 0); const media = outros.reduce((a, b) => a + b, 0) / Math.max(1, outros.length); if (outros.filter((v) => v > 0).length >= 4 && c.meses[m] >= 4 * media && c.meses[m] - media >= 500e3) c.sinais.push(`salto: ${R(c.meses[m])} em ${m}, média ${R(media)}`) }
      const dez = (c.meses['2025-12'] || 0); const resto = Object.entries(c.meses).filter(([m]) => m !== '2025-12').map(([, v]) => v); const mr = resto.length ? resto.reduce((a, b) => a + b, 0) / resto.length : 0
      if (dez >= 1e6 && dez >= 3 * Math.max(mr, 1)) c.sinais.push(`corrida de fim de ano: ${R(dez)} em dez/2025`)
      const kc = portal.chaveCredor(c.credor), ct = contr.get(kc) || 0, pe = porEmp.get(kc) || 0
      if (ct > 0 && pe >= 2 * ct && pe - ct >= 2e6) c.sinais.push(`pago acima do contrato: recebeu ${R(pe)} e tem ${R(ct)} em contratos`)
      else if (!ct && pe >= 5e6 && contratos.length) c.sinais.push(`recebeu ${R(pe)} sem contrato no portal`)
      const to = porOrg.get(sem(c.ug)) || 0; if (to >= 10e6 && c.pago >= 0.4 * to && c.pago >= 5e6) c.sinais.push(`domina o órgão: ${Math.round(100 * c.pago / to)}% do que ele pagou a empresas`)
      if ((c.quase || 0) >= 5) c.sinais.push(`${c.quase} dias pagos perto do limite da dispensa`)
    }
    // compra fora da escala (PNCP) da empresa vencedora
    const esc = fl.foraDaEscala({ proprios: dados[inst].proprios, referencia, pagos, chaveCredor: portal.chaveCredor }).achados
    for (const a of esc) for (const c of casos.values()) if (a.credor && portal.chaveCredor(a.credor) === portal.chaveCredor(c.credor) && c.pago > 0) { c.sinais.push(`compra fora da escala: ${String(a.titulo).slice(0, 50)}, ${a.vezes}x o normal`); break }
    const top = [...casos.values()].filter((c) => c.sinais.length >= 2 && c.pago >= 1e6).sort((a, b) => b.sinais.length - a.sinais.length || b.pago - a.pago)
    const um = [...casos.values()].filter((c) => c.sinais.length === 1 && c.pago >= 1e6).length
    out(`\n${inst}: ${top.length} empresas com 2 ou mais sinais e mais de R$ 1 mi pago (com 1 sinal: ${um})`)
    for (const c of top.slice(0, 12)) out(`  [${c.sinais.length}] ${c.credor} | ${String(c.ug).slice(0, 45)} | pago ${R(c.pago)} desde dez/2025 | ${c.sinais.join(' ; ')}`)
  }
  process.exit(0)
})().catch((x) => { out(x.stack); process.exit(0) })
