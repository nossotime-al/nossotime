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
// "A cobrança deu resultado?" (dono 23/12): cada um só as próprias cobranças, sem apagar nem trocar o número cobrado
const cob = { quadro: 'datasus_pni', numero: 'penta', nome: 'Penta', v0: 71, dia: '2026-08-18', em: 1 }, C = (u) => X(`cobrancas_dados/${u}/i1`)
await caso('a pessoa registra a própria cobrança', 'ana', (d) => set(ref(d, C('ana')), cob), true)
await caso('outra pessoa não registra por ela', 'rui', (d) => set(ref(d, X('cobrancas_dados/ana/i2')), cob), false)
await caso('outra pessoa não lê a cobrança', 'rui', (d) => get(ref(d, C('ana'))), false)
await caso('encerrar a própria cobrança', 'ana', (d) => set(ref(d, C('ana')), { ...cob, encerrada_em: 2 }), true)
await caso('não troca de onde o número partiu', 'ana', (d) => set(ref(d, C('ana')), { ...cob, v0: 10 }), false)
await caso('não apaga a cobrança', 'ana', (d) => set(ref(d, C('ana')), null), false)
await caso('campo estranho na cobrança', 'ana', (d) => set(ref(d, X('cobrancas_dados/ana/i3')), { ...cob, nota: 'x' }), false)
await caso('a pessoa lê o próprio resultado', 'ana', (d) => get(ref(d, X('cobrancas_resultado/ana'))), true)
await caso('outra pessoa não lê o resultado', 'rui', (d) => get(ref(d, X('cobrancas_resultado/ana'))), false)
await caso('ninguém grava o resultado pelo app', 'ana', (d) => set(ref(d, X('cobrancas_resultado/ana/i1')), { estado: 'melhorou' }), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
