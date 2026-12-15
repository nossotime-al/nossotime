/*
 * Trava do celular dos avisos dos robôs (dono 15/12), no emulador do banco (nada real; números de mentira):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-dono-avisos.mjs"
 * Só o dono de verdade (e-mail confirmado) lê e grava; não deixa apagar, esvaziar nem pôr número que não seja celular;
 * o último aviso é só do servidor.
 */
import { readFileSync } from 'node:fs'
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set, remove } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const DONO = 'bene.jr84@gmail.com'
const quem = {
  dono: { sub: 'dono', email: DONO, email_verified: true },
  donoSemConfirmar: { sub: 'dono', email: DONO, email_verified: false },
  outro: { sub: 'outro', email: 'outro@x', email_verified: true },
}
const app = (n, q) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, q ? { mockUserToken: quem[q] } : undefined); return d }
await fetch(`http://localhost:9000/.settings/rules.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: readFileSync('firebase/database.rules.json', 'utf8') })
const semear = () => fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' },
  body: JSON.stringify({ dono_avisos: { whatsapp: '+5582900001111', ultimo: { em: 1, titulo: 'Coleta', ok: true } } }) })
const W = 'dono_avisos/whatsapp'
let n = 0, falhas = 0
async function caso(nome, q, f, esperado) {
  await semear()
  const d = app('a' + n++, q)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'sim' : 'negado')
}
await caso('dono lê o celular e o último aviso', 'dono', (d) => get(ref(d, 'dono_avisos')), true)
await caso('dono grava celular válido', 'dono', (d) => set(ref(d, W), '+5511900002222'), true)
await caso('dono grava telefone fixo (sem o 9)', 'dono', (d) => set(ref(d, W), '+558232221111'), false)
await caso('dono grava número sem +55', 'dono', (d) => set(ref(d, W), '82900001111'), false)
await caso('dono grava vazio', 'dono', (d) => set(ref(d, W), ''), false)
await caso('dono apaga o celular', 'dono', (d) => remove(ref(d, W)), false)
await caso('dono apaga tudo de uma vez', 'dono', (d) => remove(ref(d, 'dono_avisos')), false)
await caso('dono escreve o último aviso', 'dono', (d) => set(ref(d, 'dono_avisos/ultimo'), { em: 2, titulo: 'x', ok: true }), false)
await caso('dono põe outro campo', 'dono', (d) => set(ref(d, 'dono_avisos/extra'), 'x'), false)
await caso('dono sem e-mail confirmado lê', 'donoSemConfirmar', (d) => get(ref(d, 'dono_avisos')), false)
await caso('dono sem e-mail confirmado grava', 'donoSemConfirmar', (d) => set(ref(d, W), '+5511900002222'), false)
await caso('outra pessoa lê', 'outro', (d) => get(ref(d, W)), false)
await caso('outra pessoa grava', 'outro', (d) => set(ref(d, W), '+5511900002222'), false)
await caso('sem entrar, lê', null, (d) => get(ref(d, 'dono_avisos')), false)
console.log(falhas ? `${falhas} falha(s)` : 'Tudo certo'); process.exit(falhas ? 1 : 0)
