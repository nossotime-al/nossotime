// Só leitura: por que nenhum dado público entra no Plano (dono 22/12). Não grava nada.
const admin = require('firebase-admin')
const L = []; const log = (...a) => { L.push(a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' ').slice(0, 1500)); console.log(...a) }
;(async () => {
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  const db = admin.database()
  const tok = (await admin.app().options.credential.getAccessToken()).access_token
  const raso = async (c) => Object.keys((await (await fetch(`https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/${c}.json?shallow=true&access_token=${tok}`)).json()) || {})
  const ids = await raso('instituicoes')
  log('insts', ids.length)
  for (const inst of ids) {
    const nome = (await db.ref(`instituicoes/${inst}/config/nome`).once('value')).val() || (await db.ref(`instituicoes/${inst}/nome`).once('value')).val() || ''
    const ind = (await db.ref(`instituicoes_extensoes/${inst}/indicadores`).once('value')).val() || {}
    const ed = ind.educacao_inep || {}, pn = ind.pni || {}, sc = ind.siconfi || {}, al = ind.alfabetizacao || {}
    const planos = (await db.ref(`instituicoes/${inst}/planos`).once('value')).val()
    const orgs = await raso(`instituicoes/${inst}/orgaos`)
    log('==', inst, nome, '| fontes', Object.keys(ind).length)
    log('  educacao_inep chaves', Object.keys(ed), 'cidade', ed.cidade ? Object.keys(ed.cidade) : null)
    log('  pni chaves', Object.keys(pn), 'cobertura', pn.cobertura ? Object.keys(pn.cobertura).length : null)
    log('  siconfi chaves', Object.keys(sc).slice(0, 30))
    log('  alfabetizacao', typeof al === 'object' ? Object.keys(al) : al)
    log('  planos', planos ? Object.entries(planos).map(([k, p]) => [k, String(p.objetivo || '').slice(0, 40), p.estado, p.indicador || null]) : null)
    for (const o of orgs.slice(0, 40)) {
      const pl = (await db.ref(`instituicoes/${inst}/orgaos/${o}/planos`).once('value').catch(() => null))
      if (pl && pl.val()) log('  org', o, Object.entries(pl.val()).map(([k, p]) => [k, String(p.objetivo || '').slice(0, 30), p.indicador || null]))
    }
  }
  require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n'))
  process.exit(0)
})().catch((x) => { L.push('ERRO ' + x.message); require('fs').writeFileSync('/tmp/resultado.txt', L.join('\n')); process.exit(1) })
