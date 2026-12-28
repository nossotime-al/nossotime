import { AJUDA } from '../ajuda'
import { ehNucleo, type Tipo } from '../modelo'
import { base } from './ler'

/*
 * O manual do app, função por função (dono 27/12 12h28: "Ele não sabe como funciona nada. Ensine função por função do app, veja o código").
 * Foi escrito lendo cada tela em src/telas. Comando, tarefa, monitoramento, reunião e lembrete, e os passos de cada pedido, continuam em
 * primeiroUso.ts e comoFazer.ts; aqui fica o resto. Onde o "?" já explica, o texto é o dele (ajuda.ts). Botão mudou de nome ou saiu: muda aqui.
 * A lista inteira é testada em scripts/testar-manual.mjs: cada função tem que responder a "como funciona", "o que é" e "para que serve".
 */
export type Funcao = { /** como a pessoa chama: vai nas perguntas do teste */ nome: string; grupo: string; se: RegExp; texto: string; /** só chefes e gabinetes têm */ so?: 'chefe' }
/** "Como peço mais prazo?", "como marco férias?": o passo a passo está em comoFazer.ts e responde melhor. Aqui só o que é. */
const TEM_PASSOS = /^(?:nova reunião|pedir mais prazo|férias|obras|relatório|cores do app|instalar o app|lixeira)$/
const f = (grupo: string, nome: string, se: RegExp, texto: string, so?: 'chefe'): Funcao => ({ grupo, nome, se, texto, so })
const PC = ' Fica na tela do computador.'

