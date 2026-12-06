// B2-25: comando com responsável só é fechado como resolvido pelo responsável ou por quem criou.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const item = (extra = {}) => ({ titulo: 'T', tipo: 'comando', nivel: 'normal', formato: 'simples', criador: 'chefe', prazo: Date.now() + 864e5, status: 'aberto',
  participantes: { resp: { nome: 'R', papel: 'destino', adicionado_por: 'chefe', em: 1 }, outro: { nome: 'O', papel: 'destino', adicionado_por: 'chefe', em: 1 } }, ...extra })
async function semear() {
  await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
    instituicoes: { mcz: { config: { gabinete_org: 'gab' }, orgaos: { semed: {
      membros: { chefe: { nome: 'C', tipo: 'gabinete', ativo: true }, resp: { nome: 'R', tipo: 'setor', ativo: true }, outro: { nome: 'O', tipo: 'setor', ativo: true } },
      itens: { a: item({ responsaveis: { resp: 'R' }, responsavel: 'resp' }), b: item() },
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
await caso('quem criou fecha', 'chefe', fechar('a', 'chefe'), true)
await caso('outro marca a parte dele como concluída', 'outro', (d) => update(ref(d, 'instituicoes/mcz/orgaos/semed/itens/a/participantes/outro'), { concluiu: true, justificativa: 'ok' }), true)
await caso('comando antigo sem responsável: marcado fecha', 'outro', fechar('b', 'outro'), true)
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
