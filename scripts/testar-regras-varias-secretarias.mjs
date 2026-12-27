// Dono 27/12 17h09 ("tentei colocar mais de uma pessoa como responsável e não foi"): no projeto da meta entram pessoas de secretarias
// diferentes. Cada uma abre e trabalha no projeto; quem não está nele não vê; quem sai perde o acesso. Regras de verdade, no emulador:
//   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-varias-secretarias.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, update, set } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n), d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub } }); return d }
const m = (nome, tipo, ativo = true) => ({ nome, tipo, ativo })
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ instituicoes: { al: { config: { gabinete_org: 'gab' }, gabinete: { pref: true }, orgaos: {
  gab: { membros: { pref: m('P', 'prefeito'), aju: m('J', 'gabinete_prefeito'), tec: m('T', 'setor'), vic: m('W', 'vice_prefeito') } },
  saude: { membros: { sec: m('S', 'secretario'), serv: m('V', 'setor'), adj: m('A', 'secretario'), ass: m('B', 'assessoria') } },
  edu: { membros: { sed: m('E', 'secretario'), prof: m('R', 'setor'), velho: m('X', 'setor', false) } },
} } } }) })
let n = 0, falhas = 0
async function caso(nome, quem, f, esperado) {
  const ok = await f(app('a' + n++, quem)).then(() => true, () => false)
  if (ok !== esperado) falhas++
  console.log(ok === esperado ? 'OK ' : 'ERRO', nome, '→', ok ? 'leu/gravou' : 'negado')
}
const I = 'instituicoes/al', G = `${I}/orgaos/gab`, item = `${G}/itens/i1`
const p = (nome, org) => ({ nome, papel: 'destino', adicionado_por: 'pref', em: 1, ...(org ? { org } : {}) })
const gente = { sec: p('S', 'saude'), sed: p('E', 'edu') }
const novo = (participantes) => ({ titulo: 'Escola com vacina', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', criador: 'pref', criador_nome: 'P', criador_assinatura: 'P', criado_em: 1, prazo: 9e12, status: 'aberto', progresso: 0,
  participantes, responsaveis: Object.fromEntries(Object.entries(participantes).map(([k, v]) => [k, v.nome])), responsavel: Object.keys(participantes)[0], responsavel_nome: 'S, E' })
