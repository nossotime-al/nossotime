/* O índice da meta até a conclusão e a apresentação de cada reunião (dono 28/12), sem rede:  node functions/testar-indice-e-reuniao.js */
const assert = require('node:assert'), { anotar, ligar, vezDe, etapaDeAgora } = require('./indice-meta'), { limparTelas, montarPrompt, telaDoNumero } = require('./apres-reuniao')
const agora = 1_800_000_000_000, onde = () => 'i/o', base = 'i/o'
const p = { objetivo: 'Baixar a espera', prazo: agora + 9e9, por: 'chefe', meta: { de: 'mao', nome: 'Dias de espera', base: 90, meta: 30, atual: 60, desde: agora - 9e9, sentido: 'descer', u: '', casas: 0, quem: { id: 'bia', nome: 'Bia' } } }
const i = { titulo: 'Mutirão', status: 'andamento', criador: 'chefe', plano: { pid: 'm' }, responsaveis: { bia: 'Bia', pedro: 'Pedro' }, participantes: { bia: {}, pedro: {}, rui: {} }, etapas: { cartoes: { a: { titulo: 'Horários', ordem: 1, fechada: { em: 1 }, etapas: { x: { texto: 'x', feito: {} } } }, b: { titulo: 'Atender', ordem: 2, etapas: { y: { texto: 'y', de: 'bia' } } } } } }
assert.equal(etapaDeAgora(i).nome, 'Atender')
let n = 0
const m = anotar({ org: 'o', base, pid: 'm', p, itens: { t1: i }, onde, v: 28, em: agora, por: { id: 'bia', nome: 'Bia' }, chave: () => 'k' + n++ })
const ponto = m['i/o/itens/t1/indice/pontos/' + agora] || m['i/o/itens/t1/indice'].pontos[agora], reg = m[`i/o/itens/t1/registros/ix${agora}`]
assert.equal(ponto.v, 28); assert.equal(ponto.etapa_nome, 'Atender', 'o ponto diz em que etapa a equipe estava')
assert.equal(reg.tipo, 'indice'); assert(/foi de 60 para 28/.test(reg.texto) && /Quem criou a meta decide quando concluir/.test(reg.texto))
assert.equal(m['i/o/planos/m/meta/atual'], 28); assert.equal(m[`i/o/planos/m/meta/leituras/${agora}`].v, 28)
assert(!Object.keys(m).some((k) => /estado|conclusao|status/.test(k)), 'chegar na meta nunca conclui sozinho')
assert.deepEqual(Object.keys(m).filter((k) => k.includes('/avisos/')).map((k) => k.split('/')[3]).sort(), ['chefe', 'pedro', 'rui'], 'todos que acompanham recebem, menos quem informou')
assert(Object.entries(m).filter(([k]) => k.includes('/avisos/')).every(([, a]) => a.titulo === 'Mutirão' && a.texto.startsWith('Índice atualizado')))
const fechado = anotar({ org: 'o', base, pid: 'm', p, itens: { t1: { ...i, status: 'resolvido' } }, onde, v: 40, em: agora, chave: () => 'z' })
assert(!fechado[`i/o/itens/t1/registros/ix${agora}`], 'projeto encerrado não recebe novidade')
assert.deepEqual(ligar({ org: 'o', pid: 'm', p: { meta: { de: 'obra' } }, itens: { t1: i }, onde }), {})
const hora = (h) => Date.UTC(2026, 11, 28, h + 3); assert.equal(vezDe(hora(8)), null); assert.notEqual(vezDe(hora(10)), vezDe(hora(16)))
// a apresentação de cada reunião
const r = { assunto: 'Primeira reunião', quando: agora, meta: 'm' }, d = { p, r, projetos: [i], atas: [], agora }
assert(montarPrompt({ ...d, primeira: true }).includes('É a PRIMEIRA reunião: explique o objetivo')); const q = montarPrompt({ ...d, primeira: false, atas: [{ quando: agora - 9e8, ata: { texto: 'Combinamos abrir à noite.', decisoes: { a: { t: 'Abrir à noite' } } } }] })
assert(q.includes('conte o que andou') && q.includes('Combinamos abrir à noite') && q.includes('Bia, Pedro') && !q.includes('undefined'))
assert.equal(telaDoNumero(p).v, '60')
const l = limparTelas({ telas: [{ tipo: 'texto', t: 'Por que esta meta', b: 'Pela IA, a espera é longa.' }, { tipo: 'lista', t: 'O que vamos fazer', l: ['Abrir à noite.', '', 'x'.repeat(400)] }, { tipo: 'estranho', t: '' }] }, p)
assert.equal(l[0].tipo, 'capa'); assert.equal(l[1].tipo, 'numero'); assert(!/\bIA\b/.test(JSON.stringify(l))); assert(l.every((x) => x.t.length <= 140 && (x.l || []).every((y) => y && y.length <= 200)))
assert.equal(limparTelas({ telas: [] }, p), null); assert.equal(limparTelas(null, p), null)
console.log('índice da meta e apresentação da reunião: tudo certo')
