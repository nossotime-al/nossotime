/*
 * O Timi sabe explicar cada função do app (dono 27/12 12h28: "Ensine função por função do app, veja o código").
 * Cada função do manual responde a vários jeitos de perguntar, e um pedido de trabalho nunca vira explicação. Roda dentro de testar-agente.mjs.
 */
const JEITOS = [(n) => `Como funciona ${n}?`, (n) => `o que é ${n}`, (n) => `para que serve ${n}?`, (n) => `me explica ${n}`, (n) => `não sei usar ${n}`, (n) => `Timi, quero saber sobre ${n}`]
/** Do jeito que se fala: a pergunta e um pedaço da resposta certa. */
export const PERGUNTAS = [
  ['Como funciona o nosso time', /^O Nosso Time organiza/], ['o que é esse app?', /^O Nosso Time organiza/], ['não sei usar o aplicativo', /^O Nosso Time organiza/], ['não entendo esse sistema', /^O Nosso Time organiza/], ['me explica isso aqui', /^O Nosso Time organiza/],
  ['Como funciona a vídeo conferência?', /^A videoconferência é/], ['como entro na videochamada', /^A videoconferência é/], ['como faço uma reunião online', /^A videoconferência é/], ['não consigo entrar na videoconferência', /^A videoconferência é/],
  ['quais as funções do app?', /^O app tem estas partes/], ['o que tem nesse app?', /^O app tem estas partes/], ['me mostra todas as funções', /^O app tem estas partes/],
  ['Como funciona o comando', /^Uma entrega com prazo/], ['como funciona o monitoramento', /^Um trabalho dividido em etapas/], ['como funciona a reunião', /^Pauta, participantes/], ['como funciona o chat', /^Converse com a equipe/], ['como funciona o painel', /^A sua tela principal/], ['como funciona a cobrança', /^Manda uma cobrança/],
  ['como ligo para alguém', /^No Chat, abra a conversa/], ['como mando áudio', /toque no microfone/], ['como coloco foto no meu perfil', /Meu perfil/], ['onde fica o suporte', /^Uma conversa com o Time ADM/], ['esqueci minha senha', /link de nova senha/], ['como faço um comando que se repete toda semana', /salve como modelo/],
  ['como tiro print', /^Print não é permitido/], ['como mudo o layout', /^Muda o jeito da tela/], ['como mostro minha tela', /Mostrar a tela/], ['onde vejo o histórico', /^Guarda cada passo/], ['como crio uma meta?', /Nova meta/], ['como coloco um cartão no painel', /^Onde ficam todos os cartões/], ['como funciona a ata', /ata/i], ['tem como apagar mensagem?', /toque na lixeira/], ['me ensina tudo', /^O app tem estas partes/], ['como funciona cada função', /^O app tem estas partes/], ['como peço apoio', /Passar ou pedir apoio/], ['como sei quem viu o comando', /ciência/], ['quem pode ler minhas conversas?', /só as duas pessoas/], ['como marco férias', /férias|De que dia|de que dia/i], ['como peço mais prazo?', /^1\./], ['como funciona a catapulta', /^Não entendi\. Sei responder/],
]
const PEDIDOS = ['videoconferência amanhã às 10h com a Ana', 'Ana, fazer o relatório da vistoria até sexta', 'trocar o sistema da escola', 'Carlos, me explique o sistema da merenda até amanhã', 'como está a obra da creche?', 'o que está atrasado?', 'como está o mutirão?', 'cobra o Carlos do mutirão', 'qual a minha agenda amanhã?', 'quem me mandou comando?', 'Ana, organizar o banco de dados até sexta', 'o que o Carlos pediu?']
export function conferirManual({ conversa, doManual, MANUAL }) {
  const falhas = []; let total = 0
  for (const f of MANUAL) for (const j of JEITOS) { total++; const x = doManual(j(f.nome)); if (x?.texto !== f.texto) falhas.push([`manual: ${j(f.nome)}`, x ? `respondeu ${x.nome}` : 'não achou']) }
  for (const f of MANUAL) { total++; const x = conversa([`Como funciona ${f.nome}?`])[0]; if (!x.texto.startsWith(f.texto)) falhas.push([`manual na conversa: ${f.nome}`, x.texto]); if (/\bIA\b|—|→/.test(f.texto) || f.texto.length > 330) falhas.push([`texto do manual: ${f.nome}`, f.texto]) }
  for (const [p, q] of PERGUNTAS) { total++; const x = conversa([p])[0]; if (!q.test(x.texto)) falhas.push([`pergunta do app: ${p}`, x.texto]) }
  for (const p of PEDIDOS) { total++; if (doManual(p)) falhas.push([`pedido virou explicação: ${p}`, doManual(p).nome]) }
  return { total, falhas }
}
