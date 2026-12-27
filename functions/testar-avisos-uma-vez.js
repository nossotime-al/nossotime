/*
 * Trava dos avisos repetidos (dono 27/12: "vem 2, 3 vezes a mesma notificação"), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-avisos-uma-vez.js"
 * Confere: o mesmo aviso sai uma vez só (mesmo com duas entregas ao mesmo tempo), o mesmo texto para a mesma pessoa
 * não sai de novo em 2 minutos, o mesmo aparelho gravado duas vezes recebe um alerta só.
 * Se falhar, a publicação não acontece.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava-default-rtdb' })
const { umaVezPorEvento, primeiraVez, tokensUnicos } = require('./aviso-uma-vez')
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
;(async () => {
  const db = admin.database()
  await db.ref().set(null)
  const t = Date.UTC(2026, 11, 27, 22)
  const reu = { titulo: 'Convite de reunião: Obras', texto: 'Ana' }

  const duas = await Promise.all([primeiraVez(db, 'i', 'o', 'u1', 'k1', reu, t), primeiraVez(db, 'i', 'o', 'u1', 'k1', reu, t)])
  ver('mesmo aviso entregue duas vezes ao mesmo tempo: sai uma vez só', duas.filter(Boolean).length === 1)
  ver('mesmo aviso de novo depois: não sai', !(await primeiraVez(db, 'i', 'o', 'u1', 'k1', reu, t + 10 * 60e3)))
  ver('reunião gravada duas vezes (outro aviso, mesmo texto, 30 s depois): não sai', !(await primeiraVez(db, 'i', 'o', 'u1', 'k2', reu, t + 30e3)))
  ver('mesmo texto para outra pessoa: sai', await primeiraVez(db, 'i', 'o', 'u2', 'k3', reu, t + 30e3))
  ver('outro texto para a mesma pessoa: sai', await primeiraVez(db, 'i', 'o', 'u1', 'k4', { titulo: 'Mudou a data: Obras', texto: 'Era 28. Agora é 29.' }, t + 40e3))
  ver('mesmo texto depois de 2 minutos (aviso novo de verdade): sai', await primeiraVez(db, 'i', 'o', 'u1', 'k5', reu, t + 3 * 60e3))

  const ev = { id: 'evento-1' }
  const e2 = await Promise.all([umaVezPorEvento(db, ev, t), umaVezPorEvento(db, ev, t)])
  ver('evento do banco entregue duas vezes: passa uma vez só', e2.filter(Boolean).length === 1)

  const tk = tokensUnicos([['a', { token: 'X' }], ['b', { token: 'X' }], ['c', { token: 'Y' }], ['d', null]])
  ver('mesmo aparelho gravado duas vezes: um alerta só', tk.length === 2 && tk[0][0] === 'a' && tk[1][0] === 'c')

  if (falhas.length) { console.error(`\n${falhas.length} falha(s): a publicação não acontece.`); process.exit(1) }
  console.log('\nCada aviso sai uma vez só.')
  process.exit(0)
})().catch((e) => { console.error('FALHA', e); process.exit(1) })
