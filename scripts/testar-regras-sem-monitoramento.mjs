/*
 * Trava "monitoramento virou meta" (dono 27/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-sem-monitoramento.mjs"
 * Dono: "retire a função criar monitoramento do app para todos os perfis! Essa função virou meta". Ninguém sem Central cria
 * monitoramento ou obra, por caminho nenhum; quem tem Central só cria o projeto da meta. Os que já existem continuam andando.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const seed = {
  membros: { sec: { ativo: true, tipo: 'secretario', nome: 'Sec' }, gab: { ativo: true, tipo: 'gabinete', nome: 'Gab' }, ass: { ativo: true, tipo: 'assessoria', nome: 'Ass' }, serv: { ativo: true, tipo: 'setor', nome: 'Serv' } },
  itens: { velho: { titulo: 'Monitoramento antigo', tipo: 'chamado', nivel: 'normal', formato: 'monitoramento', criador: 'serv', criador_nome: 'Serv', prazo: 1, status: 'aberto', medida: 'pct', pct_parte: true, progresso: 0 } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const novo = (quem, formato, tipo = 'comando') => ({ titulo: 'Acompanhar a reforma', tipo, nivel: 'normal', formato, criador: quem, criador_nome: quem, prazo: 9e12, status: 'aberto', criado_em: 1, atualizado_em: 1,
  ...(formato !== 'simples' ? { medida: 'pct', pct_parte: true, progresso: 0 } : {}) })
const cria = (quem, formato, id, tipo) => (d) => set(ref(d, `${ORG}/itens/${id}`), novo(quem, formato, tipo))

await caso('servidor cria monitoramento', 'serv', cria('serv', 'monitoramento', 'n1', 'chamado'), false)
await caso('servidor cria obra', 'serv', cria('serv', 'obra', 'n2', 'chamado'), false)
await caso('assessoria cria monitoramento', 'ass', cria('ass', 'monitoramento', 'n3'), false)
await caso('assessoria cria obra', 'ass', cria('ass', 'obra', 'n4'), false)
await caso('servidor cria tarefa comum', 'serv', cria('serv', 'simples', 'n5', 'chamado'), true)
await caso('assessoria cria comando comum', 'ass', cria('ass', 'simples', 'n6'), true)
await caso('secretário cria o projeto da meta (Central)', 'sec', cria('sec', 'monitoramento', 'n7'), true)
await caso('gabinete cria a obra da meta (Central)', 'gab', cria('gab', 'obra', 'n8'), true)
await caso('servidor transforma a tarefa dele em monitoramento', 'serv', (d) => update(ref(d, `${ORG}/itens/n5`), { formato: 'monitoramento' }), false)
await caso('secretário troca o formato de um cartão', 'sec', (d) => update(ref(d, `${ORG}/itens/n7`), { formato: 'simples' }), false)
await caso('o monitoramento que já existia continua andando', 'serv', (d) => update(ref(d, `${ORG}/itens/velho`), { progresso: 10 }), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
