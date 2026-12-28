/* O Timi aprende sozinho (dono 28/12: "automaticamente a resposta do Gemini entra na memória do Timi... sem precisar publicar atualização").
 * Sem banco e sem internet. Confere: a pergunta geral é respondida sem mandar nada da vida da pessoa, fica guardada e na segunda vez não gasta;
 * o que muda com o dia ou com a pessoa não entra; um cliente não vê a memória do outro; "está errado" apaga.
 * Rodar: node functions/testar-timi-memoria.js */
const assert = require('assert')
const Module = require('module')
const banco = new Map()
const ref = (p) => ({ get: async () => ({ val: () => banco.get(p) ?? null, exists: () => banco.has(p) }), set: async (v) => { if (v === null) banco.delete(p); else banco.set(p, v) } })
const carregar = Module._load
Module._load = function (pedido, ...resto) { return pedido === 'firebase-admin' ? { database: () => ({ ref }) } : carregar.call(this, pedido, ...resto) }
const { comandoVoz } = require('./comandoVoz')
const memo = require('./timi-memoria')

const RESPOSTA = 'Empenho é a reserva do dinheiro no orçamento para um gasto.'
let limpa = RESPOSTA, pedidos = []
/** No lugar da IA: o pedido limpo devolve "limpa"; o completo devolve uma resposta da vida da pessoa. */
const comLimite = async (inst, partes) => {
  const t = JSON.stringify(partes); pedidos.push(t)
  return { texto: /Responda só com a palavra NAO/.test(t) ? limpa : JSON.stringify({ formato: 'resposta', resposta: 'Resposta da vida da pessoa.', itens: [], abrir: '' }) }
}
const timi = { cargo: 'Compras', ajuda: '', itens: [{ id: 'a1', titulo: 'Mutirão', com: 'Marcos', prazo: 'amanhã', situacao: 'em dia' }] }
const perguntar = (corpo, inst = 'maceio') => { pedidos = []; return comandoVoz({ u: { uid: 's1' }, inst, org: 'o1', comLimite, corpo: { pessoas: [{ id: 'p1', nome: 'Ana Souza' }], timi, agente: true, ...corpo } }) }
// o placar (timi-placar.js) tem o teste dele
require('./timi-placar').contar = async () => undefined
const guardadas = () => [...banco.entries()].filter(([k]) => k.startsWith('instituicoes_extensoes/maceio/timi_aprendeu/'))

;(async () => {
  for (const i of ['maceio', 'arapiraca']) banco.set(`instituicoes/${i}/orgaos/o1/membros/s1`, { ativo: true, tipo: 'setor' })
  const geral = 'O que é empenho?'
  let r = await perguntar({ texto: geral })
  assert.ok(r.formato === 'resposta' && r.resposta === RESPOSTA && pedidos.length === 1, 'a pergunta geral não foi respondida')
  assert.ok(!/Mutirão|Marcos|Ana Souza|Compras/.test(pedidos[0]), 'a pergunta geral levou dado da pessoa para fora')
  assert.ok(guardadas().length === 1 && !/s1/.test(JSON.stringify(guardadas()[0][1])), 'o Timi não memorizou, ou guardou quem perguntou')
  for (const outra of ['Timi, me explica o que é um empenho', 'o que é empenho']) { r = await perguntar({ texto: outra }); assert.ok(r.resposta === RESPOSTA && !pedidos.length, `gastou de novo com o que já sabia: ${outra}`) }
  await perguntar({ texto: geral }, 'arapiraca')
  assert.strictEqual(pedidos.length, 1, 'a memória de um cliente apareceu em outro')

  // não vence: vale até alguém dizer que está errada (dono 28/12 11h14: "Sem data! Prazo indeterminado")
  const [k, v] = guardadas()[0]; banco.set(k, { ...v, em: Date.now() - 5 * 365 * 864e5 })
  await perguntar({ texto: geral }); assert.strictEqual(pedidos.length, 0, 'a memória do Timi venceu sozinha')

  await perguntar({ texto: 'está errado', seguida: true, errada: geral })
  assert.strictEqual(guardadas().length, 0, 'a resposta errada continuou na memória')

  // a continuação de uma conversa depende dela: responde e não guarda
  r = await perguntar({ texto: geral, seguida: true })
  assert.ok(r.resposta === 'Resposta da vida da pessoa.' && guardadas().length === 0, 'guardou a continuação de uma conversa')
  limpa = 'NAO.'
  r = await perguntar({ texto: 'qual o melhor jeito de cobrar alguém' })
  assert.ok(r.resposta === 'Resposta da vida da pessoa.' && pedidos.length === 2 && guardadas().length === 0, 'guardou o que não vale para todos, ou deixou sem resposta')

  // fora do Nosso Time: não responde, não manda a vida da pessoa, e da segunda vez nem pergunta (dono 28/12 11h05)
  limpa = 'FORA.'
  for (const gasto of [1, 0]) { r = await perguntar({ texto: 'Qual a capital da França?' }); assert.ok(r.resposta === memo.FORA && pedidos.length === gasto, 'respondeu pergunta de fora do Nosso Time') }
  assert.ok(/SÓ O NOSSO TIME/.test(require('./timi').regrasTimi({ itens: [], reunioes: [], lembretes: [], anotacoes: [] }, true)) && require('./timi').respostaTimi({ resposta: 'FORA' }, { itens: [], reunioes: [] }).resposta === memo.FORA, 'a conversa com o contexto da pessoa aceita pergunta de fora')
  // o que foi aprendido antes desta regra não vale mais
  { const [k1, v1] = guardadas()[0]; banco.set(k1, { ...v1, regra: undefined, resposta: 'Paris.' }); r = await perguntar({ texto: 'Qual a capital da França?' }); assert.strictEqual(r.resposta, memo.FORA, 'usou resposta aprendida antes do limite') }

  const nao = ['o que eu tenho hoje?', 'a Ana é boa funcionária?', 'como está o Mutirão?', 'quem ganhou o jogo ontem?', 'explica melhor', 'qual o cpf 12345678900?']
  for (const x of nao) assert.ok(!memo.serveParaTodos(x, { gente: ['Ana Souza', 'Marcos Dias'], titulos: ['Mutirão'] }), `memorizaria: ${x}`)
  assert.ok(memo.serveParaTodos('Qual a diferença entre dispensa e inexigibilidade?', { gente: ['Ana Souza'] }), 'não aprende pergunta geral')
  assert.notStrictEqual(memo.chaveDe('real em dólar'), memo.chaveDe('dólar em real'), 'a ordem das palavras se perdeu')
  console.log('ok   Timi aprende sozinho a resposta geral, sem dado de ninguém, por cliente, e esquece a errada')
})().catch((e) => { console.error('FALHA', e.message); process.exit(1) })
