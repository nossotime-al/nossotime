// Plano da gestão (dono 23/12): ao aprovar, o topo escolhe um secretário e o projeto nasce na pasta dele, que marca as etapas e
// responde à pergunta do Nosso Time. Regras de verdade, no emulador:
//   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-plano-responsavel.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { al: { config: { gabinete_org: 'gab' }, gabinete: { pref: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true } }, planos: { p1: { objetivo: 'Aumentar a vacinação', prazo: 9e12, estado: 'proposta' } } },
    saude: { membros: { sec: { nome: 'S', tipo: 'secretario', ativo: true }, serv: { nome: 'V', tipo: 'setor', ativo: true }, outro: { nome: 'O', tipo: 'setor', ativo: true } } },
  } } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const ok = await f(app('a' + n++, quem)).then(() => true, () => false)
  if (ok !== esperado) falhas++
  console.log(ok === esperado ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const S = 'instituicoes/al/orgaos/saude', G = 'instituicoes/al/orgaos/gab'
const item = (criador, quem, nome) => ({ titulo: 'Mutirão', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', criador, criador_nome: 'P', prazo: 9e12, status: 'aberto', progresso: 0, participantes: { [quem]: { nome, papel: 'destino', adicionado_por: criador, em: 1 } }, responsaveis: { [quem]: nome }, responsavel: quem, responsavel_nome: nome, etapas: { ia: { estado: 'pedida', em: 1 } } })
const plano = (id) => ({ [`${S}/itens/${id}/plano`]: { pid: 'p1', programa: 'p1', inicio: 1, fim_base: 9e12 }, [`${S}/itens/${id}/etapas`]: { cartoes: { c1: { titulo: 'Fase', ordem: 1, etapas: { e1: { texto: 'Comprar as doses', ordem: 1 } } } }, ia: { estado: 'pronto', em: 1, por: 'pref' } } })
await caso('Prefeito cria o projeto na Saúde, com o secretário responsável', 'pref', (d) => update(ref(d), { [`${S}/itens/i1`]: item('pref', 'sec', 'S'), [`${S}/caixa/sec/i1`]: 1 }), true)
await caso('Prefeito aprova o plano (etapas no projeto de lá, plano valendo no Gabinete)', 'pref', (d) => update(ref(d), { ...plano('i1'), [`${G}/planos/p1/programas`]: { p1: { nome: 'x', ordem: 1, itens: { i1: true } } }, [`${G}/planos/p1/fora`]: { i1: 'saude' }, [`${G}/planos/p1/estado`]: 'valendo' }), true)
await caso('Secretário marca a etapa e responde à pergunta', 'sec', (d) => update(ref(d, `${S}/itens/i1`), { 'etapas/cartoes/c1/etapas/e1/feito': { uid: 'sec', nome: 'S', em: 2, prova: { texto: 'Doses compradas' } }, progresso: 100, 'pergunta/resposta': { uid: 'sec', nome: 'S', em: 2, tipo: 'sim' }, status: 'andamento' }), true)
await caso('Prefeito lê o projeto de lá e marca o aviso como visto', 'pref', (d) => get(ref(d, `${S}/itens/i1`)).then(() => update(ref(d, `${S}/itens/i1`), { 'previa/vista': 3 })), true)
await caso('quem não está no projeto não responde por ele', 'outro', (d) => update(ref(d, `${S}/itens/i1`), { 'pergunta/resposta': { uid: 'outro', nome: 'O', em: 2, tipo: 'sim' } }), false)
await caso('Secretário cria projeto sem responsável e depois escolhe um servidor', 'sec', async (d) => {
  const { participantes: _p, responsaveis: _r, responsavel: _u, responsavel_nome: _n, ...sem } = item('sec', 'serv', 'V')
  await update(ref(d), { [`${S}/itens/i2`]: sem })
  await update(ref(d), { [`${S}/itens/i2/responsaveis`]: { serv: 'V' }, [`${S}/itens/i2/responsavel`]: 'serv', [`${S}/itens/i2/responsavel_nome`]: 'V', [`${S}/itens/i2/participantes/serv`]: { nome: 'V', papel: 'destino', adicionado_por: 'sec', em: 1 }, [`${S}/caixa/serv/i2`]: 1 })
}, true)
await caso('Servidor não se põe como responsável no projeto dos outros', 'outro', (d) => update(ref(d), { [`${S}/itens/i2/responsaveis`]: { outro: 'O' } }), false)
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
