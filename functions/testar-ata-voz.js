// Trava da ata falada (dono 25/12): quem pode usar e o que a tela recebe. Uso: node functions/testar-ata-voz.js
const assert = require('assert')
const { lerAta, podeAta } = require('./ataVoz')
const r = { criador: 'chefe', ata_de: { id: 'jose' } }, m = { ativo: true }
assert(podeAta(r, m, 'jose') && podeAta(r, m, 'chefe') && podeAta(r, { ativo: true, adm: true }, 'x'), 'escolhido, quem chamou e ADM')
assert(!podeAta(r, m, 'outro') && !podeAta(r, { ativo: false }, 'jose') && !podeAta(null, m, 'jose'), 'mais ninguém')
const agora = Date.UTC(2026, 11, 27, 15), ps = [{ id: 'p1', nome: 'Paula' }]
const a = lerAta('```json\n' + JSON.stringify({ transcricao: 'x', resumo: ' Foi bom. ', decisoes: [{ texto: 'Publicar a licitação', quem: 'p1', prazo: '2027-01-15' }, { texto: 'Visitar', quem: 'inventado', quem_dito: 'Marcos', prazo: '2026-01-01' }, { texto: '' }] }) + '\n```', ps, agora)
assert.deepStrictEqual(a.decisoes[0], { t: 'Publicar a licitação', quem: 'p1', quem_nome: 'Paula', prazo: Date.parse('2027-01-15T18:00:00-03:00') })
assert.deepStrictEqual(a.decisoes[1], { t: 'Visitar', quem_nome: 'Marcos' }, 'pessoa inventada e prazo passado saem')
assert(a.decisoes.length === 2 && a.resumo === 'Foi bom.')
assert.throws(() => lerAta('oi', ps), /fora do formato/)
console.log('ata falada: ok')
