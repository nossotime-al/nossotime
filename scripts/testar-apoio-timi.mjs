// Quem responde: as regras do Timi ou o apoio (Gemini)? Dono 28/12. Confere só a escolha, sem chamar ninguém.
// Rodar: node scripts/testar-apoio-timi.mjs (as travas também rodam).
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { ajuda, apoio, entender, MANUAL, paginasDoTimi, timi } from './agente-carregar.mjs'
import { base } from './testar-agente.mjs'
import { conferirJeitos } from './testar-jeitos-timi.mjs'

const todos = (quem, vinha, ...l) => l.map((f) => [f, quem, vinha])
/** [frase, quem responde, a última fala do Timi veio do apoio?] */
const CASOS = [
  ...todos('apoio', '', 'Qual a capital da França?', 'Quanto é 15% de 2300?', 'Qual a diferença entre dispensa e inexigibilidade?', 'O que é FUNDEB?', 'O que diz a lei de responsabilidade fiscal?', 'Me explica o que é empenho',
    'Me dá uma ideia para reduzir a fila de exames'),
  // isto não é do Nosso Time e as regras já sabem: nem chega ao Gemini (dono 28/12 11h05)
  ...todos('regras', '', 'Me ajuda a escrever um ofício para o Ministério Público pedindo mais prazo', 'Escreve um discurso para a inauguração da creche', 'Quem ganhou o jogo ontem?', 'Vai chover amanhã?'),
  ...todos('regras', '', 'O que está atrasado?', 'Qual a minha agenda amanhã?', 'O que está com o Carlos?', 'Cobra o Carlos do mutirão', 'Ana, levantar o estoque até sexta', 'Marca uma reunião com a Rita amanhã às 10h sobre a merenda', 'Como peço mais prazo?', 'Quem é você?', 'hummm', 'seu burro', 'Que horas são?'),
  // na dúvida passa a vez (dono 29/12 11h12): fala de um cartão que já existe, é recado, ou a resposta não diz quem
  ...todos('apoio', '', 'Timi, manda aquele ofício do MP pra Rita dar uma olhada.', 'Avisa que não dou conta de ir na reunião do orçamento.', 'Timi, passa pro Carlos cuidar da revisão da frota.', 'Timi, pode liberar o prazo extra que o Marcos pediu pro telhado.',
    'Timi, diz pro Marcos que não rola esse prazo extra pro telhado.', 'Carlos, a chave tá lá na recepção, viu.', 'Quem foi que mandou o comando da frota?', 'Quantas cadeiras já chegaram no estoque?'), ...todos('regras', '', 'quantos dias faltam para as vacinas?'),
  ...todos('regras', '', 'manda o Carlos resolver o mutirão do Benedito Bentes amanhã', 'cria um comando para o Carlos limpar a creche', 'fala com a Rita que a merenda chegou', 'o Carlos já concluiu o mutirão?', 'Quem fechou a compra das cadeiras?', 'me lembra da frota'),
  // continua a conversa do apoio
  ...todos('apoio', 'pergunta', 'sim', 'Carlos', 'com a Ana, às 15h'), ...todos('apoio', 'resposta', 'explica melhor', 'está errado'),
  // e não prende: pedido e pergunta que ele sabe voltam para as regras
  ...todos('regras', 'pergunta', 'O que está atrasado?', 'Cobra o Carlos do mutirão', 'hummm'), ...todos('regras', 'resposta', 'Ana, levantar o estoque até sexta', 'O que está atrasado?'),
]
const CONCEITO = [['O que é FUNDEB?', true], ['me explica o que é empenho', true], ['como está a dengue?', false], ['quais os números do FUNDEB?', false], ['o que é o pente-fino hoje', false]]
/** [o que o apoio mandou procurar, o que ele respondeu, o que a pessoa disse, o que o app busca] (dono 28/12 15h43) */
const BUSCAS = [
  ['quantos passageiros no aeroporto de Maceió?', '', 'ver aeroporto', 'dados públicos: quantos passageiros no aeroporto de Maceió?|ver aeroporto'],
  ['pente-fino: qual o maior gasto absurdo da saúde', '', 'Falo maior absurdo', 'pente-fino: qual o maior gasto absurdo da saúde?|Falo maior absurdo'],
  ['', 'Você pode consultar os dados públicos diretamente no menu do alto, na opção Dados públicos.', 'passageiros', 'passageiros'],
  ['', 'Eu só respondo sobre o Nosso Time: os dados que aparecem aqui e como usar o app. Para consultar dados públicos, acesse o menu.', 'capital da França', ''], ['', 'Você tem 2 comandos.', 'meus comandos', ''],
]
export function conferirApoio() {
  const falhas = conferirJeitos()
  for (const [f, quem, vinha] of CASOS) {
    const r = entender(f, { ...base }), x = !r || apoio.passaAVez(r, f, vinha) ? 'apoio' : 'regras'
    if (x !== quem) falhas.push(`"${f}" (${vinha || 'solta'}) foi para ${x}: ${JSON.stringify(r?.j.resposta ?? r?.j.formato)}`)
  }
  for (const [f, q] of CONCEITO) if (apoio.pedeConceito(f) !== q) falhas.push(`conceito: "${f}"`)
  for (const [procurar, resposta, dito, espera] of BUSCAS) { const l = apoio.buscasDoApoio(procurar, resposta, dito); if (l.join('|') !== espera) falhas.push(`busca do apoio: "${dito}" → ${l.join('|')}`) }
  const tela = readFileSync(new URL('../src/telas/ComandoVoz.tsx', import.meta.url), 'utf8')
  if (!/t\.dados = oQueTem\(/.test(tela) || !/buscasDoApoio\(doApoio\.procurar/.test(tela)) falhas.push('o apoio não recebe a lista do que o app tem, ou o app não procura o que ele pediu')
  // dono 29/12: o jeito novo só entra depois de a pessoa confirmar, e sai se ela desistir
  if (!(/await fi\.fazer\(v, arquivos\); acaba\(r\.diz, r\.itens\); aprende\(fi, v\)/.test(tela) && tela.split('ensinarJeito(novo)').length === 2) || !/ensinarJeito\(jeito\.current\.usado, true\)/.test(tela)) falhas.push('o Timi aprende um pedido sem a pessoa confirmar, ou não esquece o que saiu errado')
  // a cópia do app que o apoio lê: inteira, com toda função, todo botão e toda página de dados (dono 28/12 15h46: "cada atualização uma cópia vai pra ele")
  const { lerTimi, MAX_AJUDA, MAX_DADOS } = createRequire(import.meta.url)('../functions/timi.js'), tudo = timi.tudoDoApp({ eu: { tipo: 'secretario' } }), chega = lerTimi({ ajuda: tudo }).ajuda
  for (const f of MANUAL) if (!chega.includes(`${f.nome}: `)) falhas.push(`o apoio não recebe a função "${f.nome}"`)
  for (const k of Object.keys(ajuda.AJUDA)) if (!chega.includes(`${k}: `)) falhas.push(`o apoio não recebe o botão "${k}"`)
  if (tudo.length > MAX_AJUDA) falhas.push(`a cópia do app passou de ${MAX_AJUDA} letras e chega cortada: aumente MAX_AJUDA em functions/timi.js`)
  const paginas = Object.values(paginasDoTimi.PAGINAS_DO_TIMI).reduce((s, x) => s + x.diz.length + 60, 0); if (paginas > MAX_DADOS) falhas.push('a lista de dados chega cortada: aumente MAX_DADOS em functions/timi.js')
  return { falhas, total: CASOS.length + CONCEITO.length + BUSCAS.length, letras: tudo.length }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const r = conferirApoio(); r.falhas.forEach((f) => console.error('ERRO ' + f)); console.log(`${r.total - r.falhas.length} de ${r.total}. A cópia do app que o apoio lê tem ${r.letras} letras.`); process.exit(r.falhas.length ? 1 : 0) }
