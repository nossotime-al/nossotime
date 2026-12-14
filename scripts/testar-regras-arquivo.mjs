/*
 * Trava das regras do arquivo (sugestão 10, 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-arquivo.mjs"
 * O histórico guardado lê quem lê o cartão; ninguém do app grava nele (só o robô); no app a marca do cartão
 * só pode ficar como está ou sair (devolvendo o histórico).
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, set, get } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const agora = Date.now()
const regs = { r1: { tipo: 'comentario', texto: 'Olá', uid: 'pedro', nome: 'Pedro', em: agora - 120 * 864e5 } }
const marca = { em: agora - 864e5, fechado_em: agora - 100 * 864e5, entregas: 0 }
const cartao = { titulo: 'Responder ofício', tipo: 'chamado', nivel: 'normal', formato: 'simples', criador: 'pedro', prazo: agora - 130 * 864e5, status: 'resolvido',
  fechamento: { uid: 'maria', nome: 'Maria', em: agora - 100 * 864e5, texto: 'Pronto' }, participantes: { maria: { nome: 'Maria', papel: 'destino' } } }
// Ana é ADM; Pedro mandou c1 para Maria; Rui é de fora; c2 é um cartão comum (sem marca)
const seed = {
  membros: { ana: { ativo: true, tipo: 'setor', nome: 'Ana', adm: true }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' }, maria: { ativo: true, tipo: 'setor', nome: 'Maria' },
    sec: { ativo: true, tipo: 'secretario', nome: 'Sec' }, rui: { ativo: true, tipo: 'setor', nome: 'Rui' } },
  itens: { c1: { ...cartao, arquivado: marca }, c2: { ...cartao, status: 'aberto', fechamento: null } },
  arquivo: { c1: { registros: regs, em: agora - 864e5 } },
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
const ler = (id) => (d) => get(ref(d, `${ORG}/arquivo/${id}`)).then((s) => { if (!s.exists()) throw new Error('vazio') })

await caso('Maria (está no cartão) lê o histórico guardado', 'maria', ler('c1'), true)
await caso('Pedro (mandou) lê o histórico guardado', 'pedro', ler('c1'), true)
await caso('Secretário lê o histórico guardado', 'sec', ler('c1'), true)
await caso('Rui (não está no cartão) lê o histórico guardado', 'rui', ler('c1'), false)
await caso('Maria grava no arquivo', 'maria', (d) => set(ref(d, `${ORG}/arquivo/c1/registros/r2`), { tipo: 'comentario', texto: 'x', uid: 'maria', nome: 'Maria', em: agora }), false)
await caso('Maria apaga o arquivo', 'maria', (d) => set(ref(d, `${ORG}/arquivo/c1`), null), false)
await caso('ADM grava no arquivo (só o robô grava)', 'ana', (d) => set(ref(d, `${ORG}/arquivo/c2`), { registros: regs, em: agora }), false)
await caso('Maria marca um cartão comum como guardado', 'maria', (d) => update(ref(d, `${ORG}/itens/c2`), { arquivado: marca }), false)
await caso('Maria muda a data da marca', 'maria', (d) => update(ref(d, `${ORG}/itens/c1/arquivado`), { fechado_em: agora }), false)
await caso('Maria muda as entregas da marca', 'maria', (d) => update(ref(d, `${ORG}/itens/c1/arquivado`), { entregas: 9 }), false)
await caso('Rui comenta no cartão guardado (não está nele)', 'rui', (d) => update(ref(d, `${ORG}/itens/c1`), { 'registros/r1': regs.r1, arquivado: null }), false)
await caso('Maria comenta e devolve o histórico ao cartão', 'maria', (d) => update(ref(d, `${ORG}/itens/c1`), {
  'registros/r1': regs.r1, 'registros/r5': { tipo: 'comentario', texto: 'Voltei', uid: 'maria', nome: 'Maria', em: agora }, arquivado: null, atualizado_em: agora }), true)
await caso('o histórico guardado continua lá depois de devolver', 'maria', ler('c1'), true)

if (falhas) { console.log(`\n${falhas} caso(s) com erro`); process.exit(1) }
console.log('\ntudo certo')
process.exit(0)
