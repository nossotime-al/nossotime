// Quem responde: as regras do Timi ou o apoio (Gemini)? Dono 28/12. Confere só a escolha, sem chamar ninguém.
// Rodar: node scripts/testar-apoio-timi.mjs (as travas também rodam).
import { fileURLToPath } from 'node:url'
import { apoio, entender } from './agente-carregar.mjs'
import { base } from './testar-agente.mjs'

const todos = (quem, vinha, ...l) => l.map((f) => [f, quem, vinha])
/** [frase, quem responde, a última fala do Timi veio do apoio?] */
const CASOS = [
  ...todos('apoio', '', 'Qual a capital da França?', 'Quanto é 15% de 2300?', 'Qual a diferença entre dispensa e inexigibilidade?', 'O que é FUNDEB?', 'O que diz a lei de responsabilidade fiscal?', 'Me explica o que é empenho',
    'Me dá uma ideia para reduzir a fila de exames'),
  // isto não é do Nosso Time e as regras já sabem: nem chega ao Gemini (dono 28/12 11h05)
  ...todos('regras', '', 'Me ajuda a escrever um ofício para o Ministério Público pedindo mais prazo', 'Escreve um discurso para a inauguração da creche', 'Quem ganhou o jogo ontem?', 'Vai chover amanhã?'),
  ...todos('regras', '', 'O que está atrasado?', 'Qual a minha agenda amanhã?', 'O que está com o Carlos?', 'Cobra o Carlos do mutirão', 'Ana, levantar o estoque até sexta', 'Marca uma reunião com a Rita amanhã às 10h sobre a merenda', 'Como peço mais prazo?', 'Quem é você?', 'hummm', 'seu burro', 'Que horas são?'),
  // continua a conversa do apoio
  ...todos('apoio', 'pergunta', 'sim', 'Carlos', 'com a Ana, às 15h'), ...todos('apoio', 'resposta', 'explica melhor', 'está errado'),
  // e não prende: pedido e pergunta que ele sabe voltam para as regras
  ...todos('regras', 'pergunta', 'O que está atrasado?', 'Cobra o Carlos do mutirão', 'hummm'), ...todos('regras', 'resposta', 'Ana, levantar o estoque até sexta', 'O que está atrasado?'),
]
const CONCEITO = [['O que é FUNDEB?', true], ['me explica o que é empenho', true], ['como está a dengue?', false], ['quais os números do FUNDEB?', false], ['o que é o pente-fino hoje', false]]
export function conferirApoio() {
  const falhas = []
  for (const [f, quem, vinha] of CASOS) {
    const r = entender(f, { ...base }), x = !r || apoio.passaAVez(r, f, vinha) ? 'apoio' : 'regras'
    if (x !== quem) falhas.push(`"${f}" (${vinha || 'solta'}) foi para ${x}: ${JSON.stringify(r?.j.resposta ?? r?.j.formato)}`)
  }
  for (const [f, q] of CONCEITO) if (apoio.pedeConceito(f) !== q) falhas.push(`conceito: "${f}"`)
  return { falhas, total: CASOS.length + CONCEITO.length }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = conferirApoio(); r.falhas.forEach((f) => console.error('ERRO ' + f)); console.log(`${r.total - r.falhas.length} de ${r.total}`); process.exit(r.falhas.length ? 1 : 0) }
