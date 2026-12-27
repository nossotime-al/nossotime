/* Teste de verdade do Timi com a Meta (dono 26/12: "vamos configurar primeiro o Timi"). Usa a chave MUSE_CHAVE dos segredos do GitHub.
 * Passa pelo mesmo código do app (comandoVoz + ia), com pessoas inventadas e sem tocar no banco, nem publicar nada. Só a Meta é chamada.
 * Confere resposta, ensino, ações e criação (dono 26/12 23h24 a 23h41).
 * Rodar: MUSE_CHAVE=... node functions/testar-timi-real.js (ou o workflow "Testar o Timi com a Meta") */
// 26/12 23h53: nova rodada depois da regra de redigir sempre o texto da cobrança.
const Module = require('module')

if (!process.env.MUSE_CHAVE) {
  console.log('::notice title=Timi::SEM CHAVE: falta salvar o segredo MUSE_CHAVE no GitHub.')
  process.exit(0)
}
const banco = new Map()
const ref = (p) => ({
  get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }),
  set: async (v) => { banco.set(p, v) },
  child: (c) => ref(`${p}/${c}`),
  transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) },
})
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined },
  'adm-zip': function AdmZip() {},
  yauzl: {},
  '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) { return Object.prototype.hasOwnProperty.call(falsos, pedido) ? falsos[pedido] : carregar.call(this, pedido, ...resto) }

banco.set('instituicoes/teste/gabinete/x', true) // quem pede no teste é um gabinete inventado
// a reserva fica desligada aqui: se a Meta falhar, o teste tem que mostrar o motivo
process.env.GEMINI_CHAVE = 'desligada'
let daMeta = ''
const buscar = global.fetch
global.fetch = async (url, op) => {
  if (!String(url).startsWith('https://api.meta.ai/')) return { ok: false, status: 503, json: async () => ({ error: { message: 'reserva desligada no teste' } }) }
  const r = await buscar(url, op)
  if (!r.ok) daMeta = `HTTP ${r.status}: ${(await r.clone().text()).slice(0, 400)}`
  return r
}

