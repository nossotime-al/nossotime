/*
 * Ajuda "?" (dono 07/12, Modelo A): cada cartão e função tem um "?" que abre um balão ao lado explicando.
 * Os textos foram aprovados pelo dono no documento "Textos da ajuda (?)". Mudou lá, muda aqui.
 */
export const AJUDA: Record<string, string> = {
  // "?" dos botões principais de cada tela (dono 27/12, "coloca nos principais")
  'g8-analise-abrir': 'Mostra se a meta chega no prazo, quanto falta, o que mudar e as entregas de cada um.',
  'g8-analise-pedir': 'O Nosso Time lê os projetos da meta e escreve o que deu certo, o que travou e o que mudar. Troca o texto de agora.',
  'g8-analise-mudar': 'Guarda o texto do seu jeito. O que você apagar não aparece mais.',
  'g8-analise-mandar': 'Põe a sugestão dentro do projeto, para toda a equipe ver, e avisa os responsáveis. Você confere o texto antes.',
  'g8-analise-perguntar': 'Responde com o que está escrito nos projetos da meta. Se faltar informação, diz o que falta.',
  'g8-analise-apresentar': 'Abre a apresentação da meta: o número, a estrada, as fotos e quem fez. Dá para baixar em vídeo ou PDF.',
  'g8-apres-video': 'Grava a apresentação em vídeo neste aparelho e entrega o arquivo. Deixe a tela aberta até terminar.',
  'g8-apres-pdf': 'Baixa a apresentação em PDF, uma tela por página, com o seu nome nas bordas.',
  'g8-livro-abrir': 'Abre o livro da gestão com as metas concluídas do período que está na tela. Dá para folhear, mudar e baixar.',
  'g8-livro-ler': 'Baixa o livro inteiro em PDF para ler ou mandar, com o seu nome nas bordas.',
  'g8-livro-grafica': 'Baixa os arquivos prontos para imprimir: um com as páginas de dentro e outro com a capa, já com as marcas de corte.',
  'g8-livro-metas': 'Escolhe quais metas entram no livro. As cumpridas já entram sozinhas.',
  'g8-livro-texto': 'Muda o nome e a frase da capa e a palavra de abertura.',
  'g8-livro-escrever': 'O Nosso Time escreve um rascunho a partir das metas do livro. Leia e mude antes de guardar.',
  'g8-apres-mudar': 'Muda o texto desta tela. Vale na apresentação, no vídeo e no PDF.',
  'g8-sugestao-levar': 'A sugestão vira uma tarefa sua na etapa de agora.',
  'g8-etapa-ver': 'Abre a etapa inteira: a estrada de cada responsável, com as tarefas feitas e as que faltam.',
  'g8-etapa-concluir': 'Conclui a sua tarefa. Precisa explicar como concluiu. Quando todos concluem as deles, a etapa passa sozinha.',
  'g8-etapa-anotar': 'Escreve ou manda foto e documento dentro da sua tarefa, quantas vezes quiser. Não conclui a tarefa.',
  'g8-etapa-por': 'Põe tarefas suas nesta etapa, uma por linha.',
  'g8-etapa-ideia': 'Você diz o que vai fazer na próxima etapa. Quando todos disserem, o Nosso Time escreve a etapa e as tarefas.',
  'g8-etapa-montar': 'Junta o que cada um disse e escreve o nome da etapa e as tarefas. Tudo pode ser mudado depois.',
  'g8-etapa-aprovar': 'Aprova o texto que está na tela. A etapa começa quando todos os responsáveis aprovam.',
  'g8-etapa-mudar': 'Abre o nome da etapa e as tarefas de cada pessoa para escrever ou mudar.',
  'g8-etapa-nao': 'Diz o que precisa mudar. Todos leem o motivo e a etapa espera o texto novo.',
  'g8-etapa-reuniao': 'Marca uma reunião com os responsáveis. O que ficar na ata vira a próxima etapa.',
  'g8-etapa-ata': 'Lê a ata da reunião e escreve a etapa com o que ficou decidido. Você confere antes de começar.',
  'g8-etapa-comecar': 'Começa a etapa com estas tarefas e avisa todo mundo.',
  'g8-etapa-guardar': 'Guarda o que você escreveu.',
  'g8-etapa-trocar': 'Tira uma pessoa e põe outra no lugar. Quem entra continua as tarefas abertas e recebe o aviso.',
  'g8-etapa-terminou': 'Avisa o chefe que não há mais etapas. Quem encerra o projeto é ele.',
  'g8-etapa-mais-uma': 'Volta a abrir as etapas para a equipe fazer mais uma.',
  'g8-concluir-meta': 'Abre a conclusão da meta: o resultado, as fotos de antes e depois e o que foi feito. Você confere e conclui.',
  'g8-continuar-fase': 'Pede a senha, guarda o que foi feito até aqui como uma fase e começa a próxima, com nova meta e novo prazo. Pode marcar uma reunião.',
  'g8-seguir-medindo': 'Deixa a meta aberta por enquanto. Ela continua sendo medida e você conclui depois.',
  'g8-reabrir-meta': 'Pede a senha e reabre a meta concluída, que volta a ficar aberta para a equipe.',
  // botões soltos
  'g1-video': 'Abre as videoconferências. Fica verde quando uma reunião sua está acontecendo: toque para entrar na sala.',
  'g1-visualizei': 'Marca que você leu este aviso. O visto fica registrado e o app volta a ficar livre para usar.',
  'g1-ia-banco': 'Pede ao Nosso Time a análise deste ponto. Só roda quando você toca; a resposta fica no cartão e você pode mudar o texto.',
  'g1-barra': 'Adicionar: põe um bloco novo no painel.\nBanco: abre o banco do painel, com os blocos para pôr ou tirar.\nAtualizar: atualiza o app para a versão mais nova.\nMenu: abre as telas e as configurações.',
  // Início (cena)
  'g1-cobrar-enviar': 'Envia a cobrança com a sua mensagem para quem responde por cada item. Fica no histórico.',
  'g1-prazo-salvar': 'Salva a nova data, que tem que ser depois do prazo atual. O motivo fica no histórico e a equipe recebe. Mais 3, 7 ou 15 dias já preenchem a data.',
  'g1-blocos': 'Mostra os seus blocos desta página por cima da cena. O número diz quantos blocos ela tem.',
  'g1-avisos-dados': 'Abre os alertas dos dados da sua secretaria, como dinheiro que entrou e números fora da média.',
  // Central · Reunião
  'g1-marcar': 'Abre a janela para marcar a reunião: dia, hora, onde e quem faz a ata. Na lista abaixo, toque numa data para ver a pauta dela.',
  'g1-apresentar': 'Mostra a pauta em tela cheia, um assunto por vez, para todos verem na reunião. Use as setas do teclado para passar.',
  'g1-marcar-ok': 'Marca a reunião. Se escolheu repetir, marca todas até o prazo da meta e chama quem cuida dela. Ao mudar, guarda o novo dia e hora.',
  'g1-decidir': 'Cria um comando com o que foi decidido para o responsável, com prazo até o dia escolhido às 18h. A pessoa é avisada.',
  // Painel (estilos)
  'g1-novo-cartao': 'Cria um cartão seu no painel, com texto, foto ou PDF, pequeno ou grande.',
  // celular (Órbita)
  'g1-orb-pauta': 'Abre a reunião do centro, com a pauta e a ata. Passe para o lado para ver as outras.',
  'g1-orb-numero': 'Abre o detalhe do número do centro. Toque num anel de baixo para trazê-lo ao centro.',
  // Secretarias
  'g1-sec-entrar': 'Entra no painel e nos comandos desta secretaria. O app recarrega já dentro dela.',
  // Assuntos
  'g1-criar-assunto': 'Cria o assunto com este nome e esta cor e já marca no cartão.',
  'g1-salvar-assuntos': 'Guarda os assuntos marcados neste cartão.',
  'g1-assuntos-item': 'Abre a escolha dos assuntos deste cartão para marcar ou tirar. Toque num assunto do lado para ver as demandas dele.',
  // Fotos da vistoria
  // Lembretes
  'g1-lembrete': 'Criar lembrete: cria um lembrete só seu, sem responsável. Vai para as suas Demandas e só você fecha.\nMais opções: põe descrição, prioridade ou foto e PDF.\nPrioridade: escolhe o quanto é urgente.',
  // Entrada
  'g1-criar-acesso': 'Cria a sua conta com o convite do ADM, no setor mostrado, e já entra no app.',
  'g1-sair': 'Sai desta conta neste aparelho. Depois você pode entrar com outro e-mail.',
  'g1-entrar': 'Entrar: entra com o seu e-mail e senha. Se a conta pede código, ele chega no WhatsApp ou no app autenticador.\nEsqueci a senha: pede um link no seu e-mail para criar uma senha nova.',
  'g1-enviar-link': 'Manda para o seu e-mail um link para criar uma senha nova. Veja também o spam.',
  'g1-conta-dono': 'Cria a conta do dono com esta senha e entra no app.',
  // outros
  'g1-ver-atrasados': 'Abre as Demandas com os comandos em aberto, para ver os atrasados.',
  'g1-espelho-sair': 'Termina a entrada como outra pessoa. Ela também fecha sozinha quando o tempo acaba.',
  'g1-ligar-meta': 'Abre a escolha da meta e do grupo do Plano da gestão para ligar este item a eles.',
  'g1-ligar': 'Grava a ligação deste item com a meta e o grupo escolhidos.',
  'g1-tv-salvar': 'Manda para a TV da sala de espera o recado e o que está marcado. Tirar recado apaga o texto; depois toque em Salvar na TV.',
  'g1-tv-copiar': 'Copia o endereço da TV para você abrir no navegador dela.',
  'g1-raiox-comando': 'Abre um comando novo já preenchido com o bairro, o motivo e os serviços que ele tem. Você confere antes de enviar.',
  'g2-fazer-diferente': 'Fazer diferente: muda as cores, a letra, o arranjo e o movimento. Cada vez sai um visual que ainda não passou.\nVoltar ao padrão: volta ao visual de sempre.',
  'g2-video-porta': 'Leva para a página desta reunião, para as salas de vídeo ou, se você não foi convidado, para a sua lista de reuniões.',
  'g2-muse-autorizar': 'Deixa o Muse da Meta ler e criar no Nosso Time o que o seu cargo permite. Ele mostra antes de enviar.',
  'g2-muse-desligar': 'Tira a permissão do Muse. Ele para de ler e de criar no seu Nosso Time.',
  'g2-cp-colocar': 'Pede a sua senha e põe o bloco com este nome e este link no painel, para quem você escolheu.',
  'g2-central-levar': 'Colocar na central: no computador, abre a Central para montar a meta com este número.\nCriar uma meta: você diz aonde quer chegar e até quando.\nSó acompanhar: o número fica na aba Acompanho e avisa quando mudar.\nCriar projeto: abre um projeto com responsável, prazo e etapas, com o número junto.',
  'g2-pp-previa': 'Enviar cobrança: manda este texto para quem faz o projeto.\nDefinir o responsável: abre o projeto para escolher quem cuida.\nMudar o texto: deixa você editar a cobrança antes.\nSó ciente: fecha o aviso sem cobrar ninguém.',
  'g2-novo-mais': 'Abre os campos extras: o que criar, secretaria, urgência, descrição, anexar foto ou PDF, usar ou salvar um modelo.',
  'g2-novo-enviar': 'Cria o pedido e manda para quem você marcou. A pessoa é avisada e o pedido entra na lista dela.',
  'g2-rel-acoes': 'Salvar PDF: gera o arquivo PDF, com quem gerou nas bordas.\nPlanilha: baixa as tabelas para o Excel, Google Planilhas ou Numbers.\nWhatsApp: abre o WhatsApp com o resumo em texto para mandar.\nPeríodo: escolhe de quando até hoje entra no relatório.',
  'g2-ld-perguntar': 'Abre uma conversa para perguntar sobre este dado. A resposta sai só dos números dele, com a fonte.',
  // Central da gestão (Gestao.tsx)
  'g3-acompanhar': 'Escolha algo do app para acompanhar aqui. O que mudar pisca até você dar ciente.',
  'g3-nova-meta': 'Abre a tela para criar uma meta nova e montar os projetos que levam até ela.',
  'g3-ver-sugestoes': 'Abre os projetos que o Nosso Time sugeriu para a meta. Você aprova, muda ou tira antes de valerem.',
  // Apresentação (Apresentacao.tsx)
  'g3-apx-controles': 'Setas: tela anterior e próxima.\nPassar sozinha ou Pausar: as telas andam sozinhas ou param.\nVersão clara ou Sala de comando: troca entre clara e escura.\nSair: fecha.',
  // Comando por voz (ComandoVoz.tsx)
  'g3-cv-falar': 'Microfone: segure e fale, ou toque para começar e parar.\nEscrever: abre o formulário.\nAnexar e Foto: juntam arquivo ou foto.\nPronto: o Nosso Time monta para você conferir.',
  'g3-cv-enviar': 'Manda para as pessoas escolhidas. Só sai quando você toca aqui.',
  // Etapas (Etapas.tsx)
  // Palco (inicio/Palco.tsx)
  // Mais prazo (MaisPrazo.tsx)
  'g3-pedir-etapas': 'Escreva de 2 a 12 etapas, com data se quiser. Quem mandou o comando aprova ou nega. Aprovadas, você conclui uma por uma.',
  'g3-pedir-prazo': 'Abre o pedido de nova data, com o motivo. Quem mandou o comando aprova ou nega, e fica no histórico.',
  // Código das 2 etapas (DuasEtapas.tsx)
  // Chat (Chat.tsx)
  'g3-chat-envio': 'Raio: respostas rápidas prontas.\nClipe: manda foto ou PDF.\nMicrofone: grava áudio; toque de novo para enviar.',
  // Modelos de comando (Modelos.tsx)
  'g3-salvar-modelo': 'Guarda o que está preenchido como modelo, com um nome. Depois é só tocar nele para começar um igual.',
  // Código das 2 etapas em Configurações (BlocoDuasEtapas.tsx)
  // Agenda oficial (AgendaOficial.tsx)
  // Celular (fone/Completa.tsx)
  // Responsáveis (Responsaveis.tsx)
  'g3-resp-confirmar': 'Grava quem cuida do projeto. Cada responsável recebe o aviso e passa a acompanhar e marcar as etapas.',
  // Abrir dado (banco/Abrir.tsx)
  'g3-abrir-dado': 'Leva para a página deste dado nos Dados públicos.',
  // Resumo da tela (inicio/Abertura.tsx)
  // Minhas anotações (dono 27/12)
  'an-abrir-senha': 'Pede a sua senha de 6 dígitos e abre as suas anotações. Na tela grande elas ficam trancadas para guardar a sua privacidade, e trancam de novo depois de 2 minutos sem uso.',
  'an-falar-timi': 'Abre o Timi do lado. Diga "anota que..." para guardar uma anotação, ou pergunte "quais as minhas últimas anotações?".',
  'an-anotar': 'Abre o Timi para você dizer o que guardar. Ele mostra como vai ficar e você toca em Guardar. Só você vê.',
  'an-perguntar': 'Pergunta ao Timi quais são as suas últimas anotações. Ele responde ali mesmo, com a hora de cada uma.',
  'an-minhas-anotacoes': 'Abre Minhas anotações: o que você pediu para o Timi guardar, por dia e hora. Só você vê. Na tela grande abre com a senha.',
  'g4-completar-perfil': 'Abre o seu perfil nos Ajustes para pôr o que falta: o @usuário ou o WhatsApp. O lembrete some quando estiver completo.',
  'g4-projetos-soltos': 'Abre a lista dos projetos que ainda não estão ligados a nenhuma meta.',
  'g4-primeira-meta': 'Abre a folha de nova meta: você escreve aonde quer chegar e até quando. Depois vêm os projetos, quem cuida e as reuniões.',
  'g4-criar-cartao': 'Pede a senha e põe o cartão no painel, com o texto, o site e os anexos, para quem você escolheu.',
  'g4-esqueci-pin': 'Esqueci: você digita a senha de entrar no app e cria uma senha nova de 6 dígitos.\nLembrei: volta a pedir a senha de 6 dígitos de sempre.',
  'g4-por-agenda': 'Abre a folha para pôr este compromisso no Google Agenda ou na agenda do celular. Nada sai do app sem o seu toque.',
  'g4-novo-aviso': 'Abre a folha para escrever um aviso que fica fixo na tela das pessoas que você escolher até cada uma fechar.',
  'g4-enviar-aviso': 'Pede a senha e manda o aviso. Ele fica na tela de cada pessoa até ela fechar; quem tem alertas ligados recebe no celular.',
  'g4-encerrar-diligencia': 'Encerra a diligência de auditoria deste comando. Ela sai da sua lista de diligências.',
  'g4-registrar-feito': 'Abre o campo para contar em uma frase o que foi feito, com foto se puder. Quem criou é avisado.',
  'g4-item-mais': 'Iniciar atendimento: marca que você começou; quem criou é avisado.\nCobrar: manda uma cobrança escrita.\nPassar ou pedir apoio: chama ajuda ou passa para outra pessoa.\nDar prazo ou editar: muda assunto, urgência e prazo, com motivo.\nQuero monitorar: acompanha de perto.\nEncerrar sem resolver: fecha porque não vai ser feito.',
  'g4-responder': 'Abre o campo para comentar no comando. Use @ para marcar alguém e anexe foto ou arquivo.',
  'g5-central-faixas': 'Define a partir de que número o dado fica bom, regular ou péssimo, e se melhorar é subir ou baixar. Toque em Guardar para valer.',
  'g5-central-tirar': 'Tira este cartão da Central. Pede a sua senha de 6 dígitos e apaga o histórico dele.',
  'g5-central-colocar': 'Põe isto em O que eu acompanho, na Central, que guarda cada mudança. Toque de novo para tirar.',
  'g5-versao-nova': 'Saiu uma versão nova do app. Toque para baixar e abrir a tela de novo, já atualizada.',
  'g5-criartela-criar': 'Guarda a tela nova com o título, o jeito de mostrar e quem vê. Depois o formulário volta ao passo 1.',
  'g5-repetir': 'Faz o pedido voltar sozinho: toda semana no mesmo dia ou todo mês no mesmo dia, até a data que você escolher. Não repete deixa como uma vez só.',
  'g5-lado-cobrar': 'Abre um texto de cobrança já pronto para quem cuida desta etapa. Você pode mudar o texto e envia em Enviar cobrança.',
  'g5-lado-resp': 'Escolha quem cuida deste projeto. Essas pessoas recebem o aviso e podem pôr as etapas e as provas.',
  'g5-meta-nova': 'Abre a folha para pôr uma meta num número dos Dados: escolha o dado, quanto quer chegar e até que ano.',
  'g5-apr-completa': 'Mostra a reunião em tela cheia: o andamento, as etapas concluídas, o próximo passo e a pauta de agora. Passe pelas setas ou arrastando.',
  'g5-apr-pauta': 'Mostra na tela só os assuntos da pauta, um por vez. Para mostrar um assunto só, toque na telinha ao lado dele.',
  'g5-pauta-falar': 'Fale os assuntos, o que precisa ser decidido e quem conduz. O Nosso Time escreve e você confere e muda antes de guardar.',
  'g5-ata-passar': 'Você escolhe quem vai preencher a pauta e fazer a ata. A pessoa já entra na reunião e recebe o aviso. Você continua na reunião.',
  'g5-ata-trocar': 'Avisa quem marcou a reunião que você não pode fazer a ata. Até a pessoa escolher outra, a ata continua com você.',
  'g5-reu-abrir': 'Abre a reunião em destaque, com a pauta, a ata e quem participa. Quem foi convidado responde ao convite por aqui.',
  'g5-reu-compromisso': 'Marca um compromisso na agenda oficial do chefe: o que é, o tipo, o dia, a hora e onde vai ser.',
  'g5-reu-nova': 'Abre o formulário para marcar uma reunião: assunto, pauta, dia, onde vai ser e quem participa.',
  'g5-reu-salvar': 'Guarda a reunião. Na reunião nova, cada participante escolhido recebe o convite na hora.',
  'g5-reu-participar': 'Você entra na reunião na hora, sem pedir. Quem marcou vê você na lista de participantes.',
  'g5-reu-pedir': 'Manda um pedido para quem marcou a reunião. Você entra quando a pessoa aprovar.',
  'g5-mesa-barra': 'Adicionar ao painel: pede a senha e abre a lista de blocos para pôr aqui.\nBanco: pede a senha e abre o Banco do painel.\nAlça e setas: mudam o bloco de lugar; o X tira o bloco e pede a senha.\nRestaurar posições: volta os blocos ao lugar normal.\nPronto: termina de arrumar.\nCor e Maximizar, em cada bloco: mudam a cor (Padrão volta a normal) e abrem o bloco na tela toda.',
  'g5-resumo-ver': 'Abre o comando mais atrasado. Quando nada está atrasado, abre o próximo a vencer.',
  // sala de vídeo
  'g6-sala-entrar': 'Entra na sala da reunião. Antes, ligue ou desligue o microfone e a câmera nos botões de baixo.',
  'g6-sala-controles': 'Microfone e Câmera: ligam ou desligam o seu som e a sua imagem.\nMais: chat, pauta, convidar, virar a câmera e mostrar a tela.\nChat: escreve para todos na sala; some no fim.\nPauta: mostra o que a reunião vai tratar.\nMostrar tela: mostra a sua tela para todos.\nToque num rosto: põe a pessoa em destaque.\nEncerrar ou Sair: sai da sala; quem criou pode encerrar para todos.',
  'g6-sala-encerrar': 'Encerrar para todos: grava a ata com o que você escreveu e fecha a sala para todos.\nSó eu sair: você sai e a reunião continua.',
  'g6-sala-convidar': 'Põe as pessoas marcadas como convidadas desta reunião. Elas entram pela própria reunião no app.',
  'g6-salas-entrar': 'Abre a sala desta reunião para você entrar com microfone e câmera.',
  'g6-salas-nova': 'Abre Reuniões para marcar uma reunião online. A sala aparece aqui quando ela começar.',
  // central: caminho da meta
  // ADM
  'g6-adm-convite': 'Gerar link de convite: pede a sua senha e cria um link de uso único, com a função e a validade escolhidas.\nCopiar ou WhatsApp: manda o link só para a pessoa convidada.',
  // App: topo e menu
  'g6-topo': 'Vídeo: abre as salas de reunião online.\nApresentações: abre as apresentações salvas.\nSino: mostra o que aconteceu com você.\nTela cheia: aumenta o app para a tela toda.\nAtualizar: confere e busca a versão mais nova do app.\nMenu: abre as telas e as configurações.',
  'g6-menu-alertas': 'Liga os avisos do Nosso Time neste aparelho. No iPhone, mostra o passo a passo para ligar.',
  'g6-menu-conhecer': 'O Timi mostra de novo, tela por tela, para que serve cada coisa e cada botão.',
  'g6-menu-chat': 'Abre o Chat para conversar com a equipe. No celular ele fica aqui no Menu; na barra de baixo ficou Minhas anotações.',
  'g6-menu-lembretes': 'Abre os seus lembretes. Só você vê. Para criar, diga ao Timi "me lembre de ligar na terça".',
  'g6-menu-suporte': 'Abre o pedido de ajuda ao suporte do Nosso Time.',
  'g6-menu-mostrar': 'Pergunta antes e manda uma imagem desta tela para o suporte ver o problema.',
  'g6-menu-lixeira': 'Abre o que foi tirado do painel, para pôr de volta.',
  // início em cena
  'g6-inicio-blocos': 'Abre os seus blocos desta página do painel. O número diz quantos são.',
  // central: projeto
  'g6-projeto-prova': 'Escolher arquivos: junta foto, PDF, documento ou planilha.\nGuardar no projeto: grava o texto e os arquivos no projeto.\nMarcar uma etapa como feita: abre o projeto, onde as etapas são marcadas.',
  // central: relatórios
  'g6-rel-acoes': 'Enviar para alguém: o PDF chega na conversa da pessoa, aqui no Nosso Time.\nBaixar PDF: baixa a folha como aparece ao lado.\nExcel: baixa as tabelas das partes escolhidas em planilha.',
  'g6-rel-promessas': 'Abre as promessas da gestão para cadastrar. O relatório mostra quanto de cada uma já foi entregue.',
  // férias
  'g6-ferias-marcar': 'Abre a folha para escolher os dias e quem recebe junto o que chegar para você enquanto estiver fora.',
  'g6-ferias-salvar': 'Guarda as férias. Nesses dias, o que chegar para você chega também à pessoa escolhida. Depois volta ao normal sozinho.',
  // meu gabinete
  // telão do que eu acompanho
  // cobrança de dado
  // foto do perfil
  'g6-foto-salvar': 'Salva a foto como está no quadro. A equipe passa a ver a foto nova no seu perfil e nas listas.',
  // equipe online
  'g6-online': 'Mostra quem da equipe está com o app aberto agora. Toque para ver a lista e conversar. Sem ninguém online, abre o chat.',
  // topo das telas cheias
  'g6-topo-cheio': 'Timi: abre o seu assessor.\nVídeo: abre as salas de reunião online.\nLayout: muda o jeito das páginas.\nSino: mostra o que aconteceu com você.\nAtualizar: busca a versão mais nova do app.\nMenu: abre as telas e as configurações.',
  // Time em Campo no painel
  'g6-campo-relatorios': 'Abre a lista das vistorias concluídas, com as fotos e o que foi escrito de cada ambiente.',
  // reunião: onde e link
  'g6-link-reuniao': 'Copia o link da sala para mandar aos participantes. No celular, abre o compartilhar (WhatsApp, e-mail). Só entra quem tem login.',
  // central: gestão (árvore)
  'g6-arvore-resumo': 'Projetos: mostra todos, sem filtro.\nNo ritmo, Atrasando, Atrasados: filtram a lista; toque de novo para tirar.\nDinheiro dos projetos: mostra o valor previsto.\nRiscos sem resposta: mostra os riscos que ainda não têm resposta.',
  'g6-arvore-prazo': 'Confirmar o prazo novo: grava a data no projeto; o prazo antigo fica no histórico.\n+15, +30, +60 dias: testam um prazo mais longo antes de confirmar.',
  'g6-arvore-copiar': 'Copia as frases acima para colar na conversa ou na pauta da reunião.',
  'g7-trocar-senha': 'Confere a sua senha atual e troca pela nova. Se a sua conta pede código, ele chega antes de trocar.',
  'g7-link-senha': 'Manda para o seu e-mail um link para criar uma senha nova. Serve quando você esqueceu a atual.',
  'g7-cob-enviar': 'Manda o que você escreveu para quem cobrou. A resposta vai para o histórico do item e a janela sai.',
  'g7-mc-dados': 'Abre os dados públicos. Lá você toca num número e usa Cobrar.',
  'g7-cena-alertas': 'Abre a janela com os alertas novos dos dados desta tela.',
  'g7-fo-enviar-cob': 'Manda a cobrança para o responsável. Ele recebe uma janela que só sai quando der retorno.',
  'g7-cfg-teste': 'Manda um alerta de teste para este aparelho, para ver se os avisos chegam.',
  'g7-cfg-salvar-perfil': 'Salva o seu nome, o seu @ e o seu WhatsApp. O WhatsApp só você e o ADM veem.',
  'g7-bk-acao': 'Mostra antes o que vai acontecer. Só faz depois de você tocar em Confirmar; Cancelar fecha sem fazer nada.',
  'g7-bk-comando-dado': 'Abre o Novo comando já preenchido com o alerta escolhido. Você escolhe para quem vai.',
  'g7-bk-monitorar': 'Monitorar este número: guarda o número escolhido; quando ele mudar, chega um aviso no sino.\nCiente: aceita o número novo e segue de olho.\nParar: deixa de acompanhar o número.',
  'g7-bk-vistoria': 'Abre o comando de vistoria já preenchido para a unidade escolhida. Você escolhe o vistoriador.',
  'g7-bk-whats': 'Copia o resumo do dia: comandos abertos, atrasados e entregues hoje. Depois é só colar no WhatsApp.',
  'g7-bk-fechar-dia': 'Mostra o que foi feito hoje e o que vence até amanhã. Toque num item para abrir.',
  'g7-bk-apresentacao': 'Modo apresentação: tela cheia, passando as páginas a cada 20 segundos. Toque em qualquer lugar para parar.\nFazer diferente: o mesmo, mudando cores, letra e movimento a cada vez.',
  'g7-bk-foco': 'Esconde tudo do painel, menos os cartões que pedem ação agora. Toque de novo para sair do foco.',
  'g7-bk-periodo': 'Troca o mês que os cartões do banco mostram: o mês passado ou o atual.',
  'g7-pf-senha': 'Pede a sua senha de 6 dígitos e abre o Pente-fino. Se sair, tem 12 minutos para voltar sem digitar de novo.',
  'g7-pf-explicar': 'O Nosso Time explica o caso: o que é, por que chamou atenção, o que pedir à secretaria e o que fazer.',
  // cartões do painel
  numeros: 'O resumo do seu dia: quantos comandos e tarefas estão abertos, atrasados e concluídos. Toque num número para ver a lista.',
  cockpit: 'O que está esperando uma ação sua agora: ciências, cobranças, prazos de hoje e convites de reunião. Resolva daqui de cima para baixo.',
  'reuniao-agora': 'A reunião da qual você participa está acontecendo ou começa em até 10 minutos. Toque para abrir a pauta ou entrar.',
  'meus-comandos': 'Os comandos que você mandou para a equipe. Mostra quem já deu ciência, o andamento e o que está atrasado. Toque num comando para cobrar ou acompanhar.',
  'chefe-mandou': 'Os comandos que o seu chefe mandou para você. A cor diz a urgência: vermelho urgente, laranja média, azul normal. Dê ciência para o chefe saber que você viu.',
  'gabinete-mandou': 'Os comandos que o Gabinete mandou para você, separados dos do chefe. Funciona igual: dê ciência e acompanhe o prazo.',
  'meu-gabinete': 'A sua equipe de gabinete: quem está online, quem tem atraso e o que o gabinete mandou em seu nome. Toque num rosto para conversar ou mandar um comando.',
  diligencias: 'Aparece quando alguém informou mais do que o responsável confirmou. Abra para ver a diferença, pedir a avaliação do time e encerrar a diligência.',
  'telas-chefe': 'As telas de chefes que o Time ADM liberou para você acompanhar. Você só olha: não muda nada na tela do chefe.',
  ritmo: 'O anel mostra quanto do trabalho de hoje já foi feito. Quanto mais cheio, melhor o ritmo da equipe.',
  kpis: 'Comparativo da semana: o que foi aberto, concluído e atrasado nos últimos 7 dias.',
  radar: 'Os comandos e monitoramentos que você marcou para acompanhar de perto. Quem está neles vê a faixa dourada "no radar".',
  pedidos: 'Pedidos que outra secretaria fez para a sua. Você aceita (vira tarefa aqui) ou recusa explicando o motivo.',
  convocacoes: 'Reuniões para as quais você foi chamado e ainda não respondeu. Aceite ou recuse para o organizador saber.',
  lista: 'A sua lista de trabalho: tudo que está com você, do mais urgente ao menos urgente. Toque para abrir, comentar ou concluir.',
  equipe: 'O que a equipe está fazendo, separado dos seus comandos. Bom para ver quem está sobrecarregado.',
  lado: 'Os seus compromissos e reuniões de hoje e dos próximos dias.',
  online: 'Quem da sua equipe está com o app aberto agora. Toque numa pessoa para conversar.',
  'reunioes-ativas': 'Reuniões acontecendo agora ou nas próximas 3 horas.',
  'ranking-dir': 'As diretorias e setores da secretaria em ordem de entrega: quem resolve mais no prazo fica em cima.',
  obras: 'As obras abertas, com o responsável e quantas etapas já foram feitas.',
  'time-em-campo': 'O que as equipes de campo registraram nos formulários (dengue, obras, visitas). Mostra quantas visitas, quantas com problema e abre o mapa.',
  operacao: 'Os chamados das escolas e unidades: abertos, urgentes e resolvidos, vindos do Time Resolve.',
  inspecao: 'As vistorias das escolas e unidades: as melhores, as piores e o que é péssimo para resolver primeiro.',
  recursos: 'Aviso quando entra dinheiro: emendas, repasses do Estado e convênios. Toque no X quando já souber, ou mande pelo WhatsApp.',
  'alertas-saude': 'Aviso quando uma doença (dengue, chikungunya, zika) ou um dado da saúde foge da média.',
  'novo-cartao': 'Monte um cartão seu com o dado que quiser e coloque no painel.',
  complementos: 'Coloque blocos extras no painel do órgão (avisos, links, números).',
  // comando, tarefa e monitoramento
  novo: 'Crie um pedido para alguém. Comando é ordem de chefe, com prazo e responsável. Tarefa é o trabalho do dia a dia.',
  // dono 27/12: monitoramento virou meta (o chefe cria na Central)
  formato: 'Comando: uma entrega com prazo. Lembrete: uma anotação de trabalho só sua, sem ninguém marcado. Monitoramento agora é meta: quem cria são os chefes, na Central.',
  responsavel: 'O responsável é quem responde pela entrega e quem pode concluir. Os outros marcados ajudam e informam a parte deles.',
  urgencia: 'Diz a pressa. Urgente fica em vermelho no topo da lista de quem recebe.',
  arroba: 'Escreva @ e o nome para chamar alguém no texto. A pessoa recebe um aviso e passa a fazer parte.',
  ciencia: 'Diz para quem mandou que você viu o comando. Fica registrado com o seu nome e a hora.',
  comentar: 'Escreva uma atualização ou uma pergunta. Todos que estão no comando recebem o aviso.',
  cobrar: 'Manda uma cobrança séria: abre uma janela vermelha na tela da pessoa até ela ver ou responder. Você vê quando ela viu.',
  'vi-cobranca': 'Confirma que você viu a cobrança. Quem cobrou fica sabendo na hora. Se puder, responda com o prazo ou a explicação.',
  monitorar: 'Coloca este comando no seu radar. Quem está nele vê a faixa dourada e sabe que o chefe está acompanhando.',
  apoio: 'Chama alguém de outro setor para ajudar. A pessoa pode aceitar ou recusar.',
  repassar: 'Passa o comando para outra pessoa, com o motivo. Fica no histórico quem repassou e quando.',
  editar: 'Muda o texto ou o prazo antes de concluir. Fica no histórico o que mudou, quem mudou e por quê.',
  'minha-parte': 'Para quem ajuda: avisa que a sua parte acabou. Quem conclui o comando é o responsável.',
  concluir: 'Fecha o comando como entregue. Só o responsável, quem criou ou o chefe podem concluir.',
  'ia-diligencia': 'Na diligência: a avaliação do time lê o histórico e diz o que parece ter acontecido e o que cobrar.',
  anexar: 'Junta prova ao comando: foto, PDF ou documento. Aparece no relatório.',
  encerrar: 'Termina sem entrega, com o motivo. Fica no histórico e todos são avisados.',
  'relatorio-item': 'Gera um PDF com tudo deste comando: histórico, fotos, ciências e cobranças.',
  // menu e telas
  painel: 'A sua tela principal. No computador tem páginas: 1 a 3 para o trabalho do dia, da 4 em diante os dados públicos.',
  demandas: 'Tudo que chegou para você e tudo que você mandou, com filtros: abertos, atrasados, concluídos.',
  secretarias: 'Para o Prefeito(a) e Governador(a): todas as secretarias numa tela. Entre numa para ver o painel e os comandos dela.',
  reunioes: 'Marque reuniões, mande a pauta, faça a ata e gere as tarefas que saíram dela.',
  chat: 'Converse com a equipe. Quem pode iniciar conversa com quem segue a hierarquia; responder sempre pode.',
  agenda: 'Os compromissos do chefe e da equipe. A antessala também pode cuidar dela.',
  sala: 'A tela cheia para a TV da sala: o que precisa de você, a Central, a reunião, os comandos, os dados públicos e o Time em Campo, atualizando sozinha.',
  dados: 'Os dados oficiais do seu município ou estado (IBGE, saúde, educação, dinheiro recebido), atualizados sozinhos.',
  analise: 'A análise do time lê o quadro e diz o que melhorar, o prazo e quem cobrar. Compara com a análise anterior.',
  'reuniao-tecnicos': 'Monta o resumo pronto para a reunião com as ações de cada técnico e o prazo. Abre depois que você vê a análise.',
  'atualizar-dados': 'Busca de novo os dados daquela fonte, sem esperar a atualização automática.',
  relatorio: 'Gera o PDF do que está na tela. Tudo no Nosso Time gera relatório.',
  antessala: 'Para quem cuida da sala de espera: agenda do chefe, recado na TV e quem está esperando.',
  avisos: 'Mande um aviso que fica fixo na tela de todos até a pessoa fechar. Você vê quem já leu.',
  sino: 'Tudo que aconteceu com você: novos comandos, cobranças, comentários e prazos.',
  bloqueio: 'Trava a tela do computador com a sua senha de 6 dígitos quando você se afastar.',
  ajustes: 'Seu perfil, @usuário, WhatsApp, código de entrada (WhatsApp ou app autenticador), cores do app e a tela do celular.',
  adm: 'Para o administrador do órgão: convidar pessoas, setores e lixeira.',
  'ir-campo': 'Abre o app das equipes de campo (vistorias) sem precisar entrar de novo.',
  prazo: 'Dá mais dias ou muda o prazo. A pessoa é avisada, e o prazo antigo fica no histórico.',
  gente: 'Chama alguém para ajudar, ou passa o comando para outra pessoa com o mesmo prazo. Fica no histórico.',
  timi: 'O seu assessor. Peça um comando, uma reunião ou um lembrete, ou tire uma dúvida. Ele monta e você confere: nada sai sem o seu Enviar.',
  // cada opção de Configurações (celular)
  'cfg-tela': 'Muda a cara do app no celular: Órbita completa, com o círculo no centro, ou Sala do Timi, com o Timi na frente.',
  'cfg-cores': 'Troca as cores do app inteiro, no celular e no computador. As funções continuam iguais.',
  'cfg-avisos': 'Escolhe como os avisos do gabinete aparecem quando você abre o app: janela, faixa no painel ou comunicado oficial.',
  'cfg-alertas': 'Liga os avisos no celular: comando novo, cobrança, prazo e reunião chegam mesmo com o app fechado.',
  'cfg-instalar': 'Põe o Nosso Time na tela de início do celular, como um aplicativo.',
  'cfg-duas': 'Pede um código além da senha ao entrar. Protege a sua conta se alguém descobrir a senha.',
  'cfg-senha': 'Troca a senha de entrar no app e a senha de 6 dígitos das ações importantes.',
  'cfg-ferias': 'Diz quando você vai estar fora e quem fica no seu lugar. Os comandos novos vão para essa pessoa.',
  'cfg-nome': 'A sua foto, o seu nome, o seu @ e o seu WhatsApp.',
  // celular
  'cel-anel': 'Quantas coisas esperam uma ação sua hoje. Quando o anel fecha, você está em dia.',
  'cel-acoes': 'Cada cartão é uma coisa para resolver, com o botão direto (Ver, Dar ciência, Responder, Aceitar). Vermelho é cobrança, amarelo é prazo ou ciência, azul é reunião.',
  'cel-alertas': 'Dinheiro que entrou e dados que fugiram da média, só os mais novos. O resto fica no computador.',
  'cel-tarefas': 'Quantas tarefas estão abertas, atrasadas e quantas você concluiu na semana.',
  'cel-numeros': 'Seus comandos atrasados e quem da equipe está online agora. Toque para ver a lista.',
  'cel-tela': 'Escolha como o início aparece no celular: Foco do dia (principal), Abas e cartões deslizantes ou Mosaico de botões.',
  'cel-pc': 'O celular é para agir rápido. Dados públicos, ADM, antessala e páginas do painel ficam na tela do computador.',
}
/** Peças do painel cujo id muda (topo-*, bloco-*) usam a ajuda do grupo. */
export function chaveDaPeca(id: string): string | undefined {
  if (id === 'topo' || id === 'topo-numeros' || id === 'topo-pulso') return 'numeros'
  const topo: Record<string, string> = { 'topo-ritmo': 'ritmo', 'topo-convites': 'convocacoes', 'topo-online': 'online', 'topo-faixa': 'kpis' }
  if (topo[id]) return topo[id]
  if (id.startsWith('topo-')) return undefined
  if (AJUDA[id]) return id
  return undefined
}
