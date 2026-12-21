import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, query, orderByChild, equalTo } from 'firebase/database'
// pacotão item 2 (21/12): namespace do emulador que carrega as regras do firebase.json (com 't' o banco ficava aberto)
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const it = (criador) => ({ titulo: 't', tipo: 'comando', nivel: 'normal', formato: 'simples', criador, prazo: 1, status: 'aberto' })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, acesso_telas: { asse: { pref: { nome: 'P', org: 'gab' } } }, comandos_enviados: { pref: { c9: { org: 'semed' } } }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, vice: { nome: 'V', tipo: 'vice_prefeito', ativo: true } }, itens: { i1: it('pref'), i2: it('vice') } },
    semed: { membros: { asse: { nome: 'A', tipo: 'setor', ativo: true }, outro: { nome: 'O', tipo: 'setor', ativo: true }, sec: { nome: 'S', tipo: 'secretario', ativo: true } }, itens: { s1: it('sec') } },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const G = 'instituicoes/mcz/orgaos/gab/itens'
await caso('assessora com acesso lê os comandos do prefeito', 'asse', (d) => get(query(ref(d, G), orderByChild('criador'), equalTo('pref'))), true)
await caso('assessora lê os comandos do vice (sem acesso)', 'asse', (d) => get(query(ref(d, G), orderByChild('criador'), equalTo('vice'))), false)
await caso('assessora abre um comando do prefeito', 'asse', (d) => get(ref(d, G + '/i1')), true)
await caso('assessora abre um comando do vice', 'asse', (d) => get(ref(d, G + '/i2')), false)
await caso('assessora lê os comandos que o prefeito mandou para fora', 'asse', (d) => get(ref(d, 'instituicoes/mcz/comandos_enviados/pref')), true)
await caso('outro servidor (sem acesso) lê os comandos do prefeito', 'outro', (d) => get(query(ref(d, G), orderByChild('criador'), equalTo('pref'))), false)
await caso('assessora se dá acesso à tela do vice', 'asse', (d) => set(ref(d, 'instituicoes/mcz/acesso_telas/asse/vice'), { nome: 'V' }), false)
await caso('prefeito vê quem tem acesso à tela dele', 'pref', (d) => get(ref(d, 'instituicoes/mcz/telas_compartilhadas/pref')), true)
// B2-16: o topo dentro da secretaria
const S1 = 'instituicoes/mcz/orgaos/semed/itens/s1'
await caso('prefeito comenta/cobra num comando do secretário', 'pref', (d) => update(ref(d, S1), { 'registros/r1': { tipo: 'cobranca', texto: 'x', uid: 'pref', nome: 'P', em: 1 }, ultima_cobranca: 1 }), true)
await caso('prefeito apaga um comando do secretário', 'pref', (d) => remove(ref(d, S1)), false)
await caso('servidor de fora do comando mexe nele', 'outro', (d) => update(ref(d, S1), { ultima_cobranca: 2 }), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
