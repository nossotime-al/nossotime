// B3-04: testa no emulador (java -jar firebase-database-emulator.jar --port 9000) as regras dos formulários das equipes.
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, set } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  orgaos: { sms: { config: { instituicao: 'mcz' }, usuarios: {
    agente: { ativo: true, role: 'inspetor', modulos: { inspecao: false, abrir: false, resolver: false }, formularios: { dengue: true } },
    outro: { ativo: true, role: 'inspetor' },
    adm: { ativo: true, role: 'adm_operacao' },
  } } },
  instituicoes: { mcz: { orgaos: { sms: { membros: { sec: { ativo: true, tipo: 'secretario' }, serv: { ativo: true, tipo: 'setor' } } } } } },
}) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const R = 'orgaos/sms/formularios_respostas'
const resp = (por, form = 'dengue') => ({ form, por, em: Date.now(), r: { focos: 2 }, entrada: { lat: 1, lng: 2, em: 1, foto: { url: 'u', path: 'p' } } })
await caso('agente envia o formulário liberado', 'agente', (d) => set(ref(d, `${R}/dengue/r1`), resp('agente')), true)
await caso('agente envia formulário NÃO liberado', 'agente', (d) => set(ref(d, `${R}/visa/r2`), resp('agente', 'visa')), false)
await caso('agente envia em nome de outro', 'agente', (d) => set(ref(d, `${R}/dengue/r3`), resp('outro')), false)
await caso('agente envia sem foto de entrada', 'agente', (d) => set(ref(d, `${R}/dengue/r4`), { form: 'dengue', por: 'agente', em: 1, r: { a: 1 } }), false)
await caso('agente muda resposta já enviada', 'agente', (d) => set(ref(d, `${R}/dengue/r1/r/focos`), 9), false)
await caso('outra pessoa sem o formulário', 'outro', (d) => set(ref(d, `${R}/dengue/r5`), resp('outro')), false)
await caso('ADM do Time Operação envia qualquer um', 'adm', (d) => set(ref(d, `${R}/visa/r6`), resp('adm', 'visa')), true)
await caso('Secretário lê os dados', 'sec', (d) => get(ref(d, R)), true)
await caso('Servidor do Nosso Time não lê', 'serv', (d) => get(ref(d, R)), false)
await caso('estranho não lê', 'x', (d) => get(ref(d, R)), false)
await caso('agente cria modelo de formulário', 'agente', (d) => set(ref(d, 'orgaos/sms/formularios_modelos/f1'), { nome: 'x' }), false)
await caso('ADM cria modelo de formulário', 'adm', (d) => set(ref(d, 'orgaos/sms/formularios_modelos/f1'), { nome: 'x', perguntas: [] }), true)
await caso('agente lê os modelos', 'agente', (d) => get(ref(d, 'orgaos/sms/formularios_modelos')), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'Tudo certo.')
process.exit(falhas ? 1 : 0)