/** A ordem importa: o nome mais comprido vem antes do mais curto. */
export const MANUAL: Funcao[] = [
  // comando, tarefa e monitoramento
  f('Comandos', 'comando que se repete', /(?:comandos?|tarefas?) (?:que (?:se )?repet\w+(?: tod[ao] (?:semana|mes))?|repetid\w+|semana(?:l|is)|mensa(?:l|is)|recorrentes?|automatic\w+)|\brepet(?:ir|icao|icoes|o|e)\b(?: (?:o |a |um |uma )?(?:comando|tarefa))?|toda semana|todo mes/, 'Ainda não dá para criar comando que volta sozinho toda semana ou todo mês.'),
  f('Comandos', 'modelo de comando', /modelos? (?:de |do )?(?:comandos?|tarefas?)|(?:salv\w+|guard\w+) (?:como |um )?modelo|modelos? pront\w+/, 'Não dá mais para salvar modelo novo. Os modelos que você já tinha continuam no formulário, em Usar um modelo: toque e ele já vem preenchido, e você muda o que quiser antes de enviar.'),
  f('Comandos', 'pedir para fazer em etapas', /(?:ped\w+|peco|quero|posso|como|dividir|dividido|faz\w+|faco) (?:para |pra )?(?:fazer |dividir )?(?:(?:um |o )?(?:comando|tarefa) )?em (?:etapas|partes)|pedidos? de etapas/, 'Quem recebeu abre o comando, toca em Pedir para fazer em etapas, escreve cada uma e envia. Quem mandou aprova ou nega. Aprovado, cada etapa se conclui com uma foto ou uma frase. O prazo do comando não muda.'),
  f('Comandos', 'etapas', /\b(?:etapas?|fases?)\b(?: d[oe] (?:um )?(?:monitoramento|projeto|obra))?/, 'As partes de um monitoramento ou de uma obra. Cada etapa tem quem cuida e um prazo. Quem recebe conclui com uma foto ou uma frase, e o chefe vê o que andou.'),
  f('Comandos', 'pedir mais prazo', /(?:pedidos? de )?mais prazo|prorrog\w+|adia(?:r|mento)(?: (?:d?o )?prazo)?/, 'Quem recebeu abre o comando, toca em Pedir mais prazo, escolhe a nova data e conta o motivo. Quem mandou aprova ou nega. Tudo fica no histórico.'),
  f('Comandos', 'pedir apoio', /\bapoio\b|pedi?r? ajuda|peco ajuda/, 'Chama alguém de outro setor para ajudar. Abra o comando, toque em Passar ou pedir apoio e escolha a pessoa. Ela pode aceitar ou recusar.'),
  f('Comandos', 'quem viu', /quem (?:ja )?(?:viu|leu|recebeu|deu ciencia)(?: (?:o |meu )*(?:comando|aviso))?|se (?:a pessoa |ele |ela )?(?:ja )?(?:viu|leu|recebeu)/, 'Abra o comando: ele mostra quem já deu ciência, com a hora. Ou me pergunte: "Quem não deu ciência?"'),
  f('Comandos', 'minha parte', /minha parte/, AJUDA['minha-parte']),
  f('Comandos', 'reabrir', /reabr\w+(?: (?:um |o |uma |a )?(?:comando|tarefa))?/, 'Abra o comando que já foi fechado e toque em Reabrir. Ele volta para a lista, com o histórico guardado.'),
  f('Comandos', 'histórico', /historicos?(?! da (?:nossa )?conversa)(?: d[oe] (?:um )?comando)?/, 'Guarda cada passo do comando, com o nome e a hora: quem mandou, quem viu, quem cobrou e o que mudou. Abra o comando, toque em Mais opções e em Histórico.'),
  f('Comandos', 'diligência', /\bdiligencias?\b/, AJUDA.diligencias, 'chefe'),
  f('Comandos', 'pedidos de outras secretarias', /pedidos? (?:entre|d[ea]s?|para|a) (?:outr\w+ )?secretarias?/, 'Uma secretaria pode pedir algo a outra. O pedido aparece para os dois lados. Quem recebe aceita ou recusa com o motivo, marca as pessoas e fecha quando terminar.'),
  f('Comandos', 'selo cobrado', /selo(?: (?:de )?cobrad\w+)?|cobrado \d*x?/, 'O selo Cobrado mostra quantas vezes aquele comando já foi cobrado.'),
  f('Comandos', 'foto e arquivo', /(?:anex\w+|(?:foto|arquivo|pdf|documento)s?)(?: (?:e|ou) (?:foto|arquivo|pdf|documento)s?)?(?: (?:n[oa]|em|a[oe]?) (?:um )?(?:comando|tarefa))?$/, 'Abra o comando e toque em Responder. O clipe junta foto, PDF ou documento. Se eu montei um comando no celular, toque em Anexo antes de enviar. Aparece no histórico e no relatório.'),
  // demandas
  f('Demandas', 'busca', /\b(?:busca|filtros?|filtrar)\b(?: (?:d[aeo]s?|n[ao]s?) (?:demandas|comandos?))?/, 'Em Demandas, toque em Mais. Ali ficam a busca e a escolha: abertos, atrasados, urgentes e fechados. Ou me pergunte pelo nome.'),
  f('Demandas', 'meus lembretes', /meus lembretes/, 'A lista das suas anotações, abertas e resolvidas. Só você vê. Fica em Demandas, Mais, Meus lembretes.'),
  // reuniões
  f('Reuniões', 'mostrar a tela', /\b(?:mostr\w+|compartilh\w+|divid\w+|espelh\w+) (?:a |minha )*tela\b(?! (?:a?o|para o) suporte)/, 'Na videoconferência, toque em Mais e em Mostrar a tela. Funciona no computador. Todos na sala veem até você parar de mostrar.'),
  f('Reuniões', 'nova reunião', /\bnova reuniao\b/, 'Em Reuniões, toque em + Nova reunião. Ponha o assunto, o dia, a hora, quem participa e se é presencial, online ou os dois. Ou me diga tudo numa frase e eu preparo.'),
  f('Reuniões', 'apresentação da reunião', /apresentac(?:ao|oes) (?:d[ae]s? )?(?:reuni(?:ao|oes)|metas)|apresent\w+ (?:a |as |na |nas |uma )?(?:reuni(?:ao|oes)|metas|pautas?)|modelos? d[ae] (?:apresentacao|reuniao)/, 'Cada reunião da meta tem a sua apresentação, escrita pelo Nosso Time: a primeira fala do objetivo; as outras, do que já foi feito. Na reunião, toque em Apresentação completa para passar na tela e em Mudar a apresentação para trocar o que quiser. Todas ficam no projeto. Em Modelo você escolhe o layout.'),
  f('Reuniões', 'passar a ata', /(?:pass\w+|transfer\w+) (?:a |minha )?(?:ata|pauta)|substitu\w+ (?:n?a |d[ae] )?(?:ata|pauta|reuniao)|nao (?:posso|consigo|vou) (?:fazer|poder fazer) a ata/, 'Quem é escolhido para a ata já entra na reunião, sem precisar aceitar. Se não puder, abra a reunião e toque em Passar para outra pessoa, que já entra no seu lugar, ou em Pedir substituição, e quem chamou escolhe outra.'),
  f('Reuniões', 'pauta', /\bpautas?\b/, 'Os assuntos da reunião. Na reunião das metas ela é um cartão, preenchido aos poucos por quem faz a ata: abra a reunião, toque em Falar a pauta ou em Prefiro escrever e diga o que precisa ser decidido e quem conduz. Quem chamou também muda. Nas outras reuniões, a pauta se escreve ao marcar.'),
  f('Reuniões', 'quem faz a ata', /quem (?:faz|fez|escreve|preenche) a ata|ata por outr\w+/, 'Quem marca a reunião pode escolher outra pessoa para fazer a ata. Ela já entra na reunião, sem precisar aceitar, e na reunião das metas também preenche a pauta. Depois fala ou escreve, põe fotos, confere e envia. Quem chamou recebe a ata pronta.'),
  f('Reuniões', 'ata', /\batas?\b(?: d[ae] reuniao)?/, 'Guarda o que foi decidido na reunião. Abra a reunião, escreva ou fale a ata e toque em Salvar ata. Uma decisão pode virar comando ali mesmo.'),
  f('Reuniões', 'participantes', /\bparticipantes?\b|\bconvidados\b|participar de (?:uma )?reuniao/, 'As pessoas chamadas para a reunião. Cada uma responde se vai. Para chamar mais gente, abra a reunião e toque em Convidar mais. Quem não foi chamado pode tocar em Pedir para participar.'),
  f('Reuniões', 'iniciar reunião', /(?:inici\w+|comec\w+) (?:a |uma )?reuniao|reuniao (?:em|para) outr[oa] (?:dia|data)|data da reuniao/, 'Quem criou abre a reunião e toca em Iniciar agora. No celular fica em Mais opções. Se ela estava marcada para outro dia, o app pergunta antes, avisa todos da data nova e cada um responde de novo.'),
  f('Reuniões', 'encerrar reunião', /(?:encerr\w+|termin\w+|fech\w+) (?:a |uma )?reuniao/, 'Quem criou abre a reunião e toca em Encerrar reunião. Na videoconferência, encerra de dentro da sala. A ata continua guardada.'),
  f('Reuniões', 'excluir reunião', /(?:exclu\w+|apag\w+|delet\w+) (?:a |uma )?reuniao/, 'Quem criou abre a reunião, toca em Mais opções e em Excluir, com a senha de 6 dígitos. Ela fica 30 dias na lixeira.'),
  f('Reuniões', 'pôr na agenda do celular', /agenda d[oe] (?:meu )?(?:celular|telefone|iphone|google)|(?:colo\w+|por|ponho|bot\w+) n[oa] (?:minha )?agenda|minha agenda|google agenda/, 'Abra a reunião ou o compromisso e toque no calendário, Pôr na minha agenda. Escolha a agenda do celular ou a do Google.'),
  f('Reuniões', 'agenda oficial', /agenda (?:oficial|d[oa] (?:chefe|prefeit\w+|secretari\w+|governador\w*))|\bagenda\b/, 'Os compromissos do chefe, que a equipe também vê. O chefe, o gabinete e a assessoria marcam e mudam.'),
  // chat
  f('Chat', 'ligação', /\b(?:chamadas?|ligac(?:ao|oes))(?: de (?:voz|video|audio))?(?: (?:e|ou) (?:de )?video)?\b|\b(?:ligo|ligar)\b(?: (?:para|pra) (?:alguem|uma pessoa|um colega))?/, 'O app não faz ligação de voz nem de vídeo. No Chat, mande mensagem ou áudio. Para falar ao vivo, crie uma reunião Online.'),
  f('Chat', 'conversa privada', /conversa (?:privada|e privada|sigilosa)|quem (?:ve|le|pode ver|pode ler) (?:a |as |o |os |minhas? |meus? )*(?:conversas?|mensagens|chat)/, 'No Chat, só as duas pessoas leem a conversa. Nem o chefe nem o administrador veem.'),
  f('Chat', 'áudio', /\baudios?\b|mensagem de voz/, 'No Chat, abra a conversa, toque no microfone e fale. Toque de novo para parar.'),
  f('Chat', 'respostas rápidas', /respostas? rapidas?/, 'Frases prontas no Chat, como Ciente e Ok, vou verificar. Na conversa, toque no raio e escolha.'),
  f('Chat', 'virar comando', /mensagem (?:virar?|em) comando|virar? comando/, 'Uma decisão da ata ou uma análise pode virar comando. Toque no botão Comando ao lado dela. O pedido abre preenchido para você conferir. Pelo Chat não se envia comando.'),
  // Timi
  f('Timi', 'lição do dia', /lic(?:ao|oes)(?: do dia)?/, 'Uma dica curta por dia, nos primeiros 20 dias, sobre algo que você ainda não usou.'),
  f('Timi', 'conversa com o Timi', /(?:historico da )?(?:nossa )?conversa com (?:o timi|voce)|apagar (?:o que (?:eu )?escrevi|(?:a |uma )?(?:conversa|mensagem|fala))/, 'A nossa conversa é uma só e fica guardada. Para apagar o que você escreveu, toque na lixeira ao lado da fala. O que já foi enviado continua com quem recebeu.'),
  f('Timi', 'fazer e acompanhar', /fazer e acompanhar|para (?:eu|voce) acompanhar/, 'Pergunte: o que tem pra mim amanhã? Eu separo o que é para você fazer e o que é para você acompanhar. Para fazer é o que está com você. Para acompanhar é o que você mandou para outras pessoas.'),
  f('Timi', 'falar com o Timi', /microfone|falar (?:com (?:o timi|voce)|por voz)|por voz|comando de voz/, 'Toque no microfone, fale o que precisa e pare de gravar. Eu escrevo, monto o pedido e você confere antes de enviar.'),
  // painel
  f('Painel', 'páginas do painel', /paginas?(?: d[oa]s? painel)?|passar (?:as )?paginas/, 'O painel do computador tem páginas. Da 1 à 3 fica o trabalho do dia. Da 4 em diante ficam os dados públicos.', 'chefe'),
  f('Painel', 'banco do painel', /banco(?: d[oe] (?:painel|cartoes))?|(?:adicion\w+|coloc\w+|por|ponho|bot\w+|acrescent\w+) (?:um |uma |mais )?(?:cartao|cartoes|bloco|blocos|no painel|ao painel)(?: n[oa] painel)?|adicionar ao painel/, 'Onde ficam todos os cartões que você pode pôr no painel. No painel do computador, abra Adicionar ou Banco e escolha o cartão. Pede a senha de 6 dígitos.', 'chefe'),
  f('Painel', 'lixeira do painel', /lixeira d[oe] painel/, 'Guarda os blocos que você tirou do painel, para pôr de volta quando quiser. No computador, abra o menu do alto com o painel na tela.', 'chefe'),
  f('Painel', 'tirar um cartão do painel', /tir\w+ (?:um |uma |o |a )?(?:cartao|bloco)(?: do painel)?|tirar do painel/, 'No painel do computador, toque em Tirar no cartão e confirme com a senha de 6 dígitos. Ele vai para a Lixeira do painel.', 'chefe'),
  f('Painel', 'arrumar o painel', /(?:arrum\w+|organiz\w+|mud\w+|arrast\w+) (?:o |os |a )?(?:meu )?(?:painel|blocos?|cartoes)/, 'No computador, segure o bloco e arraste para outro lugar. Fica guardado só para você.'),
  f('Painel', 'novo cartão', /(?:novo|criar(?: um)?) cartao/, 'Um cartão escrito por você, com texto, foto ou PDF. Você escolhe o tamanho e quem vê: todos ou só chefes e gabinetes.' + PC, 'chefe'),
  f('Painel', 'tela cheia', /tela (?:cheia|inteira)|maximiz\w+/, 'Mostra só aquela tela, sem as barras. No computador, toque em Tela cheia no alto. Para sair, aperte Esc.'),
  f('Painel', 'layout', /\blay ?-?outs?\b|jeito da tela|estilos? d[oa] (?:app|aplicativo|tela)/, 'Muda o jeito da tela, sem mudar as informações. No computador são 10, como Cockpit, Nascente e Órbita: toque em Layout. No celular são dois: Órbita completa e Sala do Timi, em Configurações, Estilo do app.'),
  f('Painel', 'círculo do início', /\banel\b|circulo(?: d[oa] (?:inicio|painel|celular))?/, 'O círculo do celular mostra o que é mais urgente para você. Deslize o dedo para ver o próximo e toque em Abrir. ' + AJUDA['cel-anel']),
  f('Painel', 'atualizar', /\batualiz\w+(?: (?:o |a )?(?:app|aplicativo|tela|versao))?$/, 'Traz a versão mais nova do app. Toque em Atualizar, no alto da tela.'),
  f('Painel', 'equipe online', /equipe online|quem (?:esta|ta) online|\bonline\b/, AJUDA.online),
  f('Painel', 'ritmo', /\britmo\b/, AJUDA.ritmo), f('Painel', 'ranking das diretorias', /\branking\b(?: d[aeo]s? \w+)?/, AJUDA['ranking-dir']),
  f('Painel', 'meu gabinete', /(?:meu )?gabinete/, AJUDA['meu-gabinete'], 'chefe'),
  f('Painel', 'telas de chefe', /telas? d[oe]s? chefes?/, AJUDA['telas-chefe']),
  // Central
  f('Central', 'promessas da gestão', /promessas?(?: d[ae] gestao)?/, 'As promessas que a gestão fez, com o que já foi cumprido. São cadastradas na Central, em Relatórios.' + PC, 'chefe'),
  f('Central', 'concluir a meta', /(?:conclu\w+|encerr\w+|termin\w+|fech\w+|reabr\w+) (?:a |uma |minha |essa |esta )?metas?|metas? (?:conclu\w+|cumprid\w+|alcancad\w+)/, 'Quando a meta bate o número, termina os projetos ou vence, a Central avisa. Abra a meta, toque em Concluir a meta, confira o resultado e as fotos e confirme com a senha. Se preferir, continue numa fase nova. Só o chefe que criou a meta conclui, e dá para reabrir no Histórico.' + PC, 'chefe'),
  f('Central', 'histórico das metas', /historicos? d[aeo]s? (?:metas?|gestao|mandato|ciclo|ano|central)|mapa do ano|(?:meu |todo o )(?:ciclo|mandato)/, 'Na Central, abra Histórico. Cada área é uma estrada no ano, com as metas cumpridas, em parte e não cumpridas. Embaixo você escolhe o ano, o período de cada chefe ou o mandato inteiro. Toque numa meta para ver como ela terminou.' + PC, 'chefe'),
  f('Central', 'acompanho', /\bacompanho\b|colocar na central|levar para a central/, 'A parte da Central com tudo que você acompanha: as suas metas e o que você colocou na central. O que mudou aparece primeiro, até você tocar em Ciente. Para pôr algo ali, toque em Colocar na central.' + PC, 'chefe'),
  f('Central', 'relatórios da Central', /relatorios? da central/, 'Você escolhe o que entra, vê como vai ficar e baixa em PDF ou Excel. Também dá para mandar a quem acompanha.' + PC, 'chefe'),
  f('Central', 'etapa com vários responsáveis', /minha tarefa (?:na|da) etapa|etapas? (?:com|de) (?:varios|todos)(?: os)?(?: responsaveis)?|aprov\w+ a (?:proxima )?etapa|proxima etapa(?: do projeto)?/, 'Cada responsável tem as suas tarefas na etapa do projeto. Em Ver as etapas, escreva ou anexe na sua tarefa quantas vezes quiser e, no fim, explique como concluiu. Quando todos concluem, a etapa passa. A próxima vale quando todos aprovam, ou pelo que ficar na ata.'),
  f('Central', 'apresentação da meta', /apresent\w+ (?:d?a |uma |sobre a |minha )?metas?|(?:video|filme|pdf) d[ae] (?:minha )?metas?/, 'Na Central, abra a meta e toque em Análise do time. Depois, toque em Apresentar: o número, a estrada, as fotos e quem fez. Dá para mudar o texto, passar na tela e baixar em Vídeo ou PDF. Na meta concluída, o botão Apresentar fica no Histórico.' + PC, 'chefe'),
  f('Central', 'filme da gestão', /(?:(?:fotos?|musica|textos?|frases?|video|pdf) d[oe] )?(?:\w+ (?:um |o |meu |as fotos do )?)?(?:filme|(?:video|apresentacao) d[aoe](?= (?:minha |nossa )?(?:gestao|mandato|ano|governo|prefeitura|secretaria|20\d\d)))(?: (?:d[aoe] |com (?:as |a )?)?(?:minha |nossa |toda a )?(?:gestao|mandato|metas|ano|governo|prefeitura|secretaria|20\d\d))?/, 'Na Central, abra Histórico, escolha o ano ou o mandato inteiro e toque em Filme. As fotos das metas cumpridas passam na tela toda, com música. Dá para escolher as fotos, mudar os textos e baixar o vídeo. Em Apresentação, você passa cena por cena e baixa em PDF.' + PC, 'chefe'),
  f('Central', 'livro da gestão', /(?:(?:palavra de abertura|capa|pdf) d[oe] )?(?:\w+ (?:um |o |meu |as metas do )?)?livro(?: (?:d[aoe] |com (?:as |a )?)?(?:minha |nossa |toda a )?(?:gestao|mandato|metas|ano|governo|prefeitura|secretaria|20\d\d))?(?: (?:na|para a|pra) grafica)?|(?:imprim\w+ |mand\w+ )?(?:na |para a |pra )?grafica\b/, 'Na Central, abra Histórico, escolha o ano ou o mandato inteiro e toque em Livro. Dá para folhear, escolher as metas, mudar a capa e a palavra de abertura. Baixar em PDF é para ler; Para a gráfica traz as páginas e a capa prontas para imprimir.' + PC, 'chefe'),
  f('Central', 'análise da meta', /analis\w+ (?:d[ao] (?:time (?:d[ae] |sobre a |na )?)?)?(?:minha |essa |esta )?metas?|metas? vai (?:chegar|ser cumprida)|por ?que a meta (?:nao|atras\w+)|esforco (?:d[aeo]s? )?(?:equipe|time|cada um)/, 'Na Central, abra a meta e toque em Análise do time. Ela mostra onde o número vai parar no prazo, quanto falta, o que mudar e as entregas de cada um. O chefe pode mudar o texto, tocar em Perguntar e em Mandar para o projeto, que mostra a sugestão a toda a equipe.' + PC, 'chefe'),
  f('Central', 'sugestão no projeto', /sugest(?:ao|oes) (?:n[oa]|para o|d[oa]) (?:meu )?(?:projeto|etapa|chefe)/, 'Quando o chefe manda uma sugestão, ela aparece no alto da etapa do projeto. Toque em Ver e depois em Levar para as minhas tarefas, ou em Já resolvemos.'),
  f('Central', 'responsável financeiro', /(?:responsave(?:l|is) financeiros?|financeiro d[ao] (?:projeto|meta)|(?:quem )?lanc\w+ (?:o |os |um )?gastos?(?: d[ao] (?:projeto|meta))?|gastos? d[ao] (?:projeto|meta))/, 'É quem lança quanto o projeto gastou. O chefe escolhe ao criar a meta, entre os responsáveis do projeto. No projeto, toque em Lançar gasto e diga o valor, o dia e no que foi. Todos do projeto veem o total.'),
  f('Central', 'linha do tempo do número da meta', /linha do tempo(?: d[aeo]s? (?:numeros?|indices?|metas?))*|(?:atualiz\w+|aliment\w+|inform\w+) (?:o |os )?(?:numeros?|indices?)(?: d[aeo]s? metas?)?|quem alimenta(?: o (?:indice|numero))?/, 'Mostra cada valor do número da meta até a conclusão, na etapa e no projeto. O Nosso Time atualiza os que ele acompanha. Os outros são informados por uma pessoa que os responsáveis escolhem entre eles na primeira etapa. Todos recebem o aviso. Mesmo se chegar antes, quem conclui a meta é o chefe que a criou.'),
  f('Central', 'trocar integrante do projeto', /(?:troc\w+|substitu\w+|mud\w+) (?:o |a |um |uma )?(?:integrantes?|responsave(?:l|is)|membros?)(?: d[ao] (?:projeto|etapa|equipe))?/, 'Na etapa do projeto, toque em Trocar integrante, escolha quem sai e quem entra. Quem entra continua as tarefas abertas e recebe o aviso; o que já foi concluído fica no nome de quem fez.', 'chefe'),
  f('Central', 'reunião da Central', /reuniao da central|reuniao da meta/, 'Reúne quem cuida da meta. A pauta já vem pronta, do mais grave ao menos, e você muda o que quiser. Na página da reunião tem a apresentação daquela reunião, pronta para a tela. Cada decisão vira comando com responsável e prazo.' + PC, 'chefe'),
  f('Central', 'projeto', /\bprojetos?\b(?: d[ae] (?:central|metas?))?/, 'Um trabalho com etapas ligado a uma meta. Cada projeto tem quantos responsáveis for preciso, um responsável financeiro, prazo e provas, como fotos. Só o chefe encerra.' + PC, 'chefe'),
  f('Central', 'metas', /\bmetas?\b|plano de metas/, 'Meta é um número que a gestão quer alcançar até uma data. O app compara o número de hoje com a meta e mostra quanto falta. Quem cria meta são os chefes e a super secretaria: abra a Central no computador e toque em Nova meta. Se preferir, comece por um dado público, em Criar uma meta.', 'chefe'),
  f('Central', 'Central', /\bcentral\b(?: d[ae] (?:monitoramentos?|gestao|comando))?/, 'Reúne o que o chefe acompanha: metas, projetos, obras e reuniões, com o responsável e o que está atrasado.' + PC, 'chefe'),
  // dados
  f('Dados', 'pente-fino', /\bpente ?-?fino\b/, 'Confere os contratos e os gastos e mostra os que merecem atenção, com o motivo e o que pedir à secretaria. É um indício, não uma acusação. Abre com a senha de 6 dígitos.', 'chefe'),
  f('Dados', 'análise do time', /\banalises?\b(?: d[oe] (?:time|dados?))?/, 'Em cada dado público há o botão Veja a nossa análise. Ela diz o que melhorar, como, o prazo e quem cobrar, e compara com a anterior. Você pode mudar o texto e virar comando.', 'chefe'),
  f('Dados', 'reunião com o time de técnicos', /tecnicos/, AJUDA['reuniao-tecnicos'], 'chefe'),
  f('Dados', 'apresentações salvas', /apresentac(?:ao|oes)(?: salvas?)?/, 'Uma apresentação pronta para a reunião, montada com os números da análise. Você confere, muda e passa os slides em tela cheia. As antigas ficam em Apresentações salvas, no menu do alto do computador.', 'chefe'),
  f('Dados', 'minhas cobranças', /minhas cobrancas/, 'Tudo que você cobrou a partir de um dado público, e se o número melhorou, piorou ou não mudou.' + PC, 'chefe'),
  f('Dados', 'alertas de recursos', /alertas?(?: d[aeo]s? (?:recursos?|dinheiro|saude|dados))?|dinheiro que entrou|recursos/, 'Avisam quando entra dinheiro ou quando um dado foge da média. Aparecem no painel do computador e saem quando você toca no X.', 'chefe'),
  f('Dados', 'dados públicos', /dados? publicos?/, AJUDA.dados + ' Dentro de uma secretaria aparecem só os assuntos dela; o Gabinete vê todos. As telas ficam no computador. Me pergunte, por exemplo: "Como está a dengue?", e compartilhe a resposta.', 'chefe'),
  f('Dados', 'dados recebidos de outro sistema', /dados? recebidos?(?: de outros? (?:sistemas?|orgaos?))?|dados? de outros? (?:sistemas?|orgaos?)|\bapi\b/, 'São números que outro órgão manda sozinho para o Nosso Time. Aparecem num quadro no fim da página do assunto, com o nome do órgão e a data, ou numa página só deles. Quem liga e escolhe a página é a equipe do Time ADM, em Conexões.', 'chefe'),
  // outras telas
  f('Telas', 'Sala de Comando', /sala de comando|telao|\b(?:modo )?tv\b(?: da sala)?/, AJUDA.sala + ' Abra pelo menu do alto, no computador. Toque em Editar para trocar o que aparece.', 'chefe'),
  f('Telas', 'Time em Campo', /time em campo|equipes? de campo/, AJUDA['time-em-campo']), f('Telas', 'Time Resolve', /time resolve|\bchamados?\b/, AJUDA.operacao),
  f('Telas', 'vistorias', /\bvistorias?\b|\binspec(?:ao|oes)\b/, AJUDA.inspecao + ' Toque na unidade para ver as fotos em tela cheia.'),
  f('Telas', 'obras', /(?:monitoramento (?:de |da )?)?\bobras?\b/, AJUDA.obras + ' Uma obra é um monitoramento com local e fotos.'),
  f('Telas', 'secretarias', /\bsecretarias\b/, AJUDA.secretarias), f('Telas', 'antessala', /antessala|sala de espera/, AJUDA.antessala + PC),
  f('Telas', 'avisos para todos', /\bavisos?\b(?: (?:fixados?|para todos))?/, AJUDA.avisos + ' No menu do alto, abra Avisos e toque em Novo aviso. Só quem tem permissão envia.'),
  f('Telas', 'sino', /\bsino\b|\bnotificac(?:ao|oes)\b/, AJUDA.sino + ' Toque em um aviso para abrir. Para receber no celular com o app fechado, ligue em Configurações, Notificações.'),
  f('Telas', 'relatório', /\brelatorios?\b|\bplanilha\b|\bexcel\b/, AJUDA.relatorio + ' Dá para salvar em PDF, baixar em planilha ou mandar o resumo pelo WhatsApp. Em Demandas: Mais, Gerar relatório.'),
  f('Telas', 'mostrar esta tela ao suporte', /mostr\w+ (?:est[ae] |a |minha )*tela (?:a?o|para o) suporte/, 'Tira uma foto da tela em que você está e manda só para o suporte. Serve para mostrar um problema. Fica no menu do alto.'),
  f('Telas', 'Conhecer o app', /\bconhecer o app\b|(?:visita|apresentacao) d[oe] app/, 'Repete a visita do primeiro uso: o que é cada coisa e onde fica cada botão. Fica no menu do alto.'),
  f('Telas', 'suporte', /\bsuporte\b/, 'Uma conversa com o Time ADM, que cuida do app. No menu do alto, toque em Suporte e escreva. Também dá para ligar.'),
  f('Telas', 'print da tela', /\bprints?\b|foto da tela|captura/, 'Print não é permitido, para proteger as informações. Se quiser mostrar um problema, abra o menu do alto e toque em Mostrar esta tela ao suporte. Só o suporte vê.'),
  f('Telas', 'botão de ajuda', /ponto de interrogacao|botao de ajuda/, 'Ficou em dúvida em um botão? Toque no "?" ao lado dele e leia o que ele faz.'),
  f('Telas', 'menu', /\bmenu\b/, 'Os três risquinhos no alto da tela. Ali ficam Configurações, Suporte, Conhecer o app e as outras telas do seu cargo.'),
  // administrador
  f('Administrador', 'trocar de órgão', /troc\w+ (?:de )?(?:orgao|secretaria)/, 'Quem trabalha em mais de um órgão troca no menu do alto, em Trocar de órgão.'),
  f('Administrador', 'setores', /\bsetor(?:es)?\b/, 'As áreas dentro da secretaria. O administrador cria em ADM, Setores, no computador.'),
  f('Administrador', 'convite de acesso', /convites? (?:de acesso|para (?:o app|pessoa|servidor))|link de convite/, 'Um link que dá acesso ao app e vale uma vez. O administrador cria em ADM, no computador, e manda para a pessoa.'),
  f('Administrador', 'lixeira', /\blixeira\b/, 'O que foi apagado fica na lixeira por 30 dias. O administrador do órgão pode restaurar, em ADM, no computador. Depois disso é apagado de vez.'),
  f('Administrador', 'ADM', /\badm\b|administrador/, 'A área do administrador do órgão: convidar pessoas, criar setores, mandar link de nova senha, desativar acesso e restaurar da lixeira.' + PC),
  // configurações
  f('Configurações', 'senha de 6 dígitos', /senha de (?:6|seis)(?: digitos)?|(?:6|seis) digitos/, 'Confirma as ações importantes, como apagar e abrir o pente-fino. É diferente da senha de entrar. Para trocar: Configurações, Senha.'),
  f('Configurações', 'bloqueio de tela', /bloque\w+(?: (?:d?[ae] )?tela)?/, AJUDA.bloqueio + ' Fica no menu do alto, só no computador.'),
  f('Configurações', 'esqueci a senha', /esqueci (?:a |minha )*senha|(?:recuper\w+|nova) senha/, 'Peça ao administrador do órgão. Ele manda para você um link de nova senha.'),
  f('Configurações', 'arroba', /\barroba\b|@|nome de usuario/, AJUDA.arroba + ' O seu @ fica em Configurações, Meu perfil.'),
  f('Configurações', 'foto do perfil', /foto (?:[dn][oe] )?(?:meu )?perfil|minha foto|\b(?:meu )?perfil\b/, 'A sua foto, o seu nome, o seu @ e o seu WhatsApp. Para mudar: menu do alto, Configurações, Meu perfil.'),
  f('Configurações', 'entrar em 2 etapas', /(?:2|duas) etapas|codigo de entrada|autenticador/, AJUDA['cfg-duas'] + ' O código vem pelo WhatsApp ou por um app autenticador. Ligue em Configurações, Entrar em 2 etapas.'),
  f('Configurações', 'WhatsApp', /\bwhats ?app\b|\bzap\b/, 'O seu número fica em Configurações, Meu perfil. Ele serve para receber o código de entrada, se você ligar as 2 etapas. No relatório, dá para mandar o resumo pelo WhatsApp.'),
  f('Configurações', 'férias', /\bferias\b|\bsubstitut\w+\b/, AJUDA['cfg-ferias'] + ' Marque em Configurações, Férias e substituto. Ou me diga as datas e o nome.'),
  f('Configurações', 'cores do app', /\bcor(?:es)?\b(?: d[oa] (?:app|aplicativo|tela))?/, AJUDA['cfg-cores'] + ' Em Configurações, Cores do app. Ou me diga: "muda a cor para vinho".'),
  f('Configurações', 'instalar o app', /instal\w+(?: (?:o )?(?:app|aplicativo))?/, AJUDA['cfg-instalar'] + ' Em Configurações, Instalar o app.'),
  f('Configurações', 'configurações', /\bconfigurac(?:ao|oes)\b|\bajustes\b/, 'Estilo, cores, avisos, notificações, senha, 2 etapas, seu perfil e férias. Abra pelo menu do alto.'),
]

