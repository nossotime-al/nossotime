// Restaura clientes da lixeira do Time ADM (pedido do dono 22/12). MODO=ler só lê.
const admin = require('firebase-admin')
const L = []; const log = (...a) => { L.push(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ').slice(0, 1500)); console.log(...a) }
const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const inst = (c) => c.instituicao ? c.instituicao : c.id === 'semed-maceio' ? 'prefeitura-maceio' : c.prefeitura ? slug(c.prefeitura) : c.id
;(async () => {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const db = admin.database()
  const alvos = (process.env.ALVOS || '').split(',').filter(Boolean)
  const ap = (await db.ref('timeadm/apagados').once('value')).val() || {}
  for (const [k, c] of Object.entries(ap)) log('lixeira', k, '|', c.nome, '|', c.status, '|', c.prefeitura || '', '|', c.instituicao || '', '| nt', !!c.modulos?.nosso_time, '| apagado', new Date(c.apagado_em).toISOString())
  const cli0 = (await db.ref('timeadm/clientes').once('value')).val() || {}
  for (const [k, c] of Object.entries(cli0)) log('ativo', k, '|', c.nome, '|', c.status, '|', c.prefeitura || '')
  const tok = (await admin.app().options.credential.getAccessToken()).access_token
  const raso = async (c) => Object.keys((await (await fetch(`https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/${c}.json?shallow=true&access_token=${tok}`)).json()) || {})
  for (const o of ['secretaria-executiva-maceio', 'secretaria-executiva', 'gabinete-secretaria-executiva']) {
    const filhos = await raso(`orgaos/${o}`); const n = {}
    for (const f of filhos) if (f !== 'config') n[f] = (await raso(`orgaos/${o}/${f}`)).length
    log('dados', o, JSON.stringify(n))
  }
  // Dono 22/12 ("Aprovado e pode publicar"): Secretaria Executiva de Maceió passa a Ativo
  if (process.env.ATIVAR) { await db.ref(`timeadm/clientes/${process.env.ATIVAR}/status`).set('ativo'); await db.ref(`orgaos/${process.env.ATIVAR}/config/suspenso`).set(false); log('ATIVADO', process.env.ATIVAR, (await db.ref(`timeadm/clientes/${process.env.ATIVAR}/status`).once('value')).val()) }
  for (const id of alvos) {
    const c = ap[id]; if (!c) { log('NAO ESTA NA LIXEIRA', id); continue }
    const { apagado_em: _a, ...cli } = c
    const u = { [`timeadm/clientes/${id}`]: { ...cli, atualizado_em: Date.now() }, [`timeadm/apagados/${id}`]: null, [`orgaos/${id}/config/apagado`]: null, [`orgaos/${id}/config/suspenso`]: cli.status === 'suspenso' }
    if (cli.modulos?.nosso_time) { const i = inst(cli); u[`instituicoes/${i}/config/orgaos/${id}`] = cli.nome; u[`instituicoes/${i}/orgaos/${id}/config/suspenso`] = cli.status === 'suspenso' }
    await db.ref().update(u)
    log('RESTAURADO', id, cli.nome, 'status', cli.status)
  }
  for (const id of alvos) {
    const c = (await db.ref(`timeadm/clientes/${id}`).once('value')).val()
    const o = (await db.ref(`orgaos/${id}/config`).once('value')).val() || {}
    log('confere', id, '| cliente', !!c, c?.status || '', '| apagado', o.apagado ?? null, '| suspenso', o.suspenso ?? null)
    if (c?.modulos?.nosso_time) { const i = inst(c); log('  nt', i, '| na lista', (await db.ref(`instituicoes/${i}/config/orgaos/${id}`).once('value')).val(), '| suspenso', (await db.ref(`instituicoes/${i}/orgaos/${id}/config/suspenso`).once('value')).val()) }
  }
  require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n'))
  process.exit(0)
})().catch((x) => { L.push('ERRO ' + x.message); require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n')); process.exit(1) })
