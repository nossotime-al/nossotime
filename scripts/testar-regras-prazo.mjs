/*
 * Trava do pedido de mais prazo (sugestão 6, dono 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-prazo.mjs"
 * Quem está no comando não muda o prazo: pede, em nome próprio, com justificativa. Quem mandou (ou o chefe) aprova ou nega.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, set } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const IT = `${ORG}/itens/i1`
const DIA = 864e5, P = 1_800_000_000_000
// banco de teste: Bia mandou o comando; Pedro e Luís estão nele; Ana é a secretária; Zé é da secretaria mas está fora
const seed = {
  membros: { ana: { ativo: true, tipo: 'secretario', nome: 'Ana' }, bia: { ativo: true, tipo: 'setor', nome: 'Bia' },
    pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' }, luis: { ativo: true, tipo: 'setor', nome: 'Luís' }, ze: { ativo: true, tipo: 'setor', nome: 'Zé' } },
  itens: { i1: {
    titulo: 'Reformar a quadra', tipo: 'comando', nivel: 'normal', formato: 'simples', criador: 'bia', criador_nome: 'Bia', prazo: P, status: 'aberto',
    participantes: { pedro: { nome: 'Pedro', papel: 'destino', adicionado_por: 'bia', em: 1 }, luis: { nome: 'Luís', papel: 'destino', adicionado_por: 'bia', em: 1 } },
  } },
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
const motivo = 'O fornecedor só entrega as telhas na segunda'
const pedido = (uid, o = {}) => ({ uid, nome: uid, em: 2, de: P, para: P + 3 * DIA, motivo, ...o })
const pede = (uid, o) => (d) => update(ref(d, IT), { 'registros/r1': { tipo: 'prazo_pedido', uid, nome: uid, em: 2, texto: motivo, de: P, para: P + 3 * DIA }, pedido_prazo: pedido(uid, o) })

await caso('Pedro muda o prazo direto', 'pedro', (d) => update(ref(d, IT), { prazo: P + 3 * DIA }), false)
await caso('Zé (fora do comando) pede mais prazo', 'ze', pede('ze'), false)
await caso('Pedro pede em nome da Bia', 'pedro', pede('bia'), false)
await caso('Pedro pede sem justificativa de verdade ("atraso")', 'pedro', pede('pedro', { motivo: 'atraso' }), false)
await caso('Pedro pede uma data antes do prazo', 'pedro', pede('pedro', { para: P - DIA }), false)
await caso('Pedro pede partindo de outro prazo', 'pedro', pede('pedro', { de: P - 5 * DIA }), false)
await caso('Pedro pede mais de 180 dias', 'pedro', pede('pedro', { para: P + 181 * DIA }), false)
await caso('pedido com campo estranho', 'pedro', pede('pedro', { aprovado: true }), false)
await caso('Pedro pede +3 dias com justificativa', 'pedro', pede('pedro'), true)
await caso('Pedro tenta aprovar o próprio pedido', 'pedro', (d) => update(ref(d, IT), { prazo: P + 3 * DIA, pedido_prazo: null }), false)
await caso('Luís apaga o pedido do Pedro', 'luis', (d) => update(ref(d, IT), { pedido_prazo: null }), false)
await caso('Luís troca o pedido do Pedro pelo dele', 'luis', (d) => update(ref(d, IT), { pedido_prazo: pedido('luis') }), false)
await caso('Luís mexe na data do pedido do Pedro', 'luis', (d) => update(ref(d, IT), { 'pedido_prazo/para': P + 9 * DIA }), false)
await caso('Pedro retira o pedido', 'pedro', (d) => update(ref(d, IT), { pedido_prazo: null }), true)
await caso('Pedro pede de novo', 'pedro', pede('pedro'), true)
await caso('Bia (quem mandou) nega', 'bia', (d) => update(ref(d, IT), { pedido_prazo: null }), true)
await caso('Pedro pede outra vez', 'pedro', pede('pedro'), true)
await caso('Bia aprova (o prazo muda)', 'bia', (d) => update(ref(d, IT), { prazo: P + 3 * DIA, pedido_prazo: null }), true)
await caso('Bia edita o prazo direto', 'bia', (d) => update(ref(d, IT), { prazo: P + 5 * DIA }), true)
await caso('Ana (secretária) edita o prazo', 'ana', (d) => update(ref(d, IT), { prazo: P + 6 * DIA }), true)
await caso('Pedro abre um chamado novo com prazo', 'pedro', (d) => set(ref(d, `${ORG}/itens/i2`), { titulo: 'Lâmpada queimada', tipo: 'chamado', nivel: 'normal', formato: 'simples', criador: 'pedro', prazo: P, status: 'aberto' }), true)
await caso('Pedro muda o prazo do chamado que ele abriu', 'pedro', (d) => update(ref(d, `${ORG}/itens/i2`), { prazo: P + DIA }), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
