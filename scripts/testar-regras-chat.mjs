// B2-11 a B2-14: testa no emulador quem pode começar conversa no chat (mesmo preparo de testar-regras-marcar.mjs).
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, gabinete: { pref: true, vice: true, gp: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, vice: { nome: 'V', tipo: 'vice_prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
    semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, gs: { nome: 'GS', tipo: 'gabinete', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true }, serv2: { nome: 'V2', tipo: 'setor', ativo: true } } },
  } } } }) })
const par = (a, b) => [a, b].sort().join('_')
let n = 0, falhas = 0
async function msg(nome, de, para, org, esperado) {
  const d = app('a' + n++, de); const p = par(de, para)
  const ok = await update(ref(d), { [`instituicoes/mcz/orgaos/${org}/chats/${p}/msgs/m${n}`]: { de, texto: 'oi', em: 1 } }).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'enviou' : 'negado')
}
await msg('servidor começa com servidor', 'serv', 'serv2', 'semed', true)
await msg('servidor começa com secretário', 'serv', 'sec', 'semed', false)
await msg('gabinete do secretário começa com secretário', 'gs', 'sec', 'semed', false)
await msg('secretário começa com servidor', 'sec', 'serv', 'semed', true)
// dono 27/12 22h32: responder ao chefe agora gasta uma das 3 respostas (scripts/testar-regras-chefe.mjs)
await msg('servidor responde ao secretário sem resposta liberada', 'serv', 'sec', 'semed', false)
await msg('prefeito começa com servidor de secretaria', 'pref', 'serv2', 'semed', true)
await msg('gabinete do prefeito começa com secretário', 'gp', 'sec', 'semed', true)
await msg('gabinete do prefeito começa com gabinete do secretário', 'gp', 'gs', 'semed', true)
await msg('gabinete do prefeito começa com prefeito', 'gp', 'pref', 'gab', false)
await msg('vice começa com gabinete do prefeito', 'vice', 'gp', 'gab', true)
await msg('prefeito começa com vice', 'pref', 'vice', 'gab', true)
await msg('servidor começa com prefeito (na secretaria)', 'serv2', 'vice', 'semed', false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
