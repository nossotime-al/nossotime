import { base } from './ler'

/*
 * A memória do Timi (dono 27/12: "lista do que o usuário possivelmente pode perguntar ao timi para ele decorar, ele precisa criar memória").
 * Aqui fica o que NÃO muda de um dia para o outro: como se faz, quem pode, onde fica. O que muda (agenda, comandos, números) ele busca na hora.
 * Só responde quando a pergunta é a mesma, mesmo dita com outras palavras. Na dúvida fica calado e o caminho de sempre continua.
 * Mudou uma função do app, muda a resposta aqui. Pergunta nova: uma linha a mais. Teste: node scripts/testar-memoria-timi.mjs
 */
type Mais = { /** resposta de quem não é chefe nem gabinete, quando é outra */ equipe?: string; /** tela que o botão abre */ abrir?: string; /** outros jeitos de perguntar */ ou?: string[]; /** as regras já respondem bem (passo a passo, manual ou na hora): conta na lista e a memória só entra se elas não souberem */ ja?: boolean }
export type Fato = [pergunta: string, resposta: string, mais?: Mais]
const SO_CHEFE = 'Isso é com os chefes e gabinetes.'
const FORM = 'formulario', CFG = 'configuracoes', DEM = 'demandas', REU = 'reunioes'

export const MEMORIA: Record<string, Fato[]> = {
  'No dia a dia': [
    ['Estou aprendendo, por onde começo?', 'Comece por mim: pergunte "o que eu tenho para hoje?". Depois veja o Conhecer o app, no menu do alto.', { ou: ['Sou novo aqui, o que faço?', 'Nunca usei o app, como começo?'] }],
    ['Recebi um comando, o que eu faço agora?', 'Abra, dê ciência para mostrar que viu e olhe o prazo. Quando terminar, conclua no próprio comando.', { ou: ['Chegou uma tarefa para mim, e agora?'] }],
    ['Não entendi o comando, com quem eu falo?', 'Pergunte no próprio comando, em Responder: quem mandou recebe na hora. Ou mande mensagem no Chat.', { ou: ['Tenho dúvida no comando, a quem pergunto?'] }],
    ['Não vou conseguir terminar hoje, e agora?', 'Peça mais prazo antes de vencer. Me diga qual é, a data nova e o motivo, e eu monto o pedido.', { ou: ['Não vai dar tempo, o que faço?', 'Vou atrasar o comando, o que faço?'] }],
    ['Esse serviço não é meu, o que faço?', 'Passe para a pessoa certa: abra, toque em Passar ou pedir apoio e diga o motivo. Se não souber quem é, avise em Responder.', { ou: ['Não é comigo, como devolvo?', 'Recebi um comando errado, o que faço?'] }],
    ['Preciso de ajuda para terminar, como peço?', 'Me diga: "pede apoio da Rita no mutirão". Ou abra o comando e toque em Passar ou pedir apoio.', { ou: ['Como chamo mais gente para um comando já aberto?', 'Como coloco mais uma pessoa no comando?', 'Não dou conta sozinho, como peço ajuda?'] }],
    ['Estou doente hoje, como aviso?', 'Mande mensagem no Chat para a chefia ou o gabinete. Se o que está com você vence hoje, peça mais prazo ou passe para um colega.', { abrir: 'chat', ou: ['Vou faltar hoje, como aviso?'] }],
    ['Terminei, o que eu faço?', 'Me diga "conclui" e o nome do comando, e conte o que foi feito. Se você só ajudou, toque em "Concluí minha parte".', { ou: ['Já fiz o serviço, e agora?'] }],
    ['Esqueci de colocar a foto, e agora?', 'Se está aberto, abra, toque em Responder e no clipe. Se já fechou, reabra o comando e mande a foto.', { ou: ['Fechei o comando sem a foto, o que faço?'] }],
    ['Concluí sem querer, como volto?', 'Abra o comando e toque em Reabrir. Ele volta para a lista com o histórico guardado.', { ou: ['Errei, concluí sem querer, e agora?', 'Fechei sem querer, e agora?', 'Fechei o comando errado, como volto?'] }],
    ['O chefe viu que eu terminei?', 'Quem mandou é avisado na hora em que você conclui. O texto e a foto ficam no comando.'],
    ['O chefe já aprovou o meu prazo?', 'Abra o comando: se foi aprovado, aparece a data nova. Você também recebe um aviso no sino, aprovado ou não.', { ou: ['Já responderam o meu pedido de prazo?'] }],
    ['Apareceu uma tela vermelha, o que é isso?', 'É uma cobrança. Escreva a resposta ali mesmo ou toque em "Vi a cobrança". Quem cobrou fica sabendo.', { ou: ['Que janela vermelha é essa?'] }],
    ['Fui marcado num comando, por quê?', 'Alguém escreveu o seu @ ou chamou você para ajudar. Abra o comando e veja o histórico: diz quem foi.'],
    ['Estou na rua sem internet, o que faço?', 'A vistoria do Time em Campo fica guardada no aparelho e segue depois. No Nosso Time, espere a internet voltar para enviar.'],
    ['Posso fazer tudo pelo celular?', 'O dia a dia, sim: ver, responder, concluir, mandar foto, entrar em reunião e me perguntar qualquer dado público. A Central, as metas e as páginas ficam no computador.', { equipe: 'Pode: ver, responder, concluir, mandar foto e entrar em reunião.' }],
    ['Vou me atrasar para a reunião, como aviso?', 'Mande mensagem no Chat para quem chamou. Me diga o nome da pessoa que eu preparo.', { abrir: 'chat' }],
    ['O que ficou decidido na reunião?', 'Está na ata. Em Reuniões, abra a reunião encerrada.', { abrir: REU, ou: ['Perdi a reunião, onde vejo o que decidiram?'] }],
    ['Perdi o celular, e agora?', 'Entre em outro aparelho, troque a senha em Configurações e avise o ADM do órgão.', { ou: ['Roubaram o meu celular, o que faço?'] }],
    ['Troquei de celular, perco tudo?', 'Não. Está tudo na sua conta: entre com o mesmo e-mail e senha. Depois instale o app e ative os alertas de novo.'],
    ['Troquei de número, onde mudo?', 'Em Configurações, Meu perfil. Mude logo: o código de entrar pode ir para o WhatsApp.', { abrir: CFG }],
    ['Quem vê a minha foto?', 'As pessoas que usam o app com você. Para trocar: Configurações, Meu perfil.'],
    ['Apareceu nova versão, o que é?', 'O app melhorou. Toque em Atualizar: é rápido e você não perde nada.'],
    ['Um colega não consegue entrar, o que faço?', 'Peça para tocar em "Esqueci a senha", na entrada. Se não resolver, o ADM do órgão confere o acesso.', { ou: ['Não consigo entrar, o que faço?'] }],
    ['Mandei errado, e agora?', 'Para corrigir: abra, Mais opções, Editar, com o motivo. Para desistir: Mais opções, Encerrar sem resolver ou Excluir.', { ou: ['Dá para desfazer um comando que mandei errado?', 'Como desfaço um comando?', 'Enviei com erro, como corrijo?'] }],
    ['Mandei para a pessoa errada, como conserto?', 'Me diga "passa o comando para" e o nome certo. O prazo continua o mesmo e fica no histórico.', { ou: ['Escolhi a pessoa errada, como troco?'] }],
    ['Posso ver o pedido antes de enviar?', 'Pode. Eu mostro tudo montado e você muda o que quiser. Só sai quando você toca em Enviar.', { ou: ['Posso ver o que mandei antes de enviar?', 'Posso conferir antes de mandar?'] }],
    ['Não estou achando um comando, onde ele está?', 'Me diga o assunto dele, por exemplo "como está a merenda?". Se já fechou, está em Demandas, no filtro de concluídos.', { abrir: DEM, ou: ['O comando sumiu, o que faço?'] }],
    ['O chefe vê o que eu escrevo para você?', 'Não. A nossa conversa é só sua. Ele vê o que você envia. Só ofensa contra colega fica registrada, sem as palavras.', { equipe: 'Não. A nossa conversa é só sua. O chefe vê o que você envia. Só ofensa contra colega fica registrada, sem as palavras.', ou: ['O chefe pode ver o que eu escrevo aqui?', 'Alguém lê a minha conversa com você?'] }],
    ['Quem pode me ajudar com um assunto?', 'Me pergunte "quem trabalha em" e o setor, que eu mostro os nomes. Depois é só dizer o que pedir.', { ou: ['Quem pode me ajudar com vacina?'] }],
    ['Como sei se foi enviado?', 'Aparece a confirmação na hora, e ele entra em Demandas. Quando a pessoa der ciência, você vê no comando.', { abrir: DEM, ou: ['Será que foi enviado?'] }],
    ['A pessoa não responde, o que eu faço?', 'Se o prazo passou, cobre: me diga "cobra" e o nome. Antes disso, comente no comando ou ligue pelo Chat.', { equipe: 'Comente no comando ou mande mensagem no Chat. Se continuar, avise quem mandou.' }],
    ['O pedido de prazo chegou, o que eu faço?', 'Abra o comando, veja o motivo e toque em Aprovar ou Negar. A pessoa é avisada na hora.', { ou: ['Alguém pediu mais prazo, o que eu faço?'] }],
    ['Como me preparo para a reunião com o Prefeito?', 'Gere o relatório em Demandas. Os números da área, pergunte para mim. No computador, a análise do dado monta o resumo com ações e prazos.', { equipe: 'Gere o relatório em Demandas: Mais, Gerar relatório.', ou: ['Me prepara para a reunião com o prefeito?'] }],
    ['Chegou dinheiro novo?', 'Quando entra emenda, repasse ou convênio, aparece um alerta no painel do computador. Se quiser saber agora, me pergunte: "quanto entrou de emenda?".', { equipe: SO_CHEFE, abrir: 'dados' }],
    ['Vou sair de férias, quem cuida das minhas coisas?', 'O substituto que você escolher. Me diga os dias e o nome que eu preparo.', { abrir: CFG, ou: ['Estou saindo de férias, quem fica no meu lugar?', 'Estou saindo de férias, quem cuida das minhas coisas?'] }],
    ['Como fecho o meu dia?', 'Me pergunte "o que está atrasado?" e "o que vence amanhã?". Responda cobranças e dê ciência no que chegou.', { ou: ['O que olho antes de ir embora?'] }],
    ['Como começo o meu dia?', 'Me pergunte "o que eu tenho para hoje?". Resolva primeiro cobranças, depois o atrasado e o que vence hoje.', { ou: ['O que olho de manhã?'] }],
  ],
  'O Timi': [
    ['Quem é você?', 'Sou o Timi, o seu assessor aqui no Nosso Time. Monto comandos, reuniões e lembretes e tiro dúvidas.', { equipe: 'Sou o Timi, o seu assessor aqui no Nosso Time. Monto tarefas, reuniões e lembretes, digo o que está com você e tiro dúvidas do app.', ou: ['Qual o seu nome?', 'Quem é o Timi?'], ja: true }],
    ['O que você sabe fazer?', 'Monto comando, reunião e lembrete, cobro, mudo prazo e respondo sobre a sua agenda, a equipe, os dados públicos, as metas e o pente-fino.', { equipe: 'Monto tarefa, reunião e lembrete, digo o que está com você e os seus prazos e ensino o app. Também dou ciência, comento, peço prazo e concluo por você.', ou: ['No que você pode me ajudar?', 'Para que você serve?', 'O que você faz?'], ja: true }],
    ['O que você não faz?', 'Não envio nada sem o seu toque, não leio as suas conversas do Chat e não invento número.'],
    ['Você é uma pessoa ou um robô?', 'Sou um assessor automático do app. Para falar com gente, use o Chat ou o Suporte, no menu do alto.', { ou: ['Você é um robô?', 'Você é uma pessoa de verdade?'] }],
    ['Você envia alguma coisa sozinho?', 'Não. Eu monto, você confere, e só sai quando você toca em Enviar.', { ou: ['Você manda alguma coisa sem eu ver?'] }],
    ['Você aprende com o que eu falo?', 'Aprendo. Quando não sei o que é um termo do Nosso Time, eu procuro a resposta e guardo para a próxima vez. Jeito novo de pedir eu também guardo, depois que você confirma. Se eu errar, diga "está errado" que eu apago e respondo de novo.'],
    ['Você entende áudio?', 'Entendo. Toque no microfone, fale o pedido inteiro e confira o que eu escrevi.', { ou: ['Posso falar em vez de escrever?', 'Dá para mandar áudio para você?'] }],
    ['Você lê foto ou documento?', 'Leio. Mande a foto ou o PDF e diga o que quer. Se for um pedido, eu monto e você confere.', { ou: ['Você lê PDF?'] }],
    ['Quem vê a minha conversa com você?', 'Só você. Nem o chefe nem o ADM veem.', { ou: ['A nossa conversa é privada?', 'Alguém lê o que eu escrevo para você?'] }],
    ['Você guarda a nossa conversa?', 'Guardo. É uma conversa só, e você pode subir para ver o que já falamos.'],
    ['Como apago o que escrevi para você?', 'Toque na lixeira ao lado da sua fala e confirme. Some a fala e a resposta. O que já foi enviado continua.'],
    ['O que faço quando você não entende?', 'Diga de novo com o nome da pessoa ou do assunto. Se preferir, use o Formulário, no botão +.'],
    ['Como peço um comando para você?', 'Diga para quem é, o que fazer e até quando. Exemplo: "Ana, levantar o estoque de vacinas até sexta".', { equipe: 'Diga para quem é a tarefa, o que fazer e até quando. Exemplo: "Ana, levantar o estoque de vacinas até sexta". Eu monto, você confere e toca em Enviar.' }],
    ['Posso corrigir o que você montou?', 'Pode. Diga a mudança, como "é para segunda", ou toque no campo e mude antes de enviar.'],
    ['Posso desistir do que você montou?', 'Pode. É só não tocar em Enviar, ou me diga "cancela". Nada sai sem você.'],
    ['Você avisa quando algo atrasa?', 'Aviso. Quando você abre o app, eu conto o que atrasou, as reuniões e os convites.'],
    ['Você sabe o que eu converso no Chat?', 'Não. Só sei com quem foi e se há mensagem nova. O texto fica entre vocês dois.', { ou: ['Você lê as minhas mensagens?'] }],
    ['Você funciona sem internet?', 'Não. O Nosso Time precisa de internet. Quem funciona sem ela é o Time em Campo.', { ou: ['O Nosso Time funciona sem internet?'] }],
    ['Você sabe a previsão do tempo?', 'Previsão do tempo eu não tenho. Alerta de chuva e defesa civil eu tenho: me pergunte "tem alerta de chuva?".', { equipe: 'Previsão do tempo eu não tenho.', ou: ['Vai chover hoje?'] }],
    ['Você escreve ofício?', 'Ofício eu não escrevo. Monto comandos, reuniões e lembretes.', { equipe: 'Ofício eu não escrevo. Ajudo com o que está no app.' }],
    ['Você pode fazer uma ligação?', 'Não. O app não faz ligação. Mande mensagem no Chat ou marque uma reunião Online.', { abrir: 'chat' }],
  ],
  'Criar comando': [
    ['O que é um comando?', 'Uma entrega com prazo e responsável. A pessoa recebe na hora, avisa que viu, e o app acompanha até resolver.', { equipe: 'É o pedido do chefe, com prazo. Dê ciência para mostrar que viu e conclua quando terminar.' }],
    ['Qual a diferença entre comando e tarefa?', 'Comando é pedido de chefe ou gabinete. Tarefa é o trabalho do dia a dia. Os dois têm prazo e responsável.'],
    ['Como mando um comando?', 'Me diga para quem é, o que precisa ser feito e até quando. Eu monto, você confere e toca em Enviar.', { equipe: 'Comando é dos chefes e gabinetes. Você manda tarefa: me diga para quem é, o que fazer e até quando. Eu monto, você confere e toca em Enviar.', ou: ['Como crio um comando?', 'Como faço um comando?', 'Como envio um comando?'], ja: true }],
    ['Como uso o formulário?', 'Toque em mim, no botão + e em Formulário. Escolha as pessoas, escreva o assunto, ponha o prazo e envie.', { abrir: FORM, ou: ['Onde fica o formulário?'] }],
    ['Posso mandar o mesmo comando para várias pessoas?', 'Pode. Marque todas e diga quem é o responsável. As outras ajudam e informam a parte delas.', { equipe: SO_CHEFE, ou: ['Dá para mandar um comando para mais de uma pessoa?'] }],
    ['O que faz o responsável?', 'Responde pela entrega e pode concluir. Quem mais foi marcado ajuda e informa a sua parte.', { ou: ['O que é o responsável?', 'Para que serve o responsável?'] }],
    ['Preciso colocar prazo?', 'Sim, todo comando tem prazo. Se você não disser, eu sugiro dois dias, às 18h, e você muda se quiser.', { equipe: 'Sim, todo comando e toda tarefa têm prazo.', ou: ['Comando pode ficar sem prazo?', 'O prazo é obrigatório?'] }],
    ['O que é a urgência?', 'Diz a pressa: normal, média ou urgente. O urgente fica em vermelho, no topo da lista de quem recebe.', { ou: ['Quais são os níveis de urgência?'] }],
    ['Como marco um comando como urgente?', 'Diga "urgente" no pedido ou escolha em Urgência, no formulário.', { equipe: SO_CHEFE }],
    ['O que significam as cores dos comandos?', 'Vermelho é urgente, laranja é média e azul é normal.', { ou: ['O que quer dizer cada cor?'] }],
    ['Posso mandar foto junto com o comando?', 'Pode. Toque no clipe e escolha foto ou PDF de até 15 MB. Vai junto no envio.', { equipe: 'Você pode pôr foto na sua tarefa e nas respostas: toque no clipe.' }],
    ['Qual o tamanho máximo do arquivo?', 'Cada foto ou PDF pode ter até 15 MB.', { ou: ['Qual o limite de tamanho do anexo?'] }],
    ['Como mudo o texto de um comando enviado?', 'Abra o comando, toque em Mais opções e em Editar. Diga o motivo: a mudança fica no histórico.', { equipe: 'Quem muda o texto é quem criou o comando ou o chefe.', ou: ['Como edito um comando?', 'Dá para corrigir um comando já enviado?'] }],
    ['A pessoa é avisada quando recebe um comando?', 'Sim, na hora. Chega no sino e no celular, se ela ativou os alertas.'],
    ['Consigo repetir um comando toda semana?', 'Ainda não dá para criar comando que se repete sozinho. Quando precisar, mande de novo.', { equipe: SO_CHEFE, ou: ['Dá para criar um comando que se repete todo mês?', 'Como faço um comando repetir?'] }],
    ['Como salvo um modelo de comando?', 'Não dá mais para salvar modelo novo. Os modelos que você já tinha continuam no formulário, em Usar um modelo.', { equipe: SO_CHEFE, abrir: FORM, ou: ['Como uso um modelo de comando?'] }],
    ['O que são os assuntos do comando?', 'São etiquetas para achar depois, como Merenda ou Obras. Cada comando pode ter até três.', { ou: ['Para que servem os assuntos?'] }],
    ['Como chamo alguém no texto?', 'Escreva @ e o nome. A pessoa recebe o aviso e passa a fazer parte.', { ou: ['Para que serve o @?', 'Como uso o arroba?'] }],
    ['Por que não acho uma pessoa para marcar?', 'Ou ela não tem acesso ao app, ou o cargo dela não pode ser marcado por você. Quem dá acesso é o ADM do órgão.'],
    ['Posso mandar comando para outra secretaria?', 'Pode. Do Prefeito(a) ou Governador(a) e do gabinete deles, chega direto. De uma secretaria para outra, vai como pedido: lá aceitam ou recusam.', { equipe: SO_CHEFE }],
    ['Posso mandar comando para o Secretário?', 'Só o Prefeito(a) ou Governador(a), os Vices e o gabinete deles mandam comando para o Secretário(a).'],
    ['Onde vejo os comandos que mandei?', 'Em Demandas. Ou me pergunte: "o que eu mandei?".', { equipe: 'Em Demandas ficam as tarefas que você mandou e as que chegaram.', abrir: DEM }],
    ['Onde vejo os comandos que recebi?', 'Em Demandas. Ou me pergunte: "o que está comigo?".', { abrir: DEM }],
    ['Como procuro um comando antigo?', 'Em Demandas, toque em Mais e use a busca. Ou me diga o assunto dele.', { abrir: DEM, ou: ['Como acho um comando?', 'Como busco um comando?'] }],
    ['Como inicio um atendimento?', 'Abra o comando e toque em Iniciar atendimento. O app marca quanto tempo levou.', { ou: ['Para que serve o botão Iniciar?'] }],
  ],
  'Ciência e cobrança': [
    ['O que é dar ciência?', 'É dizer para quem mandou que você viu. Fica registrado com o seu nome e a hora.', { ou: ['O que é ciência?', 'Para que serve a ciência?'], ja: true }],
    ['Como dou ciência?', 'Abra o que chegou e toque em Dar ciência. Ou me diga: "dá ciência em tudo que chegou".', { ou: ['Onde dou ciência?'] }],
    ['Sou obrigado a dar ciência?', 'É o que mostra para quem mandou que você viu. Sem ela, o comando continua como não visto.'],
    ['Dar ciência é o mesmo que concluir?', 'Não. Ciência é "eu vi". Concluir é "está feito".'],
    ['Como sei se a pessoa viu o meu comando?', 'Abra o comando: aparece quem deu ciência e a hora. Ou me pergunte "quem não deu ciência?".', { ou: ['Onde vejo quem deu ciência?'] }],
    ['Como cobro alguém?', 'Me diga "cobra o Carlos do mutirão". Ou abra o comando atrasado e toque em Cobrar.', { equipe: 'Cobrar é dos chefes e gabinetes. Você pode comentar no comando ou mandar mensagem no Chat.', ou: ['Como faço uma cobrança?'], ja: true }],
    ['Quem pode cobrar?', 'Os chefes e gabinetes.'],
    ['Quando posso cobrar?', 'Depois que o prazo passou. Antes disso, dá para comentar no comando.', { equipe: SO_CHEFE, ou: ['Posso cobrar antes do prazo?'] }],
    ['O que a pessoa vê quando eu cobro?', 'Uma janela vermelha na tela, até ela ver ou responder. Você fica sabendo quando ela viu.', { equipe: SO_CHEFE, ou: ['O que acontece quando eu cobro alguém?'] }],
    ['O que acontece se ninguém responder à cobrança?', 'Se ninguém vir em 2 horas, o celular da pessoa avisa de novo.'],
    ['O que é o selo Cobrado?', 'Mostra quantas vezes aquele comando já foi cobrado.', { ou: ['O que quer dizer Cobrado 2 vezes?'] }],
    ['Como respondo a uma cobrança?', 'A cobrança abre sozinha na tela: escreva a resposta ali. Ou me diga o que quer responder.'],
    ['O que faz o botão Vi a cobrança?', 'Avisa na hora quem cobrou que você viu. Se puder, responda com o prazo ou a explicação.'],
    ['Onde vejo as minhas cobranças?', 'As que você fez a partir dos dados públicos ficam no computador, no menu do alto. Das que você recebeu, me pergunte: "alguém me cobrou?".', { equipe: 'Me pergunte: "alguém me cobrou?".', ou: ['Onde ficam as cobranças que fiz?'] }],
    ['Posso cobrar vários comandos de uma vez?', 'Pode. Me diga "cobra todo mundo que está atrasado" e confira a lista antes de enviar.', { equipe: SO_CHEFE }],
  ],
  'Prazo': [
    ['Como peço mais prazo?', 'Me diga qual é, a data nova e o motivo. Quem mandou aprova ou nega.', { ou: ['Como peço mais tempo?', 'Como peço para adiar o prazo?', 'Posso pedir mais tempo?'], ja: true }],
    ['Preciso explicar por que quero mais prazo?', 'Precisa. Sem o motivo, o pedido não vai.'],
    ['Quem aprova o meu pedido de prazo?', 'Quem mandou, o chefe ou o ADM.', { ou: ['Quem aprova o novo prazo?'] }],
    ['Como mudo o prazo de um comando que mandei?', 'Me diga qual é e a data nova. Como foi você que mandou, muda na hora e a pessoa é avisada.', { ou: ['Como dou mais prazo?'] }],
    ['Como aprovo um pedido de prazo?', 'Abra o comando e toque em Aprovar ou Negar. Ou me diga: "aprova o prazo do mutirão".', { ou: ['Como nego um pedido de prazo?'] }],
    ['Posso retirar o meu pedido de prazo?', 'Pode, enquanto ninguém respondeu. Abra o comando e retire o pedido.'],
    ['Posso pedir prazo duas vezes?', 'Um pedido por vez. Depois da resposta, você pode pedir de novo.'],
    ['O prazo antigo some quando eu mudo?', 'Não. Fica no histórico, com quem mudou e quando.'],
    ['O que acontece quando o prazo passa?', 'O comando fica como atrasado, e o chefe pode cobrar.', { ou: ['O que acontece se eu perder o prazo?', 'O que acontece se eu atrasar?'] }],
    ['O app avisa antes de o prazo vencer?', 'No dia do vencimento aparece no sino: "o prazo vence hoje". Eu também lembro quando você abre o app.'],
  ],
  'Concluir e apagar': [
    ['Como concluo um comando?', 'Abra, toque em Fechar como resolvido e conte como foi resolvido. A foto é opcional. Ou me diga: "conclui o mutirão".', { ou: ['Como fecho um comando?', 'Como finalizo um comando?', 'Como dou baixa num comando?'] }],
    ['Quem pode concluir um comando?', 'O responsável, quem criou ou o chefe.', { ou: ['Quem pode fechar um comando?'] }],
    ['Preciso de foto para concluir?', 'Não. O texto de como foi resolvido é obrigatório, a foto é opcional.', { ou: ['A foto é obrigatória para fechar?'] }],
    ['O que faz o botão Concluí minha parte?', 'Avisa que a sua ajuda acabou. Quem fecha o comando é o responsável.', { ou: ['Como aviso que terminei a minha parte?'] }],
    ['Por que não consigo concluir?', 'Só o responsável, quem criou ou o chefe concluem. Se você está ajudando, toque em "Concluí minha parte".'],
    ['Como cancelo um comando?', 'Abra, toque em Mais opções e em Encerrar sem resolver, com o motivo. Todos são avisados.', { ou: ['O que é encerrar sem resolver?', 'Como encerro um comando sem resolver?'], ja: true }],
    ['Como apago um comando?', 'Abra, toque em Mais opções e em Excluir. Só quem criou apaga, com a senha de 6 dígitos.', { ou: ['Como excluo um comando?'], ja: true }],
    ['Quem pode apagar um comando?', 'Só quem criou.'],
    ['Qual a diferença entre encerrar e apagar?', 'Encerrar para o trabalho e guarda tudo no histórico. Apagar tira da lista e manda para a lixeira.'],
    ['Como recupero um comando apagado?', 'Ele fica 30 dias na lixeira. Peça ao ADM do órgão para restaurar.', { ou: ['Apaguei sem querer, como volto?', 'Dá para restaurar um comando?'] }],
    ['Quanto tempo fica na lixeira?', '30 dias. Depois some de vez.'],
    ['Como reabro um comando fechado?', 'Abra o comando e toque em Reabrir. Ou me diga: "reabre o mutirão".', { ou: ['Dá para reabrir um comando?'] }],
    ['Onde vejo o que já foi concluído?', 'Em Demandas, toque em Mais e escolha os fechados. Ou me pergunte: "o que foi concluído esta semana?".', { abrir: DEM, ou: ['Onde ficam os comandos concluídos?'] }],
    ['Comando fechado some depois de um tempo?', 'Não. Depois de 90 dias o histórico vai para o arquivo, e continua disponível ao abrir o comando.'],
    ['Como vejo o histórico de um comando?', 'Abra, toque em Mais opções e em Histórico. Cada passo tem nome e hora.', { ou: ['Onde fica o histórico do comando?'] }],
    ['Quem mandou é avisado quando eu concluo?', 'É, na hora.'],
  ],
  'Passar, ajudar e comentar': [
    ['Como passo um comando para outra pessoa?', 'Me diga "passa o mutirão para a Rita". Ou abra, toque em Passar ou pedir apoio e escolha a pessoa.', { ou: ['Posso passar minha tarefa para um colega?', 'Como repasso um comando?', 'Como transfiro um comando?'] }],
    ['Preciso dizer o motivo para passar?', 'Precisa. O motivo fica no histórico, com o seu nome.'],
    ['O prazo muda quando eu passo o comando?', 'Não. A pessoa nova recebe com o mesmo prazo.'],
    ['Como peço apoio?', 'Abra, toque em Passar ou pedir apoio e escolha quem ajuda. Ou me diga: "pede apoio da Rita no mutirão".', { ou: ['Como peço ajuda de outra pessoa?'] }],
    ['Qual a diferença entre passar e pedir apoio?', 'Passar troca quem faz. Apoio chama alguém para ajudar, e você continua junto.'],
    ['Posso recusar um pedido de apoio?', 'Pode, com justificativa. Quem pediu é avisado.'],
    ['Como aceito um pedido de apoio?', 'Abra o comando e toque em Aceitar. Ou me diga: "aceita o apoio".'],
    ['Como comento num comando?', 'Abra e toque em Responder. Todos que estão nele recebem o aviso.', { ou: ['Onde escrevo um comentário?'] }],
    ['Quem lê os meus comentários?', 'Quem está no comando e o chefe. Conversa só entre dois é no Chat.'],
    ['Como anexo uma foto no comando?', 'Abra, toque em Responder e no clipe. Vai foto ou PDF.', { ou: ['Como eu boto foto num comando?', 'Como coloco foto na tarefa?', 'Como mando um PDF no comando?', 'Como anexo um arquivo?'] }],
    ['Como aviso que o trabalho está andando?', 'Abra o comando, toque em Responder e conte o que foi feito. Quem mandou é avisado.', { ou: ['Como registro o que já fiz?'] }],
  ],
  'Monitoramento e obra': [
    ['O que é um monitoramento?', 'Um trabalho dividido em etapas. Quem recebe conclui cada uma com uma foto ou uma frase, e você vê o que andou.', { equipe: 'Um trabalho dividido em etapas. Você conclui cada uma com uma foto ou uma frase.', ja: true }],
    ['Qual a diferença entre comando e monitoramento?', 'Comando é uma entrega só. Monitoramento é um trabalho maior, com etapas.'],
    ['Como crio um monitoramento?', 'Monitoramento agora é meta. Crie a meta na Central, e os projetos dela nascem lá.', { equipe: 'Monitoramento agora faz parte das metas, e quem cria meta são os chefes, na Central.', ou: ['Como faço um monitoramento?'] }],
    ['O que é uma obra no app?', 'Um monitoramento com local e fotos. Ela aparece no mapa da Central.', { ou: ['O que é obra?'] }],
    ['Como acompanho uma obra?', 'Me diga o local e quem cuida: "obra da creche do Benedito Bentes, com o Carlos, até março".', { equipe: SO_CHEFE, ou: ['Como crio uma obra?', 'Como cadastro uma obra?'] }],
    ['Como concluo uma etapa?', 'Abra o monitoramento, toque na etapa e mande uma foto ou uma frase do que foi feito.', { ou: ['Como marco uma etapa como pronta?'] }],
    ['Posso desfazer uma etapa concluída?', 'Pode. Abra o monitoramento e toque em desfazer na etapa.'],
    ['Quem encerra um monitoramento?', 'Só o chefe. Quem executa conclui as etapas.', { ou: ['Quem encerra uma obra?', 'Por que não consigo encerrar o monitoramento?'] }],
    ['Onde ficam os monitoramentos?', 'Na Central, no computador. Também em Demandas.', { equipe: 'Em Demandas.' }],
    ['Por que o monitoramento não mostra porcentagem?', 'Porque ele anda por etapas: você vê quantas já foram feitas e a prova de cada uma.'],
    ['O que é o radar?', 'Os comandos que o chefe marcou para acompanhar de perto.', { ou: ['Para que serve o radar?'], ja: true }],
    ['Como coloco um comando no radar?', 'Abra, toque em Mais opções e em Quero monitorar. Ou me diga: "monitora o mutirão".', { equipe: SO_CHEFE, ou: ['Como acompanho um comando de perto?'] }],
    ['O que é a faixa dourada no comando?', 'Quer dizer que o chefe está acompanhando aquele comando de perto.'],
    ['O que é uma diligência?', 'Aparece quando alguém informou mais do que o responsável confirmou. O chefe vê a diferença e encerra.', { equipe: SO_CHEFE }],
    ['Por que a obra pede a minha localização?', 'Para a foto provar onde foi tirada e a obra aparecer no mapa.'],
  ],
  'Tarefa e lembrete': [
    ['O que é uma tarefa?', 'O trabalho do dia a dia, com prazo e responsável.'],
    ['Como crio uma tarefa?', 'Toque em mim, no botão + e em Formulário. Escolha para quem é, escreva o assunto e ponha o prazo.', { abrir: FORM, ou: ['Como faço uma tarefa?', 'Como mando uma tarefa?'] }],
    ['Para quem posso mandar uma tarefa?', 'Para as pessoas da sua lista que são de setor. Chefe não recebe tarefa.'],
    ['O que é um lembrete?', 'Algo para você lembrar num dia. Ninguém é marcado e só você vê. Para só guardar um texto, sem dia, use Minhas anotações.'],
    ['Como crio um lembrete?', 'Me diga: "me lembre de ligar para o Conselho na terça".', { ou: ['Como faço um lembrete?'] }],
    ['Quem vê os meus lembretes?', 'Só você.', { ou: ['Meu chefe vê os meus lembretes?'] }],
    ['Onde ficam os meus lembretes?', 'Em Demandas, toque em Mais e em Meus lembretes.', { abrir: DEM, ou: ['Onde vejo os meus lembretes?'] }],
    ['Como concluo um lembrete?', 'Abra em Meus lembretes e marque como resolvido. Ou me diga: "conclui o lembrete do Conselho".'],
    ['Como apago um lembrete?', 'Abra em Meus lembretes, toque em Mais opções e em Apagar.', { ou: ['Como excluo um lembrete?'] }],
    ['Posso marcar alguém num lembrete?', 'Não, lembrete é só seu. Para outra pessoa, crie um comando ou uma tarefa.', { equipe: 'Não, lembrete é só seu. Para outra pessoa, crie uma tarefa.' }],
    ['Qual a diferença entre lembrete e tarefa?', 'Lembrete é só seu e ninguém vê. Tarefa vai para alguém e tem responsável.'],
  ],
  // dono 27/12 22h20: Minhas anotações, separadas dos lembretes
  'Minhas anotações': [
    ['O que é Minhas anotações?', 'É onde eu guardo o que você me pede para anotar, por dia e hora. Só você vê. Lembrete tem dia para lembrar; anotação é só para guardar.', { abrir: 'anotacoes', ou: ['Como funciona minhas anotações?', 'Para que serve minhas anotações?', 'O que são as anotações?'] }],
    ['Como eu anoto?', 'Me diga "anota que..." e o que guardar. Eu mostro como vai ficar e você toca em Guardar.', { ou: ['Como faço uma anotação?', 'Como guardo uma anotação?', 'Como crio uma anotação?', 'Como anoto uma coisa?', 'Você sabe anotar?', 'Você anota as coisas para mim?', 'Como uso as anotações?', 'Como peço para você anotar?'] }],
    ['Como vejo as minhas anotações?', 'Me pergunte "quais as minhas últimas anotações?" ou abra Minhas anotações: no celular fica no Menu, no alto da tela. Na tela grande elas abrem com a sua senha.', { abrir: 'anotacoes', ou: ['Onde ficam as minhas anotações?', 'Onde vejo as minhas anotações?', 'Onde vejo o que eu anotei?', 'Onde fica o que eu anotei?', 'Onde você guarda o que eu anoto?', 'Como leio o que eu anotei?', 'Como procuro uma anotação?', 'Como acho uma anotação antiga?'] }],
    ['Quem vê as minhas anotações?', 'Só você. Nem o seu chefe, nem o órgão, nem o dono da plataforma abrem.', { ou: ['Meu chefe vê as minhas anotações?', 'Meu chefe vê o que eu anoto?', 'Alguém pode ler minhas anotações?', 'Alguém vê o que eu anoto?', 'Minhas anotações são privadas?', 'Outra pessoa vê a minha anotação?'] }],
    ['Por que pede senha nas anotações?', 'Na tela grande, para ninguém ler as suas anotações no seu computador. Depois de 2 minutos sem uso elas trancam de novo. No celular abrem direto.', { ou: ['Por que as anotações pedem senha?'] }],
    ['Qual a diferença entre lembrete e anotação?', 'Lembrete tem dia e eu aviso. Anotação é só para guardar: você pede e eu leio de volta quando quiser.', { ou: ['Anotação é lembrete?'] }],
    ['Como apago uma anotação?', 'Abra Minhas anotações, toque na anotação e em Apagar. Pede a senha de 6 dígitos, e ela sai do sistema.', { abrir: 'anotacoes', ou: ['Como excluo uma anotação?', 'Dá para apagar uma anotação?'] }],
    ['Onde fica o Chat no celular?', 'No celular o Chat fica na barra de baixo, ao lado de Reuniões. Minhas anotações e os seus lembretes ficam no Menu, no alto da tela.', { abrir: 'chat', ou: ['Onde está o Chat?', 'Cadê o Chat?', 'Sumiu o Chat', 'Onde ficam os meus lembretes no celular?'] }],
    ['Como mudo uma anotação?', 'Abra Minhas anotações, toque na anotação e em Mudar.', { abrir: 'anotacoes', ou: ['Como corrijo uma anotação?', 'Como edito uma anotação?', 'Anotei errado, como arrumo?'] }],
    // dono 27/12 23h24: "ensine a ele sobre a função anotações nova com várias palavras"
    ['Como fixo uma anotação?', 'Abra Minhas anotações, toque na anotação e em Fixar. Ela fica no topo.', { abrir: 'anotacoes', ou: ['Como deixo uma anotação no topo?', 'Como tiro uma anotação do topo?'] }],
    ['Como transformo a anotação em lembrete?', 'Abra Minhas anotações, toque na anotação e em Virar lembrete.', { abrir: 'anotacoes', ou: ['Como faço a anotação virar lembrete?', 'Dá para a anotação virar lembrete?'] }],
    ['A anotação some depois de um tempo?', 'Não. Ela fica guardada até você apagar.', { ou: ['As anotações somem?', 'Por quanto tempo fica a anotação?', 'Minhas anotações se apagam sozinhas?'] }],
    ['A anotação me avisa no dia?', 'Não, ela só guarda. Para eu avisar, diga "me lembra de..." e o dia.', { ou: ['Anotação tem alerta?', 'A anotação avisa?'] }],
    ['Posso anotar falando?', 'Pode. Toque no microfone, diga "anota que..." e o que guardar.', { ou: ['Dá para anotar por voz?', 'Como anoto falando?'] }],
    ['Posso mandar uma anotação para alguém?', 'A anotação é só sua. Para passar a alguém, me diga o pedido e para quem.', { ou: ['Como compartilho uma anotação?', 'Como mando uma anotação para alguém?'] }],
    ['Qual o tamanho de uma anotação?', 'Cabem até 2 mil letras em cada uma.', { ou: ['Tem limite de tamanho a anotação?'] }],
    ['Você guarda senha?', 'Não guardo senhas, para a sua segurança. Posso anotar com quem ela está, se ajudar.', { ou: ['Posso guardar senha nas anotações?'] }],
  ],
  'Reunião': [
    ['Como marco uma reunião?', 'Me diga o assunto, o dia, a hora e quem participa. Ou em Reuniões, toque em + Nova reunião.', { equipe: 'Em Reuniões, toque em + Nova reunião.', abrir: REU, ou: ['Como crio uma reunião?', 'Como agendo uma reunião?', 'Como faço uma reunião?'] }],
    ['Como convido mais gente para a reunião?', 'Abra a reunião e toque em + Convidar mais. Ou me diga: "chama a Rita para a reunião da merenda".', { ou: ['Como adiciono uma pessoa na reunião?'] }],
    ['Como mudo o horário da reunião?', 'Me diga a reunião e a hora nova. Ou abra e toque em Editar. Todos são avisados e respondem de novo.', { ou: ['Como remarco uma reunião?', 'Como mudo o dia da reunião?'] }],
    ['Como cancelo uma reunião?', 'Me diga qual é. Ou abra a reunião e toque em Excluir. Pede a senha de 6 dígitos.', { ou: ['Como desmarco uma reunião?', 'Como apago uma reunião?'] }],
    ['Como aceito uma reunião?', 'Abra a reunião e toque em Aceitar. Ou me diga: "aceita a reunião".', { ou: ['Como confirmo presença na reunião?', 'Como respondo a um convite?'] }],
    ['Como recuso uma reunião?', 'Abra, toque em Recusar e escreva a justificativa.', { ou: ['Posso faltar na reunião?'] }],
    ['Por que não posso recusar esta reunião?', 'É uma convocação do Secretário(a), o cartão vermelho. Ela só tem o botão Ciente.', { ou: ['O que é a convocação do Secretário?'] }],
    ['O que é cartão vermelho e cartão amarelo?', 'Vermelho é convocação do Secretário(a), só com Ciente. Amarelo é convite: você aceita ou recusa.', { ou: ['O que é o cartão amarelo?', 'O que é o cartão vermelho?'] }],
    ['Como peço para participar de uma reunião?', 'Abra a reunião e toque em Pedir para participar. Quem chamou aprova ou nega.'],
    ['Como faço uma reunião online?', 'Em "Como vai ser", escolha Online ou Os dois. A sala de vídeo é do próprio Nosso Time.', { ou: ['Dá para fazer reunião por vídeo?', 'O app tem sala de vídeo?'], ja: true }],
    ['Como entro na reunião online?', 'Abra a reunião e toque em Entrar na reunião online.', { abrir: REU, ou: ['Onde está o link da reunião?'] }],
    ['Quem não tem login entra na sala de vídeo?', 'Não. A sala do Nosso Time é só para quem tem acesso. Para gente de fora, coloque um link de fora na reunião.', { ou: ['Posso convidar alguém de fora para a reunião?'] }],
    ['Como mostro a minha tela na reunião?', 'Na sala de vídeo, pelo computador, toque em Mais e em Mostrar a tela.', { ou: ['Como compartilho a tela?'] }],
    ['O chat da sala de vídeo fica guardado?', 'Não. Ele some quando a reunião acaba.'],
    ['Como saio da reunião online sem encerrar?', 'Toque em sair e em "Só eu sair, a reunião continua".'],
    ['Como coloco a reunião na agenda do celular?', 'Abra a reunião e toque em Pôr na minha agenda. Serve no Google e no iPhone, com aviso 30 minutos antes.', { ou: ['Dá para pôr a reunião no Google Agenda?'] }],
    ['O que é a pauta?', 'O que vai ser tratado. Você escreve ao marcar, e quem participa lê antes.', { ou: ['Onde escrevo a pauta?'] }],
    ['Como começo a reunião agora?', 'Abra a reunião e toque em Iniciar agora. Se ela estava marcada para outro dia, o app avisa você e comunica todos da data nova.'],
    ['Como encerro uma reunião?', 'Escreva a ata e toque em Encerrar reunião. Sem ata não encerra.', { ou: ['Por que não consigo encerrar a reunião?'] }],
    ['O que é a ata?', 'O registro do que foi decidido. É obrigatória para encerrar a reunião.', { ou: ['A ata é obrigatória?'] }],
    ['Como faço a ata?', 'Abra a reunião, escreva ou fale o que foi decidido e toque em Salvar ata.', { ou: ['Onde escrevo a ata?'] }],
    ['Dá para fazer a ata falando?', 'Dá. Na ata, toque em falar. Também dá para mandar a gravação da reunião.', { ou: ['Dá para fazer a ata por voz?'] }],
    ['Que gravação serve para a ata?', 'MP3, M4A ou WAV de até 300 MB.', { ou: ['Posso mandar a gravação da reunião?'] }],
    ['Outra pessoa pode fazer a ata?', 'Pode. Quem chamou a reunião escolhe quem faz.'],
    ['Como uma decisão da ata vira comando?', 'Na ata, abra a decisão, escolha a pessoa e o prazo e envie. Só sai quando quem chamou a reunião manda.', { ou: ['Como transformo a ata em comando?'] }],
    ['Onde vejo as atas antigas?', 'Em Reuniões, abra a reunião encerrada. A ata fica nela.', { abrir: REU }],
    ['Onde ficam as reuniões?', 'No menu, em Reuniões. Ou me diga: "abre as reuniões".', { abrir: REU, ou: ['Onde vejo as minhas reuniões?'], ja: true }],
    ['Posso anexar arquivo na reunião?', 'Pode, foto ou PDF. Aparece para quem está na reunião.'],
  ],
  'Chat': [
    ['Como mando mensagem para alguém?', 'Me diga: "manda mensagem para a Ana avisando que a reunião atrasou". Ou abra o Chat.', { abrir: 'chat', ou: ['Como converso com uma pessoa?', 'Como começo uma conversa?'] }],
    ['Quem lê as minhas mensagens do Chat?', 'Só vocês dois. Nem o chefe nem o ADM leem.', { ou: ['Quem consegue ver o que eu escrevo no Chat?', 'O Chat é privado?', 'Quem vê o meu Chat?', 'Meu chefe lê o meu Chat?'] }],
    ['Como ligo para alguém pelo app?', 'O app não faz ligação. Mande mensagem ou áudio no Chat, ou marque uma reunião Online.', { abrir: 'chat', ou: ['Dá para fazer chamada de vídeo?', 'Como faço uma chamada?'] }],
    ['Posso mandar foto no Chat?', 'Pode, foto ou PDF. Toque no clipe da conversa.', { abrir: 'chat' }],
    ['Posso mandar áudio no Chat?', 'Pode. Toque no microfone da conversa.', { abrir: 'chat' }],
    ['Dá para fazer grupo no Chat?', 'Não. A conversa é de um para um. Para várias pessoas, use os comentários do comando ou uma reunião.', { ou: ['Como crio um grupo?'] }],
    ['O que são as respostas rápidas?', 'Frases prontas no Chat, como "Ciente." e "Estou a caminho.". Um toque e vai.'],
    ['Como transformo uma mensagem em comando?', 'Pelo Chat não se envia comando. Para mandar um, peça ao Timi ou toque em Criar.', { equipe: 'Pelo Chat não se envia tarefa. Para mandar uma, peça ao Timi ou toque em Criar.' }],
    ['Por que não consigo mandar mensagem para o Prefeito?', 'O app segue a hierarquia: ninguém começa conversa com o Prefeito(a), Governador(a) ou Vice. Se eles começarem, você responde.', { ou: ['Posso falar com o Prefeito?', 'Tenho que falar com o prefeito, como faço?'] }],
    ['Por que não consigo mandar mensagem para o Secretário?', 'Só o Prefeito(a), os Vices e o gabinete deles começam conversa com o Secretário(a). Se ele começar, você responde.'],
    ['Como tiro relatório do Chat?', 'O Chat não gera relatório, porque a conversa é privada.'],
  ],
  'Avisos no celular': [
    ['Como ativo as notificações?', 'Em Configurações, Notificações, toque em Ativar alertas e permita no celular.', { abrir: CFG, ou: ['Como ligo os alertas?', 'Como recebo aviso no celular?'] }],
    ['Por que não recebo notificação?', 'Veja em Configurações, Notificações, se os alertas estão ativados, e toque em Testar alerta. No iPhone, o app precisa estar instalado.', { abrir: CFG, ou: ['Por que o celular não avisa?', 'Meu celular não apita, por quê?', 'Não estou recebendo os avisos, o que faço?'] }],
    ['Como recebo alerta no iPhone?', 'Instale o app na Tela de Início, abra pelo ícone e ative os alertas. Precisa do iOS 16.4 ou mais novo.', { abrir: CFG }],
    ['Como tiro o som dos avisos?', 'Em Configurações, Notificações, desligue o Som. Lá também fica o Vibrar.', { abrir: CFG, ou: ['Como faço para ninguém me perturbar de noite?', 'Como silencio o app?', 'Como desligo o som?', 'Como tiro a vibração?'] }],
    ['Como testo se o alerta funciona?', 'Em Configurações, Notificações, toque em Testar alerta.', { abrir: CFG }],
    ['O que é o sino?', 'Tudo que aconteceu com você nos últimos 7 dias: comandos, cobranças, comentários e prazos.', { ou: ['Para que serve aquele sininho lá em cima?', 'O que é o sininho?', 'Para que serve o sino?', 'Onde vejo as notificações?'] }],
    ['Como marco tudo como lido?', 'Abra o sino e toque em Marcar todas como lidas.'],
    ['Por quanto tempo as notificações ficam guardadas?', '7 dias. O comando ou a reunião continuam no lugar deles.'],
    ['O que é um aviso fixado?', 'Um recado do gabinete que fica na tela até a pessoa fechar.', { ou: ['O que é um comunicado?'] }],
    ['Como mando um aviso para todos?', 'No menu do alto, em Avisos. Escreva, escolha quem recebe e envie. Depois você vê quem já leu.', { equipe: 'Aviso para todos é do gabinete.', ou: ['Como fixo um aviso?', 'Como envio um comunicado?'] }],
    ['Quem pode mandar aviso para todos?', 'O Prefeito(a) ou Governador(a), os Vices e o gabinete deles. Se a secretaria usa o app sozinha, o Secretário(a).'],
    ['Como vejo quem leu o meu aviso?', 'No menu do alto, em Avisos, abra o aviso: aparece quem já fechou.', { equipe: 'Isso aparece para quem mandou o aviso.' }],
    ['Os avisos chegam com o app fechado?', 'Chegam, se os alertas estiverem ativados neste aparelho.'],
  ],
  'Configurações e conta': [
    ['Onde ficam as configurações?', 'No menu do alto, em Configurações.', { abrir: CFG }],
    ['Como troco a minha senha?', 'Em Configurações, Senha. Precisa de 8 caracteres, com 1 maiúscula, 1 número e 1 especial.', { abrir: CFG, ou: ['Como mudo a senha de entrar?'], ja: true }],
    ['Esqueci a senha, o que faço?', 'Na tela de entrada, toque em "Esqueci a senha". Chega no seu e-mail um link de nova senha.', { ou: ['Minha senha não entra', 'Minha senha não funciona, o que faço?', 'Minha senha não entra de jeito nenhum', 'Como recupero a minha senha?'] }],
    ['O que é a senha de 6 dígitos?', 'A senha das ações importantes, como apagar e abrir o pente-fino. É diferente da senha de entrar.', { equipe: 'A senha das ações importantes, como apagar. É diferente da senha de entrar.', ou: ['Para que serve a senha de 6 dígitos?'] }],
    ['Como crio a senha de 6 dígitos?', 'Em Configurações, Senha. Ou na primeira vez que o app pedir.', { abrir: CFG, ou: ['Como mudo a senha de 6 dígitos?'] }],
    ['Esqueci a senha de 6 dígitos, e agora?', 'Quando o app pedir, toque em Esqueci e use a sua senha de entrar para criar outra.'],
    ['A senha de 6 dígitos vale nos outros apps?', 'Vale no Nosso Time, no Time em Campo e no Time ADM.'],
    ['Como ligo a entrada em 2 etapas?', 'Em Configurações, Entrar em 2 etapas. Escolha o WhatsApp ou um app autenticador.', { abrir: CFG, ou: ['Como ativo a verificação em duas etapas?'] }],
    ['O que é entrar em 2 etapas?', 'Além da senha, o app pede um código. Protege a conta se alguém descobrir a senha.'],
    ['Quanto tempo vale o código de entrada?', 'O do WhatsApp vale 5 minutos. O do app autenticador muda a cada 30 segundos.', { ou: ['O código não chegou, o que faço?'] }],
    ['Como troco a minha foto?', 'Em Configurações, Meu perfil, toque na foto.', { abrir: CFG, ou: ['Como mudo a foto do perfil?', 'Como coloco a minha foto?'] }],
    ['Como mudo o meu nome no app?', 'Em Configurações, Meu perfil.', { abrir: CFG }],
    ['Como mudo o meu WhatsApp?', 'Em Configurações, Meu perfil, com o DDD. Só você e o ADM veem.', { abrir: CFG, ou: ['Onde coloco o meu telefone?'] }],
    ['O que é o meu @?', 'O seu nome curto, para as pessoas acharem você ao marcar. Tem de 3 a 30 letras ou números.', { abrir: CFG, ou: ['Como crio o meu usuário?', 'Como mudo o meu @?'] }],
    ['Como mudo o meu setor?', 'É com o ADM do órgão. Você não muda sozinho.', { ou: ['Meu setor está errado, o que faço?'] }],
    ['Como mudo o meu cargo?', 'É com o ADM do órgão ou com o Time ADM.', { ou: ['Meu cargo está errado, o que faço?'] }],
    ['Como mudo o meu e-mail?', 'Pelo app não dá. Peça no Suporte, no menu do alto.'],
    ['Como mudo a cor do app?', 'Me diga, por exemplo, "muda a cor para vinho". Ou Configurações, Cores do app.', { abrir: CFG, ou: ['Como troco as cores?', 'Como personalizo o app?'] }],
    ['Como volto para a cor padrão?', 'Em Configurações, Cores do app, toque em Voltar à cor padrão.', { abrir: CFG }],
    ['Como mudo o estilo do celular?', 'Em Configurações, Estilo. Tem a Órbita completa e a Sala do Timi. As funções são as mesmas.', { abrir: CFG, ou: ['O que é a Sala do Timi?', 'O que é a Órbita?'] }],
    ['Como instalo o app no celular?', 'Em Configurações, Instalar o app. Ele fica na tela de início, como um aplicativo.', { abrir: CFG, ou: ['Como coloco o app na tela inicial do meu telefone?', 'Como baixo o app?', 'Tem aplicativo para celular?'] }],
    ['O app está na loja?', 'Não precisa de loja. Abra nossotime.site no celular e instale por Configurações.', { ou: ['Acho o Nosso Time na Play Store?'] }],
    ['Como saio da minha conta?', 'Menu do alto, Configurações, Sair do Nosso Time.', { abrir: CFG, ou: ['Onde fica o botão de sair?', 'Como faço para deslogar?'] }],
    ['Por que o app pediu para entrar de novo?', 'No computador, a conta sai sozinha depois de 8 horas sem uso. É para proteger você.', { ou: ['Por que minha conta saiu sozinha?'] }],
    ['Posso usar no celular e no computador ao mesmo tempo?', 'Pode, com a mesma conta. O que muda em um aparece no outro.'],
    ['Como atualizo o app?', 'Toque em Atualizar, no alto da tela. Ele traz a versão mais nova.', { ou: ['Para que serve o botão Atualizar?'] }],
    ['Como vejo de novo a apresentação do app?', 'Menu do alto, Conhecer o app.', { ou: ['O que é Conhecer o app?', 'Tem um tutorial?'] }],
    ['Para que serve o ponto de interrogação?', 'Toque no "?" ao lado de um botão para ler o que ele faz.'],
    ['Como troco de órgão?', 'No menu do alto, em Trocar de órgão. Só aparece para quem tem acesso a mais de um.', { ou: ['Como entro em outra secretaria?'] }],
  ],
  'Férias': [
    ['Como aviso que vou entrar de férias?', 'Me diga de que dia a que dia e quem fica no seu lugar. Ou Configurações, Férias.', { abrir: CFG, ou: ['Como marco as minhas férias?', 'Como cadastro férias?'] }],
    ['O que faz o substituto das férias?', 'Recebe os seus comandos novos enquanto você está fora. Eles também continuam com você.', { ou: ['Como funciona o substituto?'] }],
    ['Como mudo o meu substituto?', 'Em Configurações, Férias, toque em Mudar.', { abrir: CFG }],
    ['Voltei antes das férias acabarem, o que faço?', 'Em Configurações, Férias, toque em Voltei antes.', { abrir: CFG }],
    ['Como desmarco as minhas férias?', 'Em Configurações, Férias, toque em Desmarcar.', { abrir: CFG }],
    ['As pessoas ficam sabendo das minhas férias?', 'Ficam. Quem for marcar você vê que está de férias e quem está no seu lugar.'],
  ],
  'Painel e telas': [
    ['O que é o painel?', 'A sua tela principal. No computador, as páginas 1 a 3 são do trabalho do dia e, da 4 em diante, dos dados públicos.', { equipe: 'A sua tela principal, com o que precisa de você primeiro.', abrir: 'painel' }],
    ['O que é Demandas?', 'Tudo que chegou para você e tudo que você mandou, com busca e filtros.', { abrir: DEM, ou: ['Para que serve Demandas?'] }],
    ['Onde fica o menu?', 'No alto da tela, nos três tracinhos.'],
    ['Como mudo o layout do computador?', 'Toque em Layout, no painel. São dez, e as informações continuam as mesmas.', { ou: ['Quais são os layouts?', 'Onde troco o layout?'] }],
    ['Como adiciono um cartão no painel?', 'No painel do computador, abra Adicionar ou Banco e escolha o cartão. Pede a senha de 6 dígitos.', { equipe: 'Quem monta o painel são os chefes e gabinetes.', ou: ['O que é o Banco do painel?', 'Como coloco um bloco no painel?'] }],
    ['Como tiro um cartão do painel?', 'No próprio cartão, toque em Tirar do painel. Ele vai para a Lixeira do painel, no menu.', { equipe: 'Quem monta o painel são os chefes e gabinetes.' }],
    ['O que é a Lixeira do painel?', 'Onde ficam os cartões que você tirou do painel. Dá para colocar de volta.'],
    ['Como ponho em tela cheia?', 'Toque no botão de tela cheia, no alto. Tem em todas as telas do computador.'],
    ['Como bloqueio a tela?', 'No menu do alto, Bloqueio de tela, com a senha de 6 dígitos. É só no computador e no tablet.', { ou: ['Tem bloqueio de tela no celular?'] }],
    ['O que é a Sala de Comando?', 'A tela cheia para a TV da sala: comandos, reunião, Central e dados, atualizando sozinha.', { equipe: SO_CHEFE, ou: ['Como coloco o painel na TV?', 'O que é o telão?'] }],
    ['O que é a antessala?', 'A tela de quem cuida da sala de espera: agenda do chefe, recado na TV e quem está esperando.', { ou: ['Para que serve a antessala?'] }],
    ['Quem pode usar a antessala?', 'Quem recebeu esse acesso do Time ADM.'],
    ['O que é a agenda oficial?', 'Os compromissos do chefe que a equipe vê. Quem marca e muda são os chefes e gabinetes.'],
    ['O que é o Ritmo?', 'Mostra quanto do trabalho de hoje já foi feito. Quanto mais cheio, melhor.'],
    ['O que quer dizer o anel do início?', 'Quantas coisas esperam você hoje. Quando fecha, você está em dia.'],
    ['O que é o cartão Equipe online?', 'Mostra quem da sua equipe está com o app aberto agora. Toque numa pessoa para conversar.'],
    ['Como entro no painel de uma secretaria?', 'No menu do alto, o botão do governo mostra todas. Toque em uma para entrar.', { equipe: 'Isso é do Prefeito(a), do Governador(a) e do gabinete deles.', ou: ['Como vejo todas as secretarias?'] }],
    ['O que é o ranking das diretorias?', 'As diretorias em ordem de entrega: quem resolve mais no prazo fica em cima.'],
    ['O que muda do celular para o computador?', 'O celular é para agir rápido. No computador ficam a Central, as metas, os dados públicos, as apresentações e as páginas do painel. No celular, o dado você pede para mim.', { equipe: 'O celular é para agir rápido. As suas demandas são as mesmas nos dois.', ou: ['O que só tem no computador?'] }],
  ],
  'Central e metas': [
    ['O que é a Central de monitoramento?', 'Onde você acompanha as metas, os projetos e as obras, com o que vai bem e o que preocupa.', { equipe: SO_CHEFE, ou: ['Para que serve a Central?'] }],
    ['Quem vê a Central?', 'Prefeito(a) ou Governador(a), Vices, Secretário(a) e os gabinetes deles.'],
    ['Onde fica a Central?', 'No painel do computador. Lá ela cabe inteira na tela.', { equipe: SO_CHEFE }],
    ['Como crio uma meta?', 'Quem cria meta são os chefes e a super secretaria: na Central, no computador, toque em Nova meta. Escolha um dado público, um número do app, uma obra ou escreva a sua.', { equipe: 'Quem cria meta são os chefes e a super secretaria, na Central.', ou: ['Como cadastro uma meta?', 'Como faço uma meta?'] }],
    ['Que tipos de meta posso criar?', 'Quatro: por dado público, por número do app, por obra ou escrita por você.', { equipe: SO_CHEFE }],
    ['Como crio um projeto para a meta?', 'Abra a meta e escolha um projeto sugerido ou monte o seu, com responsáveis e etapas.', { equipe: SO_CHEFE, ou: ['O que é um projeto da meta?'] }],
    ['O que é bom, regular e péssimo na Central?', 'Verde é bom, amarelo é regular e vermelho é péssimo: precisa de você.', { equipe: SO_CHEFE, ou: ['O que é o vermelho na Central?'] }],
    ['Quem pode apagar uma meta?', 'Só quem criou.', { equipe: SO_CHEFE, ou: ['Como apago uma meta?'] }],
    ['O Secretário vê todas as metas?', 'Não. Vê só as da secretaria dele.', { equipe: SO_CHEFE }],
    ['Como atualizo o número de uma meta?', 'Meta de dado público ou do app atualiza sozinha. A que você escreveu, abra e ponha o número novo.', { equipe: SO_CHEFE }],
    ['Posso ter mais de um responsável no projeto?', 'Pode, já ao criar o projeto.', { equipe: SO_CHEFE }],
    ['Eu posso ser o responsável do meu projeto?', 'Não. O responsável é sempre outra pessoa. Você acompanha.', { equipe: SO_CHEFE }],
    ['Como pergunto à equipe sobre um projeto?', 'Abra o projeto na Central e envie a pergunta. A resposta chega lá.', { equipe: SO_CHEFE }],
    ['O que são os riscos da Central?', 'O que pode atrasar a meta. O app avisa antes de o prazo estourar.', { equipe: SO_CHEFE }],
    ['Onde vejo as obras no mapa?', 'Na Central, no Mapa. Cada foto de obra marca o lugar.', { equipe: SO_CHEFE }],
  ],
  'Dados públicos: como usar': [
    ['O que são os dados públicos?', 'Os números oficiais do seu município ou estado: saúde, educação, segurança, dinheiro, obras e mais.', { equipe: 'Números oficiais do município ou do estado. São dos chefes e gabinetes.', abrir: 'dados' }],
    ['Onde ficam os dados públicos?', 'No computador, no menu do alto ou da página 4 em diante. No celular, me pergunte: eu mostro o dado, a fonte e a última atualização.', { equipe: SO_CHEFE, abrir: 'dados' }],
    ['De onde vêm os dados públicos?', 'Das fontes oficiais, como IBGE, DATASUS, INEP e Tesouro. Cada quadro diz a fonte e a data.', { equipe: SO_CHEFE, ou: ['Os dados são oficiais?', 'Posso confiar nos dados públicos?'] }],
    ['De quando são os dados?', 'Cada quadro mostra "Referente a", com o período. Alguns órgãos publicam com meses de atraso.', { equipe: SO_CHEFE, ou: ['Por que o dado é antigo?', 'Por que o dado está desatualizado?'] }],
    ['Como atualizo os dados públicos?', 'Eles se atualizam sozinhos, de segunda a sexta, às 6h, menos nos feriados. A chuva e os alertas da Defesa Civil, todos os dias. Para buscar agora, toque em Atualizar no quadro.', { equipe: SO_CHEFE }],
    ['Os dados públicos atualizam no fim de semana?', 'Só a chuva e os alertas da Defesa Civil. O resto roda de segunda a sexta, às 6h, e para nos feriados. Para buscar antes, toque em Atualizar no quadro.', { equipe: SO_CHEFE, ou: ['Os dados atualizam no feriado?', 'Que dia os dados públicos atualizam?', 'Que horas os dados públicos atualizam?'] }],
    ['O que é a análise do time?', 'Lê o quadro e diz o que melhorar, o prazo e quem cobrar. Compara com a análise anterior.', { equipe: SO_CHEFE, ou: ['Para que serve a análise?'] }],
    ['Posso mudar o texto da análise?', 'Pode. Toque em Editar. Para desfazer, toque em Voltar ao original.', { equipe: SO_CHEFE }],
    ['Como transformo um dado em comando?', 'Na análise, toque em Virar comando. Escolha a pessoa, confira e envie.', { equipe: SO_CHEFE }],
    ['O que é a reunião com os técnicos?', 'O resumo pronto para a reunião, com as ações de cada técnico e o prazo. Abre depois da análise.', { equipe: SO_CHEFE, ou: ['Por que a reunião com os técnicos está travada?'] }],
    ['Como compartilho um dado público?', 'Me pergunte o dado e toque em Compartilhar, embaixo da resposta. Vai o cartão em imagem, com o número, a fonte e a data da atualização.', { equipe: SO_CHEFE, ou: ['Como mando um dado público para alguém?'] }],
    ['Onde ficam as apresentações salvas?', 'No computador, no menu do alto, em Apresentações salvas.', { equipe: SO_CHEFE }],
    ['Por que não vejo os dados de outra secretaria?', 'O Secretário(a) vê só a área dele. Quem vê todas é o Prefeito(a) ou Governador(a) e o gabinete deles.', { equipe: SO_CHEFE }],
    ['Que dados públicos existem no app?', 'São mais de 90 quadros: saúde, educação, assistência, segurança, dinheiro, obras, mobilidade, habitação, saneamento, cultura, agricultura e economia.', { equipe: SO_CHEFE, abrir: 'dados', ou: ['Quais dados públicos você tem?'] }],
    ['O que é o dinheiro que chega?', 'Emendas, convênios e repasses. O quadro diz de onde veio, quem recebeu e o total.', { equipe: SO_CHEFE }],
  ],
  'Pente-fino: como usar': [
    ['O que é o pente-fino?', 'Um robô que confere contratos, compras e pagamentos e aponta o que foge do normal.', { equipe: SO_CHEFE, abrir: 'pente', ou: ['Para que serve o pente-fino?'] }],
    ['Quem pode ver o pente-fino?', 'Os chefes e gabinetes, com a senha de 6 dígitos.'],
    ['Por que o pente-fino pede senha?', 'Porque é informação sensível. Sem a senha de 6 dígitos ele não abre.', { equipe: SO_CHEFE }],
    ['Por que o pente-fino fecha sozinho?', 'Por segurança, ele fica aberto 12 minutos. Dentro desse tempo você volta ao mesmo ponto.', { equipe: SO_CHEFE, ou: ['Quanto tempo o pente-fino fica aberto?'] }],
    ['O pente-fino prova irregularidade?', 'Não. Ele mostra indício. Quem confirma é a sua equipe, olhando o contrato.', { equipe: SO_CHEFE, ou: ['Se aparece no pente-fino é fraude?', 'O que é indício?'] }],
    ['De quanto em quanto tempo o pente-fino atualiza?', 'Várias vezes por dia. Nos dias úteis, às 6h, 13h e 20h, e depois de cada leitura nova do portal.', { equipe: SO_CHEFE, ou: ['Que horas o pente-fino atualiza?'] }],
    ['O que quer dizer Grave e De olho?', 'Grave tem sinal forte e pede atenção já. De olho tem sinal menor, vale acompanhar.', { equipe: SO_CHEFE }],
    ['O que é fora da curva no pente-fino?', 'Quem recebeu muito mais do que costuma receber.', { equipe: SO_CHEFE }],
    ['O que são os absurdos do pente-fino?', 'Gastos que chamam atenção pelo tipo ou pelo valor, como luxo e festa.', { equipe: SO_CHEFE }],
    ['O que é a Mesa do pente-fino?', 'Os casos separados por secretaria, para você olhar um por um.', { equipe: SO_CHEFE }],
    ['Como salvo um caso do pente-fino?', 'Abra o caso e salve. Ele fica em Salvos.', { equipe: SO_CHEFE }],
    ['O pente-fino vê contratos desde quando?', 'Desde dezembro de 2025.', { equipe: SO_CHEFE }],
  ],
  'Time em Campo, Time Resolve e Time ADM': [
    ['O que é o Time em Campo?', 'O app das equipes de rua: vistorias, visitas e formulários com foto e localização. Fica em timeemcampo.site.', { ou: ['Para que serve o Time em Campo?'] }],
    ['Como entro no Time em Campo?', 'No menu do alto, em Ir para o Time em Campo. É o mesmo e-mail e a mesma senha.', { ou: ['Onde fica o Time em Campo?'] }],
    ['O Time em Campo funciona sem internet?', 'Funciona. A vistoria fica guardada no aparelho e é enviada quando a internet volta.', { ou: ['Dá para fazer vistoria sem internet?'] }],
    ['Como faço uma vistoria?', 'No Time em Campo, escolha o formulário e o local, tire a foto de chegada e responda as perguntas.', { ou: ['Como faço uma inspeção?'] }],
    ['Por que a vistoria pede foto de chegada?', 'Para provar o local e a hora. A foto sai com o carimbo dos dois.'],
    ['Perdi a vistoria pela metade, e agora?', 'Ela fica nos rascunhos do Time em Campo. Abra e continue de onde parou.', { ou: ['Onde ficam os rascunhos da vistoria?'] }],
    ['O que é a nota do time na vistoria?', 'A nota do local, a partir das respostas e das fotos: Bom, Regular ou Péssimo.'],
    ['Como peço apoio de outra secretaria na vistoria?', 'No Time em Campo, em Pedir apoio. Só aparece para quem recebeu essa autoridade do Time ADM.'],
    ['Onde vejo o resultado das vistorias?', 'No painel, no cartão Time em Campo: quantas visitas, quantas com problema e o mapa.', { equipe: 'No próprio Time em Campo, em relatórios.' }],
    ['Como tiro o relatório de uma vistoria?', 'No Time em Campo, abra a vistoria e gere o PDF.'],
    ['O que é o Time Resolve?', 'O app dos chamados das escolas e unidades: abre com foto, resolve com foto. Fica em timeresolve.site.', { ou: ['Para que serve o Time Resolve?'] }],
    ['Como abro um chamado?', 'No Time Resolve, escolha o local, conte o problema e mande a foto.', { ou: ['Onde abro um chamado?'] }],
    ['Como fecho um chamado?', 'No Time Resolve, abra o chamado, escreva o que foi feito e mande a foto do depois.', { ou: ['Como resolvo um chamado?'] }],
    ['Qual a diferença entre chamado e comando?', 'Chamado é um problema num local, no Time Resolve. Comando é uma ordem com prazo, aqui no Nosso Time.'],
    ['O que é o Time ADM?', 'O app de quem administra os clientes, os acessos e os formulários.'],
    ['Como peço um formulário novo?', 'Peça ao Time ADM pelo Suporte. É lá que os formulários são criados.', { ou: ['Quem cria os formulários?'] }],
    ['Por que não tenho acesso ao Time em Campo?', 'O acesso é liberado pelo ADM do órgão ou pelo Time ADM. Peça a um deles.', { ou: ['Como consigo acesso ao Time em Campo?'] }],
  ],
  'Pessoas, acessos e ADM': [
    ['Quem é o ADM?', 'A pessoa que cuida dos acessos do órgão: convites, setores e lixeira.', { ou: ['O que faz o ADM?', 'O que é o ADM?'] }],
    ['Como convido uma pessoa nova?', 'É com o ADM do órgão: menu do alto, ADM, Gerar link de convite.', { ou: ['Como cadastro um servidor?', 'Como coloco uma pessoa no app?', 'Como dou acesso a alguém?'] }],
    ['Quanto tempo vale o convite?', '48 ou 72 horas, e só uma vez.', { ou: ['Posso usar o convite duas vezes?'] }],
    ['O convite deu inválido, o que faço?', 'Ele venceu ou já foi usado. Peça outro ao ADM. Se você já tem conta, entre com o mesmo e-mail e senha.', { ou: ['Meu convite venceu, e agora?'] }],
    ['Como cancelo um convite?', 'É com o ADM: menu do alto, ADM, Convites em aberto, Revogar.'],
    ['Como crio um setor?', 'É com o ADM: menu do alto, ADM, Setores.', { ou: ['Meu setor não aparece na lista, o que faço?'] }],
    ['Como desativo uma pessoa que saiu?', 'É com o ADM: menu do alto, ADM, Pessoas. O histórico dela continua.', { ou: ['Como tiro o acesso de alguém?', 'Como removo uma pessoa?'] }],
    ['Como nomeio outro ADM?', 'Quem já é ADM abre ADM, Pessoas, e toca em Nomear ADM.', { ou: ['Como viro ADM?'] }],
    ['Como restauro algo da lixeira?', 'É com o ADM: menu do alto, ADM, Lixeira, Restaurar.', { ou: ['Onde fica a lixeira?'] }],
    ['Quais são os cargos do app?', 'Prefeito(a) ou Governador(a), Vices, Secretário(a), os gabinetes e Servidor(a).', { ou: ['Quais são os perfis?'] }],
    ['O que o Servidor pode fazer?', 'Receber comandos e tarefas, dar ciência, comentar, concluir, criar tarefa e lembrete e participar de reuniões.'],
    ['O que o gabinete pode fazer?', 'Quase tudo que o chefe faz: comandos, reuniões, cobranças e acompanhamento, em nome dele.'],
    ['O que o Prefeito vê no app?', 'Todas as secretarias, a Central, os dados públicos e o pente-fino.', { ou: ['O que o Governador vê no app?'] }],
    ['O que o Secretário vê no app?', 'Tudo da secretaria dele: comandos, equipe, metas, dados da área e pente-fino.'],
    ['O que é a Secretaria de Governança?', 'Uma secretaria que recebeu do Prefeito(a) ou Governador(a) o poder de ver e cobrar todas as outras.', { ou: ['O que é a super secretaria?'] }],
    ['Meu chefe vê tudo que eu faço?', 'Vê os comandos e as tarefas da secretaria. Não vê o seu Chat, os seus lembretes nem a nossa conversa.', { ou: ['O que o meu chefe vê?'] }],
  ],
  'Segurança e relatórios': [
    ['Posso tirar print da tela?', 'Não, os prints são bloqueados para proteger os dados. Use os botões de PDF ou planilha.', { ou: ['Por que a tela fica branca no print?', 'Por que não consigo tirar print?'] }],
    ['Como mostro um erro ao suporte?', 'No menu do alto, Mostrar esta tela ao suporte. Só o suporte vê.', { ou: ['Como mando a tela para o suporte?'] }],
    ['Os meus dados estão seguros?', 'Estão. Cada pessoa só vê o que o cargo permite, e tudo que muda fica registrado com nome e hora.', { ou: ['O app é seguro?'] }],
    ['Alguém pode entrar na minha conta?', 'Só com a sua senha. Para proteger mais, ligue o Entrar em 2 etapas.', { abrir: CFG }],
    ['Existe cópia de segurança?', 'Existe. O banco inteiro tem cópia automática todo dia.', { ou: ['Tem backup?'] }],
    ['Como gero um relatório?', 'Em Demandas: Mais, Gerar relatório. De um comando só: abra, Mais opções, Gerar relatório.', { abrir: DEM, ou: ['Como tiro um relatório?', 'Como gero um PDF?'] }],
    ['Dá para baixar em planilha?', 'Dá. Abra o relatório e toque em planilha. Serve no Excel e no Google Planilhas.', { ou: ['Como exporto para o Excel?'] }],
    ['Como mando o relatório pelo WhatsApp?', 'Abra o relatório e toque em enviar pelo WhatsApp.'],
    ['Quando chega o relatório da semana?', 'Toda segunda-feira, às 8h, no celular dos chefes. Toque no aviso para abrir.', { ou: ['O que é o relatório da semana?'] }],
  ],
  'Ajuda e problemas': [
    ['Como falo com o suporte?', 'Menu do alto, Suporte. Escreva o que precisa e a resposta chega ali mesmo.', { ou: ['Onde fica o suporte?'], ja: true }],
    ['O app está lento, o que faço?', 'Toque em Atualizar e veja a internet. Se continuar, conte no Suporte, no menu.', { ou: ['O app travou, o que faço?'] }],
    ['O microfone não funciona, o que faço?', 'Toque de novo no microfone e permita. Se continuar bloqueado, libere nas permissões do navegador.', { ou: ['Por que você não me ouve?'] }],
    ['Por que aparece sem permissão?', 'O seu cargo não faz aquilo. Se precisar, fale com o ADM do órgão.'],
    ['A foto não foi enviada, o que faço?', 'Veja se tem até 15 MB e se a internet está boa, e tente de novo.', { ou: ['Por que não consigo enviar a foto?'] }],
    ['A câmera não abre na reunião, o que faço?', 'Permita a câmera nos ajustes do aparelho, feche a sala e entre de novo.'],
    ['Meu acesso foi desativado, o que faço?', 'Fale com o ADM do seu órgão. Só ele ativa de novo.'],
    ['Por que sumiu um comando da minha lista?', 'Ele pode ter sido concluído, passado para outra pessoa ou apagado. Me diga o assunto que eu procuro.', { abrir: DEM }],
    ['Que navegador devo usar?', 'Chrome ou Edge no computador e no Android. No iPhone, o Safari, para poder instalar.'],
    ['O app gasta muita internet?', 'Pouca para comandos e mensagens. Vídeo e fotos gastam mais: prefira o Wi-Fi.'],
    ['Quanto custa usar o Nosso Time?', 'Para você, nada. Quem contrata é o órgão.', { ou: ['Preciso pagar pelo app?'] }],
  ],
}

