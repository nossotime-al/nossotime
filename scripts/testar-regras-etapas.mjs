/*
 * Trava das etapas do monitoramento (sugestão 5, dono 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-etapas.mjs"
 * Uma etapa só se conclui com prova (texto de 8 letras ou foto) e em nome de quem conclui; quem está fora do item não mexe.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const IT = `${ORG}/itens/i1`
const ET = 'etapas/cartoes/c1/etapas/e1'
// banco de teste: Ana criou o monitoramento, Pedro está nele, Zé é da secretaria mas não está no item
const seed = {
  membros: { ana: { ativo: true, tipo: 'secretario', nome: 'Ana' }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' }, ze: { ativo: true, tipo: 'setor', nome: 'Zé' } },
  itens: { i1: {
    titulo: 'Vacinação nas escolas', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', criador: 'ana', criador_nome: 'Ana', prazo: 1, status: 'aberto',
    medida: 'pct', pct_parte: true, responsaveis: { ana: 'Ana' }, progresso: 0, participantes: { pedro: { nome: 'Pedro', papel: 'destino', adicionado_por: 'ana', em: 1 } },
    etapas: { ia: { estado: 'pronto', em: 1 }, cartoes: { c1: { titulo: 'Preparação', ordem: 1, etapas: { e1: { texto: 'Receber as doses', ordem: 1 }, e2: { texto: 'Avisar os pais', ordem: 2 } } } } },
  } },
  diligencias: { i1: { titulo: 'Vacinação nas escolas', pct_responsavel: 10, aberta: true, em: 1, ia: { texto: 'Veio assim', em: 1 } } },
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
const feito = (uid, prova) => ({ uid, nome: uid, em: 2, prova })
const conclui = (uid, prova, extra = {}) => (d) => update(ref(d, IT), { [`${ET}/feito`]: feito(uid, prova), progresso: 50, ...extra })

await caso('Pedro conclui sem prova nenhuma', 'pedro', conclui('pedro', {}), false)
await caso('Pedro conclui com texto curto ("ok")', 'pedro', conclui('pedro', { texto: 'ok' }), false)
await caso('Pedro conclui em nome da Ana', 'pedro', conclui('ana', { texto: 'Chegaram 4.200 doses lacradas' }), false)
await caso('Zé (fora do item) conclui com prova', 'ze', conclui('ze', { texto: 'Chegaram 4.200 doses lacradas' }), false)
await caso('Pedro conclui com texto de prova (e a % sobe)', 'pedro', conclui('pedro', { texto: 'Chegaram 4.200 doses lacradas' }), true)
await caso('Pedro conclui a outra com foto', 'pedro', (d) => update(ref(d, IT), { 'etapas/cartoes/c1/etapas/e2/feito': feito('pedro', { anexos: [{ url: 'https://x/f.jpg', nome: 'f.jpg', tipo: 'image/jpeg' }] }), progresso: 100 }), true)
await caso('etapa com campo estranho', 'ana', (d) => update(ref(d, IT), { 'etapas/cartoes/c1/etapas/e3': { texto: 'Algo', ordem: 3, hack: true } }), false)
await caso('Ana põe etapa nova', 'ana', (d) => update(ref(d, IT), { 'etapas/cartoes/c1/etapas/e3': { texto: 'Somar a cobertura', ordem: 3 } }), true)
await caso('Ana desfaz uma etapa', 'ana', (d) => update(ref(d, IT), { [`${ET}/feito`]: null, progresso: 33 }), true)
await caso('estado da IA que não existe', 'ana', (d) => update(ref(d, IT), { 'etapas/ia/estado': 'qualquer' }), false)
// dono 24/12 13h59: "tudo que for usado com IA, se quiser ser alterado, tem que editar"
await caso('Ana muda o texto da etapa', 'ana', (d) => update(ref(d, IT), { [`${ET}/texto`]: 'Receber as 4.200 doses', atualizado_em: 5 }), true)
await caso('Ana muda o nome do cartão', 'ana', (d) => update(ref(d, IT), { 'etapas/cartoes/c1/titulo': 'Antes de começar', atualizado_em: 6 }), true)
await caso('Zé (fora do item) muda o texto da etapa', 'ze', (d) => update(ref(d, IT), { [`${ET}/texto`]: 'Outra coisa' }), false)
const DIL = `${ORG}/diligencias/i1`, avaliacao = { texto: 'Do meu jeito', original: 'Veio assim', em: 1, editado: { por: 'ana', nome: 'Ana', em: 7 } }
await caso('Ana (chefe) muda a avaliação da diligência', 'ana', (d) => update(ref(d, DIL), { ia: avaliacao }), true)
await caso('Pedro (equipe) muda a avaliação da diligência', 'pedro', (d) => update(ref(d, DIL), { ia: { ...avaliacao, texto: 'x' } }), false)
await caso('Ana (chefe) apaga a avaliação', 'ana', (d) => update(ref(d, DIL), { ia: null }), true)
// dono 23/12 21h57: "somente ele, o chefe, pode criar, tem essa autoridade de encerrar"
const fecha = (uid) => (d) => update(ref(d, IT), { status: 'resolvido', fechamento: { uid, nome: uid, em: 3, texto: 'Vacinação concluída' } })
await caso('Pedro (equipe) encerra o projeto', 'pedro', fecha('pedro'), false)
await caso('Pedro cancela o projeto', 'pedro', (d) => update(ref(d, IT), { status: 'cancelado', cancelamento: { uid: 'pedro', nome: 'pedro', em: 3, texto: 'Não precisa mais' } }), false)
await caso('Pedro põe em andamento', 'pedro', (d) => update(ref(d, IT), { status: 'andamento' }), true)
await caso('Ana (chefe) encerra o projeto', 'ana', fecha('ana'), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
