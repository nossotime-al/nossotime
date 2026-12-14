/*
 * Trava das férias e substituto (sugestão 7, dono 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-ferias.mjs"
 * Só a própria pessoa (ou o ADM) marca as férias; o substituto é outra pessoa, ativa no órgão; no máximo 90 dias;
 * nunca se apaga (Voltei antes / Desmarcar só trazem o último dia para agora).
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, set, get } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const DIA = 864e5, agora = Date.now()
// Ana é ADM; Pedro e Maria são da equipe; Zé está desativado; Rui é de outra secretaria
const seed = {
  membros: { ana: { ativo: true, tipo: 'setor', nome: 'Ana', adm: true }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' },
    maria: { ativo: true, tipo: 'setor', nome: 'Maria' }, ze: { ativo: false, tipo: 'setor', nome: 'Zé' } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }

let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const d = app('a' + n++, quem)
  const ok = await f(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'certo' : 'negado')
}
const fe = (por, o = {}) => ({ de: agora + DIA, ate: agora + 15 * DIA, substituto: 'maria', substituto_nome: 'Maria', por, em: agora, ...o })
const marca = (uid, por, o) => (d) => set(ref(d, `${ORG}/ferias/${uid}`), fe(por, o))

await caso('Maria marca férias no nome do Pedro', 'maria', marca('pedro', 'maria'), false)
await caso('Rui (de fora) marca férias do Pedro', 'rui', marca('pedro', 'rui'), false)
await caso('Pedro põe a si mesmo de substituto', 'pedro', marca('pedro', 'pedro', { substituto: 'pedro' }), false)
await caso('Pedro põe o Zé (desativado) de substituto', 'pedro', marca('pedro', 'pedro', { substituto: 'ze', substituto_nome: 'Zé' }), false)
await caso('Pedro põe alguém de fora de substituto', 'pedro', marca('pedro', 'pedro', { substituto: 'rui', substituto_nome: 'Rui' }), false)
await caso('Pedro marca mais de 90 dias', 'pedro', marca('pedro', 'pedro', { ate: agora + DIA + 90 * DIA }), false)
await caso('Pedro marca o último dia antes do primeiro', 'pedro', marca('pedro', 'pedro', { ate: agora }), false)
await caso('Pedro grava em nome de outro (por)', 'pedro', marca('pedro', 'maria'), false)
await caso('Pedro grava um campo estranho', 'pedro', marca('pedro', 'pedro', { aprovado: true }), false)
await caso('Pedro marca 15 dias com Maria no lugar', 'pedro', marca('pedro', 'pedro'), true)
await caso('Maria lê as férias do órgão (para o selo)', 'maria', (d) => get(ref(d, `${ORG}/ferias`)).then((s) => { if (!s.child('pedro').exists()) throw new Error('vazio') }), true)
await caso('Rui (de fora) lê as férias do órgão', 'rui', (d) => get(ref(d, `${ORG}/ferias`)), false)
await caso('Maria encerra as férias do Pedro', 'maria', (d) => update(ref(d, `${ORG}/ferias/pedro`), { ate: agora, por: 'maria', em: agora }), false)
await caso('Pedro apaga as férias (nunca se apaga)', 'pedro', (d) => set(ref(d, `${ORG}/ferias/pedro`), null), false)
await caso('Pedro desmarca (Desmarcar)', 'pedro', (d) => update(ref(d, `${ORG}/ferias/pedro`), { de: agora - 1000, ate: agora, por: 'pedro', em: agora }), true)
await caso('Ana (ADM) marca as férias do Pedro', 'ana', marca('pedro', 'ana'), true)
await caso('Maria marca as próprias férias com Pedro no lugar', 'maria', marca('maria', 'maria', { substituto: 'pedro', substituto_nome: 'Pedro' }), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
