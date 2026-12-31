/* O Timi aprende sozinho (dono 28/12: "automaticamente a resposta do Gemini entra na memória do Timi... sem precisar publicar atualização").
 * Sem banco e sem internet. Confere: a pergunta geral é respondida sem mandar nada da vida da pessoa, fica guardada e na segunda vez não gasta;
 * o que muda com o dia ou com a pessoa não entra; um cliente não vê a memória do outro; "está errado" apaga.
 * Rodar: node functions/testar-timi-memoria.js */
const assert = require('assert')
const Module = require('module')
const banco = new Map()
const filhos = (p) => { const l = [...banco.entries()].filter(([k]) => k.startsWith(p + '/')).map(([k, v]) => [k.slice(p.length + 1), v]); return l.length ? Object.fromEntries(l) : null }
const ref = (p) => ({ child: (c) => ref(`${p}/${c}`), get: async () => ({ val: () => banco.get(p) ?? filhos(p), exists: () => banco.has(p) }), set: async (v) => { if (v === null) banco.delete(p); else banco.set(p, v) } })
const carregar = Module._load
Module._load = function (pedido, ...resto) { return pedido === 'firebase-admin' ? { database: () => ({ ref }) } : carregar.call(this, pedido, ...resto) }
const { comandoVoz } = require('./comandoVoz')
const memo = require('./timi-memoria')

