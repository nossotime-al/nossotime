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
    console.log(`${inst}: Mesa ${portal.length} (graves ${portal.filter((i) => i.nivel === 'grave').length}), Fora da curva ${daCurva.filter((c) => c && !c.absurdo).length + n(filtro && filtro.curva)}, Gastos absurdos ${n(filtro && filtro.absurdos) + gritantes} (${gritantes} pelos sinais, ${Object.values((filtro && filtro.absurdos) || {}).filter((a) => a.nivel !== 'atencao').length} fortes das outras regras), Sem alerta ${n(semRegra && semRegra.itens)}, Outras fontes ${lista.length - doPortal.length}`)
    // a tela só lista contrato assinado desde dez/2025 (pagamento sempre entra): sem esta linha o número daqui parecia o da tela
    const antigosFora = portal.filter((i) => i.origem === 'portal' && i.dia && i.dia < '2025-12-01')
    console.log(`${inst}: Mesa na tela ${portal.length - antigosFora.length}; contratos de antes de dez/2025 fora da lista: ${antigosFora.length} (graves ${antigosFora.filter((i) => i.nivel === 'grave').length})`)
    // dono 23/12 ("aperte geral"): de que regra vem cada caso, para saber o que enche cada aba (só contagens)
    const conta = (l, f) => { const m = {}; for (const x of l) for (const k of [f(x)].flat()) if (k) m[k] = (m[k] || 0) + 1; return Object.entries(m).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${v} ${k}`).join('; ') || 'nenhum' }
    const faixa = (v) => (v >= 5e6 ? '5 mi+' : v >= 1e6 ? '1 a 5 mi' : v >= 5e5 ? '500 mil a 1 mi' : v >= 2e5 ? '200 a 500 mil' : v >= 1e5 ? '100 a 200 mil' : 'até 100 mil')
    console.log(`${inst}: graves da Mesa por alerta: ${conta(portal.filter((i) => i.nivel === 'grave'), (i) => Object.values(i.flags || {}).filter((f) => f.nivel === 'grave').map((f) => f.nome))}`)
    // dono 23/12: em quantos casos do portal (Mesa, Fora da curva e Absurdos) cada sinal aparece, e em quantos desses o caso é grave
    const nomesDe = (x) => [...new Set(x.flags ? Object.values(x.flags).map((f) => f.nome) : Object.values(x.sinais || {}).map((t) => String(t).split(': ')[0]))].map((k) => k.replace(/^(Pago sem contrato publicado).*/, '$1'))
    const doSinal = [...doPortal, ...daCurva.filter((c) => c && c.grupo === 'empresa')]
    console.log(`${inst}: casos por sinal: ${conta(doSinal, nomesDe)}`)
    console.log(`${inst}: casos graves por sinal: ${conta(doSinal.filter((x) => x.nivel === 'grave'), nomesDe)}`)
    console.log(`${inst}: Fora da curva por regra: ${conta(daCurva.filter((c) => c && !c.absurdo), (c) => `${c.regra} ${c.grupo || ''} ${c.nivel}`)}`)
    console.log(`${inst}: tipos de gasto que dispararam: ${conta(Object.values((filtro && filtro.curva) || {}), (c) => `${c.vezes >= 10 ? '10x+' : c.vezes >= 5 ? '5 a 10x' : 'até 5x'} com ${faixa(c.valor - c.media)} a mais`)}`)
    console.log(`${inst}: absurdos por regra: ${conta(Object.values((filtro && filtro.absurdos) || {}), (a) => `${a.regra} ${a.nivel || ''} ${faixa(Number(a.valor) || 0)}`)}`)
  }
  const lidos = insts.filter((i) => vigias[i].portal && vigias[i].portal.tentado_em >= desde).length
  if (!ps.length) { console.log(lidos ? `conferência: os ${lidos} portais lidos nesta rodada abriram` : 'conferência: nenhum portal foi lido nesta rodada'); process.exit(lidos ? 0 : 1) }
  const { avisarDono } = require('./dono-aviso')
  for (const p of ps) { console.log(`aviso: ${p.titulo}`); await avisarDono(p.titulo, p.detalhe, 'pente-fino-portal').catch((e) => console.log('aviso falhou:', String(e.message).slice(0, 120))) }
  process.exit(1)
})().catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
