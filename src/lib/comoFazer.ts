import { conceitosDe } from './primeiroUso'
import { ehNucleo, type Tipo } from './modelo'

/*
 * Como se faz cada coisa no celular (dono 26/12 23h35: "como é que eu mando um comando? Ele já ensina... Ele ensina tudo, tem que saber tudo").
 * O Timi ensina com estes passos e se oferece para fazer na hora. Os nomes são os dos botões de verdade: mudou o botão, muda aqui (trava).
 */
type Passo = { como: string; /** a pergunta que cai aqui, sem acento: o agente de regras ensina com estes passos (src/lib/agente) */ se: RegExp; passos: string; so?: 'chefe' | 'equipe' }
export const COMO_FAZER: Passo[] = [
  { como: 'mandar um comando', se: /(?:mand|cri|envi|faz|faco)\w* (?:um |uma |o |a |os )?(?:nov[oa] )?(?:comando|ordem|demanda|tarefa)/, so: 'chefe', passos: 'Diga ao Timi para quem é, o que precisa ser feito e até quando. Ele monta, você confere e toca em Enviar. Exemplo: "Ana, levantar o estoque de vacinas até sexta". Pelo formulário: Timi, botão +, Formulário.' },
  { como: 'criar uma tarefa', se: /(?:mand|cri|envi|faz|faco)\w* (?:um |uma |a )?(?:nov[oa] )?(?:comando|tarefa|demanda)/, so: 'equipe', passos: 'Diga ao Timi para quem é, o que precisa ser feito e até quando. Ele monta, você confere e toca em Enviar. Exemplo: "Ana, levantar o estoque de vacinas até sexta". Pelo formulário também dá: no Timi, toque em + e em Formulário.' },
  { como: 'fazer um monitoramento', se: /(?:mand|cri|faz|faco|abr)\w* (?:um |o )?(?:novo )?monitoramento|monitor\w* (?:um |algo|um trabalho)/, so: 'chefe', passos: 'Monitoramento agora é meta. Na Central, crie a meta e, dentro dela, os projetos. Cada projeto tem etapas; quem recebe conclui cada uma com foto ou frase.' },
  { como: 'monitorar uma obra', se: /\bobras?\b/, so: 'chefe', passos: 'A obra também é meta. Na Central, crie a meta e marque o projeto como obra, com o local. Cada etapa tem foto e prazo.' },
  { como: 'acompanhar de perto um comando que já existe', se: /acompanh\w*|monitor\w* (?:um |o )?comando|radar/, so: 'chefe', passos: 'Abra o comando, toque em Mais opções e em Quero monitorar. Ou peça ao Timi: "monitora o mutirão".' },
  { como: 'marcar uma reunião', se: /(?:(?:marc|cri|agend|faz|faco|convoc)\w* .*|^(?:uma |a )?(?:nova )?)reuniao/, passos: 'Diga ao Timi o assunto, o dia, a hora e quem participa. Ou em Reuniões, toque em + Nova reunião.', so: 'equipe' },
  { como: 'marcar uma reunião', se: /(?:(?:marc|cri|agend|faz|faco|convoc)\w* .*|^(?:uma |a )?(?:nova )?)reuniao/, passos: 'Diga ao Timi o assunto, o dia, a hora e quem participa. Ou em Reuniões, toque em + Nova reunião.', so: 'chefe' },
  { como: 'responder a uma reunião', se: /(?:respond|aceit|recus|confirm)\w* .*(?:reuniao|convite|convocacao)/, passos: 'Abra a reunião e toque em Aceitar ou Recusar, ou diga ao Timi "aceita a reunião". Convocação do Secretário só tem Ciente.' },
  { como: 'fazer a ata e transformar uma decisão em comando', se: /\bata\b|decisao/, passos: 'Abra a reunião, escreva ou fale a ata e toque em Salvar ata. Uma decisão da ata pode virar comando ali mesmo.' },
  { como: 'criar um lembrete', se: /lembrete|lembrar/, so: 'chefe', passos: 'Diga ao Timi "me lembre de ligar para o Conselho na terça". Só você vê. Para rever: Demandas, Mais, Meus lembretes.' },
  { como: 'criar um lembrete', se: /lembrete|lembrar/, so: 'equipe', passos: 'Diga ao Timi "me lembre de ligar para o Conselho na terça". Ou no Timi, toque em + e em Formulário, e escolha Lembrete. Só você vê. Para rever: Demandas, Mais, Meus lembretes.' },
  { como: 'consultar um comando, saber como está ou com quem está', se: /(?:consult|procur|ach|encontr|localiz|busc|pesquis|ve|vejo)\w* .*(?:comando|tarefa|demanda|atrasad)|saber .*(?:com quem|como esta)/, passos: 'Pergunte ao Timi: "como está o mutirão?", "o que está com o Marcos?", "o que está atrasado?". Pela tela: Demandas mostra um por vez; em Mais ficam a busca, a escolha (abertos, atrasados, urgentes, fechados) e a lista.' },
  { como: 'cobrar alguém', se: /\bcobr(?:ar|o|a)\b/, so: 'chefe', passos: 'Diga ao Timi "cobra o Carlos do mutirão". Ou abra o comando atrasado e toque em Cobrar. A pessoa vê uma janela até responder, e você vê quando ela viu. Cobrou, o cartão de cobrar sai da conversa do Timi naquele dia.' },
  { como: 'responder a uma cobrança', se: /respond\w* .*cobranca/, passos: 'A cobrança abre sozinha na tela: escreva a resposta ali. Ou diga ao Timi o que quer responder.' },
  { como: 'dar ciência', se: /ciencia/, passos: 'Abra o que chegou e toque em Dar ciência, ou diga ao Timi "dá ciência em tudo que chegou". Quem mandou fica sabendo que você viu.' },
  { como: 'pedir para fazer em etapas', se: /em etapas|pedido de etapas/, passos: 'Diga ao Timi: "pedir etapas no comando da quadra". Ou abra o comando que você recebeu e toque em Pedir para fazer em etapas (no celular, em Mais opções, Etapas). Escreva cada etapa, com data se quiser, e envie. Quem mandou aprova ou nega.' },
  { como: 'mudar ou pedir mais prazo', se: /prazo/, passos: 'Diga ao Timi qual é, a data nova e o motivo. Quem mandou muda o prazo na hora; quem recebeu faz um pedido, e o chefe aprova ou nega.' },
  { como: 'concluir a minha tarefa na etapa de um projeto', se: /(?:minha tarefa|tarefa minha) (?:n|d)a etapa|(?:conclu|pass|aprov)\w* (?:a |uma )?(?:proxima )?etapa/, passos: 'Abra o projeto e toque em Ver as etapas. Toque em Concluir minha tarefa e explique como concluiu; a foto é opcional. Antes disso, em Escrever ou anexar, você registra o andamento quantas vezes quiser. Quando todos concluem, a etapa passa sozinha.' },
  { como: 'concluir um comando ou uma tarefa', se: /conclu\w*|finaliz\w*|fech\w*|termin\w*|dar baixa/, passos: 'Abra e toque em Fechar como resolvido, conte como foi resolvido e, se tiver, ponha a foto. Ou diga ao Timi "conclui a tarefa tal" e o que foi feito. Só o responsável, quem criou ou o chefe concluem.' },
  { como: 'cancelar um comando', se: /(?:cancel|encerr)\w*/, passos: 'Abra, toque em Mais opções e em Encerrar sem resolver, com o motivo. Ou peça ao Timi.' },
  { como: 'apagar um comando', se: /(?:apag|exclu|delet)\w*/, passos: 'Abra, toque em Mais opções e em Excluir. Só quem criou apaga, e pede a senha de 6 dígitos. Fica na lixeira por 30 dias. Ou peça ao Timi.' },
  { como: 'passar para outra pessoa ou pedir ajuda', se: /repass\w*|passar? .*(?:outr|pessoa|alguem)|passo .*(?:outr|pessoa|alguem)|(?:apoio|ajuda) (?:de|a|para)/, passos: 'Abra, toque em Passar ou pedir apoio e escolha a pessoa. Ou diga ao Timi "passa a tarefa tal para a Rita".' },
  { como: 'comentar ou mandar foto e arquivo', se: /coment\w*|anex\w*|(?:mand|envi|coloc|junt)\w* .*(?:foto|arquivo|pdf|documento)/, passos: 'Abra o comando e toque em Responder; o clipe junta foto ou arquivo. Com @ e o nome você chama alguém.' },
  { como: 'ver o que já aconteceu num comando', se: /historico|ja aconteceu/, passos: 'Abra, toque em Mais opções e em Histórico: cada passo, com nome e hora.' },
  { como: 'mandar mensagem', se: /mensagem|convers\w*|\bchat\b/, passos: 'Diga ao Timi "manda mensagem para a Ana avisando que...". Ou diga "abre o chat".' },
  { como: 'gerar um relatório', se: /relatorio|\bpdf\b/, passos: 'Em Demandas: Mais, Gerar relatório. De um comando só: abra, Mais opções, Gerar relatório. Sai em PDF.' },
  { como: 'ver os dados públicos', se: /dados? publicos?|dados d[aoe]|ibge/, so: 'chefe', passos: 'Pergunte ao Timi: ele mostra o dado, a fonte e a última atualização, e você pode compartilhar. No computador, toque em Dados públicos no menu do alto; a análise do time fica em cada quadro.' },
  { como: 'ver as secretarias', se: /secretarias/, so: 'chefe', passos: 'Quem é Prefeito(a) ou Governador(a) vê todas no menu do alto. Entre em uma para ver o painel dela.' },
  { como: 'mudar a cor, o estilo, o som ou as notificações', se: /\b(?:cor|cores|estilo|som|vibr\w*|notificac\w*|layout|tema)\b/, passos: 'Diga ao Timi, por exemplo "muda a cor para vinho". Ou menu do alto, Configurações.' },
  { como: 'avisar férias', se: /ferias|substituto/, passos: 'Diga ao Timi de que dia a que dia e quem fica no seu lugar. Ou Configurações, Férias.' },
  { como: 'trocar a senha, a foto ou entrar em 2 etapas', se: /senha|minha foto|foto (?:de|do) perfil|(?:2|duas) etapas/, passos: 'Menu do alto, Configurações. O Timi abre a tela certa para você.' },
  { como: 'instalar o app no celular', se: /instal\w*|tela de inicio/, passos: 'Menu do alto, Configurações, Instalar o app. Ele fica na tela de início, como um aplicativo.' },
  { como: 'sair da conta', se: /\bsai(?:r|o)\b|deslog\w*/, passos: 'Menu do alto, Configurações, Sair do Nosso Time. No computador, também no fim do menu.' },
  { como: 'rever a apresentação do app', se: /(?:rever|ver) .*(?:apresentacao|visita)|conhecer o app/, passos: 'Menu do alto, Conhecer o app.' },
  { como: 'falar com o suporte', se: /suporte/, passos: 'Menu do alto, Suporte.' },
  { como: 'convidar uma pessoa nova', se: /(?:convid|adicion|inclu|coloc)\w* .*(?:pessoa|usuario|servidor|gente|alguem)|convite|cadastr\w*/, passos: 'É com o administrador do órgão: menu do alto, ADM, Gerar link de convite.' },
]
/** O manual que vai junto da pergunta, só com o que serve para o cargo da pessoa. */
export const manualDoApp = (t?: Tipo) => [
  ...conceitosDe(t).map((c) => `O que é ${c.nome}: ${c.frase} ${c.detalhes.join(' ')} Exemplo: ${c.exemplo}`),
  ...COMO_FAZER.filter((p) => !p.so || (p.so === 'chefe') === ehNucleo(t)).map((p) => `Como ${p.como}: ${p.passos}`),
].join('\n')
