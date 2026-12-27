/*
 * Conta de teste para a equipe da Meta avaliar o conector do Muse (dono 27/12: "faça tudo, eu só confirmo").
 * Põe uma senha nova na conta inventada do Governador da demonstração (functions/demo-estado.js). Essa conta só alcança a
 * instituição de demonstração: pessoas e trabalho inventados, nenhum cliente real.
 * Roda em publicar-firebase.yml, opção "revisao-muse", com a chave pública de quem vai receber a senha. O registro do GitHub é
 * público: a senha só sai cifrada. Rodar de novo troca a senha. Para encerrar: opção "revisao-muse" com ENCERRAR=1.
 */
const crypto = require('crypto')
const admin = require('firebase-admin')
const { KITS } = require('./demo')
const UID = 'demo-est-renato-vilar'

async function preparar({ auth, db, chave, encerrar }) {
  const kit = KITS.estado, p = kit.pessoas.find((x) => x.uid === UID)
  if (!p || !UID.startsWith('demo-')) throw new Error('A conta da demonstração mudou de nome.')
  if (!(await db.ref(kit.meta).get()).exists()) return { falta: 'A demonstração do Governo do Estado ainda não foi criada no Time ADM.' }
  // a conta não pode ter ganhado cadastro fora da demonstração
  const onde = Object.keys((await db.ref('nossotime_orgaos/' + UID).get()).val() || {})
  if (onde.length !== 1 || onde[0] !== kit.inst) throw new Error('A conta de teste alcança algo fora da demonstração: nada foi feito.')
  const u = await auth.getUser(UID)
  const senha = 'Nt' + crypto.randomBytes(12).toString('base64url') + '7!'
  await auth.updateUser(UID, { password: senha, disabled: false })
  await auth.revokeRefreshTokens(UID)
  if (encerrar) return { encerrada: true } // a senha nova não é guardada nem mostrada: ninguém mais entra
  return { email: u.email, cifrada: crypto.publicEncrypt({ key: chave, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(senha)).toString('base64') }
}
module.exports = { preparar, UID }

if (require.main === module) {
  const encerrar = process.env.ENCERRAR === '1'
  const chave = encerrar ? null : crypto.createPublicKey({ key: Buffer.from(process.env.CHAVE_PUBLICA || '', 'base64'), format: 'der', type: 'spki' })
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  preparar({ auth: admin.auth(), db: admin.database(), chave, encerrar })
    .then((r) => { console.log(JSON.stringify(r)); process.exit(r.falta ? 2 : 0) }, (e) => { console.error('falhou:', e.message); process.exit(1) })
}
