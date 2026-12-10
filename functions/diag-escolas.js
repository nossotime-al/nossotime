/* Diagnóstico SÓ DE LEITURA (10/12, autorizado pelo dono): por que as escolas da SEMED sumiram do Time em Campo. Não grava nada. Só contagens e ids de órgão, sem nomes nem e-mails. */
const admin = require('firebase-admin')
const crypto = require('crypto')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const h = (x) => crypto.createHash('sha256').update(String(x)).digest('hex').slice(0, 6)
const val = async (p) => (await db.ref(p).get()).val()
const dia = (ms) => ms ? new Date(ms - 3 * 3600e3).toISOString().slice(0, 16).replace('T', ' ') : '-'
;(async () => {
  const O = 'semed-maceio'
  const u = await val(`orgaos/${O}/unidades`)
  const lu = u ? (Array.isArray(u) ? u.filter(Boolean) : Object.values(u)) : []
  console.log(`unidades: total=${lu.length} arquivadas=${lu.filter((x) => x && x.arquivada).length} tipos=${JSON.stringify([...new Set(lu.map((x) => x && x.kind))])}`)
  const lx = (await val(`orgaos/${O}/lixeira`)) || {}
  const lxu = Object.values(lx).filter((x) => x && x.tipo === 'unidade')
  console.log(`lixeira: itens=${Object.keys(lx).length} unidades=${lxu.length} datas_unidades=${JSON.stringify([...new Set(lxu.map((x) => dia(x.excluido_em).slice(0, 10)))])} por=${JSON.stringify([...new Set(lxu.map((x) => h(x.excluido_por)))])}`)
  const cfg = (await val(`orgaos/${O}/config`)) || {}
  console.log(`config: area=${cfg.area || '-'} instituicao=${cfg.instituicao || '-'} suspenso=${cfg.suspenso === true} chaves=${Object.keys(cfg).join(',')}`)
  const ins = (await val(`orgaos/${O}/inspecoes`)) || {}
  console.log(`inspecoes: ${Object.keys(ins).length}`)
  let dono = null
  try { dono = (await admin.auth().getUserByEmail('bene.jr84@gmail.com')).uid } catch (e) { console.log('dono: sem conta', e.code) }
  const uoAll = (await val('usuarios_orgao')) || {}
  if (dono) {
    const uo = uoAll[dono]
    const us = await val(`orgaos/${O}/usuarios/${dono}`)
    console.log(`dono[${h(dono)}]: usuarios_orgao=${uo} na_semed=${!!us} role=${us && us.role} ativo=${us && us.ativo} modulos=${JSON.stringify(us && us.modulos)} outros=${JSON.stringify(Object.keys((us && us.outros_orgaos) || {}))} dado_por=${us && us.dado_por} criado=${dia(us && us.criado_em)}`)
    if (uo && uo !== O) { const o2 = await val(`orgaos/${uo}/usuarios/${dono}`); const c2 = await val(`orgaos/${uo}/unidades`); console.log(`dono no orgao ${uo}: role=${o2 && o2.role} ativo=${o2 && o2.ativo} modulos=${JSON.stringify(o2 && o2.modulos)} outros=${JSON.stringify(Object.keys((o2 && o2.outros_orgaos) || {}))} dado_por=${o2 && o2.dado_por} criado=${dia(o2 && o2.criado_em)} unidades_la=${c2 ? Object.keys(c2).length : 0}`) }
  }
  const usr = (await val(`orgaos/${O}/usuarios`)) || {}
  for (const [id, x] of Object.entries(usr)) {
    console.log(`semed usuario[${h(id)}]${id === dono ? ' (dono)' : ''}: role=${x.role} ativo=${x.ativo} insp=${x.modulos ? x.modulos.inspecao : '-'} escopo=${x.escopo_tela || '-'} principal=${uoAll[id] || '-'} outros=${JSON.stringify(Object.keys(x.outros_orgaos || {}))} dado_por=${x.dado_por || '-'} criado=${dia(x.criado_em)} movido=${dia(x.movido_em)}`)
  }
  console.log(`usuarios_orgao apontando para semed sem cadastro na semed: ${Object.entries(uoAll).filter(([id, o]) => o === O && !usr[id]).length}`)
  const ap = (await val('timeadm/pessoas_apagadas')) || {}
  console.log(`pessoas_apagadas da semed: ${JSON.stringify(Object.entries(ap).filter(([k]) => k.startsWith(O + '_')).map(([k, x]) => `${h(k.slice(O.length + 1).split('_')[0])}:${x.app}:${dia(x.apagado_em)}`))}`)
  process.exit(0)
})().catch((e) => { console.error(e.message); process.exit(1) })