const COMECO = /^(?:(?:e|timi|oi|ola|ei|entao|mas|por favor|bom dia|boa tarde|boa noite) )+/
const OQUE = /^(?:(?:voce |vc )?(?:me )?(?:diz|diga|fala|fale|conta|conte|explica|explique|ensina|ensine|ajuda|ajude)\b(?: (?:a |para |pra )?(?:mim|entender|usar|mexer))? ?(?:sobre |n[oa] |com |d[oa] )?|(?:eu )?(?:quero|queria|preciso|gostaria de) (?:saber|entender|aprender|conhecer)(?: (?:sobre|mais|melhor|a|usar)\b)* ?|(?:eu )?nao (?:sei|entendo|entendi|conheco|consigo)(?: (?:usar|mexer))? ?(?:n[oa] |com |em )?|(?:tem como|da (?:para|pra)|e possivel|posso|consigo) |duvidas? (?:sobre|com|n[oa]) )*(?:(?:o )?que (?:e|eh|sao|significa|quer dizer|faz|fazem)|oque e|o que tem n[oa]s?|pr?a que (?:serve|e|usa)\w*|para que (?:serve|e|usa)\w*|qual (?:e )?a (?:funcao|utilidade|serventia) d[eoa]s?|como (?:e que )?(?:eu |se |a gente |nos )?|onde (?:que )?(?:eu |fica[m]?|esta[o]?|acho|encontro|vejo|tem)?|quando (?:eu )?uso)?\s*/
/** Palavras que não mudam de qual função se fala. */
const SOBRA = /^(?:sei|o|a|os|as|um|uma|uns|umas|d[eoa]s?|n[oa]s?|em|para|pra|pro|por|com|que|se|me|e|eu|esse|essa|este|esta|isso|aqui|ai|app|aplicativo|nosso|time|timi|sistema|celular|computador|botao|botoes|tela|opcao|funcao|parte|area|aba|tal|chamad[oa]|meu|minha|novo|nova|alguem|pessoa|pessoas|comando|tarefa|reuniao|painel|chat|funcion\w*|serve\w*|trabalh\w*|direito|exatamente|mesmo|(?:us|mex|utiliz|abr|entr|acess|faz|faco|fac|cri|ve|vej|ach|encontr|coloc|ponh|p?or|bot|troc|mud|alter|lig|deslig|ativ|desativ|acompanh|escolh|marc|mand|envi|receb|grav|ped|peco|sai|desfa[cz]|consig|poss|dev|adicion|baix|ger|recuper|convid|cadastr|restaur|apag|tir|faler?|cuid|respond|convers|public|escrev|junt|anex|busc|procur|filtr|salv|mostr|configur|conhec|aprend|entend|sab|receb)(?:ar|er|ir|o|a|e|em|endo|ando|indo|r)?)$/

