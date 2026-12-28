/*
 * O projeto da meta (dono 28/12), no emulador do banco (nada real):
 *   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-projeto-da-meta.mjs"
 * Quem lança o gasto é um dos responsáveis; o índice só o servidor grava, e a primeira etapa espera quem alimenta o que o Nosso Time não mede;
 * quem conclui é o chefe que criou a meta; a apresentação da reunião é de quem conduz.
 */
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
const ORG = 'instituicoes/mcz/orgaos/semed', IT = `${ORG}/itens/i1`
const gente = (nome, papel = 'destino') => ({ nome, papel, adicionado_por: 'ana', em: 1 })
const item = (indice) => ({ titulo: 'Mutirão', tipo: 'comando', nivel: 'normal', formato: 'monitoramento', criador: 'ana', criador_nome: 'Ana', prazo: 1_900_000_000_000, status: 'andamento', plano: { pid: 'm1', programa: 'p1', financeiro: { id: 'bia', nome: 'Bia' } },
  responsaveis: { bia: 'Bia', pedro: 'Pedro', lia: 'Lia' }, responsavel: 'bia', responsavel_nome: 'Bia, Pedro, Lia', participantes: { bia: gente('Bia'), pedro: gente('Pedro'), lia: gente('Lia'), rui: gente('Rui', 'acompanha') }, indice })
const ix = { pid: 'm1', org: 'semed', de: 'mao', nome: 'Espera', u: '', casas: 0, sentido: 'descer', base: 90, meta: 30, desde: 1, atual: 90 }, meta = (por) => ({ objetivo: 'Baixar a espera', prazo: 19e11, por, em: 1, estado: 'valendo' })
const seed = {
  membros: Object.fromEntries([['ana', 'secretario'], ['caio', 'secretario'], ['foi', 'secretario'], ['bia', 'setor'], ['pedro', 'setor'], ['lia', 'setor'], ['rui', 'setor']].map(([u, tipo]) => [u, { ativo: u !== 'foi', tipo, nome: u }])),
  planos: { m1: meta('ana'), m2: meta('ana'), m3: meta('foi') }, itens: { i1: item(ix), i2: item({ ...ix, quem: { id: 'lia', nome: 'Lia' } }) },
  reunioes: { r1: { assunto: 'Primeira', quando: 19e11, criador: 'ana', status: 'agendada', meta: 'm1', ata_de: { id: 'pedro', nome: 'Pedro' }, participantes: { pedro: { nome: 'Pedro', status: 'aceito' }, bia: { nome: 'Bia', status: 'aceito' } } } },
}
const r = await fetch(`http://localhost:9000/${ORG}.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify(seed) })
if (!r.ok) { console.log('ERRO ao montar o banco de teste', r.status); process.exit(1) }
let n = 0, falhas = 0
async function caso(nome, quem, mud, esperado, onde = IT) {
  const ok = await update(ref(app('a' + n++, quem), onde), mud).then(() => true, () => false), certo = ok === esperado
  if (!certo) falhas++
  console.log(certo ? 'OK ' : 'ERRO', nome, '→', ok ? 'gravou' : 'negado')
}
const gasto = (uid, x = {}) => ({ v: 1200, t: 'Transporte da equipe', em: 5, posto_em: 6, uid, nome: uid, ...x })
await caso('a responsável financeira lança o gasto', 'bia', { 'gastos/g1': gasto('bia') }, true)
await caso('outro responsável não lança', 'pedro', { 'gastos/g2': gasto('pedro') }, false)
await caso('nem o chefe lança no lugar dela', 'ana', { 'gastos/g2': gasto('ana') }, false)
await caso('não lança em nome de outra pessoa', 'bia', { 'gastos/g2': gasto('pedro') }, false)
await caso('gasto zerado', 'bia', { 'gastos/g2': gasto('bia', { v: 0 }) }, false)
await caso('gasto sem dizer em quê', 'bia', { 'gastos/g2': gasto('bia', { t: '' }) }, false)
await caso('tira o que lançou errado, sem sumir', 'bia', { 'gastos/g1/tirado': { em: 9, uid: 'bia' } }, true)
await caso('financeiro que não é responsável', 'ana', { 'plano/financeiro': { id: 'rui', nome: 'Rui' } }, false)
await caso('responsável não se escolhe financeiro sozinho', 'pedro', { 'plano/financeiro': { id: 'pedro', nome: 'Pedro' } }, false)
await caso('o chefe troca para outro responsável', 'ana', { 'plano/financeiro': { id: 'lia', nome: 'Lia' } }, true)
await caso('agora é a Lia que lança', 'lia', { 'gastos/g3': gasto('lia') }, true)

await caso('ninguém muda o índice por fora', 'ana', { 'indice/atual': 20 }, false)
await caso('nem o responsável', 'pedro', { 'indice/quem': { id: 'pedro', nome: 'Pedro' } }, false)
await caso('nem apaga o índice', 'ana', { indice: null }, false)
const etapa = { 'etapas/cartoes/c1': { titulo: 'Horários', ordem: 1, etapas: { a: { texto: 'Abrir a agenda', ordem: 1, de: 'bia', criado_por: 'bia' } } } }
await caso('sem quem alimente o índice, a primeira etapa não nasce', 'ana', etapa, false)
await caso('com a pessoa escolhida, nasce', 'ana', etapa, true, `${ORG}/itens/i2`)

const fim = (por) => ({ estado: 'concluida', conclusao: { res: 'cumprida', quando: 2, em: 3, por, quem: por, texto: 'De 90 para 28 dias.', desde: 1, prazo: 9, hoje: '28', alvo: 'meta 30' } })
await caso('outro chefe não conclui a meta de quem criou', 'caio', fim('caio'), false, `${ORG}/planos/m2`)
await caso('quem criou conclui', 'ana', fim('ana'), true, `${ORG}/planos/m2`)
await caso('quem criou saiu do cargo: o chefe de agora conclui', 'caio', fim('caio'), true, `${ORG}/planos/m3`)

const ap = (por, telas = { 0: { tipo: 'capa', t: 'Menos espera', b: 'Até março.' }, 1: { tipo: 'lista', t: 'O que vamos fazer', l: ['Abrir à noite'] } }) => ({ apresentacao: { em: 5, por, nome: por, primeira: true, telas } }), R = `${ORG}/reunioes/r1`
await caso('quem chamou guarda a apresentação', 'ana', ap('ana'), true, R)
await caso('quem faz a ata muda', 'pedro', ap('pedro'), true, R)
await caso('outro chefe muda', 'caio', ap('caio'), true, R)
await caso('convidado não muda', 'bia', ap('bia'), false, R)
await caso('tela de tipo que não existe', 'ana', ap('ana', { 0: { tipo: 'foto', t: 'x' } }), false, R)
await caso('texto comprido demais', 'ana', ap('ana', { 0: { tipo: 'texto', t: 'x'.repeat(141) } }), false, R)
await caso('apresentação sem telas', 'ana', ap('ana', null), false, R)
console.log(falhas ? `\n${falhas} regra(s) erradas.` : '\nProjeto da meta: todas as regras certas.')
process.exit(falhas ? 1 : 0)
