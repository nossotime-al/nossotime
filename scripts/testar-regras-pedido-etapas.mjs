/*
 * Trava do pedido de etapas no comando (dono 27/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-pedido-etapas.mjs"
 * Quem recebeu pede, em nome próprio; quem mandou (ou o chefe) aprova ou nega. Ninguém que recebeu põe, muda ou tira etapa sozinho.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed', IT = `${ORG}/itens/i1`, DIA = 864e5, P = 1_800_000_000_000
const gente = (nome, papel) => ({ nome, papel, adicionado_por: 'bia', em: 1 })
// banco de teste: Bia mandou o comando; Pedro e Luís estão nele; Rui só acompanha; Ana é a secretária; Zé está fora
const seed = {
  membros: Object.fromEntries([['ana', 'secretario'], ['bia', 'setor'], ['pedro', 'setor'], ['luis', 'setor'], ['rui', 'setor'], ['ze', 'setor']].map(([u, tipo]) => [u, { ativo: true, tipo, nome: u }])),
  itens: { i1: { titulo: 'Reformar a quadra', tipo: 'comando', nivel: 'normal', formato: 'simples', criador: 'bia', criador_nome: 'Bia', prazo: P, status: 'aberto',
    participantes: { pedro: gente('Pedro', 'destino'), luis: gente('Luís', 'destino'), rui: gente('Rui', 'acompanha') } } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, mud, esperado) {
  const ok = await update(ref(app('a' + n++, quem), IT), mud).then(() => true, () => false)
  const certo = ok === esperado; if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const ETS = { e1: { texto: 'Medir a quadra', ordem: 1, prazo: P - 2 * DIA }, e2: { texto: 'Comprar o piso', ordem: 2 } }
const pede = (uid, o = {}) => ({ pedido_etapas: { uid, nome: uid, em: 2, etapas: ETS, ...o }, 'registros/r1': { tipo: 'etapas_pedidas', uid, nome: uid, em: 2, texto: 'x' } })
const aprova = { pedido_etapas: null, progresso: 0, 'etapas/cartoes/pedido': { titulo: 'Etapas', ordem: 1, etapas: { e1: { ...ETS.e1, criado_por: 'pedro' }, e2: { ...ETS.e2, criado_por: 'pedro' } } } }
const E1 = 'etapas/cartoes/pedido/etapas/e1', feito = (uid, prova) => ({ [`${E1}/feito`]: { uid, nome: uid, em: 3, prova }, progresso: 50 })

await caso('Pedro põe as etapas direto, sem pedir', 'pedro', aprova, false)
await caso('Zé (fora do comando) pede etapas', 'ze', pede('ze'), false)
await caso('Rui (só acompanha) pede etapas', 'rui', pede('rui'), false)
await caso('Pedro pede em nome do Luís', 'pedro', pede('luis'), false)
await caso('Pedro pede com uma etapa só', 'pedro', pede('pedro', { etapas: { e1: ETS.e1 } }), false)
await caso('Pedro pede etapa depois do prazo do comando', 'pedro', pede('pedro', { etapas: { ...ETS, e2: { ...ETS.e2, prazo: P + DIA } } }), false)
await caso('pedido com campo estranho', 'pedro', pede('pedro', { aprovado: true }), false)
await caso('Pedro pede para fazer em etapas', 'pedro', pede('pedro'), true)
await caso('Pedro aprova o próprio pedido', 'pedro', aprova, false)
await caso('Luís aprova o pedido do Pedro', 'luis', aprova, false)
await caso('Luís apaga o pedido do Pedro', 'luis', { pedido_etapas: null }, false)
await caso('Luís troca o pedido do Pedro', 'luis', pede('luis'), false)
await caso('Pedro retira o pedido', 'pedro', { pedido_etapas: null }, true)
await caso('Pedro pede de novo', 'pedro', pede('pedro'), true)
await caso('Bia (quem mandou) nega', 'bia', { pedido_etapas: null }, true)
await caso('Pedro pede mais uma vez', 'pedro', pede('pedro'), true)
await caso('Bia aprova e as etapas entram', 'bia', aprova, true)
await caso('Pedro põe outra etapa depois de aprovado', 'pedro', { 'etapas/cartoes/pedido/etapas/e3': { texto: 'Mais uma', ordem: 3 } }, false)
await caso('Pedro muda o texto da etapa aprovada', 'pedro', { [`${E1}/texto`]: 'Outra coisa' }, false)
await caso('Pedro muda o dia da etapa aprovada', 'pedro', { [`${E1}/prazo`]: P }, false)
await caso('Pedro tira todas as etapas', 'pedro', { etapas: null }, false)
await caso('Pedro conclui a etapa sem prova', 'pedro', feito('pedro', {}), false)
await caso('Pedro conclui a etapa com uma frase', 'pedro', feito('pedro', { texto: 'Quadra medida: 18 por 32 metros' }), true)
await caso('Ana (chefe) muda o texto de uma etapa', 'ana', { 'etapas/cartoes/pedido/etapas/e2/texto': 'Comprar o piso novo' }, true)
await caso('Bia põe mais uma etapa', 'bia', { 'etapas/cartoes/pedido/etapas/e3': { texto: 'Pintar as linhas', ordem: 3 } }, true)
// dono 27/12: o formato não muda mais pelo app; o teste troca direto no banco de teste
await fetch(`http://localhost:9000/${IT}/formato.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify('monitoramento') })
await caso('no monitoramento nada mudou: a equipe põe etapa', 'pedro', { 'etapas/cartoes/pedido/etapas/e4': { texto: 'Limpar', ordem: 4 } }, true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
