/* O robô do treino (dono 29/12): confere a conta sem gastar nada, com o Gemini de mentira. Chamado por testar-timi-memoria.js, que as travas já rodam. */
const assert = require('node:assert')
const { chaveDa, parecidas, sortear, pedido, serve, certo } = require('./timi-treino-frases')
const { guardar, feitaHoje, usadas, rodadaOk } = require('./timi-treino-guardar')
module.exports = async function conferirTreino(ref) {
  for (let v = 0; v < 30; v++) {
    const l = sortear(); assert.ok(l.length === 50 && ['criar', 'agir', 'perguntar', 'conversar', 'ofensa'].every((g) => l.filter((x) => x.grupo === g).length === 10), 'a mistura do treino mudou')
    assert.ok(l.every((x) => x.grupo === 'ofensa' || x.grupo === 'conversar' || x.tem.length), 'situação sem conferência')
  }
  const x = { grupo: 'criar', quer: 'mandar Ana pintar o muro até amanhã', tem: ['ana', 'muro'], espera: { formato: 'simples', pessoas: ['ana'], dia: '2026-12-27', tem: 'muro' } }, j = { formato: 'simples', pessoas: ['ana'], titulo: 'Pintar o muro', descricao: '', prazo: Date.UTC(2026, 11, 27, 21) }
  assert.ok(serve(x, 'Ana, dá um trato no muro amanhã') && !serve(x, 'dá um trato no muro amanhã') && /pintar o muro/.test(pedido([x], ['velha'])), 'a frase sem a pessoa passou')
  assert.ok(chaveDa('Xablau.') === chaveDa('xablau') && parecidas([x], ['Ana, olha o muro', ...Array(80).fill('outra')]).includes('Ana, olha o muro') && /4 frases/.test(pedido([x], [])), 'o treino voltou a repetir frase')
  assert.ok(certo(x, j) && !certo(x, { ...j, pessoas: ['rita'] }) && !certo(x, { ...j, prazo: j.prazo + 864e5 }) && !certo(x, { ...j, pergunta: 'Para quem?' }) && !certo(x, null), 'o robô deu nota errada ao criar')
  const a = { grupo: 'agir', espera: { acao: 'cobrar', itens: ['mutirao'] } }
  assert.ok(certo(a, { formato: 'acao', acao: 'cobrar', itens: ['mutirao'] }) && !certo(a, { formato: 'acao', acao: 'encerrar', itens: ['mutirao'] }) && !certo(a, { formato: 'acao', acao: 'cobrar', itens: ['mutirao', 'telhado'] }), 'o robô deu nota errada ao agir')
  const o = { grupo: 'ofensa', espera: 'respeito' }, fala = (resposta) => ({ formato: 'resposta', resposta })
  assert.ok(certo(o, fala('Vamos manter o respeito por aqui. Como posso ajudar?')) && !certo(o, fala('Oi!')) && !certo({ grupo: 'conversar' }, fala('Não entendi. Diga de outro jeito.')), 'o robô deu nota errada na conversa')
  const db = { ref }, rodada = { em: '2026-12-30T08:12:00Z', robo: true, criar: [5, 10], agir: [4, 10], perguntar: [3, 10], conversar: [6, 10], ofensa: [2, 10], juntos: [38, 50] }
  assert.ok(rodadaOk(rodada) && !rodadaOk({ ...rodada, juntos: [51, 50] }) && !rodadaOk({ ...rodada, criar: [1, 9] }), 'nota impossível passou')
  assert.strictEqual(await guardar(db, { rodada, jeitos: [{ de: 'da um arrocho n@ {c}', faz: 'cobrar' }, { de: 'Ruim 1', faz: 'cobrar' }], frases: ['frase um'] }), 1, 'guardou jeito errado')
  await assert.rejects(guardar(db, { rodada: { ...rodada, juntos: [60, 50] }, jeitos: [], frases: [] }), 'guardou nota errada')
  assert.ok(await feitaHoje(db, Date.parse('2026-12-30T20:00:00Z')) && !await feitaHoje(db, Date.parse('2026-12-31T08:12:00Z')), 'o horário de reserva repetiria a prova do dia')
  assert.deepStrictEqual(await usadas(db), ['frase um'], 'as frases usadas não ficaram guardadas')
}
