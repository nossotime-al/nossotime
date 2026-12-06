// B2-20: testa no emulador (java -jar firebase-database-emulator.jar --port 9000) o @usuário único e o WhatsApp em sigilo.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const futuro = Date.now() + 864e5
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { mcz: { config: { gabinete_org: 'gab' }, usuarios: { 'ana,lima': 'ana' }, orgaos: {
    semed: {
      membros: { ana: { nome: 'Ana', tipo: 'setor', ativo: true, usuario: 'ana.lima' }, bia: { nome: 'Bia', tipo: 'setor', ativo: true }, sec: { nome: 'S', tipo: 'secretario', ativo: true }, adm: { nome: 'A', tipo: 'setor', ativo: true, adm: true } },
      contatos: { ana: { email: 'ana@x', whatsapp: '+5582999990000' } },
      convites: { h1: { tipo: 'setor', expira_em: futuro, usado: false, revogado: false } },
    },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const S = 'instituicoes/mcz/orgaos/semed', U = 'instituicoes/mcz/usuarios'
const K = (u) => u.replace(/\./g, ',')
const pegar = (uid, u) => (d) => update(ref(d), { [`${U}/${K(u)}`]: uid, [`${S}/membros/${uid}/usuario`]: u })
await caso('qualquer um confere se um @ está livre (uma chave)', 'bia', (d) => get(ref(d, `${U}/ana,lima`)), true)
await caso('ninguém lista todos os @', 'bia', (d) => get(ref(d, U)), false)
await caso('Bia pega um @ livre', 'bia', pegar('bia', 'bia.souza'), true)
await caso('Bia tenta pegar o @ da Ana', 'bia', pegar('bia', 'ana.lima'), false)
await caso('@ com espaço ou maiúscula', 'bia', (d) => update(ref(d), { [`${S}/membros/bia/usuario`]: 'Bia Souza' }), false)
await caso('Secretário não tem @', 'sec', pegar('sec', 'secretario.x'), false)
await caso('Bia grava @ no perfil sem pegar no índice', 'bia', (d) => set(ref(d, `${S}/membros/bia/usuario`), 'bia.outro'), false)
await caso('Ana troca o @ dela', 'ana', (d) => update(ref(d), { [`${U}/ana,lima`]: null, [`${U}/ana,l`]: 'ana', [`${S}/membros/ana/usuario`]: 'ana.l' }), true)
await caso('Bia apaga o @ de outra pessoa', 'bia', (d) => set(ref(d, `${U}/ana,l`), null), false)
await caso('Bia lê o WhatsApp da Ana', 'bia', (d) => get(ref(d, `${S}/contatos/ana/whatsapp`)), false)
await caso('ADM do órgão lê o WhatsApp da Ana', 'adm', (d) => get(ref(d, `${S}/contatos/ana`)), true)
await caso('Bia grava o próprio WhatsApp', 'bia', (d) => set(ref(d, `${S}/contatos/bia/whatsapp`), '+5582988887777'), true)
await caso('WhatsApp fora do formato', 'bia', (d) => set(ref(d, `${S}/contatos/bia/whatsapp`), '9999'), false)
await caso('cadastro pelo convite com @ e WhatsApp', 'novo', (d) => update(ref(d), {
  [`${S}/membros/novo`]: { nome: 'Novo Teste', tipo: 'setor', ativo: true, convite: 'h1', usuario: 'novo.teste' },
  [`${U}/novo,teste`]: 'novo', [`${S}/contatos/novo`]: { email: 'n@x', whatsapp: '+5582977776666' },
  [`${S}/convites/h1/usado`]: true, [`${S}/convites/h1/usado_por`]: 'novo',
}), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
