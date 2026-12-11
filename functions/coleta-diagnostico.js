/*
 * Diagnóstico da coleta (11/12), só leitura: não grava nada no banco.
 * 1) Estado guardado de cada fonte de cada cliente (data da coleta, última tentativa, erro).
 * 2) Roda cada fonte de um cliente em paralelo, SEM gravar, e mede o tempo (máx. LIMITE_MIN por fonte).
 */
const admin = require('firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const c = require('./coleta')
const db = admin.database()
const dia = (t) => (t ? new Date(t).toISOString().slice(0, 16) : '-')
const LIMITE_MIN = Number(process.env.LIMITE_MIN || 15)

async function estado() {
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((x) => x && x.id && x.status !== 'suspenso')
  const insts = [...new Set(clientes.map(c.instituicaoDe))]
  console.log(`\n=== ${insts.length} instituições: ${insts.join(', ')}`)
  for (const inst of insts) {
    const ids = Object.keys((await db.ref(`instituicoes_extensoes/${inst}/indicadores`).get()).val() || {})
    console.log(`\n--- ${inst} (${ids.length} nós)`)
    for (const f of [...c.FONTES.map((x) => x.id), 'lugar']) {
      const v = (await db.ref(`instituicoes_extensoes/${inst}/indicadores/${f}`).get()).val()
      if (!v) { console.log(`${f.padEnd(16)} NUNCA COLETADO`); continue }
      const tem = Object.keys(v).filter((k) => !['erro', 'tentativa_em', 'coletado_em', 'nome', 'local_nome', 'local_codigo'].includes(k)).length
      console.log(`${f.padEnd(16)} coletado=${dia(v.coletado_em)} tentativa=${dia(v.tentativa_em)} campos=${tem} ${v.ano ? 'ano=' + v.ano : ''}${v.periodo_rotulo ? ' ' + v.periodo_rotulo : ''}${v.erro ? ' ERRO=' + String(v.erro).slice(0, 220) : ''}`)
    }
  }
}

async function seco(inst) {
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {}).filter((x) => x && x.id && c.instituicaoDe(x) === inst)
  const lugar = await c.acharLugar(clientes)
  console.log(`\n=== Teste sem gravar: ${inst} -> ${JSON.stringify(lugar)}`)
  const base = `instituicoes_extensoes/${inst}/indicadores`
  const falso = () => ({ ref: (p) => ({ get: () => db.ref(p).get(), set: async () => undefined, update: async () => undefined }) })
  const t0 = Date.now()
  await Promise.all(c.FONTES.map(async (f) => {
    const ini = Date.now()
    const antigo = (await db.ref(`${base}/${f.id}`).get()).val()
    let fim
    const corrida = f.coletar(lugar, { grupo: clientes, antigo, base, db: falso })
      .then((d) => `ok ano=${d.ano ?? (d.anos || []).join('/') ?? '-'} ${d.periodo_rotulo || d.mes_rotulo || (d.ultimo && d.ultimo.mes_rotulo) || ''} chaves=${Object.keys(d).length}`)
      .catch((x) => `ERRO ${String(x.message || x).slice(0, 250)}`)
    const limite = new Promise((ok) => { fim = setTimeout(() => ok(`PASSOU DE ${LIMITE_MIN} MIN`), LIMITE_MIN * 60e3) })
    const r = await Promise.race([corrida, limite])
    clearTimeout(fim)
    console.log(`[+${Math.round((Date.now() - t0) / 1000)}s] ${f.id.padEnd(16)} ${Math.round((Date.now() - ini) / 1000)}s ${r}`)
  }))
}

;(async () => {
  await estado()
  await seco(process.env.INST || 'prefeitura-maceio')
  process.exit(0)
})().catch((x) => { console.error(x); process.exit(1) })
