/* Contas da próxima etapa, sem rede:  node functions/testar-proxima-etapa.js */
const assert = require('node:assert'), { limparProxima, montarPrompt, textoDaAta, equipe } = require('./proxima-etapa')
const i = { titulo: 'Mutirão', criador: 'chefe', responsaveis: { ana: 'Ana Lima', rita: 'Rita Alves', chefe: 'Chefe' }, proxima: { ideias: { ana: { texto: 'publicar o calendário' } } }, etapas: { cartoes: { a: { titulo: 'Ampliar horários', ordem: 1 } } } }
const g = equipe(i)
assert.deepEqual(g.map((x) => x.id), ['ana', 'rita'], 'quem criou não entra')
const p = montarPrompt(i, g, '')
assert(p.includes('1 disse: publicar o calendário') && p.includes('2 disse: ainda não escreveu') && p.includes('Ampliar horários') && !p.includes('ana\n'))
assert(montarPrompt(i, g, 'Rita leva os aparelhos').includes('ATA:\nRita leva'))
const l = limparProxima({ titulo: 'Mutirão nos bairros', tarefas: [{ pessoa: 1, texto: 'Publicar o calendário' }, { pessoa: 1, texto: 'publicar o calendário' }, { pessoa: 9, texto: 'De fora' }, { pessoa: '2', texto: 'Levar os aparelhos' }] }, g)
assert.deepEqual(l.tarefas, [{ de: 'ana', texto: 'Publicar o calendário' }, { de: 'rita', texto: 'Levar os aparelhos' }])
assert.equal(limparProxima({ titulo: 'x', tarefas: [] }, g), null); assert.equal(limparProxima(null, g), null)
assert.equal(textoDaAta({}), ''); assert(textoDaAta({ ata: { texto: 'Falamos', decisoes: [{ t: 'Comprar', quem_nome: 'Ana' }] } }).includes('- Comprar (Ana)'))
console.log('proxima etapa: tudo certo')
