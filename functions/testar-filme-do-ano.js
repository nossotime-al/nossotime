/* Frases do filme da gestão, sem rede:  node functions/testar-filme-do-ano.js */
const assert = require('node:assert'), { frasesDoFilme, limparFrases, montarPrompt } = require('./filme-do-ano')
const p = montarPrompt('2026', ['- Reforma da UBS: cumprida', '- Creches: cumprida'])
assert(p.includes('1. Reforma da UBS: cumprida') && p.includes('2. Creches: cumprida') && p.includes('Não invente') && p.includes('Não peça voto') && p.includes('Período: 2026'))
assert.deepEqual(limparFrases({ frases: { 1: 'A UBS do Vergel abriu as portas.', 2: 'a'.repeat(90), 3: 'A IA ajudou a escola' } }, ['a', 'b', 'c~f1', 'd']), { a: 'A UBS do Vergel abriu as portas', 'c~f1': 'A análise do time ajudou a escola' })
assert.deepEqual(limparFrases(null, ['a']), {})
const nega = (corpo, codigo) => assert.rejects(frasesDoFilme({ u: { uid: 'u' }, inst: 'al', org: 'gab', corpo, comLimite: () => assert.fail('não pode pedir'), lerJson: JSON.parse }), (e) => e.codigo === codigo)
Promise.all([nega({}, 400), nega({ metas: [{ org: '../x', id: 'a' }] }, 400), nega(null, 400)]).then(() => console.log('filme da gestão: tudo certo'))
