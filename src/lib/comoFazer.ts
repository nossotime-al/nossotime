import { conceitosDe } from './primeiroUso'
import { ehNucleo, type Tipo } from './modelo'

/*
 * Como se faz cada coisa no celular (dono 26/12 23h35: "como é que eu mando um comando? Ele já ensina... Ele ensina tudo, tem que saber tudo").
 * O Timi ensina com estes passos e se oferece para fazer na hora. Os nomes são os dos botões de verdade: mudou o botão, muda aqui (trava).
 */
type Passo = { como: string; passos: string; so?: 'chefe' | 'equipe' }
export const COMO_FAZER: Passo[] = [
  { como: 'mandar um comando', so: 'chefe', passos: 'Diga ao Timi para quem é, o que precisa ser feito e até quando. Ele monta, você confere e toca em Enviar. Exemplo: "Ana, levantar o estoque de vacinas até sexta". Pelo formulário: Timi, botão +, Formulário.' },
  { como: 'criar uma tarefa', so: 'equipe', passos: 'Toque no Timi, no botão + e em Formulário. Escolha para quem é, escreva o assunto, ponha o prazo e envie.' },
  { como: 'fazer um monitoramento', so: 'chefe', passos: 'Peça ao Timi: "monitorar a reforma da escola, com o Carlos, até dia 30". Ele monta e você envia. O trabalho ganha etapas; quem recebe conclui cada uma com foto ou frase, e você vê o que andou.' },
  { como: 'monitorar uma obra', so: 'chefe', passos: 'Igual ao monitoramento, dizendo o local: "obra da creche do Benedito Bentes, com o Carlos, até março". Cada etapa tem foto e prazo.' },
  { como: 'acompanhar de perto um comando que já existe', so: 'chefe', passos: 'Abra o comando, toque em Mais opções e em Quero monitorar. Ou peça ao Timi: "monitora o mutirão".' },
  { como: 'marcar uma reunião', passos: 'Em Reuniões, toque em + Nova reunião.', so: 'equipe' },
  { como: 'marcar uma reunião', passos: 'Diga ao Timi o assunto, o dia, a hora e quem participa. Ou em Reuniões, toque em + Nova reunião.', so: 'chefe' },
  { como: 'responder a uma reunião', passos: 'Abra a reunião e toque em Aceitar ou Recusar, ou diga ao Timi "aceita a reunião". Convocação do Secretário só tem Ciente.' },
  { como: 'fazer a ata e transformar uma decisão em comando', passos: 'Abra a reunião, escreva ou fale a ata e toque em Salvar ata. Uma decisão da ata pode virar comando ali mesmo.' },
  { como: 'criar um lembrete', so: 'chefe', passos: 'Diga ao Timi "me lembre de ligar para o Conselho na terça". Só você vê. Para rever: Demandas, Mais, Meus lembretes.' },
  { como: 'criar um lembrete', so: 'equipe', passos: 'Toque no Timi, no botão + e em Formulário, e escolha Lembrete. Só você vê. Para rever: Demandas, Mais, Meus lembretes.' },
  { como: 'consultar um comando, saber como está ou com quem está', passos: 'Pergunte ao Timi: "como está o mutirão?", "o que está com o Marcos?", "o que está atrasado?". Pela tela: Demandas mostra um por vez; em Mais ficam a busca, a escolha (abertos, atrasados, urgentes, fechados) e a lista.' },
  { como: 'cobrar alguém', so: 'chefe', passos: 'Diga ao Timi "cobra o Carlos do mutirão". Ou abra o comando atrasado e toque em Cobrar. A pessoa vê uma janela até responder, e você vê quando ela viu.' },
  { como: 'responder a uma cobrança', passos: 'A cobrança abre sozinha na tela: escreva a resposta ali. Ou diga ao Timi o que quer responder.' },
  { como: 'dar ciência', passos: 'Abra o que chegou e toque em Dar ciência, ou diga ao Timi "dá ciência em tudo que chegou". Quem mandou fica sabendo que você viu.' },
  { como: 'mudar ou pedir mais prazo', passos: 'Diga ao Timi qual é, a data nova e o motivo. Quem mandou muda o prazo na hora; quem recebeu faz um pedido, e o chefe aprova ou nega.' },
  { como: 'concluir um comando ou uma tarefa', passos: 'Abra e toque em Fechar como resolvido, conte como foi resolvido e, se tiver, ponha a foto. Ou diga ao Timi "conclui a tarefa tal" e o que foi feito. Só o responsável, quem criou ou o chefe concluem.' },
  { como: 'cancelar um comando', passos: 'Abra, toque em Mais opções e em Encerrar sem resolver, com o motivo. Ou peça ao Timi.' },
  { como: 'passar para outra pessoa ou pedir ajuda', passos: 'Abra, toque em Passar ou pedir apoio e escolha a pessoa. Ou diga ao Timi "passa a tarefa tal para a Rita".' },
  { como: 'comentar ou mandar foto e arquivo', passos: 'Abra o comando e toque em Responder; o clipe junta foto ou arquivo. Com @ e o nome você chama alguém.' },
  { como: 'ver o que já aconteceu num comando', passos: 'Abra, toque em Mais opções e em Histórico: cada passo, com nome e hora.' },
  { como: 'mandar mensagem', passos: 'Diga ao Timi "manda mensagem para a Ana avisando que...". Ou abra o Chat, na barra de baixo.' },
  { como: 'gerar um relatório', passos: 'Em Demandas: Mais, Gerar relatório. De um comando só: abra, Mais opções, Gerar relatório. Sai em PDF.' },
  { como: 'ver os dados públicos', so: 'chefe', passos: 'No menu do alto, toque em Dados públicos. A análise do time fica em cada quadro. A versão completa fica no computador.' },
  { como: 'ver as secretarias', so: 'chefe', passos: 'Quem é Prefeito(a) ou Governador(a) vê todas no menu do alto. Entre em uma para ver o painel dela.' },
  { como: 'mudar a cor, o estilo, o som ou as notificações', passos: 'Diga ao Timi, por exemplo "muda a cor para vinho". Ou menu do alto, Configurações.' },
  { como: 'avisar férias', passos: 'Diga ao Timi de que dia a que dia e quem fica no seu lugar. Ou Configurações, Férias.' },
  { como: 'trocar a senha, a foto ou entrar em 2 etapas', passos: 'Menu do alto, Configurações. O Timi abre a tela certa para você.' },
  { como: 'rever a apresentação do app', passos: 'Menu do alto, Conhecer o app.' },
  { como: 'falar com o suporte', passos: 'Menu do alto, Suporte.' },
  { como: 'convidar uma pessoa nova', passos: 'É com o administrador do órgão: menu do alto, ADM, Gerar link de convite.' },
]
/** O manual que vai junto da pergunta, só com o que serve para o cargo da pessoa. */
export const manualDoApp = (t?: Tipo) => [
  ...conceitosDe(t).map((c) => `O que é ${c.nome}: ${c.frase} ${c.detalhes.join(' ')} Exemplo: ${c.exemplo}`),
  ...COMO_FAZER.filter((p) => !p.so || (p.so === 'chefe') === ehNucleo(t)).map((p) => `Como ${p.como}: ${p.passos}`),
].join('\n')
