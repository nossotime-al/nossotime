/*
 * Trava da leitura dos dados públicos (dono 23/12, Modelo A), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-leitura.mjs"
 * Leitura e histórico: quem está logado lê, ninguém grava pelo app. "Última visita": cada pessoa só a dela.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
let n = 0, falhas = 0
const banco = (sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, 'a' + n++); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, sub ? { mockUserToken: { sub } } : {}); return d }
async function caso(nome, quem, f, esperado) {
  const ok = await f(banco(quem)).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const X = (p) => `instituicoes_extensoes/mcz/${p}`
const v = { dia: '2026-12-23', v: { bcg: 83.5 } }
await caso('logado lê a leitura', 'ana', (d) => get(ref(d, X('indicadores_leitura/educacao'))), true)
await caso('sem login não lê a leitura', '', (d) => get(ref(d, X('indicadores_leitura/educacao'))), false)
await caso('logado não grava a leitura', 'ana', (d) => set(ref(d, X('indicadores_leitura/educacao')), { em: 1 }), false)
await caso('logado não grava o histórico', 'ana', (d) => set(ref(d, X('indicadores_historico/educacao/2026-12-23')), { em: 1 }), false)
await caso('a pessoa grava a própria visita', 'ana', (d) => set(ref(d, X('visitas_dados/ana/datasus_pni')), v), true)
await caso('com a visita anterior', 'ana', (d) => set(ref(d, X('visitas_dados/ana/datasus_pni')), { ...v, ant: { dia: '2026-12-10', v: { bcg: 85 } } }), true)
await caso('a pessoa lê a própria visita', 'ana', (d) => get(ref(d, X('visitas_dados/ana/datasus_pni'))), true)
await caso('outra pessoa não lê a visita', 'rui', (d) => get(ref(d, X('visitas_dados/ana/datasus_pni'))), false)
await caso('outra pessoa não grava a visita', 'rui', (d) => set(ref(d, X('visitas_dados/ana/datasus_pni')), v), false)
await caso('texto no lugar do número', 'ana', (d) => set(ref(d, X('visitas_dados/ana/datasus_pni')), { dia: '2026-12-23', v: { bcg: 'x' } }), false)
await caso('campo estranho na visita', 'ana', (d) => set(ref(d, X('visitas_dados/ana/datasus_pni')), { ...v, nota: 'x' }), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