const RESPOSTA = 'Empenho é a reserva do dinheiro no orçamento para um gasto.'
let limpa = RESPOSTA, pedidos = [], completa = {}
/** No lugar da IA: o pedido limpo devolve "limpa"; o completo devolve uma resposta da vida da pessoa. */
const comLimite = async (inst, partes) => {
  const t = JSON.stringify(partes); pedidos.push(t)
  return { texto: /Responda só com a palavra NAO/.test(t) ? limpa : JSON.stringify({ formato: 'resposta', resposta: 'Resposta da vida da pessoa.', itens: [], abrir: '', ...completa }) }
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

  // dono 29/12: aprende pedidos. Só quem é do órgão ensina, o molde não leva nome nem número, e o que foi aprendido não gasta de novo
  const jeitos = require('./timi-jeitos'), ensinar = (corpo, uid = 's1') => jeitos.mudar({ u: { uid }, inst: 'maceio', org: 'o1', corpo }), gas = { de: 'mete um gas n@ {c}', faz: 'cobrar' }
  await assert.rejects(ensinar(gas, 'estranho'), 'quem não é do órgão ensinou o Timi')
  for (const ruim of [{ ...gas, faz: 'excluir' }, { ...gas, faz: 'constructor' }, { ...gas, de: 'liga 99999 {c}' }, { ...gas, de: 'Mete n@ {c}' }, { ...gas, de: 'mete (a+)+ {c}' }]) assert.strictEqual((await ensinar(ruim)).ok, false, `guardou ${JSON.stringify(ruim)}`)
  assert.ok((await ensinar(gas)).ok && !/s1/.test(JSON.stringify([...banco].filter(([k]) => k.includes('timi_jeitos')))), 'não guardou o jeito, ou guardou quem pediu')
  const buscar = async (uid = 's1', inst = 'maceio') => (await jeitos.mudar({ u: { uid }, inst, org: 'o1', corpo: { molde: 'mete um gas na vacina' } })).jeitos
  assert.deepStrictEqual(await buscar(), [gas], 'não achou o pedido que já sabia')
  await assert.rejects(buscar('estranho'), 'quem não é do órgão leu os jeitos')
  assert.deepStrictEqual(await jeitos.parecidos('arapiraca', 'mete um gas na vacina'), [], 'o jeito de um cliente apareceu em outro')
  assert.ok(/Jeito novo de pedir: Cobrar/.test(JSON.stringify(jeitos.paraODono({ a: gas }))), 'o dono não vê o que ele aprendeu a fazer')
  await ensinar({ ...gas, tirar: true }); assert.deepStrictEqual(await buscar(), [], 'o que saiu errado continuou guardado')
  // dono 29/12 10h54: o robô do treino ensina a todos, e o cliente que desistir de um jeito tira só para ele
  await require('./testar-timi-treino')(ref)
  const arrocho = { de: 'da um arrocho n@ {c}', faz: 'cobrar' }, acha = (inst) => jeitos.parecidos(inst, 'da um arrocho no mutirao')
  assert.deepStrictEqual([await acha('maceio'), await acha('arapiraca')], [[arrocho], [arrocho]], 'o que o treino ensinou não chegou aos clientes')
  await ensinar({ ...arrocho, tirar: true }); assert.deepStrictEqual([await acha('maceio'), await acha('arapiraca')], [[], [arrocho]], 'desistir em um cliente mexeu no outro, ou não tirou')
  assert.strictEqual((await require('./timi-placar').memoriaDoTimi({ insts: ['maceio'] })).treino.at(-1).juntos[0], 38, 'a nota do robô não chega ao Time ADM')
  // a continuação de uma conversa depende dela: responde e não guarda
  r = await perguntar({ texto: geral, seguida: true })
  assert.ok(r.resposta === 'Resposta da vida da pessoa.' && guardadas().length === 0, 'guardou a continuação de uma conversa')
  limpa = 'NAO.'
  r = await perguntar({ texto: 'qual o melhor jeito de cobrar alguém' })
  assert.ok(r.resposta === 'Resposta da vida da pessoa.' && pedidos.length === 2 && guardadas().length === 0, 'guardou o que não vale para todos, ou deixou sem resposta')

  // o dono, 28/12 15h41 a 15h43 (fotos): "Falo maior absurdo na saúde no pente fino" foi recusado sem ninguém olhar o que o app tem. Quem só viu a
  // pergunta não recusa: confere com a lista do que o app tem, e o que existe volta em "procurar", para o app buscar. Nada disso entra na memória
  limpa = 'FORA.'; completa = { resposta: '', procurar: 'pente-fino: qual o maior gasto absurdo da saúde?' }
  r = await perguntar({ texto: 'Falo maior absurdo na saúde no pente fino', timi: { ...timi, dados: 'Aeroporto: passageiros e voos; Dengue' } })
  assert.ok(r.procurar === completa.procurar && r.resposta !== memo.FORA && pedidos.length === 2 && !guardadas().length, 'recusou um dado que o app tem, sem procurar')
  assert.ok(/DADOS QUE O APP TEM[\s\S]*Aeroporto: passageiros e voos/.test(pedidos[1]), 'a lista do que o Nosso Time tem não foi junto')
  assert.ok(pedidos[1].indexOf('O QUE VOCÊ JÁ SABE DO APP') < 20 && pedidos[1].indexOf('Agora é') > pedidos[1].indexOf('Aeroporto'), 'a cópia do app tem que vir primeiro no pedido, sem nada que muda antes dela: é assim que ela fica na memória do Gemini')
  // quem não é chefe não manda a lista: não busca número por aqui
  r = await perguntar({ texto: 'Falo maior absurdo na saúde no pente fino' }); assert.ok(!r.procurar && !/DADOS QUE O APP TEM \(/.test(pedidos.join()), 'pediu busca de dado para quem não é chefe')
  // recusa aprendida antes disto não vale mais
  await memo.aprender('maceio', 'passageiros aeroporto Maceió', 'x'); { const [k2, v2] = guardadas()[0]; banco.set(k2, { ...v2, resposta: memo.FORA }); assert.strictEqual(await memo.lembrar('maceio', 'passageiros aeroporto Maceió'), '', 'a recusa antiga continua valendo'); banco.delete(k2) }

  // fora do Nosso Time: não responde, e da segunda vez nem pergunta (dono 28/12 11h05)
  completa = { resposta: 'FORA' }
  for (const gasto of [2, 0]) { r = await perguntar({ texto: 'Qual a capital da França?' }); assert.ok(r.resposta === memo.FORA && pedidos.length === gasto, 'respondeu pergunta de fora do Nosso Time') }
  assert.ok(/SÓ O NOSSO TIME/.test(require('./timi').regrasTimi({ itens: [], reunioes: [], lembretes: [], anotacoes: [] }, true)) && require('./timi').respostaTimi({ resposta: 'FORA' }, { itens: [], reunioes: [] }).resposta === memo.FORA, 'a conversa com o contexto da pessoa aceita pergunta de fora')
  // explicou o termo e ainda mandou procurar: vale a explicação; número continua indo para a busca (treino de 30/12)
  { const x = (procurar, resposta) => require('./timi').respostaTimi({ resposta, procurar }, { itens: [], reunioes: [], dados: 'x' }).procurar, ex = 'É quando a lei permite contratar sem fazer a licitação comum.'
    assert.ok(!x('o que é dispensa de licitação?', ex) && x('o que é dispensa de licitação?', '') && x('quantas dispensas de licitação este ano?', ex), 'trocou a explicação do termo por busca de dado') }
  // o que foi aprendido antes desta regra não vale mais
  { const [k1, v1] = guardadas()[0]; banco.set(k1, { ...v1, regra: undefined, resposta: 'Paris.' }); r = await perguntar({ texto: 'Qual a capital da França?' }); assert.strictEqual(r.resposta, memo.FORA, 'usou resposta aprendida antes do limite') }

  const nao = ['o que eu tenho hoje?', 'a Ana é boa funcionária?', 'como está o Mutirão?', 'quem ganhou o jogo ontem?', 'explica melhor', 'qual o cpf 12345678900?']
  for (const x of nao) assert.ok(!memo.serveParaTodos(x, { gente: ['Ana Souza', 'Marcos Dias'], titulos: ['Mutirão'] }), `memorizaria: ${x}`)
  assert.ok(memo.serveParaTodos('Qual a diferença entre dispensa e inexigibilidade?', { gente: ['Ana Souza'] }), 'não aprende pergunta geral')
  assert.notStrictEqual(memo.chaveDe('real em dólar'), memo.chaveDe('dólar em real'), 'a ordem das palavras se perdeu')
  console.log('ok   Timi aprende sozinho a resposta geral, sem dado de ninguém, por cliente, e esquece a errada')
})().catch((e) => { console.error('FALHA', e.message); process.exit(1) })