/* ------------------------------------------------------------------ Reconhecer */
/** Começo de pergunta. "Apaga o comando" é pedido, não é daqui. */
const PERGUNTA = /^(?:e |mas |entao )?(?:o que|oque|que|quem|qual|quais|como|onde|quando|quanto|por ?que|para que|pra que|de onde|de quando|de quanto|por quanto|no que|posso|consigo|da para|tem|existe|sou|preciso|dar|voce|a|o|os|as|eu|se|meu|minha|alguem|comando|outra|esqueci|perdi|voltei|apaguei|nao|acho|vai)\b/
const ACENTO = /\s*(?:(?:oi|ola|ei|opa|timi|bom dia|boa tarde|boa noite|por favor|por gentileza|me (?:diz|diga|fala|explica|explique|ensina|ensine)|(?:eu )?(?:queria|quero|gostaria de|preciso) (?:saber|entender)|voce sabe(?: me dizer)?|(?:eu )?nao sei)\b[\s,.!:]*)/y
/** O que é a mesma coisa dita de outro jeito. A ordem vale. */
const IGUAIS: [RegExp, string][] = [
  [/\bpente ?fino\b/g, 'pentefino'], [/\btime (adm|em campo|resolve)\b/g, 'time$1'], [/\b(?:celular|telefone|smartphone)\b/g, 'celular'], [/\b(?:notificac\w+|alertas?)\b/g, 'notifica'], [/\b(?:exclu\w+|delet\w+|apag\w+)\b/g, 'apaga'], [/\b(?:alter\w+|troc\w+|mud\w+)\b/g, 'muda'],
  [/\b(?:repass\w+|transfer\w+|transfir\w+)\b/g, 'passa'], [/\b(?:chat|bate papo)\b/g, 'chat'], [/\b(?:pra|pro)\b/g, 'para'], [/\bvc\b/g, 'voce'], [/\bqto\b/g, 'quanto'], [/\b(?:offline|sem rede|sem sinal)\b/g, 'sem internet'], [/\b(?:duas|2) etapas\b/g, 'duasetapas'], [/\b(?:seis|6) (?:digitos|numeros)\b/g, 'seisdigitos'],
  [/\b(?:finaliz\w+|conclu\w+)\b/g, 'conclui'], [/\b(?:secretari[oa])\(a\)/g, 'secretario'], [/\b(?:whats|zap|zapp)\b/g, 'whatsapp'], [/\b(?:video ?chamada|chamada de video)\b/g, 'video'], [/\b(?:inspec(?:ao|oes))\b/g, 'vistoria'],
]
const SOLTAS = new Set('a o as os um uma uns umas de da do das dos em no na nos nas e que eu meu minha meus minhas seu sua seus suas ao aos se isso este esta esse essa aqui la ai app aplicativo sistema nosso time para por com faco faz fazer faco posso consigo consegue pode poderia vai depois sobre conseguiria da dar tem como agora mesmo eh ser fica ficam vejo ver'.split(' '))
/** De que tipo é a pergunta: "quem apaga" não é "como apago". */
function jeito(b: string): string {
  const m = /\b(o que e|o que sao|o que quer dizer|o que significa|para que serve|quem|onde|quando|quanto|quantos|por ?que|quais|qual|diferenca)\b/.exec(b)?.[1] ?? ''
  return /^(?:o que|para que)/.test(m) ? 'oque' : /^por/.test(m) ? 'porque' : m
}
const raiz = (w: string) => w.replace(/(?:coes|cao)$/, 'c').replace(/oes$/, 'ao').replace(/s$/, '').replace(/^(.{3,}?)(?:ando|endo|indo|aram|eram|ar|er|ir|ei|ou|am|em|[aeio])$/, '$1')
/** A pergunta sem enfeite, igual para quem fala de outro jeito. */
export function chave(dito: string): string {
  let b = base(dito).replace(/@/g, ' arroba ').replace(/[^a-z0-9+]+/g, ' ').trim()
  for (let k = 0; k < 4; k++) { ACENTO.lastIndex = 0; const m = ACENTO.exec(b); if (!m || m[0].length >= b.length) break; b = b.slice(m[0].length) }
  for (const [re, x] of IGUAIS) b = b.replace(re, x)
  const l = [...new Set(b.split(' ').filter((w) => w && !SOLTAS.has(w)).map(raiz))].filter((w) => w.length > 1 || /\d/.test(w)).sort()
  return l.length ? `${jeito(b)}|${l.join(' ')}` : ''
}
const inteira = (t: string) => base(t).replace(/[^a-z0-9@]+/g, ' ').trim()
type Mapas = { frase: Map<string, Fato>; chave: Map<string, Fato> }
let deCor: Mapas | undefined, todas: Mapas | undefined
function montar(comJa: boolean): Mapas {
  const porFrase = new Map<string, Fato>(), porChave = new Map<string, Fato>(), dobradas = new Set<string>()
  for (const f of Object.values(MEMORIA).flat()) if (comJa || !f[2]?.ja) for (const q of [f[0], ...(f[2]?.ou ?? [])]) {
    porFrase.set(inteira(q), f)
    // duas perguntas diferentes que ficam iguais sem o enfeite: só vale a frase inteira
    const c = chave(q), ja = porChave.get(c); if (ja && ja !== f) dobradas.add(c); else porChave.set(c, f)
  }
  return { frase: porFrase, chave: new Map([...porChave].filter(([c]) => !dobradas.has(c))) }
}
/** O que o Timi decorou sobre isto. null = não é uma pergunta decorada. `ninguem` = as regras não souberam: valem também as que costumam ser delas. */
export function lembrar(dito: string, chefe: boolean, ninguem = false): { resposta: string; abrir: string } | null {
  if (dito.length > 160) return null
  const m = ninguem ? (todas ??= montar(true)) : (deCor ??= montar(false))
  const b = inteira(dito), limpa = b.replace(/^(?:(?:oi|ola|ei|timi)\s+)+/, '')
  const f = m.frase.get(b) ?? m.frase.get(limpa) ?? ((PERGUNTA.test(limpa) && limpa.split(' ').length > 2) || /\?\s*$/.test(dito) ? m.chave.get(chave(dito)) : null)
  const parecida = !f && ninguem && PERGUNTA.test(limpa) ? maisParecida(chave(dito), m.chave) : null
  if (!f) return parecida ? dela(parecida, chefe) : null
  return dela(f, chefe)
}
function dela(f: Fato, chefe: boolean) {
  const equipe = !chefe && f[2]?.equipe
  return { resposta: equipe || f[1], abrir: equipe === SO_CHEFE ? '' : f[2]?.abrir ?? '' }
}
/**
 * Ninguém soube responder: a pergunta decorada que tem quase as mesmas palavras. Palavra que não está em nenhuma pergunta (nome de gente, de
 * cartão) já é outro assunto, e empate também não vale.
 */
function maisParecida(c: string, m: Map<string, Fato>): Fato | null {
  const abre = (x: string) => { const [j, l] = x.split('|'); return [j, l.split(' ')] as const }, [jeitoDela, ps] = abre(c)
  if (ps.length < 2) return null
  const todas = new Set([...m.keys()].flatMap((k) => abre(k)[1])); if (!ps.every((p) => todas.has(p))) return null
  let melhor = 0, f: Fato | null = null
  for (const [k, x] of m) {
    const [j, l] = abre(k), iguais = ps.filter((p) => l.includes(p)).length, nota = iguais < 2 ? 0 : (2 * iguais) / (ps.length + l.length) - (j === jeitoDela ? 0 : !j || !jeitoDela ? 0.05 : 0.2)
    if (nota > melhor) { melhor = nota; f = x } else if (nota === melhor && x !== f) f = null
  }
  return melhor >= 0.7 ? f : null
}
