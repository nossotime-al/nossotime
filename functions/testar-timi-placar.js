/* O placar do Timi (dono 28/12): conta certo, não guarda pergunta nem pessoa, e o aprendido chega ao Time ADM sem o que é de fora.
 * Rodar: node functions/testar-timi-placar.js */
const assert = require('node:assert')
const Module = require('node:module')
const banco = {}
const pega = (c) => c.split('/').reduce((n, k) => n?.[k], banco)
const poe = (c, v) => { const p = c.split('/'), u = p.pop(); p.reduce((n, k) => (n[k] ??= {}), banco)[u] = v }
const ref = (c) => ({ get: async () => ({ val: () => pega(c) ?? null, exists: () => pega(c) != null }), set: async (v) => poe(c, v), child: (k) => ref(`${c}/${k}`), transaction: async (f) => poe(c, f(pega(c) ?? null)) })
const carregar = Module._load
Module._load = function (pedido, ...resto) { return pedido === 'firebase-admin' ? { database: () => ({ ref }) } : carregar.call(this, pedido, ...resto) }
const placar = require('./timi-placar')
const memo = require('./timi-memoria')
const { comandoVoz } = require('./comandoVoz')

;(async () => {
  poe('instituicoes/maceio/orgaos/o1/membros/s1', { ativo: true, tipo: 'setor' })
  const hoje = placar.diaDe(Date.now()), dia = () => pega(`instituicoes_extensoes/maceio/timi_placar/${hoje}`)
  // do aparelho: só o que é dele, e só de quem é do órgão
  await placar.contarDoApp({ u: { uid: 's1' }, inst: 'maceio', org: 'o1', corpo: { somas: { sozinho: 3, nao: 1, gemini: 50, lembrou: 9 } } })
  assert.deepStrictEqual(dia(), { sozinho: 3, nao: 1 }, 'o app contou o que é do servidor')
  await assert.rejects(placar.contarDoApp({ u: { uid: 'x' }, inst: 'maceio', org: 'o1', corpo: { somas: { sozinho: 1 } } }), /Sem acesso/, 'contou para quem não é do órgão')
  await placar.contarDoApp({ u: { uid: 's1' }, inst: 'maceio', org: 'o1', corpo: { somas: { sozinho: -5, nao: 'x' } } })
  assert.strictEqual(dia().sozinho, 3, 'aceitou número inválido')

  // do servidor: o Gemini responde, depois ele lembra; o de fora é separado
  let resposta = 'Empenho é a reserva do dinheiro no orçamento para um gasto.'
  const comLimite = async (_, partes) => ({ texto: /Responda só com a palavra NAO/.test(JSON.stringify(partes)) ? resposta : JSON.stringify({ formato: 'resposta', resposta: resposta === 'FORA.' ? 'FORA' : 'Da vida da pessoa.', itens: [], abrir: '' }) })
  const perguntar = (texto, mais = {}) => comandoVoz({ u: { uid: 's1' }, inst: 'maceio', org: 'o1', comLimite, corpo: { pessoas: [], timi: { cargo: 'Compras', ajuda: '', itens: [] }, agente: true, texto, ...mais } })
  await perguntar('O que é empenho?'); await perguntar('Timi, o que é empenho')
  assert.ok(dia().gemini === 1 && dia().lembrou === 1, 'não separou o que o Gemini respondeu do que ele já sabia')
  await perguntar('como estão os meus comandos?'); assert.strictEqual(dia().gemini, 2, 'a resposta da vida da pessoa não contou como do Gemini')
  resposta = 'FORA.'; await perguntar('Qual a capital da França?'); await perguntar('Qual a capital da França?')
  assert.ok(dia().fora === 2 && dia().gemini === 2 && dia().lembrou === 1, 'pergunta de fora do Nosso Time entrou na porcentagem')
  assert.ok(!/s1|empenho|França/.test(JSON.stringify(pega('instituicoes_extensoes/maceio/timi_placar'))), 'o placar guardou pergunta ou pessoa')

  // o que o dono vê
  poe('instituicoes_extensoes/maceio/timi_aprendeu/velha', { pergunta: 'capital', resposta: 'Paris.', em: 1 })
  poe('instituicoes_extensoes/maceio/timi_placar/2020-01-01', { sozinho: 9 })
  const r = await placar.memoriaDoTimi({ insts: ['maceio', 'maceio', '../x'] })
  assert.deepStrictEqual(Object.keys(r.clientes), ['maceio'], 'cliente inválido passou')
  const c = r.clientes.maceio
  assert.ok(c.aprendeu.length === 1 && c.aprendeu[0].pergunta === 'O que é empenho?' && !c.aprendeu.some((x) => x.resposta === memo.FORA || x.resposta === 'Paris.'), 'a lista do que ele aprendeu está errada')
  assert.ok(!c.dias['2020-01-01'] && c.dias[hoje].sozinho === 3, 'os dias do placar vieram errados')
  assert.ok(r.treino.length >= 3 && r.treino.every((t) => ['criar', 'agir', 'perguntar', 'conversar', 'ofensa'].every((k) => t[k]?.length === 2 && t[k][0] <= t[k][1]) && Date.parse(t.em) && (!t.juntos || (t.juntos[0] <= t.juntos[1] && t.juntos[1] === ['criar', 'agir', 'perguntar', 'conversar', 'ofensa'].reduce((n, k) => n + t[k][1], 0)))), 'rodada de prova incompleta em timi-treino.json')
  const ia = require('node:fs').readFileSync(__dirname + '/ia.js', 'utf8')
  assert.ok(/tipo === 'timi_memoria'\) \{\s*if \(!\(u\.email === DONO && u\.email_verified\)\) return res\.status\(403\)/.test(ia), 'a memória do Timi ficou aberta para quem não é o dono')
  console.log('ok   Placar do Timi: conta certo, sem pergunta nem pessoa, e só o dono lê')
})().catch((e) => { console.error('FALHA', e.message); process.exit(1) })
