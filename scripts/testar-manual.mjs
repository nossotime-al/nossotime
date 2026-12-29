/*
 * O Timi sabe explicar cada função do app (dono 27/12 12h28: "Ensine função por função do app, veja o código").
 * Cada função do manual responde a vários jeitos de perguntar, e um pedido de trabalho nunca vira explicação. Roda dentro de testar-agente.mjs.
 */
const JEITOS = [(n) => `Como funciona ${n}?`, (n) => `o que é ${n}`, (n) => `para que serve ${n}?`, (n) => `me explica ${n}`, (n) => `não sei usar ${n}`, (n) => `Timi, quero saber sobre ${n}`]
/** Do jeito que se fala: a pergunta e um pedaço da resposta certa. */
export const PERGUNTAS = [
  ['como vejo os dados de outros municípios?', /^No perfil do Governo, eu respondo/], ['como funcionam os dados das cidades?', /^No perfil do Governo, eu respondo/], ['como mudo a apresentação da reunião', /^Cada reunião da meta tem/], ['quem lança o gasto do projeto', /^É quem lança quanto/], ['quem alimenta o índice', /^Mostra cada valor do número/], ['o que é a linha do tempo da meta', /^Mostra cada valor do número/],
  ['Como funciona o nosso time', /^O Nosso Time organiza/], ['o que é esse app?', /^O Nosso Time organiza/], ['não sei usar o aplicativo', /^O Nosso Time organiza/], ['não entendo esse sistema', /^O Nosso Time organiza/], ['me explica isso aqui', /^O Nosso Time organiza/],
  ['Como funciona a vídeo conferência?', /^A videoconferência é/], ['como entro na videochamada', /^A videoconferência é/], ['como faço uma reunião online', /^A videoconferência é/], ['não consigo entrar na videoconferência', /^A videoconferência é/],
  ['quais as funções do app?', /^O app tem estas partes/], ['o que tem nesse app?', /^O app tem estas partes/], ['me mostra todas as funções', /^O app tem estas partes/],
  ['Como funciona o comando', /^Uma entrega com prazo/], ['como funciona o monitoramento', /^Um trabalho dividido em etapas/], ['como funciona a reunião', /^Pauta, participantes/], ['como funciona o chat', /^Converse com a equipe/], ['como funciona o painel', /^A sua tela principal/], ['como funciona a cobrança', /^Manda uma cobrança/],
  ['como ligo para alguém', /^O app não faz ligação/], ['como mando áudio', /toque no microfone/], ['como coloco foto no meu perfil', /Meu perfil/], ['onde fica o suporte', /^Uma conversa com o Time ADM/], ['esqueci minha senha', /link de nova senha/], ['como faço um comando que se repete toda semana', /se repete sozinho/],
  ['o que é o número vermelho', /^Verde é bom/], ['como funcionam as cores dos dados', /^Verde é bom/],
  ['como você aprende um jeito novo de pedir?', /^Quando você pede de um jeito/], ['você aprende?', /Jeito novo de pedir eu também guardo/],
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

/*
 * Dono 27/12 12h38: "em cada atualização você atualiza ele também para ele não ficar sem saber". Tela, item do menu, opção de Configurações ou botão
 * ensinado que nascer ou mudar de nome tem que ter resposta no Timi: explique em src/lib/agente/manual.ts e, se for tela nova, ponha a rota aqui.
 */
const ROTAS = {
  adm: 'o ADM', ajustes: 'as configurações', anotacoes: 'minhas anotações', antessala: 'a antessala', apresentacoes: 'as apresentações salvas', avisos: 'os avisos', caixa: 'as demandas', campo: 'o Time em Campo', chat: 'o chat', cobrancas: 'minhas cobranças', dados: 'dados públicos', historico: 'o histórico', item: 'o comando', novo: 'o comando',
  painel: 'o painel', painel2: 'as páginas do painel', pentefino: 'o pente-fino', plano: 'a central', prefeitura: 'as secretarias', ranking: 'o ranking', 'relatorio-semanal': 'o relatório', reuniao: 'a reunião', reunioes: 'a reunião', sala: 'a sala de comando', telao: 'o telão', 'tela-chefe': 'as telas de chefe', video: 'a videoconferência',
  // endereços internos, sem botão para a pessoa
  'arquivo-telas': '', complementos: '', 'criar-tela': '', fora: '', premium: '',
}
/** @param ler lê um arquivo do repositório */
export function conferirNovidades({ conversa, ler }) {
  const app = ler('src/App.tsx'), menu = app.slice(app.indexOf('className="menu-painel"'), app.indexOf('menu-sair')), falhas = [], perguntas = new Map()
  const rotas = [...new Set([...app.matchAll(/rota === '([a-z0-9-]+)'/g)].map((m) => m[1]))]
  for (const r of rotas) if (!(r in ROTAS)) falhas.push(`tela #${r} sem explicação`); else if (ROTAS[r]) perguntas.set(ROTAS[r], `tela #${r}`)
  const doMenu = [...menu.matchAll(/className="menu-item[^\n]*?<Icone n="[a-z]+" t=\{20\} \/>([^<{]{3,40})/g)].map((m) => m[1].replace(/ do\(a\) $/, '').trim())
  const doAjuste = [...ler('src/telas/Ajustes.tsx').matchAll(/^\s+(?:\.\.\.\(.*?\[)?\[?'[a-z]+', '', '([^']+)'/gm)].map((m) => m[1])
  const ensinados = [...ler('src/lib/ensino.ts').matchAll(/\['[a-z]+', \/\^[^/]+\/, '([^']+)'/g)].map((m) => m[1])
  for (const n of doMenu) perguntas.set(n, `menu "${n}"`); for (const n of doAjuste) perguntas.set(n, `Configurações "${n}"`); for (const n of ensinados) perguntas.set(n, `botão "${n}"`)
  for (const [n, onde] of perguntas) { const x = conversa([`Como funciona ${n}?`])[0]; if (/^(?:Ainda )?[Nn]ão (?:entendi|consegui)|^Me conte mais/.test(x.texto) || x.titulo) falhas.push(`${onde} sem explicação`) }
  return { total: perguntas.size, contagem: { menu: doMenu.length, ajustes: doAjuste.length, botoes: ensinados.length, rotas: rotas.length }, falhas }
}
