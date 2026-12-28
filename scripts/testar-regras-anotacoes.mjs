/*
 * Trava das Minhas anotações (dono 27/12 22h20), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-anotacoes.mjs"
 * Cada pessoa vê só as próprias anotações, também no banco: nem colega, nem chefe, nem o dono, nem o Entrar como leem ou gravam.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, get, update, remove } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const DONO = 'bene.jr84@gmail.com'
const app = (n, tok) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: tok }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const seed = {
  membros: { sec: { ativo: true, tipo: 'secretario', nome: 'Rosa', adm: true }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' }, maria: { ativo: true, tipo: 'setor', nome: 'Maria' }, ze: { ativo: false, tipo: 'setor', nome: 'Zé' } },
  anotacoes: { pedro: { a1: { texto: 'Número do processo do posto', em: 1, origem: 'timi' } } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
const quem = { pedro: { sub: 'pedro', email: 'pedro@x' }, maria: { sub: 'maria', email: 'maria@x' }, sec: { sub: 'sec', email: 'sec@x' }, ze: { sub: 'ze', email: 'ze@x' },
  dono: { sub: 'dono', email: DONO, email_verified: true }, espelho: { sub: 'pedro', email: 'pedro@x', espelho: 'dono' } }
let n = 0, falhas = 0
async function caso(nome, q, f, esperado) {
  const d = app('a' + n++, quem[q])
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'certo' : 'negado')
}
const nova = (o = {}) => ({ texto: 'Ligar para a Infraestrutura', em: Date.now(), origem: 'timi', ...o })
const P = `${ORG}/anotacoes/pedro`
await caso('Pedro lê as anotações dele', 'pedro', (d) => get(ref(d, P)), true)
await caso('Pedro guarda uma anotação', 'pedro', (d) => set(ref(d, `${P}/a2`), nova()), true)
await caso('Pedro fixa a anotação', 'pedro', (d) => update(ref(d, `${P}/a2`), { fixada: true }), true)
await caso('Pedro muda o texto', 'pedro', (d) => update(ref(d, `${P}/a2`), { texto: 'Ligar amanhã', editada_em: Date.now() }), true)
await caso('Pedro apaga a anotação dele', 'pedro', (d) => remove(ref(d, `${P}/a2`)), true)
await caso('Maria (colega) lê as anotações do Pedro', 'maria', (d) => get(ref(d, P)), false)
await caso('Maria lê uma anotação do Pedro', 'maria', (d) => get(ref(d, `${P}/a1`)), false)
await caso('Maria grava nas anotações do Pedro', 'maria', (d) => set(ref(d, `${P}/m1`), nova()), false)
await caso('Maria apaga anotação do Pedro', 'maria', (d) => remove(ref(d, `${P}/a1`)), false)
await caso('A secretária (ADM) lê as anotações do Pedro', 'sec', (d) => get(ref(d, P)), false)
await caso('O dono lê as anotações do Pedro', 'dono', (d) => get(ref(d, P)), false)
await caso('O dono lê a lista de todas as anotações', 'dono', (d) => get(ref(d, `${ORG}/anotacoes`)), false)
await caso('Entrar como Pedro lê as anotações dele', 'espelho', (d) => get(ref(d, P)), false)
await caso('Entrar como Pedro grava anotação', 'espelho', (d) => set(ref(d, `${P}/e1`), nova()), false)
await caso('Zé (desativado) grava anotação', 'ze', (d) => set(ref(d, `${ORG}/anotacoes/ze/z1`), nova()), false)
await caso('Pedro guarda anotação vazia', 'pedro', (d) => set(ref(d, `${P}/a3`), nova({ texto: '' })), false)
await caso('Pedro guarda anotação gigante', 'pedro', (d) => set(ref(d, `${P}/a3`), nova({ texto: 'x'.repeat(2001) })), false)
await caso('Pedro guarda com campo estranho', 'pedro', (d) => set(ref(d, `${P}/a3`), nova({ para: 'maria' })), false)
await caso('Pedro guarda com origem estranha', 'pedro', (d) => set(ref(d, `${P}/a3`), nova({ origem: 'outro' })), false)
console.log(falhas ? `\n${falhas} caso(s) erraram.` : '\nMinhas anotações: só a própria pessoa lê e grava.')
process.exit(falhas ? 1 : 0)
