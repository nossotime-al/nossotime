// Dono 27/12 (era B2-25): "quando eu mando um comando para a pessoa, a responsabilidade é dela". O comando é fechado por quem recebeu:
// com responsável, só ele; sem responsável, quem foi marcado; quem mandou só fecha o que ficou com ele mesmo. Quem mandou cobra ou comenta.
// Regras de verdade, no emulador:
//   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-responsavel.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const item = (extra = {}) => ({ titulo: 'T', tipo: 'comando', nivel: 'normal', formato: 'simples', criador: 'chefe', prazo: Date.now() + 864e5, status: 'aberto',
  participantes: { resp: { nome: 'R', papel: 'destino', adicionado_por: 'chefe', em: 1 }, outro: { nome: 'O', papel: 'destino', adicionado_por: 'chefe', em: 1 } }, ...extra })
async function semear() {
  await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
    instituicoes: { mcz: { config: { gabinete_org: 'gab' }, orgaos: { semed: {
      membros: { chefe: { nome: 'C', tipo: 'gabinete', ativo: true }, resp: { nome: 'R', tipo: 'setor', ativo: true }, outro: { nome: 'O', tipo: 'setor', ativo: true } },
      itens: { a: item({ responsaveis: { resp: 'R' }, responsavel: 'resp' }), b: item(), c: item({ participantes: null }), d: item({ participantes: { resp: { nome: 'R', papel: 'acompanha', adicionado_por: 'chefe', em: 1 }, outro: { nome: 'O', papel: 'destino', adicionado_por: 'chefe', em: 1 } } }) },
    } } } } }) })
}
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  await semear()
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const fechar = (id, uid) => (d) => update(ref(d, `instituicoes/mcz/orgaos/semed/itens/${id}`), { status: 'resolvido', fechamento: { uid, nome: uid, em: 1, texto: 'feito' } })
await caso('outro marcado fecha comando com responsável', 'outro', fechar('a', 'outro'), false)
await caso('responsável fecha', 'resp', fechar('a', 'resp'), true)
await caso('quem mandou não fecha o comando do responsável', 'chefe', fechar('a', 'chefe'), false)
await caso('quem mandou não fecha o comando sem responsável que mandou para outros', 'chefe', fechar('b', 'chefe'), false)
await caso('quem mandou fecha o comando que ficou com ele mesmo', 'chefe', fechar('c', 'chefe'), true)
await caso('quem só acompanha não fecha', 'resp', fechar('d', 'resp'), false)
await caso('marcado sem responsável fecha', 'outro', fechar('d', 'outro'), true)
await caso('outro marca a parte dele como concluída', 'outro', (d) => update(ref(d, 'instituicoes/mcz/orgaos/semed/itens/a/participantes/outro'), { concluiu: true, justificativa: 'ok' }), true)
await caso('comando antigo sem responsável: marcado fecha', 'outro', fechar('b', 'outro'), true)
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
