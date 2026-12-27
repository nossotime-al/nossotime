/*
 * Uma vez só (dono 27/12 22h04: "mande essas 23 reuniões para a lixeira"): manda para a lixeira as 23 reuniões que
 * sobraram de duas metas já apagadas no Governo de Alagoas. Só essas, conferidas uma a uma: a reunião tem que existir e a meta
 * dela tem que estar apagada. Se qualquer uma não bater, não mexe em nada. O ADM restaura pela lixeira por 30 dias.
 * Avisos e cartões ficam como estão. O registro mostra só contagens.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database()
const B = 'instituicoes/governo-de-alagoas/orgaos/gabinete-governo-de-alagoas'
const IDS = ['-P9a5xGWDV76G-eUbyNf', '-P9a5xL8i3dKUv0sB6hf', '-P9a5xPuyQXnrFf8FrBD', '-P9a5xUjksdPlH7gzpI7', '-P9a5xZXgyqdPyIdVFlr', '-P9a5xdJhZ5iPqFOBQQ0', '-P9a5xi8ZKrNY7mD4QSC', '-P9a5xmvMGr_Y_7-eGoD', '-P9a5xrnHyCtXZO0SlgU', '-P9a5xwWGEU9T4yxmvUX', '-P9a5xzcualSUflLzWkL', '-P9htbC5knMguV_GIjye', '-P9htbGq46EkMCYdybju', '-P9htbLdUIOM8-Bnj_Ka', '-P9htbOqAU_6nzr4MYzO', '-P9htbS0e1Y7GNEIHHpp', '-P9htbWuroFAvpHLj3J_', '-P9htbacf1kw3oe5rvCz', '-P9htbdpRc6B-daTwDja', '-P9htbh0jTP4nRyTsV0K', '-P9htbkE1HMjH6EDht10', '-P9htbnQdR8Xos9MxPRG', '-P9htbqdML6OPI0zr63X']
;(async () => {
  const planos = (await db.ref(`${B}/planos`).get()).val() || {}
  const mud = {}, agora = Date.now()
  for (const id of IDS) {
    const r = (await db.ref(`${B}/reunioes/${id}`).get()).val()
    const p = r && planos[r.meta]
    if (!r || !p || p.estado !== 'arquivado' || p.para) { console.log('Não bateu: uma reunião não existe ou a meta dela não está apagada. Nada foi mexido.'); process.exit(1) }
    if ((await db.ref(`${B}/lixeira/reuniao_${id}`).get()).exists()) { console.log('Já tem na lixeira uma reunião com o mesmo número. Nada foi mexido.'); process.exit(1) }
    mud[`${B}/lixeira/reuniao_${id}`] = { tipo: 'reuniao', titulo: String(r.assunto || 'Reunião').slice(0, 200), dados: r, excluido_por: 'servidor', excluido_nome: 'Nosso Time (pedido do dono)', excluido_em: agora, junto_de: { tipo: 'meta', id: r.meta, nome: String(p.objetivo || '').slice(0, 300) } }
    mud[`${B}/reunioes/${id}`] = null
  }
  await db.ref().update(mud)
  let fora = 0, lixo = 0
  for (const id of IDS) { if (!(await db.ref(`${B}/reunioes/${id}`).get()).exists()) fora++; if ((await db.ref(`${B}/lixeira/reuniao_${id}`).get()).exists()) lixo++ }
  console.log(`Feito: ${fora} de ${IDS.length} saíram das reuniões e ${lixo} de ${IDS.length} estão na lixeira.`)
  process.exit(fora === IDS.length && lixo === IDS.length ? 0 : 1)
})().catch((e) => { console.error('Falhou:', e.message); process.exit(1) })
