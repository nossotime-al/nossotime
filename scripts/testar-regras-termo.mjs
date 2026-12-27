// Aceite do termo de uso (dono 27/12): testa no emulador que cada pessoa grava só o próprio aceite, uma vez por versão, com a hora
// do servidor; que ninguém muda nem apaga depois; que no "Entrar como" ninguém aceita por ninguém; e que só a pessoa e o dono leem. Rodar:
// firebase emulators:exec --only database "node scripts/testar-regras-termo.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, get, ref, remove, serverTimestamp, set } from 'firebase/database'
const ns = 'termo'
let n = 0
const DONO = 'bene.jr84@gmail.com'
const app = (sub, extra = {}) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, 't' + n++); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, sub ? { mockUserToken: { sub, email: sub + '@x', ...extra } } : undefined); return d }
const regras = (await import('node:fs')).readFileSync(new URL('../firebase/database.rules.json', import.meta.url), 'utf8')
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: regras })
let falhas = 0
const ok = (p) => p.then(() => true, () => false)
async function caso(nome, p, esperado) { const r = await p; if (r !== esperado) falhas++; console.log(r === esperado ? 'OK ' : 'ERRO', nome, '→', r ? 'deixou' : 'negou') }
const aceite = (extra = {}) => ({ versao: '1.0', em: serverTimestamp(), app: 'nossotime', aparelho: 'celular', leu_tudo: true, ...extra })
const dono = () => app('dono', { email: DONO, email_verified: true })
await caso('Ana aceita a versão 1.0', ok(set(ref(app('ana'), 'termo_aceites/ana/v1_0'), aceite())), true)
await caso('Ana muda o aceite depois', ok(set(ref(app('ana'), 'termo_aceites/ana/v1_0'), aceite({ aparelho: 'computador' }))), false)
await caso('Ana apaga o aceite', ok(remove(ref(app('ana'), 'termo_aceites/ana/v1_0'))), false)
await caso('Bia aceita no lugar da Ana', ok(set(ref(app('bia'), 'termo_aceites/ana/v2_0'), aceite())), false)
await caso('Dono no Entrar como aceita pela Bia', ok(set(ref(app('bia', { espelho: { por: 'dono', id: 'e1' } }), 'termo_aceites/bia/v1_0'), aceite())), false)
await caso('Hora inventada pelo aparelho', ok(set(ref(app('bia'), 'termo_aceites/bia/v1_0'), aceite({ em: 1 }))), false)
await caso('Campo a mais', ok(set(ref(app('bia'), 'termo_aceites/bia/v1_0'), aceite({ outro: 1 }))), false)
await caso('Versão com nome errado', ok(set(ref(app('bia'), 'termo_aceites/bia/1.0'), aceite())), false)
await caso('Bia lê o aceite da Ana', ok(get(ref(app('bia'), 'termo_aceites/ana'))), false)
await caso('Ana lê o próprio aceite', ok(get(ref(app('ana'), 'termo_aceites/ana'))), true)
await caso('Dono lê todos os aceites', ok(get(ref(dono(), 'termo_aceites'))), true)
await caso('Sem login não lê', ok(get(ref(app(null), 'termo_aceites/ana'))), false)
const perm = (extra = {}) => ({ versao: '1.0', resposta: 'permitiu', em: serverTimestamp(), ...extra })
await caso('Ana anota a resposta do microfone', ok(set(ref(app('ana'), 'termo_permissoes/ana/nossotime/microfone'), perm())), true)
await caso('Ana anota de novo (muda a resposta)', ok(set(ref(app('ana'), 'termo_permissoes/ana/nossotime/microfone'), perm({ resposta: 'negou' }))), true)
await caso('Bia anota pela Ana', ok(set(ref(app('bia'), 'termo_permissoes/ana/nossotime/camera'), perm())), false)
await caso('Permissão que não existe', ok(set(ref(app('ana'), 'termo_permissoes/ana/nossotime/contatos'), perm())), false)
await caso('Entrar como anota pela Ana', ok(set(ref(app('ana', { espelho: { por: 'dono', id: 'e1' } }), 'termo_permissoes/ana/nossotime/tela'), perm())), false)
await caso('Bia lê as permissões da Ana', ok(get(ref(app('bia'), 'termo_permissoes/ana'))), false)
if (falhas) { console.error(`\n${falhas} caso(s) com erro: as regras do aceite do termo deixam algo errado.`); process.exit(1) }
console.log('\nRegras do aceite do termo: tudo certo.')
process.exit(0)