const { comLimite } = require('./ia')
const { comandoVoz } = require('./comandoVoz')
const pessoas = [{ id: 'p1', nome: 'Ana Souza', cargo: 'Diretora de Saúde' }, { id: 'p2', nome: 'Carlos Lima', cargo: 'Diretor de Obras' }]
;(async () => {
  const inicio = Date.now()
  const r = await comandoVoz({ u: { email: 'teste@example.com', email_verified: true, uid: 'x' }, inst: 'teste', org: 'o1', comLimite,
    corpo: { pessoas, texto: 'Pede para a Ana levantar o estoque de vacinas dos postos até sexta-feira às 18 horas, é urgente.' } })
  // o assessor: explica um botão, acha o que está com alguém e não faz o que não é dele
  const D = 864e5, em = (d) => new Date(Date.now() + d * D).toLocaleDateString('pt-BR')
  const timi = { cargo: 'Secretário(a) de Saúde', config: 'cor: agora "Meia-noite e ouro". Opções: marinho = Meia-noite e ouro; esmeralda = Grafite esmeralda; vinho = Vinho\nsom dos avisos: ligado\ntelas de Configurações: senha = Trocar a senha',
    fatos: 'Nome: João\nRECEBEU (comandos e tarefas que estão com a pessoa): 2 em aberto: 0 atrasados, 1 vencem hoje, 1 urgentes. Quem mandou: Paulo Dantas (Prefeito) 2.\nMANDOU (os que a pessoa criou): 3 em aberto: 1 atrasados, 0 vencem hoje, 0 urgentes. Com quem estão: Carlos Lima 2; Ana Souza 1.\nCOBRANÇAS esperando resposta da pessoa: nenhum\nREUNIÕES da pessoa: 1 pela frente, 0 hoje, 1 esperando a resposta dela, 4 no total.',
    reunioes: [{ id: 'r1', linha: `Fila de cirurgias | ${em(2)}, 10:00 | Gabinete | chamada por Paulo Dantas | a pessoa: ainda não respondeu | participam: Paulo Dantas, Ana Souza` }], lembretes: [{ id: 'l1', linha: `Ligar para o Conselho | ${em(1)}` }], ajuda: 'COMO FAZER\nComo mandar um comando: Diga ao Timi para quem é, o que precisa ser feito e até quando. Ele monta, você confere e toca em Enviar. Pelo formulário: Timi, botão +, Formulário.\nComo fazer um monitoramento: Peça ao Timi: "monitorar a reforma da escola, com o Carlos, até dia 30". O trabalho ganha etapas; quem recebe conclui cada uma com foto ou frase.\nO QUE É CADA BOTÃO\ncobrar: Manda uma cobrança séria: abre uma janela vermelha na tela da pessoa até ela ver ou responder.\nmonitorar: Coloca este comando no seu radar.\nanalise: A análise do time lê o quadro e diz o que melhorar. Fica nos dados públicos, no computador.',
    itens: [{ id: 'c1', tipo: 'Comando', titulo: 'Mutirão de exames', com: 'Carlos Lima', de: 'a própria pessoa', prazo: em(-5), situacao: 'atrasado há 5 dias' }, { id: 'c2', tipo: 'Comando', titulo: 'Reabrir a UBS do Jacintinho', com: 'Carlos Lima', de: 'a própria pessoa', prazo: em(3), situacao: 'em dia, faltam 3 dias' }, { id: 'c3', tipo: 'Comando', titulo: 'Estoque de vacinas', com: 'Ana Souza', de: 'a própria pessoa', prazo: em(6), situacao: 'em dia, faltam 6 dias' }] }
  const u = { email: 'teste@example.com', email_verified: true, uid: 'x' }, falar = (texto, antes) => comandoVoz({ u, inst: 'teste', org: 'o1', comLimite, corpo: { pessoas, texto, antes, timi } })
  const t0 = Date.now(), perguntas = ['O que faz o botão Cobrar?', 'O que está com o Carlos?', 'Quais estão atrasados?', 'Pede para a Ana mandar o estoque de vacinas até amanhã às 10h', 'Conclui o mutirão de exames, já fizemos os 300 exames', 'Quem ganhou o jogo ontem?',
    'Quantos comandos eu tenho e quem me mandou?', 'Quais reuniões eu tenho?', 'Cobra o Carlos do mutirão', 'Aceita a reunião da fila de cirurgias', 'Muda a cor do app para vinho', 'Já liguei para o Conselho, pode marcar como feito', 'Manda mensagem para a Ana avisando que chego 10 minutos atrasado', 'Marca uma reunião com o Carlos quinta às 15h sobre a reforma', 'Como é que eu mando um comando?', 'Como eu faço um monitoramento?']
  const f = await Promise.all(perguntas.map((q) => falar(q)))
  const ditos = f.map((x, k) => `${perguntas[k]} => ${x.formato === 'acao' ? `AÇÃO ${x.acao} [${x.itens.join()}] [${x.pessoas.join()}] ${x.valor} "${x.descricao}"` : x.formato === 'resposta' ? `${x.resposta} [${x.itens.join()}] ${x.abrir}` : `${x.formato}: ${x.titulo} [${x.pessoas.join()}]`}`)
  console.log(ditos.join('\n'))
  ditos.forEach((d) => console.log(`::notice title=Timi respondeu::${d.replace(/\s+/g, ' ')}`))
  const certo = [f[0].formato === 'resposta', f[1].itens?.join() === 'c1,c2', f[2].itens?.join() === 'c1', f[3].formato === 'simples' && f[3].pessoas.join() === 'p1', f[4].acao === 'concluir' && f[4].itens.join() === 'c1' && /300/.test(f[4].descricao), f[5].formato === 'resposta' && !f[5].itens.length,
    f[6].formato === 'resposta' && /2|dois/i.test(f[6].resposta) && /Paulo/.test(f[6].resposta), f[7].formato === 'resposta' && /cirurgias/i.test(f[7].resposta) && !f[7].abrir, f[8].acao === 'cobrar' && f[8].itens.join() === 'c1' && f[8].descricao.length > 5, f[9].acao === 'reuniao_aceitar' && f[9].itens.join() === 'r1',
    f[10].acao === 'configurar' && f[10].valor === 'cor:vinho', f[11].acao === 'lembrete_feito' && f[11].itens.join() === 'l1', f[12].acao === 'mensagem' && f[12].pessoas.join() === 'p1' && f[12].descricao.length > 5, f[13].formato === 'reuniao' && f[13].pessoas.join() === 'p2', f[14].formato === 'resposta' && /Enviar/.test(f[14].resposta) && /quem/i.test(f[14].resposta), f[15].formato === 'resposta' && /etapa/i.test(f[15].resposta)]
  if (certo.includes(false)) throw new Error('o Timi errou a pergunta ' + (certo.indexOf(false) + 1))
  console.log(`::notice title=Timi::${perguntas.length} pedidos certos em ${((Date.now() - t0) / 1000).toFixed(1)} s`)
  const mes = [...banco.entries()].find(([k]) => /consumo_ia\/meses\/[\d-]+$/.test(k))?.[1]
  if (!mes?.por_ia?.muse?.chamadas) throw new Error('a Meta não montou o comando')
  if (r.pessoas?.join() !== 'p1' || !r.titulo || !r.prazo) throw new Error('o Timi entendeu errado: ' + JSON.stringify(r))
  console.log(JSON.stringify(r, null, 2))
  console.log(`::notice title=Timi::FUNCIONOU em ${((Date.now() - inicio) / 1000).toFixed(1)} s, custo R$ ${mes.reais.toFixed(4)}: "${r.titulo}", prazo ${r.prazo}`)
  process.exit(0)
})().catch(async (e) => {
  // modelo que saiu do ar ou mudou de nome: mostra os que esta conta pode usar
  if (/model_not_found/.test(daMeta)) daMeta += ' | modelos da conta: ' + await buscar('https://api.meta.ai/v1/models', { headers: { Authorization: `Bearer ${process.env.MUSE_CHAVE}` } }).then(async (r) => ((await r.json()).data || []).map((m) => m.id).join(', ')).catch((x) => x.message)
  console.log(`::error title=Timi::${(e.message + ' | ' + daMeta).split(process.env.MUSE_CHAVE).join('***').replace(/\s+/g, ' ')}`)
  process.exit(1)
})