/** "Como funciona a antessala?", "onde fica o suporte", "não sei usar o chat". null = não é pergunta de como é, ou fala de outra coisa. */
export function doManual(dito: string): Funcao | null {
  const b = base(dito).replace(/[?!.,;:"]+/g, ' ').replace(/\s+/g, ' ').trim().replace(COMECO, ''), m = OQUE.exec(b)
  // sem palavra de pergunta não é daqui, menos "esqueci a senha"
  if (!m?.[0].trim() && !/^(?:esqueci\b|quem (?:pode )?(?:ver?|ler?|lanca\w*|aliment\w+)\b)/.test(b)) return null
  const resto = b.slice(m?.[0].length ?? 0).trim()
  if (!resto || resto.split(' ').length > 9 || /^(?:esta|estao|ta|tao|anda|andam|vai|vao|foi|ficou|estou)\b/.test(resto)) return null
  for (const x of MANUAL) {
    const k = x.se.exec(resto); if (!k) continue
    const fora = `${resto.slice(0, k.index)} ${resto.slice(k.index + k[0].length)}`.split(' ').filter((w) => w && !SOBRA.test(w))
    if (!fora.length) return TEM_PASSOS.test(x.nome) && /^(?:como (?!funciona)|onde)/.test(b) ? null : x
  }
  return null
}
export const textoDoManual = (x: Funcao, tipo?: Tipo) => (x.so === 'chefe' && !ehNucleo(tipo) ? `${x.texto} É para chefes e gabinetes.` : x.texto)

/** "Quais as funções do app?": os nomes, por assunto, para a pessoa escolher um. */
export function indiceDoManual(dito: string, tipo?: Tipo): string | null {
  if (!/^(?:(?:timi|oi|me (?:diz|diga|mostra|mostre|fala|fale|conta|explica|explique|ensina|ensine)|quero (?:saber|ver|aprender|conhecer))[ ,]+)*(?:(?:quais|qual|todas|tudo|lista|cada)\b.*\b(?:func(?:ao|oes)|botoes|telas|recursos|partes|ferramentas)\b(?: (?:d?[oe]?(?:sse|ste)? ?)?(?:tem |que tem )?(?:n?d?[oe]?(?:sse|ste)? ?(?:app|aplicativo|sistema|nosso time|timi)))?|(?:o )?que (?:mais )?(?:da para|da pra|posso|consigo|eu posso) fazer (?:n[oe]?(?:sse|ste)? ?|com o )?(?:aqui|app|aplicativo|sistema|nosso time)|(?:o )?que (?:mais )?tem n[oe]?(?:sse|ste)? ?(?:app|aplicativo|sistema|nosso time)|tudo|(?:tudo )?como (?:tudo )?funciona (?:cada (?:funcao|botao|tela|coisa)|tudo)|como usar tudo|(?:me )?(?:explique|explica|ensine|ensina) (?:tudo|cada (?:funcao|botao|tela))|func(?:ao|oes) (?:por funcao|d[oe]?(?:sse|ste)? ?(?:app|aplicativo|sistema|nosso time)))[\s?!.]*$/.test(base(dito).trim())) return null
  const g = new Map<string, string[]>([['Trabalho', ehNucleo(tipo) ? ['comando', 'lembrete'] : ['comando', 'tarefa', 'lembrete']], ['Reuniões', ['reunião', 'videoconferência', 'ata']]])
  for (const [k, l] of [['Conversa', ['chat', 'avisos']], ['Painel', ['layout', 'banco do painel', 'equipe online']], ['Gestão', ['Central', 'metas', 'dados públicos', 'pente-fino', 'Sala de Comando']], ['Conta', ['perfil', 'senha', 'férias', 'cores do app']]] as [string, string[]][]) if (k !== 'Gestão' || ehNucleo(tipo)) g.set(k, l)
  return `O app tem estas partes:\n\n${[...g].map(([k, l]) => `${k}: ${l.join(', ')}.`).join('\n')}\n\nMe pergunte de uma, por exemplo: "Como funciona a ata?"`
}
