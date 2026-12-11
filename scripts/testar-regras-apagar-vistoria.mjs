// 11/12 (Time em Campo): apagar vistoria só pela função apagarVistoria, com a senha de 6 dígitos.
// Testa no emulador (java -jar firebase-database-emulator.jar --port 9000) que o banco não deixa apagar uma vistoria
// direto do aparelho (nem rascunho, nem publicada, nem o ADM) e que o resto continua igual (criar, editar o próprio
// rascunho, concluir, ADM editar, restaurar da lixeira, lixeira só com o próprio nome).
// Antes: node scripts/regras.mjs e envie firebase/database.rules.json para http://localhost:9000/.settings/rules.json?ns=t
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, set, update, remove } from 'firebase/database'
const ns = 't'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'x' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const V = (owner, status) => ({ owner, status, unit_id: 1, inspected_on: '2026-12-11', inspector: owner, rooms: [{ id: 'r1', name: 'Sala' }] })
const semear = () => fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  orgaos: { semed: {
    usuarios: { ana: { ativo: true, role: 'inspetor' }, bia: { ativo: true, role: 'inspetor' }, adm: { ativo: true, role: 'adm_operacao' }, fora: { ativo: false, role: 'inspetor' } },
    inspecoes: { r_ana: V('ana', 'draft'), r_bia: V('bia', 'draft'), p_ana: V('ana', 'completed') },
  } },
}) })
const B = 'orgaos/semed/inspecoes/'
let n = 0, falhas = 0
async function caso(nome, quem, faz, esperado) {
  await semear()
  const d = app('a' + n++, quem)
  const ok = await faz(d).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
// apagar direto do aparelho: ninguém
await caso('vistoriador apaga o próprio rascunho direto', 'ana', (d) => remove(ref(d, B + 'r_ana')), false)
await caso('vistoriador apaga rascunho de outro direto', 'ana', (d) => remove(ref(d, B + 'r_bia')), false)
await caso('vistoriador apaga a vistoria publicada direto', 'ana', (d) => remove(ref(d, B + 'p_ana')), false)
await caso('ADM apaga a vistoria publicada direto', 'adm', (d) => remove(ref(d, B + 'p_ana')), false)
await caso('ADM apaga rascunho direto', 'adm', (d) => remove(ref(d, B + 'r_bia')), false)
await caso('vistoriador apaga com update(null)', 'ana', (d) => update(ref(d), { [B + 'r_ana']: null }), false)
await caso('vistoriador manda para a lixeira e apaga junto', 'ana', (d) => update(ref(d), { ['orgaos/semed/lixeira/inspecao_r_ana']: { tipo: 'inspecao', titulo: 't', dados: V('ana', 'draft'), excluido_por: 'ana', excluido_em: 1 }, [B + 'r_ana']: null }), false)
// o que continua igual
await caso('vistoriador cria vistoria nova', 'ana', (d) => set(ref(d, B + 'nova'), V('ana', 'draft')), true)
await caso('vistoriador edita o próprio rascunho', 'ana', (d) => set(ref(d, B + 'r_ana'), { ...V('ana', 'draft'), rooms: [{ id: 'r1', name: 'Sala 2' }] }), true)
await caso('vistoriador conclui o próprio rascunho', 'ana', (d) => set(ref(d, B + 'r_ana'), V('ana', 'completed')), true)
await caso('vistoriador mexe na publicada', 'ana', (d) => set(ref(d, B + 'p_ana'), V('ana', 'draft')), false)
await caso('ADM edita a publicada', 'adm', (d) => set(ref(d, B + 'p_ana'), { ...V('ana', 'completed'), inspector: 'Ana' }), true)
await caso('ADM restaura da lixeira', 'adm', (d) => update(ref(d), { [B + 'volta']: V('ana', 'completed') }), true)
await caso('desativado cria vistoria', 'fora', (d) => set(ref(d, B + 'x'), V('fora', 'draft')), false)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
