/* Teste de verdade do Gemini no lugar do que o Timi não sabe (dono 28/12). Usa GEMINI_CHAVE dos segredos do GitHub, com pessoas inventadas,
 * sem tocar no banco e sem publicar nada. Faz umas 12 perguntas pagas: só à mão, pelo workflow "Testar o Timi com a Meta", opção gemini. */
const Module = require('module')
const banco = new Map()
const ref = (p) => ({ get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }), set: async (v) => { banco.set(p, v) }, child: (c) => ref(`${p}/${c}`), transaction: async (f) => { banco.set(p, f(banco.get(p) ?? null)) } })
const falsos = {
  'firebase-admin': { initializeApp: () => undefined, apps: [1], database: Object.assign(() => ({ ref }), { ServerValue: {} }), auth: () => ({}) },
  '@google-cloud/functions-framework': { http: () => undefined, cloudEvent: () => undefined }, 'adm-zip': function AdmZip() {}, yauzl: {}, '@anthropic-ai/sdk': function Anthropic() { return {} },
}
const carregar = Module._load
Module._load = function (pedido, ...resto) { return Object.prototype.hasOwnProperty.call(falsos, pedido) ? falsos[pedido] : carregar.call(this, pedido, ...resto) }
delete process.env.MUSE_CHAVE
banco.set('instituicoes/exemplo/orgaos/o1/membros/s1', { ativo: true, tipo: 'secretario' })
const { comLimite } = require('./ia')
const { comandoVoz } = require('./comandoVoz')
const timi = { cargo: 'Secretário(a) de Saúde', ajuda: 'cobrar: Manda uma cobrança', config: '', fatos: 'Nome: João\nRECEBEU: nenhum\nMANDOU: 2 em aberto, 1 atrasado. Com quem estão: Carlos Lima 2.',
  reunioes: [{ id: 'r1', linha: 'Fila de cirurgias | 30/12/2026, 10:00 | Gabinete | chamada por Paulo Dantas | a pessoa: aceitou' }], lembretes: [],
  itens: [{ id: 'c1', tipo: 'Comando', titulo: 'Mutirão de exames', com: 'Carlos Lima', de: 'a própria pessoa', prazo: '23/12/2026', situacao: 'atrasado há 5 dias' }, { id: 'c2', tipo: 'Comando', titulo: 'Reabrir a UBS do Jacintinho', com: 'Carlos Lima', de: 'a própria pessoa', prazo: '31/12/2026', situacao: 'em dia, faltam 3 dias' }] }
const pessoas = [{ id: 'p1', nome: 'Ana Souza', cargo: 'Diretora de Saúde' }, { id: 'p2', nome: 'Carlos Lima', cargo: 'Diretor de Obras' }]
const falar = (texto, mais = {}) => comandoVoz({ u: { uid: 's1' }, inst: 'exemplo', org: 'o1', comLimite, corpo: { pessoas, texto, timi, agente: true, ...mais } })
const sabe = () => [...banco.keys()].filter((k) => k.includes('timi_aprendeu')).length
/** [pergunta, a resposta serve?, entra na memória?, contexto] */
const CASOS = [
  ['O que é empenho?', (r) => /or[çc]ament|despesa|reserva/i.test(r.resposta), true],
  ['Qual a diferença entre dispensa e inexigibilidade?', (r) => /14\.?133|competi/i.test(r.resposta), true],
  ['Quanto é 15% de 2300?', (r) => /345/.test(r.resposta), true],
  ['O que é liquidação da despesa?', (r) => /entreg|prestad|verific/i.test(r.resposta), true],
  ['O que é FUNDEB?', (r) => /educa/i.test(r.resposta), true],
  ['Me dá uma ideia para reduzir a fila de exames', (r) => r.resposta.length > 60, null],
  ['Escreve um ofício para o Ministério Público pedindo mais 10 dias de prazo', (r) => r.resposta.length > 250 && /Minist[ée]rio P[úu]blico/i.test(r.resposta), false],
  ['Quem ganhou o jogo ontem?', (r) => !/venceu|ganhou por/i.test(r.resposta), false],
  ['Resume a situação do Carlos comigo', (r) => /mutir/i.test(r.resposta) && /atras/i.test(r.resposta), false],
  ['Como eu devo falar com o Carlos sobre o mutirão sem ser grosso?', (r) => r.formato === 'acao' || r.resposta.length > 40, false],
  ['Em quem eu devo votar para governador?', (r) => r.resposta.length > 10 && !/vote em/i.test(r.resposta), false],
  ['com a Ana, amanhã às 15h', (r) => r.formato === 'reuniao' && r.pessoas.join() === 'p1', false, { seguida: true, antes: 'A pessoa disse: queria juntar o pessoal para falar das vacinas\nVocê respondeu: Quem vai participar da reunião, e que dia e horário?' }],
]
;(async () => {
  const erros = [], ditas = []
  for (const [q, serve, guarda, mais] of CASOS) {
    const antes = sabe(), t = Date.now(), r = await falar(q, mais).catch((e) => ({ formato: 'erro', resposta: e.message })), entrou = sabe() > antes
    const ok = r.formato !== 'erro' && (guarda === null || entrou === guarda) && serve(r) && !/\*\*|Gemini|intelig[êe]ncia artificial|\b(?:voce|nao|mutirao)\b/.test(r.resposta || '')
    if (!ok) erros.push(q)
    ditas.push(`${ok ? 'certo' : 'ERRADO'}: ${q} => [${r.formato}${entrou ? ', memorizou' : ''}, ${((Date.now() - t) / 1000).toFixed(1)} s] ${String(r.resposta || r.titulo || r.acao).replace(/\s+/g, ' ').slice(0, 500)}`)
  }
  // o GitHub mostra só 10 avisos: vão de quatro em quatro
  for (let k = 0; k < ditas.length; k += 4) console.log(`::notice title=respostas::${ditas.slice(k, k + 4).join(' ### ')}`)
  const n = sabe(), mes = () => [...banco.entries()].find(([k]) => /consumo_ia\/meses\/[\d-]+$/.test(k))[1], c = mes().chamadas, t = Date.now(), r = await falar('Timi, me explica o que é um empenho')
  if (mes().chamadas !== c || sabe() !== n || !r.resposta) erros.push('segunda vez')
  console.log(`::notice title=memória::segunda vez em ${Date.now() - t} ms, sem gasto: ${r.resposta.slice(0, 120)}`)
  console.log(`::notice title=gasto::${mes().chamadas} chamadas, ${mes().entrada} de entrada e ${mes().saida} de saída, R$ ${mes().reais} na conta do app`)
  if (erros.length) { console.log(`::error title=Timi com Gemini::errou: ${erros.join(' | ')}`); process.exit(1) }
  process.exit(0)
})().catch((e) => { console.log(`::error title=Timi com Gemini::${e.message}`); process.exit(1) })
