/*
 * Ofensa contra colega (dono 27/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-respeito.mjs"
 * A pessoa registra só a dela e conta só a dela; ninguém muda nem apaga; o chefe da secretaria lê; colega não lê. A conversa com o Timi a pessoa apaga.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, get, remove } from 'firebase/database'
const ns = 'demo-trava-default-rtdb', ORG = 'instituicoes/mcz/orgaos/semed'
const app = (n, sub) => { const d = getDatabase(initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n)); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const um = { contra: 'maria', nome: 'Maria', em: Date.now() }
const seed = { membros: { sec: { ativo: true, tipo: 'secretario', nome: 'Rosa' }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' }, maria: { ativo: true, tipo: 'setor', nome: 'Maria' }, ze: { ativo: false, tipo: 'setor', nome: 'Zé' } }, timi_ofensas: { pedro: { velha: um } }, timi_conversa: { pedro: { f1: { de: 'eu', texto: 'oi', em: 1 } } } }
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) { const ok = await f(app('a' + n++, quem)).then(() => true, () => false); if (ok !== esperado) falhas++; console.log(ok === esperado ? 'OK ' : 'ERRO', nome, '→', ok ? 'certo' : 'negado') }
const em = (c) => `${ORG}/timi_ofensas/${c}`
await caso('Pedro registra a dele', 'pedro', (d) => set(ref(d, em('pedro/nova')), um), true)
await caso('Pedro conta as dele', 'pedro', (d) => get(ref(d, em('pedro'))), true)
await caso('Pedro não apaga', 'pedro', (d) => remove(ref(d, em('pedro/velha'))), false)
await caso('Pedro não muda', 'pedro', (d) => set(ref(d, em('pedro/velha')), { ...um, nome: 'Outra' }), false)
await caso('Pedro não apaga tudo', 'pedro', (d) => remove(ref(d, em('pedro'))), false)
await caso('Pedro não registra em nome da Maria', 'pedro', (d) => set(ref(d, em('maria/x')), um), false)
await caso('as palavras ditas não cabem no registro', 'pedro', (d) => set(ref(d, em('pedro/x')), { ...um, texto: 'o que falou' }), false)
await caso('Maria não lê as do Pedro', 'maria', (d) => get(ref(d, em('pedro'))), false)
await caso('o chefe da secretaria lê', 'sec', (d) => get(ref(d, `${ORG}/timi_ofensas`)), true)
await caso('o chefe não apaga', 'sec', (d) => remove(ref(d, em('pedro/velha'))), false)
await caso('desativado não registra', 'ze', (d) => set(ref(d, em('ze/x')), um), false)
await caso('Maria não apaga a conversa do Pedro', 'maria', (d) => remove(ref(d, `${ORG}/timi_conversa/pedro/f1`)), false)
await caso('Pedro apaga a fala dele no Timi', 'pedro', (d) => remove(ref(d, `${ORG}/timi_conversa/pedro/f1`)), true)
console.log(falhas ? `${falhas} erradas` : 'Regras do respeito: tudo certo'); process.exit(falhas ? 1 : 0)
