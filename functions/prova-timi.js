/* A prova do Timi com o Gemini junto (dono 29/12 10h44): as frases do treino passam pelas regras e, o que elas não entendem, vai ao Gemini, como no app.
 * Mostra o que a pessoa receberia; quem dá a nota é a rodada de treino. Pessoas e cartões inventados, sem tocar no banco e sem publicar nada.
 * Também mostra o que ele aprenderia a pedir (src/lib/agente/jeitoNovo.ts). Frase que começa com "!" vai direto ao Gemini: é como as regras
 * estavam antes da correção. Só à mão, pelo workflow "Testar o Timi com a Meta", opção prova: usa GEMINI_CHAVE, uns centavos por prova. */
require('./prova-comum')().then(async ({ responder, linha, gasto, emLotes }) => {
  const frases = require('node:fs').readFileSync(__dirname + '/prova-timi.txt', 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'))
  for (const l of await emLotes(frases, async (l, k) => { const f = l.replace(/^!/, ''); return linha(k + 1, f, await responder(f, l !== f)) })) console.log(l)
  console.log(gasto()); process.exit(0)
}).catch((e) => { console.log(`::error title=Prova do Timi::${e.message}`); process.exit(1) })
