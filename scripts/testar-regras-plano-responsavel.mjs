// Plano da gestão (dono 23/12): ao aprovar, o topo escolhe um secretário e o projeto nasce na pasta dele, que marca as etapas e
// responde à pergunta do Nosso Time. Regras de verdade, no emulador:
//   npx firebase-tools emulators:exec --only database --project demo-trava "node scripts/testar-regras-plano-responsavel.mjs"
import { initializeApp } from 'firebase/app'
import { getDatabase, connectDatabaseEmulator, ref, get, update } from 'firebase/database'
const ns = 'demo-trava-default-rtdb'
const app = (n, sub) => { const a = initializeApp({ databaseURL: `http://localhost:9000?ns=${ns}`, projectId: 'demo-trava' }, n); const d = getDatabase(a); connectDatabaseEmulator(d, 'localhost', 9000, { mockUserToken: { sub, email: sub + '@x' } }); return d }
await fetch(`http://localhost:9000/.json?ns=${ns}`, { method: 'PUT', headers: { Authorization: 'Bearer owner' }, body: JSON.stringify({
  instituicoes: { al: { config: { gabinete_org: 'gab' }, gabinete: { pref: true }, orgaos: {
    gab: { membros: { pref: { nome: 'P', tipo: 'prefeito', ativo: true }, vice: { nome: 'I', tipo: 'vice_prefeito', ativo: true }, aju: { nome: 'J', tipo: 'gabinete_prefeito', ativo: true }, tec: { nome: 'T', tipo: 'setor', ativo: true } }, planos: { p1: { objetivo: 'Aumentar a vacinação', prazo: 9e12, estado: 'proposta' } } },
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

// Dono 25/12: o responsável é sempre outra pessoa, só quem criou apaga, quantas pessoas quiser acompanham.
const c = (id, ...p) => [S, 'itens', id, ...p].join('/')
const passa = (id, m, nome, por) => ({ [c(id, 'responsaveis')]: { [m]: nome }, [c(id, 'responsavel')]: m, [c(id, 'responsavel_nome')]: nome, [c(id, 'participantes', m)]: { nome, papel: 'destino', adicionado_por: por, em: 1 }, [`${S}/caixa/${m}/${id}`]: 1 })
const semGente = (criador) => { const { participantes: _p, responsaveis: _r, responsavel: _u, responsavel_nome: _n, ...sem } = item(criador, 'serv', 'V'); return { ...sem, plano: { pid: 'p1', programa: 'p1', inicio: 1, fim_base: 9e12 } } }
await caso('Secretário cria projeto da Central sem responsável', 'sec', (d) => update(ref(d), { [c('i3')]: semGente('sec') }), true)
await caso('quem criou o projeto não vira o responsável dele', 'sec', (d) => update(ref(d), passa('i3', 'sec', 'S', 'sec')), false)
await caso('quem criou escolhe o responsável', 'sec', (d) => update(ref(d), passa('i3', 'serv', 'V', 'sec')), true)
await caso('quem criou troca o responsável, e quem estava sai', 'sec', (d) => update(ref(d), { ...passa('i3', 'outro', 'O', 'sec'), [c('i3', 'participantes', 'serv')]: null }), true)
await caso('quem criou põe alguém para acompanhar', 'sec', (d) => update(ref(d), { [c('i3', 'participantes', 'serv')]: { nome: 'V', papel: 'acompanha', adicionado_por: 'sec', em: 1 }, [`${S}/caixa/serv/i3`]: 1 }), true)
const apaga = (d, uid) => update(ref(d, c('i3')), { status: 'cancelado', cancelamento: { uid, nome: uid, em: 3, texto: 'não vai mais' } })
await caso('o responsável não apaga o projeto', 'outro', (d) => apaga(d, 'outro'), false)
await caso('quem acompanha não apaga o projeto', 'serv', (d) => apaga(d, 'serv'), false)
await caso('Prefeito não apaga o projeto que o secretário criou', 'pref', (d) => apaga(d, 'pref'), false)
await caso('quem criou apaga', 'sec', (d) => apaga(d, 'sec'), true)
await caso('o secretário também não apaga o projeto que o Prefeito criou na pasta dele', 'sec', (d) => update(ref(d, c('i1')), { status: 'cancelado', cancelamento: { uid: 'sec', nome: 'S', em: 3, texto: 'não vai mais' } }), false)
await caso('Prefeito cria no Gabinete, sem responsável', 'pref', (d) => update(ref(d), { [`${G}/itens/i4`]: semGente('pref'), [`${G}/caixa/pref/i4`]: 1 }), true)
await caso('Prefeito passa o projeto para o secretário: ele muda para a secretaria com o mesmo número', 'pref', (d) => update(ref(d), {
  [c('i4')]: { ...semGente('pref'), participantes: { sec: { nome: 'S', papel: 'destino', adicionado_por: 'pref', em: 1 } }, responsaveis: { sec: 'S' }, responsavel: 'sec', responsavel_nome: 'S' },
  [`${S}/caixa/sec/i4`]: 1, ['instituicoes/al/comandos_enviados/pref/i4']: { org: 'saude', titulo: 'Mutirão', em: 1 }, [`${G}/planos/p1/fora/i4`]: 'saude', [`${G}/itens/i4`]: null, [`${G}/caixa/pref/i4`]: null,
}), true)
// 25/12 11h24: vários responsáveis, também da equipe do próprio Gabinete.
const varios = (base, l, por) => ({ [`${base}/responsaveis`]: Object.fromEntries(l), [`${base}/responsavel`]: l[0][0], [`${base}/responsavel_nome`]: l.map((x) => x[1]).join(', '), ...Object.fromEntries(l.map(([id, nome]) => [`${base}/participantes/${id}`, { nome, papel: 'destino', adicionado_por: por, em: 1 }])) })
const caixas = (o, id, l) => Object.fromEntries(l.map(([u]) => [`${o}/caixa/${u}/${id}`, 1]))
const novoCom = (l) => { const i = semGente('pref'); delete i.plano; return { ...i, participantes: Object.fromEntries(l.map(([id, nome]) => [id, { nome, papel: 'destino', adicionado_por: 'pref', em: 1 }])), responsaveis: Object.fromEntries(l), responsavel: l[0][0], responsavel_nome: 'x' } }
const EQ = [['aju', 'J'], ['tec', 'T']]
await caso('Prefeito cria o projeto já com duas pessoas do Gabinete', 'pref', (d) => update(ref(d), { [`${G}/itens/i5`]: novoCom(EQ), ...caixas(G, 'i5', EQ) }), true)
await caso('Prefeito põe o projeto na meta', 'pref', (d) => update(ref(d), { [`${G}/itens/i5/plano`]: { pid: 'p1', programa: 'p1', inicio: 1, fim_base: 9e12 } }), true)
await caso('a pessoa do Gabinete marca o andamento', 'tec', (d) => update(ref(d, `${G}/itens/i5`), { status: 'andamento', progresso: 10 }), true)
// dono 27/12 17h14: "o gov marca qualquer pessoa do governo, independente de qual a função"; "mesma coisa o prefeito"
await caso('o Prefeito põe o Vice como responsável', 'pref', (d) => update(ref(d), varios(`${G}/itens/i5`, [['vice', 'I']], 'pref')), true)
await caso('quem criou não entra junto com os outros', 'pref', (d) => update(ref(d), { [`${G}/itens/i5/responsaveis`]: { aju: 'J', pref: 'P' } }), false)
await caso('Prefeito cria na Saúde com o secretário e o servidor', 'pref', (d) => update(ref(d), { [`${S}/itens/i6`]: novoCom([['sec', 'S'], ['serv', 'V']]), ...caixas(S, 'i6', [['sec', 'S'], ['serv', 'V']]) }), true)
await caso('servidor não chama o Gabinete para um projeto', 'serv', (d) => update(ref(d), { [`${S}/itens/i6/participantes/aju`]: { nome: 'J', papel: 'destino', adicionado_por: 'serv', em: 1 } }), false)
await caso('Secretário escolhe dois servidores', 'sec', (d) => update(ref(d), { [c('i7')]: semGente('sec') }).then(() => update(ref(d), { ...varios(c('i7'), [['serv', 'V'], ['outro', 'O']], 'sec'), ...caixas(S, 'i7', [['serv', 'V'], ['outro', 'O']]) })), true)
// Dono 25/12: a ata por quem ele escolher.
const R = `${S}/reunioes/r1`, reuniao = { assunto: 'Reunião de monitoramento', criador: 'sec', criador_nome: 'S', quando: 5, status: 'agendada', criado_em: 1, participantes: { serv: { nome: 'V', status: 'convidado' } } }
const ata = { ata: { texto: 'Ficou combinado', em: 2, por: 'V', decisoes: { 0: { t: 'Publicar a licitação', quem: 'outro', quem_nome: 'O', prazo: 9e12 } } }, anexos: { 0: { nome: 'foto.jpg', url: 'https://x/f', tipo: 'foto' } }, status: 'encerrada' }
await caso('Secretário marca a reunião e escolhe quem faz a ata', 'sec', (d) => update(ref(d), { [R]: { ...reuniao, ata_de: { id: 'serv', nome: 'V' } } }), true)
await caso('quem faz a ata precisa ser da equipe', 'sec', (d) => update(ref(d, R), { ata_de: { id: 'ninguem', nome: 'N' } }), false)
await caso('quem não foi escolhido não grava a ata', 'outro', (d) => update(ref(d, R), ata), false)
await caso('quem faz a ata não muda o dia da reunião', 'serv', (d) => update(ref(d, R), { quando: 9 }), false)
// dono 27/12 13h20 mudou esta regra: quem faz a ata PODE passar para outra pessoa, mas só da equipe, e quem passou deixa de gravar
await caso('quem faz a ata não passa para quem não é da equipe', 'serv', (d) => update(ref(d, R), { ata_de: { id: 'ninguem', nome: 'N' } }), false)
await caso('quem não faz a ata não toma a tarefa para si', 'outro', (d) => update(ref(d, R), { ata_de: { id: 'outro', nome: 'O' } }), false)
await caso('quem faz a ata passa para outra pessoa da equipe', 'serv', (d) => update(ref(d, R), { ata_de: { id: 'outro', nome: 'O' } }), true)
await caso('quem passou a ata não grava mais', 'serv', (d) => update(ref(d, R), ata), false)
await caso('quem recebeu a ata pode devolver', 'outro', (d) => update(ref(d, R), { ata_de: { id: 'serv', nome: 'V' } }), true)
await caso('não encerra sem ata', 'serv', (d) => update(ref(d, R), { status: 'encerrada' }), false)
await caso('quem faz a ata grava texto, decisões e fotos e encerra', 'serv', (d) => update(ref(d, R), ata), true)
await caso('depois de enviada, a ata não muda mais por quem fez', 'serv', (d) => update(ref(d, R), { 'ata/texto': 'outra coisa' }), false)
await caso('quem chamou manda a decisão e ela fica ligada ao comando', 'sec', (d) => update(ref(d, R), { 'ata/decisoes/0': { t: 'Publicar a licitação', quem: 'outro', quem_nome: 'O', prazo: 9e12, item: 'i9' } }), true)
console.log(falhas ? `${falhas} falha(s)` : 'tudo certo')
process.exit(falhas ? 1 : 0)
