// Foto do perfil (dono 14/12): testa no emulador que cada pessoa grava só a própria foto (fotos/{uid}),
// que quem entrou vê a foto dos outros, e que sem login ninguém lê. Rodar:
// firebase emulators:exec --only database "node scripts/testar-regras-fotos.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, get, ref, remove, serverTimestamp, set } from 'firebase/database'
const ns = 'fotos'
let n = 0
const app = (sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, 'f' + n++); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, sub ? { mockUserToken: { sub, email: sub + '@x' } } : undefined); return d }
const regras = (await import('node:fs')).readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: regras })
let falhas = 0
const ok = (p) => p.then(() => true, () => false)
async function caso(nome, p, esperado) { const r = await p; if (r !== esperado) falhas++; console.log(r === esperado ? 'OK ' : 'ERRO', nome, '→', r ? 'deixou' : 'negou') }
const url = 'https://firebasestorage.googleapis.com/v0/b/x/o/perfis%2Fana%2F1.jpg?alt=media&token=t'
const foto = (uid, extra = {}) => ({ url, caminho: `perfis/${uid}/1734200000000.jpg`, em: serverTimestamp(), ...extra })
await caso('Ana grava a própria foto', ok(set(ref(app('ana'), 'fotos/ana'), foto('ana'))), true)
await caso('Bia grava foto no lugar da Ana', ok(set(ref(app('bia'), 'fotos/ana'), foto('ana'))), false)
await caso('Bia aponta a foto dela para a pasta da Ana', ok(set(ref(app('bia'), 'fotos/bia'), foto('ana'))), false)
await caso('Endereço de fora do Storage', ok(set(ref(app('ana'), 'fotos/ana'), foto('ana', { url: 'https://site.qualquer/a.jpg' }))), false)
await caso('Campo a mais', ok(set(ref(app('ana'), 'fotos/ana'), foto('ana', { outro: 1 }))), false)
await caso('Bia vê a foto da Ana', ok(get(ref(app('bia'), 'fotos/ana'))), true)
await caso('Sem login não vê', ok(get(ref(app(null), 'fotos/ana'))), false)
await caso('Bia tira a foto da Ana', ok(remove(ref(app('bia'), 'fotos/ana'))), false)
await caso('Ana tira a própria foto', ok(remove(ref(app('ana'), 'fotos/ana'))), true)
if (falhas) { console.error(`\n${falhas} caso(s) com erro: as regras da foto do perfil deixam algo errado.`); process.exit(1) }
console.log('\nRegras da foto do perfil: tudo certo.')
process.exit(0)
