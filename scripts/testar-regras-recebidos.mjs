// Dado recebido de outro sistema (dono 27/12): testa no emulador que cada secretaria lê só o que foi marcado para ela, que o
// Servidor e quem está inativo não leem, que o Gabinete lê todos, e que ninguém grava pelo app. Rodar:
// firebase emulators:exec --only database "node scripts/testar-regras-recebidos.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, get, ref, set } from 'firebase/database'
import { readFileSync } from 'node:fs'
const ns = 'recebidos', H = { Authorization: 'Bearer owner' }
let n = 0, falhas = 0
const app = (sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, 'r' + n++); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, sub ? { mockUserToken: { sub } } : undefined); return d }
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: H, body: readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8') })
const membro = (tipo, ativo = true) => ({ nome: 'x', tipo, ativo })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: H, body: JSON.stringify({
  instituicoes: { pref: { gabinete: { prefeito: true }, orgaos: { sms: { membros: { sec: membro('secretario'), serv: membro('setor'), saiu: membro('secretario', false) } }, semed: { membros: { edu: membro('secretario') } } } } },
  instituicoes_extensoes: { pref: { dados_recebidos: { sms: { c1: { total: 1 } }, semed: { c2: { total: 1 } } } } },
}) })
const ok = (p) => p.then(() => true, () => false), R = 'instituicoes_extensoes/pref/dados_recebidos'
async function caso(nome, p, esperado) { const r = await p; if (r !== esperado) falhas++; console.log(r === esperado ? 'OK ' : 'ERRO', nome, '→', r ? 'deixou' : 'negou') }
await caso('Secretário da Saúde lê o da Saúde', ok(get(ref(app('sec'), `${R}/sms`))), true)
await caso('Secretário da Saúde lê o da Educação', ok(get(ref(app('sec'), `${R}/semed`))), false)
await caso('Secretário da Saúde lê tudo', ok(get(ref(app('sec'), R))), false)
await caso('Servidor lê o da Saúde', ok(get(ref(app('serv'), `${R}/sms`))), false)
await caso('Secretário inativo lê o da Saúde', ok(get(ref(app('saiu'), `${R}/sms`))), false)
await caso('Prefeito lê tudo', ok(get(ref(app('prefeito'), R))), true)
await caso('Sem login lê', ok(get(ref(app(null), `${R}/sms`))), false)
await caso('Secretário grava', ok(set(ref(app('sec'), `${R}/sms/c1/total`), 9)), false)
await caso('Prefeito grava', ok(set(ref(app('prefeito'), `${R}/sms/c1/total`), 9)), false)
if (falhas) { console.error(`\n${falhas} caso(s) com erro nas regras dos dados recebidos.`); process.exit(1) }
console.log('\nRegras dos dados recebidos: tudo certo.')
process.exit(0)
