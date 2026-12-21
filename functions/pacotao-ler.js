/*
 * Pacotão (dono 21/12): leitura do banco, SÓ LEITURA. Mostra onde a conta do dono está cadastrada e quais clientes,
 * secretarias e unidades existem. O registro do Actions é público: não mostra e-mail de ninguém além de contar.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta FIREBASE_CONTA'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const v = async (p) => (await db.ref(p).get()).val()
const raso = async (p) => {
  const r = await fetch(`https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/${p}.json?shallow=true&access_token=${(await admin.app().options.credential.getAccessToken()).access_token}`)
  return Object.keys((await r.json()) || {})
}
;(async () => {
  const dono = await admin.auth().getUserByEmail('bene.jr84@gmail.com')
  const uid = dono.uid
  console.log('DONO uid', uid)
  console.log('timeadm_admins', JSON.stringify(await v(`timeadm_admins/${uid}`)))
  console.log('usuarios_orgao', JSON.stringify(await v(`usuarios_orgao/${uid}`)))
  const insts = await raso('instituicoes')
  console.log('\n== INSTITUICOES', insts.length)
  for (const inst of insts) {
    const cfg = (await v(`instituicoes/${inst}/config`)) || {}
    const orgs = await raso(`instituicoes/${inst}/orgaos`)
    console.log(`\nINST ${inst} nome=${cfg.nome || ''} marca=${cfg.marca_nome || ''} gabinete_org=${cfg.gabinete_org || ''} governanca_org=${cfg.governanca_org || ''} orgaos=${orgs.length}`)
    const gab = await v(`instituicoes/${inst}/gabinete/${uid}`)
    if (gab) console.log(`  DONO no mapa gabinete: ${gab}`)
    for (const org of orgs) {
      const c = (await v(`instituicoes/${inst}/orgaos/${org}/config`)) || {}
      const membros = (await v(`instituicoes/${inst}/orgaos/${org}/membros`)) || {}
      const tipos = {}
      for (const m of Object.values(membros)) if (m && m.ativo) tipos[m.tipo] = (tipos[m.tipo] || 0) + 1
      const eu = membros[uid]
      console.log(`  ORG ${org} | ${c.nome || ''} | modelo=${c.modelo ?? ''} | ativos ${JSON.stringify(tipos)}${eu ? ` | DONO: tipo=${eu.tipo} ativo=${eu.ativo} adm=${eu.adm || false}` : ''}`)
    }
  }
  const cl = (await v('timeadm/clientes')) || {}
  console.log('\n== TIMEADM CLIENTES', Object.keys(cl).length)
  for (const [id, c] of Object.entries(cl)) console.log(`  ${id} | ${c.nome || ''} | modelo=${c.modelo ?? ''} | status=${c.status || ''} | prefeitura=${c.prefeitura || ''} | inst=${c.instituicao || ''} | gab=${c.gabinete || ''} | gov=${c.governanca || ''} | mod=${JSON.stringify(c.modulos || {})}`)
  const orgsTC = await raso('orgaos')
  console.log('\n== TIME EM CAMPO ORGAOS', orgsTC.length)
  for (const o of orgsTC) {
    const c = (await v(`orgaos/${o}/config`)) || {}
    const us = (await v(`orgaos/${o}/unidades`)) || {}
    const lista = Array.isArray(us) ? us.filter(Boolean) : Object.values(us)
    const kinds = {}
    for (const u of lista) kinds[u.kind || '?'] = (kinds[u.kind || '?'] || 0) + 1
    const eu = await v(`orgaos/${o}/usuarios/${uid}`)
    console.log(`  ${o} | ${c.nome || ''} | inst=${c.instituicao || ''} | unidades=${lista.length} ${JSON.stringify(kinds)}${eu ? ` | DONO: role=${eu.role} ativo=${eu.ativo}` : ''}`)
  }
  process.exit(0)
})().catch((x) => { console.error(x.message || x); process.exit(1) })