const indice = (uid, id = 'i1') => `${I}/projetos_fora/${uid}/${id}`
await caso('Prefeito cria o projeto com a Saúde e a Educação', 'pref', (d) => update(ref(d), { [item]: novo(gente), [`${G}/caixa/pref/i1`]: 1, [indice('sec')]: { org: 'gab', em: 1 }, [indice('sed')]: { org: 'gab', em: 1 } }), true)
await caso('Prefeito põe o projeto na meta', 'pref', (d) => update(ref(d, item), { plano: { pid: 'p1', programa: 'p1', inicio: 1, fim_base: 9e12 } }), true)
for (const u of ['sec', 'sed']) {
  await caso(`${u} acha o projeto na lista`, u, (d) => get(ref(d, `${I}/projetos_fora/${u}`)), true)
  await caso(`${u} abre o projeto`, u, (d) => get(ref(d, item)), true)
}
await caso('Educação põe uma etapa', 'sed', (d) => update(ref(d, item), { 'etapas/cartoes/c1/titulo': 'Etapas', 'etapas/cartoes/c1/ordem': 1, 'etapas/cartoes/c1/etapas/e1': { texto: 'Avisar as escolas', ordem: 1 } }), true)
await caso('Saúde conclui com prova', 'sec', (d) => update(ref(d, item), { 'etapas/cartoes/c1/etapas/e1/feito': { uid: 'sec', nome: 'S', em: 2, prova: { texto: 'Escolas avisadas' } }, progresso: 100, 'registros/r1': { uid: 'sec', nome: 'S', em: 2, tipo: 'etapa', texto: 'x' } }), true)
await caso('quem não está no projeto não abre', 'serv', (d) => get(ref(d, item)), false)
await caso('quem está no projeto não vê os outros do Gabinete', 'sec', (d) => get(ref(d, `${G}/itens`)), false)
await caso('ninguém vê a lista de projetos dos outros', 'sed', (d) => get(ref(d, `${I}/projetos_fora/sec`)), false)
await caso('responsável de fora não encerra o projeto', 'sec', (d) => update(ref(d, item), { status: 'resolvido', fechamento: { uid: 'sec', nome: 'S', em: 3, texto: 'pronto' } }), false)
await caso('responsável de fora não apaga', 'sec', (d) => set(ref(d, item), null), false)
await caso('responsável de fora não chama gente de fora', 'sec', (d) => update(ref(d, item), { 'participantes/prof': p('R', 'edu') }), false)
await caso('ninguém se põe no projeto dos outros', 'prof', (d) => update(ref(d, item), { 'participantes/prof': p('R', 'edu') }), false)
await caso('pessoa desligada da secretaria não entra', 'pref', (d) => update(ref(d, item), { 'participantes/velho': p('X', 'edu') }), false)
await caso('não entra com a secretaria errada', 'pref', (d) => update(ref(d, item), { 'participantes/prof': p('R', 'saude') }), false)
await caso('servidor não grava a lista de ninguém', 'serv', (d) => set(ref(d, indice('prof')), { org: 'gab', em: 1 }), false)
await caso('Saúde avisa a Educação', 'sec', (d) => set(ref(d, `${I}/orgaos/edu/avisos/sed/a1`), { titulo: 'x', texto: 'y', item: 'i1', item_org: 'gab', em: 1 }), true)
await caso('Saúde avisa o Prefeito', 'sec', (d) => set(ref(d, `${G}/avisos/pref/a1`), { titulo: 'x', texto: 'y', item: 'i1', item_org: 'gab', em: 1 }), true)
await caso('não avisa quem não está no projeto', 'sec', (d) => set(ref(d, `${I}/orgaos/edu/avisos/prof/a1`), { titulo: 'x', texto: 'y', item: 'i1', item_org: 'gab', em: 1 }), false)
await caso('Prefeito junta alguém do próprio Gabinete', 'pref', (d) => update(ref(d), { [`${item}/participantes/tec`]: p('T'), [`${item}/responsaveis/tec`]: 'T', [`${G}/caixa/tec/i1`]: 1 }), true)
await caso('Prefeito tira a Educação', 'pref', (d) => update(ref(d), { [`${item}/participantes/sed`]: null, [`${item}/responsaveis/sed`]: null, [indice('sed')]: null }), true)
await caso('quem saiu não abre mais', 'sed', (d) => get(ref(d, item)), false)
// o projeto que mora na Saúde recebe alguém da Educação e alguém do Gabinete
const S = `${I}/orgaos/saude/itens/i2`
await caso('Prefeito cria na Saúde', 'pref', (d) => update(ref(d), { [S]: { ...novo({ sec: p('S') }), plano: { pid: 'p1', programa: 'p1', inicio: 1, fim_base: 9e12 } }, [`${I}/orgaos/saude/caixa/sec/i2`]: 1 }), true)
await caso('e junta a Educação e o Gabinete', 'pref', (d) => update(ref(d), { [`${S}/participantes/prof`]: p('R', 'edu'), [`${S}/participantes/aju`]: p('J', 'gab'), [`${S}/responsaveis`]: { sec: 'S', prof: 'R', aju: 'J' }, [indice('prof', 'i2')]: { org: 'saude', em: 1 }, [indice('aju', 'i2')]: { org: 'saude', em: 1 } }), true)
await caso('o Prefeito não entra como responsável de fora', 'pref', (d) => update(ref(d), { [`${S}/participantes/pref`]: p('P', 'gab'), [`${S}/responsaveis/pref`]: 'P' }), false)
await caso('servidor da Educação abre o projeto da Saúde', 'prof', (d) => get(ref(d, S)), true)
// dono 27/12 17h14: "o gov marca qualquer pessoa do governo, independente de onde esteja e qual a função"; "mesma coisa o prefeito e secretário dentro da sua competência"
const marca = (quem, base, alvo, org) => (d) => update(ref(d, base), { [`participantes/${alvo}`]: { nome: 'x', papel: 'destino', adicionado_por: quem, em: 5, via: 'arroba', ...(org ? { org } : {}) } })
await fetch(`http://localhost:9000/instituicoes/al/orgaos/saude/itens/c1.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ ...novo({ serv: p('V') }), formato: 'simples', criador: 'sec' }) })
await fetch(`http://localhost:9000/instituicoes/al/orgaos/gab/itens/c2.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ ...novo({ tec: p('T') }), formato: 'simples' }) })
const C1 = `${I}/orgaos/saude/itens/c1`, C2 = `${G}/itens/c2`
for (const [alvo, org] of [['aju'], ['vic'], ['sec', 'saude'], ['serv', 'saude'], ['ass', 'saude'], ['sed', 'edu'], ['prof', 'edu']]) await caso(`o Prefeito marca ${alvo} no comando`, 'pref', marca('pref', C2, alvo, org), true)
await caso('o Prefeito marca o Vice num comando da Saúde', 'pref', marca('pref', C1, 'vic', 'gab'), true)
await caso('o Gabinete não marca o Vice', 'aju', marca('aju', S, 'vic', 'gab'), false)
for (const alvo of ['adj', 'ass']) await caso(`o Secretário marca ${alvo}, da secretaria dele`, 'sec', marca('sec', C1, alvo), true)
await caso('o Secretário não marca gente de outra secretaria', 'sec', marca('sec', C1, 'prof', 'edu'), false)
await marca('sec', C1, 'sed')(app('esc', 'sec')).catch(() => 0)
await caso('escondendo de onde a pessoa é, ela não ganha acesso', 'sed', (d) => get(ref(d, C1)), false)
await caso('o Secretário não marca o Prefeito', 'sec', marca('sec', C1, 'pref', 'gab'), false)
await fetch(`http://localhost:9000/instituicoes/al/orgaos/saude/itens/c3.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({ ...novo({ ass: p('B') }), formato: 'simples', criador: 'serv' }) })
await caso('o servidor não marca o Secretário', 'serv', marca('serv', `${I}/orgaos/saude/itens/c3`, 'sec'), false)
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
