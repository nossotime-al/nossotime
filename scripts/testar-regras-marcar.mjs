// B2-09/B2-10: testa no emulador (java -jar firebase-database-emulator.jar --port 9000) quem pode marcar quem.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, vice: { nome: 'V', tipo: 'vice_prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
    semed: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, gs: { nome: 'GS', tipo: 'gabinete', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true }, serv2: { nome: 'V2', tipo: 'setor', ativo: true }, pref: { nome: 'P', tipo: 'prefeito', ativo: true }, gp: { nome: 'G', tipo: 'gabinete_prefeito', ativo: true } } },
  } } } }) })
const I = (criador, parts, tipo = 'comando', resp) => ({ titulo: 't', tipo, nivel: 'normal', formato: 'simples', criador, prazo: 1, status: 'aberto', ...(resp ? { responsavel: resp } : {}),
  participantes: Object.fromEntries(parts.map((u) => [u, { nome: u, papel: 'destino' }])) })
const B = 'instituicoes/mcz/orgaos/semed/itens/'
let n = 0, falhas = 0
async function caso(nome, quem, caminho, valor, esperado, upd) {
  const d = app('a' + n++, quem)
  const ok = await (upd ? update(ref(d, caminho), valor) : set(ref(d, caminho), valor)).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
await caso('servidor marca servidor', 'serv', B + 'i1', I('serv', ['serv2'], 'chamado'), true)
await caso('servidor marca secretário', 'serv', B + 'i2', I('serv', ['sec'], 'chamado'), false)
await caso('gabinete do secretário marca secretário', 'gs', B + 'i3', I('gs', ['sec']), false)
await caso('secretário marca prefeito (uid do gabinete)', 'sec', B + 'i4', I('sec', ['pref']), false)
await caso('secretário marca vice', 'sec', B + 'i5', I('sec', ['vice']), false)
await caso('secretário marca gabinete do prefeito', 'sec', B + 'i6', I('sec', ['gp']), false)
await caso('secretário marca servidor', 'sec', B + 'i7', I('sec', ['serv']), true)
await caso('secretário põe prefeito como responsável', 'sec', B + 'i8', I('sec', ['serv'], 'comando', 'pref'), false)
await caso('servidor põe a si mesmo como responsável', 'serv', B + 'i9', I('serv', ['serv2'], 'chamado', 'serv'), true)
await caso('apoio: participante adiciona secretário depois', 'serv2', B + 'i1/participantes/sec', { nome: 'S', papel: 'apoio' }, false)
await caso('apoio: participante adiciona servidor depois', 'serv2', B + 'i1/participantes/serv3x', { nome: 'X', papel: 'apoio' }, true)
await caso('prefeito (também na secretaria) marca secretário', 'pref', B + 'j1', I('pref', ['sec']), true)
await caso('gabinete do prefeito marca secretário', 'gp', B + 'j2', I('gp', ['sec']), true)
// dono 27/12 17h14: o Governador e o Prefeito marcam qualquer pessoa, também o Vice
await caso('prefeito marca vice', 'pref', B + 'j3', { ...I('pref', ['vice']), participantes: { vice: { nome: 'vice', papel: 'destino', org: 'gab' } } }, true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
