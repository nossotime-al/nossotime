/* Ver pente-fino-conferir.js. node pente-fino-conferir-rodar.js DESDE_MS (rotina do Google uma hora depois da rodada, ou o GitHub à mão). */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
// 22/12: também roda na rotina do Google (gcp/rotina.sh), com a própria conta-robô do job, sem chave
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: conferência não rodou.'); process.exit(0) }
const URL_DB = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_DB })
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
  // 22/12 (dono: "trazer os números de cada aba"): quantos casos cada aba tem depois da rodada (só contagens, nenhum dado de cliente)
  for (const inst of insts) {
    const ler = (k) => admin.database().ref(`pentefino/${inst}/${k}`).get().then((s) => s.val())
    const [itens, filtro, curva, semRegra] = await Promise.all(['itens', 'filtro', 'curva', 'sem_regra'].map(ler))
    const lista = Array.isArray(itens) ? itens : Object.values(itens || {})
    // os mais gritantes (dono 23/12) ficam guardados junto dos outros, mas contam em Gastos absurdos
    const doPortal = lista.filter((i) => i && (i.origem === 'portal' || i.origem === 'pagamentos')), portal = doPortal.filter((i) => !i.absurdo)
    const daCurva = Object.values((curva && curva.itens) || {}), gritantes = doPortal.length - portal.length + daCurva.filter((c) => c && c.absurdo).length
    const n = (x) => (Array.isArray(x) ? x.length : Object.keys(x || {}).length)
    console.log(`${inst}: Mesa ${portal.length} (graves ${portal.filter((i) => i.nivel === 'grave').length}), Fora da curva ${daCurva.filter((c) => c && !c.absurdo).length + n(filtro && filtro.curva)}, Gastos absurdos ${n(filtro && filtro.absurdos) + gritantes} (${gritantes} pelos sinais), Sem alerta ${n(semRegra && semRegra.itens)}, Outras fontes ${lista.length - doPortal.length}`)
  }
  const lidos = insts.filter((i) => vigias[i].portal && vigias[i].portal.tentado_em >= desde).length
  if (!ps.length) { console.log(lidos ? `conferência: os ${lidos} portais lidos nesta rodada abriram` : 'conferência: nenhum portal foi lido nesta rodada'); process.exit(lidos ? 0 : 1) }
  const { avisarDono } = require('./dono-aviso')
  for (const p of ps) { console.log(`aviso: ${p.titulo}`); await avisarDono(p.titulo, p.detalhe, 'pente-fino-portal').catch((e) => console.log('aviso falhou:', String(e.message).slice(0, 120))) }
  process.exit(1)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
