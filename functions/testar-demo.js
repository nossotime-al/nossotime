/*
 * Trava do cliente de demonstração (sugestão 46, 20/12), no emulador do banco e do login (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node functions/testar-demo.js"
 * As contas do login ficam num login falso em memória (o emulador de login não sobe na Central).
 * Roda as 4 partes de verdade, confere que cada pessoa está onde o "Entrar como" procura, que o apagar some com tudo
 * da demonstração e que um cliente real ao lado fica intacto; e que só o dono chama a função.
 */
process.env.FIREBASE_DATABASE_EMULATOR_HOST ||= '127.0.0.1:9000'
const admin = require('firebase-admin')
admin.initializeApp({ projectId: 'demo-trava', databaseURL: 'http://127.0.0.1:9000?ns=demo-trava-default-rtdb' })
// login falso em memória: guarda as contas criadas e o crachá do pedido
const contas = new Map()
let cracha = null
const loginFalso = {
  getUser: async (uid) => { if (!contas.has(uid)) throw new Error('sem conta'); return contas.get(uid) },
  createUser: async (c) => { contas.set(c.uid, { ...c }); return c },
  deleteUsers: async (l) => { for (const uid of l) contas.delete(uid); return {} },
  verifyIdToken: async () => cracha,
}
const demo = require('./demo')
demo.usarLogin(() => loginFalso)
const db = admin.database()
const falhas = []
const ver = (nome, ok) => { console.log(`${ok ? 'ok   ' : 'FALHA'} ${nome}`); if (!ok) falhas.push(nome) }
const val = async (p) => (await db.ref(p).get()).val()

async function pedir(token, corpo) {
  let st = 200, js = {}
  const res = { set() {}, status(n) { st = n; return this }, json(x) { js = x; return this }, send() { return this } }
  cracha = token
  await demo.tratar({ method: 'POST', body: corpo, get: (h) => (h === 'Origin' ? 'https://timeadm.site' : h === 'Authorization' ? 'Bearer x' : '') }, res)
  return [st, js]
}
const DONO = { uid: 'dono', email: 'bene.jr84@gmail.com', email_verified: true }

async function main() {
  await db.ref().set({ timeadm: { clientes: { 'prefeitura-x': { id: 'prefeitura-x', nome: 'Real', status: 'ativo' } } }, orgaos: { 'prefeitura-x': { config: { nome: 'Real' } } }, instituicoes: { 'prefeitura-x': { config: { nome: 'Real' } } } })
  ver('outra pessoa não chama', (await pedir({ uid: 'o', email: 'o@x', email_verified: true }, { acao: 'estado' }))[0] === 403)
  ver('dono dentro de "Entrar como" não chama', (await pedir({ ...DONO, espelho: { por: 'dono' } }, { acao: 'estado' }))[0] === 403)
  ver('dono sem e-mail confirmado não chama', (await pedir({ ...DONO, email_verified: false }, { acao: 'estado' }))[0] === 403)
  ver('sem a primeira parte, recusa', (await pedir(DONO, { acao: 'criar', parte: 'pessoas' }))[0] === 409)
  for (const parte of ['base', 'pessoas', 'trabalho', 'chamados']) ver(`cria a parte ${parte}`, (await pedir(DONO, { acao: 'criar', parte }))[0] === 200)
  ver('não cria em cima de outra', (await pedir(DONO, { acao: 'criar', parte: 'base' }))[0] === 409)
  const [, e] = await pedir(DONO, { acao: 'estado' })
  ver(`números: ${JSON.stringify(e.numeros)}`, e.existe && e.numeros.unidades === 10 && e.numeros.comandos === 14 && e.numeros.vistorias === 6 && e.numeros.pessoas === 9)
  let achados = 0
  for (const p of e.pessoas) {
    const conta = contas.get(p.uid)
    const nt = p.nt ? await val(`instituicoes/demonstracao/orgaos/${p.org}/membros/${p.uid}`) : true
    const op = p.op ? await val(`orgaos/${p.org}/usuarios/${p.uid}`) : true
    if (conta && !conta.password && conta.emailVerified === true && nt && op && (!p.op || (await val(`usuarios_orgao/${p.uid}`)) === p.org)) achados++
  }
  ver('as 9 pessoas têm conta sem senha e estão onde o "Entrar como" procura', achados === 9)
  ver('clientes marcados como demonstração', ['demo-gabinete', 'demo-educacao', 'demo-saude'].every(Boolean) && (await val('timeadm/clientes/demo-saude/demo')) === true && (await val('orgaos/demo-saude/config/demo')) === true)
  ver('Prefeito vê todas as secretarias', (await val('instituicoes/demonstracao/gabinete/demo-carlos-prado')) === true && (await val('instituicoes/demonstracao/config/gabinete_org')) === 'demo-gabinete')
  ver('comando chega na caixa de quem manda e de quem faz', (await val('instituicoes/demonstracao/orgaos/demo-educacao/caixa/demo-ana-lima/demo-item-1')) > 0 && (await val('instituicoes/demonstracao/orgaos/demo-educacao/caixa/demo-carlos-prado/demo-item-1')) > 0)
  ver('3 chamados na Saúde', Object.keys((await val('orgaos/demo-saude/chamados')) || {}).length === 3)
  ver('apagar responde', (await pedir(DONO, { acao: 'apagar' }))[0] === 200)
  const sobrou = (await Promise.all(['timeadm/demo', 'instituicoes/demonstracao', 'orgaos/demo-saude', 'orgaos/demo-educacao', 'orgaos/demo-gabinete', 'timeadm/clientes/demo-saude', 'usuarios_orgao/demo-rafael-souza', 'nossotime_orgaos/demo-carlos-prado'].map(val))).filter((x) => x != null)
  ver('apagar some com tudo da demonstração', sobrou.length === 0 && !contas.has('demo-carlos-prado'))
  ver('cliente real ao lado fica intacto', (await val('timeadm/clientes/prefeitura-x/nome')) === 'Real' && (await val('orgaos/prefeitura-x/config/nome')) === 'Real' && (await val('instituicoes/prefeitura-x/config/nome')) === 'Real')
  ver('depois de apagar, cria de novo', (await pedir(DONO, { acao: 'criar', parte: 'base' }))[0] === 200)
}
main().then(() => { if (falhas.length) { console.error(`${falhas.length} falha(s)`); process.exit(1) } console.log('Tudo certo'); process.exit(0) }, (e) => { console.error('falhou:', e.message); process.exit(1) })
