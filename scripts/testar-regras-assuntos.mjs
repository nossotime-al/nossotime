/*
 * Trava dos assuntos nos cartões (sugestão 9, dono 14/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-assuntos.mjs"
 * Quem está ativo no órgão cria assunto em nome próprio; só quem criou (ou ADM/Secretário) muda; nunca se apaga;
 * o cartão só aceita assuntos que existem na lista da secretaria.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update, set, get } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed'
const agora = Date.now()
// Ana é ADM; Pedro e Maria são da equipe; Zé está desativado; Rui é de outra secretaria. Pedro mandou o cartão c1 para Maria.
const seed = {
  membros: { ana: { ativo: true, tipo: 'setor', nome: 'Ana', adm: true }, pedro: { ativo: true, tipo: 'setor', nome: 'Pedro' },
    maria: { ativo: true, tipo: 'setor', nome: 'Maria' }, ze: { ativo: false, tipo: 'setor', nome: 'Zé' } },
  itens: { c1: { titulo: 'Responder ofício', tipo: 'chamado', nivel: 'normal', formato: 'simples', criador: 'pedro', prazo: agora + 864e5, status: 'aberto',
    participantes: { maria: { nome: 'Maria', papel: 'destino' } } } },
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
const as = (por, o = {}) => ({ nome: 'Obras', cor: 'ambar', criado_por: por, em: agora, ...o })
const cria = (id, por, o) => (d) => set(ref(d, `${ORG}/assuntos/${id}`), as(por, o))
const noCartao = (v) => (d) => update(ref(d, `${ORG}/itens/c1`), { assuntos: v })

await caso('Maria cria assunto em nome do Pedro', 'maria', cria('obras', 'pedro'), false)
await caso('Rui (de fora) cria assunto', 'rui', cria('obras', 'rui'), false)
await caso('Zé (desativado) cria assunto', 'ze', cria('obras', 'ze'), false)
await caso('Maria cria assunto de uma letra', 'maria', cria('obras', 'maria', { nome: 'O' }), false)
await caso('Maria cria assunto com nome de 31 letras', 'maria', cria('obras', 'maria', { nome: 'x'.repeat(31) }), false)
await caso('Maria cria assunto com cor fora da paleta', 'maria', cria('obras', 'maria', { cor: '#ff0000' }), false)
await caso('Maria cria assunto com campo estranho', 'maria', cria('obras', 'maria', { publico: true }), false)
await caso('Maria cria assunto com data no futuro', 'maria', cria('obras', 'maria', { em: agora + 864e5 }), false)
await caso('Maria põe no cartão um assunto que não existe', 'maria', noCartao({ obras: true }), false)
await caso('Maria cria Obras', 'maria', cria('obras', 'maria'), true)
await caso('Pedro cria Imprensa', 'pedro', cria('imprensa', 'pedro', { nome: 'Imprensa', cor: 'azul' }), true)
await caso('Pedro lê a lista de assuntos', 'pedro', (d) => get(ref(d, `${ORG}/assuntos`)).then((s) => { if (!s.child('obras').exists()) throw new Error('vazio') }), true)
await caso('Rui (de fora) lê a lista de assuntos', 'rui', (d) => get(ref(d, `${ORG}/assuntos`)), false)
await caso('Pedro muda o nome do assunto da Maria', 'pedro', (d) => update(ref(d, `${ORG}/assuntos/obras`), { nome: 'Reformas' }), false)
await caso('Maria passa o assunto para o nome do Pedro', 'maria', (d) => update(ref(d, `${ORG}/assuntos/obras`), { criado_por: 'pedro' }), false)
await caso('Maria apaga o assunto (nunca se apaga)', 'maria', (d) => set(ref(d, `${ORG}/assuntos/obras`), null), false)
await caso('Maria muda a cor do próprio assunto', 'maria', (d) => update(ref(d, `${ORG}/assuntos/obras`), { cor: 'coral' }), true)
await caso('Ana (ADM) arquiva Imprensa', 'ana', (d) => update(ref(d, `${ORG}/assuntos/imprensa`), { arquivado: true }), true)
await caso('Maria põe no cartão o assunto com valor errado', 'maria', noCartao({ obras: 'sim' }), false)
await caso('Rui (de fora) põe assunto no cartão', 'rui', noCartao({ obras: true }), false)
await caso('Maria (está no cartão) põe Obras e Imprensa', 'maria', noCartao({ obras: true, imprensa: true }), true)
await caso('Pedro (criou o cartão) troca para só Obras', 'pedro', (d) => set(ref(d, `${ORG}/itens/c1/assuntos`), { obras: true }), true)
await caso('Maria tira os assuntos do cartão', 'maria', noCartao(null), true)
console.log(falhas ? `${falhas} FALHA(S)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
