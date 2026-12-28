/* Contas da análise da meta, sem rede:  node functions/testar-analise-meta.js */
const assert = require('node:assert'), { limparAnalise, limparContas, montarPrompt, montarPergunta, contarProjeto } = require('./analise-meta')
const D = 864e5, agora = 1_800_000_000_000, p = { objetivo: 'Reduzir a fila de exames', prazo: agora + 90 * D }
const i = { titulo: 'Mutirão', status: 'andamento', prazo: agora + 40 * D, criado_em: agora - 60 * D, plano: { pid: 'm' }, responsaveis: { u1: 'Rita Alves', u2: 'Paulo Reis' }, etapas: { cartoes: { a: { titulo: 'Horários', ordem: 1, origem: { em: agora - 30 * D }, etapas: {
  x: { texto: 'Abrir agenda', ordem: 1, de: 'u1', feito: { nome: 'Rita Alves', prova: { texto: 'Aberta em 3 UBS' } } }, y: { texto: 'Reservar ônibus', ordem: 2, de: 'u2', notas: { n: { em: agora - 20 * D, texto: 'Sem ônibus no sábado' } } } } } } } }
const t = contarProjeto(i, agora)
assert(t.includes('Rita Alves: Abrir agenda. Concluída: "Aberta em 3 UBS"') && t.includes('Paulo Reis: Reservar ônibus. Aberta, há 20 dias. Escreveu: "Sem ônibus no sábado"') && t.includes('faltam 40 dias'))
assert(!t.includes('u1') && !t.includes('u2'), 'nenhum id de pessoa sai daqui')
const c = limparContas({ hoje: '2.900', comeco: '4.200', alvo: '2.000', fim: '2.350', falta: '350', situacao: 'nao', outro: 'x' })
assert.equal(c.outro, undefined); assert.equal(limparContas({ situacao: 'inventada' }), null); assert.equal(limparContas(null), null)
const m = montarPrompt(p, [i], c, agora)
assert(m.includes('hoje 2.900') && m.includes('no ritmo de hoje não chega no prazo') && m.includes('nunca do jeito nem da vida da pessoa'))
assert(montarPrompt(p, [], { ...c, situacao: 'venceu' }, agora).includes('o que deu errado'))
const q = montarPergunta(p, [i], c, agora, 'Por que atrasou?')
assert(q.includes('PERGUNTA: Por que atrasou?') && q.includes('Reservar ônibus') && !q.includes('"mudar"'))
const l = limparAnalise({ deu: ['Exames à noite tiraram gente da fila.', 'Exames à noite tiraram gente da fila.'], travou: 'nada', mudar: ['Pedir ônibus à Educação', 'x', 'b'.repeat(400)], porque: 'Pela IA, falta ônibus.', frase: '1.300 pessoas' })
assert.deepEqual(l.deu, ['Exames à noite tiraram gente da fila']); assert.deepEqual(l.travou, []); assert.equal(l.mudar.length, 2); assert(l.mudar[1].length <= 160); assert.equal(l.frase, ''); assert(!/\bIA\b/.test(l.porque))
assert.equal(limparAnalise({ deu: ['ele ia cedo'] }).deu[0], 'ele ia cedo'); assert.equal(limparAnalise({}), null); assert.equal(limparAnalise(null), null)
console.log('análise da meta: tudo certo')
