/* Sonda (só leitura, 11/12): registra cada pedido HTTP das fontes que falham, para ver o que o site devolve. */
const admin = require('firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const c = require('./coleta')
const db = admin.database()
const orig = global.fetch
let n = 0
global.fetch = async (url, op = {}) => {
  const id = ++n
  const corpo = op.body ? String(op.body).slice(0, 700) : ''
  console.log(`  >> #${id} ${op.method || 'GET'} ${String(url).slice(0, 300)}${corpo ? '\n     corpo: ' + corpo : ''}`)
  let r
  try { r = await orig(url, op) } catch (x) { console.log(`  << #${id} FALHOU ${x.message} ${x.cause ? x.cause.code || x.cause.message : ''}`); throw x }
  const tipo = r.headers.get('content-type') || '', tam = r.headers.get('content-length') || '?'
  let espia = ''
  if (/text|json|html|xml/i.test(tipo) || !tipo) {
    try { const b = new TextDecoder('latin1').decode(await r.clone().arrayBuffer()); espia = (b.length > 3000 ? b.slice(0, 600) + ' ... ' + b.slice(-1800) : b).replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/\s+/g, ' ').slice(0, Number(process.env.ESPIA || 1500)) } catch {}
  }
  console.log(`  << #${id} ${r.status} ${tipo} ${tam}B ${r.url !== String(url) ? 'final=' + r.url : ''}\n     ${espia}`)
  return r
}
const LIM = 6 * 60e3
;(async () => {
  const inst = 'prefeitura-maceio'
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((x) => x && x.id && c.instituicaoDe(x) === inst)
  const lugar = await c.acharLugar(clientes)
  const base = `instituicoes_extensoes/${inst}/indicadores`
  const falso = () => ({ ref: (p) => ({ get: () => db.ref(p).get(), set: async () => undefined, update: async () => undefined }) })
  for (const id of (process.env.FONTES || 'sih,sinasc,siscan,pni,educacao_inep,repasses_estado').split(',')) {
    const f = c.FONTES.find((x) => x.id === id)
    console.log(`\n================ ${id}`)
    const antigo = (await db.ref(`${base}/${id}`).get()).val()
    let t
    const r = await Promise.race([
      f.coletar(lugar, { grupo: clientes, antigo, base, db: falso }).then((d) => 'OK ' + JSON.stringify(d).slice(0, 600)).catch((x) => 'ERRO ' + (x.stack || x).toString().slice(0, 600)),
      new Promise((ok) => { t = setTimeout(() => ok('PASSOU DE 6 MIN'), LIM) }),
    ])
    clearTimeout(t)
    console.log(`=> ${id}: ${r}`)
  }
  const { lerFormulario, pegar } = require('./sih')
  for (const u of ['http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/mamografia_pacbr.def', 'http://tabnet.datasus.gov.br/cgi/deftohtm.exe?siscan/mamografia_pacbr.def']) {
    const h = await pegar(u)
    const f = lerFormulario(h)
    console.log('\n=== FORM', u, 'acao=', f.acao, 'forms=', (h.match(/<form[^>]*>/gi) || []).join(' | '))
    for (const [k, v] of Object.entries(f.campos)) console.log('  campo', JSON.stringify(k), v.length, JSON.stringify(v.slice(0, 4)), JSON.stringify(v.slice(-2)))
    console.log('  inputs:', (h.match(/<input[^>]*>/gi) || []).slice(0, 40).join(' '))
    console.log('  scripts:', (h.match(/<script[^>]*src=[^>]*>/gi) || []).join(' '), ' fetch/ajax:', (h.match(/(\$\.(ajax|post|get)|XMLHttpRequest|fetch\()[^\n]{0,200}/g) || []).slice(0, 6).join(' || '))
    if (h.length < 5000) console.log('  CORPO:', h.replace(/\s+/g, ' '))
  }
  console.log('\n================ sisvan: arquivos')
  for (const a of [2026, 2025]) {
    const r = await orig(`https://s3.sa-east-1.amazonaws.com/ckan.saude.gov.br/SISVAN/estado_nutricional/sisvan_estado_nutricional_${a}.zip`, { method: 'HEAD' }).catch((x) => ({ status: x.message, headers: new Map() }))
    console.log(a, r.status, r.headers.get && r.headers.get('content-length'), r.headers.get && r.headers.get('last-modified'))
  }
  for (const u of ['https://sisaps.saude.gov.br/sisvan/relatoriopublico/index', 'https://sisaps.saude.gov.br/sisvan/relatoriopublico/estadonutricional']) {
    const r = await global.fetch(u, { signal: AbortSignal.timeout(60000) }).catch(() => null)
  }
  process.exit(0)
})().catch((x) => { console.error(x); process.exit(1) })
