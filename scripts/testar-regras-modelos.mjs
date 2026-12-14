/*
 * Trava dos Modelos de Comando (sugestão 4, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-modelos.mjs"
 * Cada pessoa lê e grava só os próprios modelos; modelo sem nome, com urgência estranha ou prazo absurdo é recusado.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, update, remove, increment } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const P = (uid, id = 'm1') => `modelos_comando/${uid}/mcz/semed/${id}`
const bom = { nome: 'Frequência do mês', titulo: 'Enviar a frequência escolar', nivel: 'normal', formato: 'simples', destinos: ['d1', 'd2'], dias: 5, hora: '17:00', repetir: 'mes', criado_em: 1 }
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
await caso('Ana guarda um modelo', 'ana', (d) => set(ref(d, P('ana')), bom), true)
await caso('Ana lê os próprios modelos', 'ana', (d) => get(ref(d, 'modelos_comando/ana')), true)
await caso('Ana marca que usou o modelo', 'ana', (d) => update(ref(d, P('ana')), { usos: increment(1), usado_em: 2 }), true)
await caso('Bia lê os modelos da Ana', 'bia', (d) => get(ref(d, 'modelos_comando/ana')), false)
await caso('Bia grava um modelo na lista da Ana', 'bia', (d) => set(ref(d, P('ana', 'm2')), bom), false)
await caso('Bia apaga um modelo da Ana', 'bia', (d) => remove(ref(d, P('ana'))), false)
await caso('modelo sem nome', 'ana', (d) => set(ref(d, P('ana', 'm3')), { ...bom, nome: '' }), false)
await caso('modelo com urgência que não existe', 'ana', (d) => set(ref(d, P('ana', 'm4')), { ...bom, nivel: 'altissima' }), false)
await caso('modelo com prazo de mais de um ano', 'ana', (d) => set(ref(d, P('ana', 'm5')), { ...bom, dias: 900 }), false)
await caso('modelo com hora errada', 'ana', (d) => set(ref(d, P('ana', 'm6')), { ...bom, hora: '25:99' }), false)
await caso('Ana apaga (arquiva) o próprio modelo', 'ana', (d) => update(ref(d, P('ana')), { arquivado_em: 3 }), true)
await caso('Bia arquiva um modelo da Ana', 'bia', (d) => update(ref(d, P('ana')), { arquivado_em: 4 }), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
