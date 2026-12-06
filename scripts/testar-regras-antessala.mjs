// B2-18: testa no emulador (java -jar firebase-database-emulator.jar --port 9000) quem cuida da antessala do chefe.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update } from 'firebase/database'
const ns = 't'
const app = (n, sub, email = sub + '@x') => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email, email_verified: true } }); return d }
const futuro = Date.now() + 864e5
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, antessala: { rec: { org: 'semed', nome: 'R' } }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true } }, reunioes: { r1: { titulo: 'x' } } },
    semed: {
      membros: { rec: { nome: 'R', tipo: 'setor', ativo: true, antessala: true }, serv: { nome: 'S', tipo: 'setor', ativo: true }, adm: { nome: 'A', tipo: 'setor', ativo: true, adm: true } },
      convites: { hA: { tipo: 'setor', expira_em: futuro, usado: false, revogado: false, antessala: true }, hB: { tipo: 'setor', expira_em: futuro, usado: false, revogado: false } },
    },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado, email) {
  const d = app('a' + n++, quem, email)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const G = 'instituicoes/mcz/orgaos/gab', S = 'instituicoes/mcz/orgaos/semed'
const tv = { mostrarAgenda: true, mostrarReunioes: true, recado: 'Em reunião' }
await caso('antessala (lotada na SEMED) grava a TV do Gabinete', 'rec', (d) => set(ref(d, G + '/tv'), tv), true)
await caso('antessala marca compromisso na agenda do Prefeito', 'rec', (d) => set(ref(d, G + '/agenda/c1'), { titulo: 'Visita', quando: 1 }), true)
await caso('antessala lê a agenda e as reuniões do Gabinete (TV)', 'rec', (d) => Promise.all([get(ref(d, G + '/agenda')), get(ref(d, G + '/reunioes'))]), true)
await caso('servidor comum grava a TV do Gabinete', 'serv', (d) => set(ref(d, G + '/tv'), tv), false)
await caso('servidor comum mexe na agenda do Prefeito', 'serv', (d) => set(ref(d, G + '/agenda/c2'), { titulo: 'x', quando: 1 }), false)
await caso('servidor se coloca na antessala sozinho', 'serv', (d) => set(ref(d, 'instituicoes/mcz/antessala/serv'), { org: 'semed', nome: 'S' }), false)
await caso('ADM do órgão marca antessala num servidor', 'adm', (d) => set(ref(d, S + '/membros/serv/antessala'), true), false)
await caso('Prefeito vê quem cuida da antessala', 'pref', (d) => get(ref(d, 'instituicoes/mcz/antessala')), true)
await caso('servidor vê a lista da antessala', 'serv', (d) => get(ref(d, 'instituicoes/mcz/antessala')), false)
await caso('Time ADM (dono) marca a antessala', 'dono', (d) => update(ref(d), { [S + '/membros/serv/antessala']: true, 'instituicoes/mcz/antessala/serv': { org: 'semed', nome: 'S' } }), true, 'bene.jr84@gmail.com')
const aceitar = (uid, h, ant) => (d) => update(ref(d), {
  [`${S}/membros/${uid}`]: { nome: 'N', tipo: 'setor', ativo: true, convite: h, ...(ant ? { antessala: true } : {}) },
  ...(ant ? { [`instituicoes/mcz/antessala/${uid}`]: { org: 'semed', nome: 'N' } } : {}),
  [`${S}/convites/${h}/usado`]: true, [`${S}/convites/${h}/usado_por`]: uid,
})
await caso('convite SEM antessala: pessoa tenta se marcar ao aceitar', 'novo1', aceitar('novo1', 'hB', true), false)
await caso('convite COM antessala: aceitar marca a antessala', 'novo2', aceitar('novo2', 'hA', true), true)
await caso('quem entrou pela antessala grava a TV', 'novo2', (d) => set(ref(d, G + '/tv'), tv), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
