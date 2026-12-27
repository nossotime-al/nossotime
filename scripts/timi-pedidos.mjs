// 500 jeitos de pedir tarefa ao Timi (dono 27/12 12h55: "Agora, perguntas pedindo tarefas! 500").
// Uma por linha: a frase | para quem | o que o cartão tem de dizer | prazo (dia/mês, com hora quando a pessoa disse; vazio = sem prazo) | u urgente, m média.
// Pessoas inventadas, as de testar-agente.mjs. "Hoje" no teste é sábado, 26/12/2026, 10h. Conferidas por scripts/testar-pedidos-timi.mjs.
export const PEDIDOS = {
  'Saúde': `
Ana, você pode conferir a geladeira das vacinas hoje? | ana | Conferir a geladeira das vacinas | 26/12
pede pra Ana separar as doses da campanha até segunda | ana | Separar as doses da campanha | 28/12
Timi, manda a Ana visitar o posto do Vergel amanhã | ana | Visitar o posto do Vergel | 27/12
preciso que a Ana levante quantas gestantes faltaram ao pré-natal até quinta | ana | Levantar quantas gestantes faltaram ao pré-natal | 31/12
você consegue pedir para a Ana fazer a escala dos médicos até dia 30? | ana | Fazer a escala dos médicos | 30/12
tem como a Ana mandar a lista de remédios em falta até amanhã? | ana | Mandar a lista de remédios em falta | 27/12
quero que a Ana veja por que a fila do raio-x cresceu | ana | Ver por que a fila do raio-x cresceu |
fala pra Ana organizar o mutirão de catarata até 15 de janeiro | ana | Organizar o mutirão de catarata | 15/01
Ana, por favor, atualizar o mapa da dengue toda a cidade até sexta | ana | Atualizar o mapa da dengue toda a cidade | 01/01
urgente: Ana, repor o soro da UPA do Jacintinho hoje | ana | Repor o soro da UPA do Jacintinho | 26/12 | u
cria uma tarefa para a Ana checar as ambulâncias paradas até terça | ana | Checar as ambulâncias paradas | 29/12
cria um comando para a Ana: vistoriar a farmácia central até quarta | ana | Vistoriar a farmácia central | 30/12
a Ana tem que entregar o boletim da gripe até segunda às 9h | ana | Entregar o boletim da gripe | 28/12 9
diz pra Ana comprar luvas e máscaras com urgência | ana | Comprar luvas e máscaras | | u
Ana, dá pra você ligar para o hospital regional hoje à tarde? | ana | Ligar para o hospital regional | 26/12
bota a Ana pra acompanhar a obra do posto da Levada até março | ana | Acompanhar a obra do posto da Levada | 31/03
peça à Ana que prepare a campanha contra o sarampo até 20/01 | ana | Preparar a campanha contra o sarampo | 20/01
solicite à Ana o relatório de internações até o dia 5 | ana | Enviar o relatório de internações | 05/01
delega pra Ana a conferência dos leitos até amanhã às 14h | ana | Conferência dos leitos | 27/12 14
preciso do balanço das vacinas até sexta, pede pra Ana | ana | Enviar o balanço das vacinas | 01/01
Ana, resolver a falta de médico no posto do Feitosa até segunda, é urgente | ana | Resolver a falta de médico no posto do Feitosa | 28/12 | u
vê com a Ana se chegou a insulina | ana | Ver se chegou a insulina |
deixa com a Ana a compra dos testes de covid até dia 10 | ana | Compra dos testes de covid | 10/01
a Ana pode cuidar da visita do Ministério da Saúde dia 12? | ana | Cuidar da visita do Ministério da Saúde | 12/01
avisa a Ana que ela precisa revisar o plano de férias dos enfermeiros até terça | ana | Revisar o plano de férias dos enfermeiros | 29/12
encarrega a Ana de treinar os agentes de saúde até o fim de janeiro | ana | Treinar os agentes de saúde | 31/01
Oi Timi, pede para a Ana Souza trocar o ar-condicionado da sala de vacina até quinta | ana | Trocar o ar-condicionado da sala de vacina | 31/12
Ana: pesar o lixo hospitalar até amanhã | ana | Pesar o lixo hospitalar | 27/12
quero saber da Ana quantos pacientes esperam cirurgia, até segunda | ana | Informar quantos pacientes esperam cirurgia | 28/12
manda pra Ana a tarefa de fechar o contrato da limpeza do hospital até dia 8 | ana | Fechar o contrato da limpeza do hospital | 08/01
Ana, me manda até amanhã o número de casos de chikungunya | ana | Mandar o número de casos de chikungunya | 27/12
seria bom a Ana conversar com os agentes de endemias essa semana | ana | Conversar com os agentes de endemias | 01/01
gostaria que a Ana verificasse os extintores do posto até quarta | ana | Verificar os extintores do posto | 30/12
bora pedir pra Ana limpar o depósito de remédios vencidos até sexta | ana | Limpar o depósito de remédios vencidos | 01/01
coloca a Ana para montar a sala de curativos até 11 de janeiro | ana | Montar a sala de curativos | 11/01
a Ana ficou de me entregar o plano da dengue, cria a tarefa até terça | ana | Entregar o plano da dengue | 29/12
tarefa para Ana: pintar a recepção do posto até dia 22 | ana | Pintar a recepção do posto | 22/01
comando pra Ana, buscar as vacinas no estado amanhã às 8h | ana | Buscar as vacinas no estado | 27/12 8
Ana precisa responder à ouvidoria da saúde hoje até 17h | ana | Responder à ouvidoria da saúde | 26/12 17
pode mandar a Ana consertar o bebedouro da UPA? | ana | Consertar o bebedouro da UPA |`,
  'Obras': `
Carlos, tapar os buracos da rua do Sol até quarta | carlos | Tapar os buracos da rua do Sol | 30/12
pede pro Carlos trocar as lâmpadas da praça até amanhã | carlos | Trocar as lâmpadas da praça | 27/12
Carlos, você consegue ver o vazamento da escola hoje? | carlos | Ver o vazamento da escola | 26/12
manda o Carlos medir o terreno da creche nova até segunda | carlos | Medir o terreno da creche nova | 28/12
preciso que o Carlos faça o orçamento do muro até dia 6 | carlos | Fazer o orçamento do muro | 06/01
o Carlos tem que limpar o canal do Salgadinho até sexta, urgente | carlos | Limpar o canal do Salgadinho | 01/01 | u
tem como o Carlos pintar as faixas de pedestre até terça? | carlos | Pintar as faixas de pedestre | 29/12
fala pro Carlos sinalizar a obra da avenida hoje | carlos | Sinalizar a obra da avenida | 26/12
quero que o Carlos conserte a calçada da biblioteca até 14/01 | carlos | Consertar a calçada da biblioteca | 14/01
cria um comando pro Carlos: desentupir o bueiro da feira amanhã às 7h | carlos | Desentupir o bueiro da feira | 27/12 7
Carlos, por gentileza, enviar as fotos da ponte até segunda | carlos | Enviar as fotos da ponte | 28/12
diga ao Carlos para retirar o entulho da rua 7 até quinta | carlos | Retirar o entulho da rua 7 | 31/12
o Carlos pode verificar a rachadura do ginásio amanhã? | carlos | Verificar a rachadura do ginásio | 27/12
bota o Carlos pra podar as árvores da orla até sábado | carlos | Podar as árvores da orla | 02/01
peça ao Carlos que confira o asfalto da ladeira até dia 9 | carlos | Conferir o asfalto da ladeira | 09/01
Carlos, cercar o terreno baldio do Tabuleiro até 30 de janeiro | carlos | Cercar o terreno baldio do Tabuleiro | 30/01
preciso do cronograma da drenagem até quarta, pede pro Carlos | carlos | Enviar o cronograma da drenagem | 30/12
passa pro Carlos a tarefa de arrumar o portão do cemitério até terça | carlos | Arrumar o portão do cemitério | 29/12
vê com o Carlos se a máquina voltou da oficina | carlos | Ver se a máquina voltou da oficina |
Carlos, faz a vistoria da encosta do Mutange hoje, é urgente | carlos | Fazer a vistoria da encosta do Mutange | 26/12 | u
o Carlos precisa trocar a caixa d'água da escola até segunda | carlos | Trocar a caixa d'água da escola | 28/12
cobre do Carlos um laudo da marquise até sexta | carlos | Enviar um laudo da marquise | 01/01
solicita ao Carlos a planta do posto novo até dia 7 | carlos | Enviar a planta do posto novo | 07/01
tarefa pro Carlos: instalar os bancos da praça até 18/01 | carlos | Instalar os bancos da praça | 18/01
Carlos, dá um jeito no poste caído da rua das Flores hoje | carlos | Dar um jeito no poste caído da rua das Flores | 26/12
deixa com o Carlos a reforma do banheiro do terminal até fevereiro | carlos | Reforma do banheiro do terminal | 28/02
queria que o Carlos visse a goteira do gabinete até amanhã | carlos | Ver a goteira do gabinete | 27/12
Timi, o Carlos vai consertar a grade do parque até quinta | carlos | Consertar a grade do parque | 31/12
avisa o Carlos que é para fechar o buraco da avenida Fernandes Lima hoje | carlos | Fechar o buraco da avenida Fernandes Lima | 26/12
Carlos: comprar cimento para o muro em 2 dias | carlos | Comprar cimento para o muro | 28/12
coloca o Carlos para fiscalizar a empresa do asfalto até o fim do mês | carlos | Fiscalizar a empresa do asfalto | 31/12
pedir ao Carlos para alugar uma retroescavadeira até segunda | carlos | Alugar uma retroescavadeira | 28/12
manda o Carlos ir na obra do CRAS amanhã de manhã | carlos | Ir na obra do CRAS | 27/12
gostaria que o Carlos fizesse a ligação de água do posto até dia 13 | carlos | Fazer a ligação de água do posto | 13/01
será que o Carlos consegue nivelar o campo do bairro até sexta? | carlos | Nivelar o campo do bairro | 01/01
Carlos Lima, lavar a caixa de gordura da cozinha central até terça | carlos | Lavar a caixa de gordura da cozinha central | 29/12
o Carlos ficou de trocar o telhado do mercado, bota até 25/01 | carlos | Trocar o telhado do mercado | 25/01
abre uma tarefa pro Carlos ver a bomba da lagoa até quarta | carlos | Ver a bomba da lagoa | 30/12
Carlos, mapear os pontos de alagamento da cidade em uma semana | carlos | Mapear os pontos de alagamento da cidade | 02/01
pode pedir pro Carlos isolar a área do desabamento agora? | carlos | Isolar a área do desabamento | 26/12`,
  'Educação e merenda': `
Rita, conferir a merenda das creches até segunda | rita | Conferir a merenda das creches | 28/12
pede pra Rita fechar o cardápio de janeiro até quarta | rita | Fechar o cardápio de janeiro | 30/12
Rita, você pode contar os pratos da escola Santa Rosa hoje? | rita | Contar os pratos da escola Santa Rosa | 26/12
manda a Rita visitar a cozinha da escola do Clima Bom amanhã | rita | Visitar a cozinha da escola do Clima Bom | 27/12
preciso que a Rita compre os uniformes até 20 de janeiro | rita | Comprar os uniformes | 20/01
tem como a Rita ver a validade do leite até amanhã? | rita | Ver a validade do leite | 27/12
quero que a Rita faça a lista das crianças com alergia até sexta | rita | Fazer a lista das crianças com alergia | 01/01
fala pra Rita trocar o gás das escolas hoje, urgente | rita | Trocar o gás das escolas | 26/12 | u
a Rita precisa entregar a prestação de contas da merenda até dia 10 | rita | Entregar a prestação de contas da merenda | 10/01
cria uma tarefa para a Rita receber o caminhão de frutas segunda às 6h | rita | Receber o caminhão de frutas | 28/12 6
Rita, por favor, treinar as merendeiras até 28/01 | rita | Treinar as merendeiras | 28/01
diz pra Rita separar as cestas das famílias até quinta | rita | Separar as cestas das famílias | 31/12
peça à Rita que visite três escolas por semana até março | rita | Visitar três escolas por semana | 31/03
Rita, me passa o consumo de arroz até terça | rita | Passar o consumo de arroz | 29/12
bota a Rita para organizar a volta às aulas até dia 25 | rita | Organizar a volta às aulas | 25/01
a Rita consegue levantar as escolas sem nutricionista até quarta? | rita | Levantar as escolas sem nutricionista | 30/12
pede à Rita o preço do frango até segunda | rita | Enviar o preço do frango | 28/12
Rita: limpar a câmara fria amanhã | rita | Limpar a câmara fria | 27/12
quero que você peça pra Rita cancelar o pedido de iogurte hoje | rita | Cancelar o pedido de iogurte | 26/12
encarrega a Rita de montar o kit escolar até 16 de janeiro | rita | Montar o kit escolar | 16/01
Timi, a Rita tem que checar o fogão da escola do Pontal até sexta | rita | Checar o fogão da escola do Pontal | 01/01
solicitar à Rita Alves a relação de fornecedores até o dia 4 | rita | Enviar a relação de fornecedores | 04/01
Helena, enviar a lista de vagas das creches até dia 12 | edu | Enviar a lista de vagas das creches | 12/01
pede pra Helena da Educação mandar as matrículas até sexta | edu | Mandar as matrículas | 01/01
preciso que a secretária de Educação envie o calendário escolar até quarta | edu | Enviar o calendário escolar | 30/12
Helena, você pode indicar um diretor para o comitê até terça? | edu | Indicar um diretor para o comitê | 29/12
manda pra Helena: revisar o transporte escolar até 9/1 | edu | Revisar o transporte escolar | 09/01
quero que a Helena veja as salas sem professor até segunda | edu | Ver as salas sem professor | 28/12
a Helena Costa precisa assinar o convênio do ônibus até quinta | edu | Assinar o convênio do ônibus | 31/12
tem como a Helena liberar o ginásio dia 6? | edu | Liberar o ginásio | 06/01
Rita, provar a sopa nova amanhã às 11h | rita | Provar a sopa nova | 27/12 11
comando para a Rita: conferir as balanças das cozinhas até 19/01 | rita | Conferir as balanças das cozinhas | 19/01
gostaria que a Rita respondesse o conselho da merenda até quarta | rita | Responder o conselho da merenda | 30/12
deixa a Rita responsável pela festa das crianças até dia 21 | rita | Festa das crianças | 21/01
a Rita podia ver o estoque de feijão ainda hoje | rita | Ver o estoque de feijão | 26/12
Rita, tirar foto do depósito da merenda até 15h | rita | Tirar foto do depósito da merenda | 26/12 15
põe a Rita pra ligar para as diretoras segunda de manhã | rita | Ligar para as diretoras | 28/12
vamos pedir para a Rita refazer a escala das cozinheiras até sexta | rita | Refazer a escala das cozinheiras | 01/01
Rita, faça o levantamento dos talheres que faltam em 10 dias | rita | Fazer o levantamento dos talheres que faltam | 05/01
pede pra Rita não esquecer de assinar o contrato do pão até amanhã | rita | Assinar o contrato do pão | 27/12`,
  'Almoxarifado, frota e compras': `
Marcos, contar o papel do almoxarifado até segunda | marcos | Contar o papel do almoxarifado | 28/12
pede pro Marcos separar 50 cadeiras para o evento até quinta | marcos | Separar 50 cadeiras para o evento | 31/12
Marcos, você pode entregar os computadores no CRAS amanhã? | marcos | Entregar os computadores no CRAS | 27/12
manda o Marcos etiquetar os móveis novos até sexta | marcos | Etiquetar os móveis novos | 01/01
preciso que o Marcos ache o projetor hoje | marcos | Achar o projetor | 26/12
o Marcos tem que baixar o estoque velho até dia 15 | marcos | Baixar o estoque velho | 15/01
quero que o Marcos compre tinta para a impressora até terça | marcos | Comprar tinta para a impressora | 29/12
fala pro Marcos guardar as mesas da feira amanhã à noite | marcos | Guardar as mesas da feira | 27/12
tem como o Marcos levar água para a equipe da rua agora? | marcos | Levar água para a equipe da rua | 26/12
Marcos, por favor, lacrar as caixas do arquivo até quarta | marcos | Lacrar as caixas do arquivo | 30/12
cria um comando para o Marcos conferir a nota do material de limpeza até dia 3 | marcos | Conferir a nota do material de limpeza | 03/01
@marcosd, levar os toldos para a praça amanhã às 16h | marcos | Levar os toldos para a praça | 27/12 16
diz ao Marcos que faça a lista do material escolar até 8 de janeiro | marcos | Fazer a lista do material escolar | 08/01
João Silva, abastecer os carros da saúde até amanhã | joaos | Abastecer os carros da saúde | 27/12
pede pro João Silva levar o ônibus para a revisão segunda | joaos | Levar o ônibus para a revisão | 28/12
João Silva, você consegue trocar os pneus da van até quarta? | joaos | Trocar os pneus da van | 30/12
manda o João Silva buscar a equipe no aeroporto amanhã às 13h | joaos | Buscar a equipe no aeroporto | 27/12 13
preciso que o João Silva faça a lista das multas até dia 11 | joaos | Fazer a lista das multas | 11/01
o João Silva tem que renovar o seguro da frota até 31/01 | joaos | Renovar o seguro da frota | 31/01
quero que o João Silva confira os rastreadores hoje | joaos | Conferir os rastreadores | 26/12
João Pedro, cotar três preços de cadeira até sexta | joaop | Cotar três preços de cadeira | 01/01
pede pro João Pedro publicar o edital da limpeza até dia 14 | joaop | Publicar o edital da limpeza | 14/01
João Pedro, dá para você revisar o contrato do aluguel até terça? | joaop | Revisar o contrato do aluguel | 29/12
manda o João Pedro abrir a licitação do asfalto até 20/01 | joaop | Abrir a licitação do asfalto | 20/01
preciso que o João Pedro cobre a entrega dos notebooks até quinta | joaop | Cobrar a entrega dos notebooks | 31/12
o João Pedro Rocha precisa juntar as certidões da empresa até segunda | joaop | Juntar as certidões da empresa | 28/12
quero que o João Pedro ligue para o fornecedor do gás hoje, urgente | joaop | Ligar para o fornecedor do gás | 26/12 | u
Marcos, verificar o extintor vencido do arquivo em 3 dias | marcos | Verificar o extintor vencido do arquivo | 29/12
tarefa para o Marcos, trocar a fechadura do depósito até quarta-feira | marcos | Trocar a fechadura do depósito | 30/12
Marcos Dias, devolver o som alugado amanhã | marcos | Devolver o som alugado | 27/12
bota o Marcos para fazer o inventário dos tablets até dia 17 | marcos | Fazer o inventário dos tablets | 17/01
solicite ao João Pedro o mapa de preços até amanhã | joaop | Enviar o mapa de preços | 27/12
peça ao João Silva para lavar as ambulâncias até sexta | joaos | Lavar as ambulâncias | 01/01
deixa com o Marcos a entrega das cestas até quarta | marcos | Entrega das cestas | 30/12
gostaria que o Marcos organizasse a sala do arquivo até 23/01 | marcos | Organizar a sala do arquivo | 23/01
o Marcos pode emprestar duas tendas para a saúde amanhã? | marcos | Emprestar duas tendas para a saúde | 27/12
João Silva: conferir a quilometragem dos carros até o dia 2 | joaos | Conferir a quilometragem dos carros | 02/01
fala com o João Pedro para suspender a compra dos tapetes hoje | joaop | Suspender a compra dos tapetes | 26/12
avisa o Marcos que ele tem que devolver as chaves do galpão até 17h | marcos | Devolver as chaves do galpão | 26/12 17
põe o João Pedro para estudar o contrato da internet até dia 28 de janeiro | joaop | Estudar o contrato da internet | 28/01`,
  'Gabinete e administração': `
pede pra Ana responder o ofício da Câmara até segunda | ana | Responder o ofício da Câmara | 28/12
Rita, preparar o discurso da inauguração até quarta | rita | Preparar o discurso da inauguração | 30/12
manda o Carlos vir ao gabinete amanhã às 9h | carlos | Vir ao gabinete | 27/12 9
quero que o Marcos imprima os convites até terça | marcos | Imprimir os convites | 29/12
preciso que a Ana escreva a nota para a imprensa hoje, é urgente | ana | Escrever a nota para a imprensa | 26/12 | u
Rita, você pode confirmar os convidados da posse até sexta? | rita | Confirmar os convidados da posse | 01/01
tem como a Ana atualizar o organograma até dia 8? | ana | Atualizar o organograma | 08/01
o João Pedro tem que assinar o termo da cessão até quinta | joaop | Assinar o termo da cessão | 31/12
fala pra Ana juntar os documentos do Tribunal de Contas até 5/1 | ana | Juntar os documentos do Tribunal de Contas | 05/01
cria uma tarefa pra Rita: atualizar os telefones da equipe até quarta | rita | Atualizar os telefones da equipe | 30/12
diz pro Marcos arrumar o auditório até amanhã às 17h | marcos | Arrumar o auditório | 27/12 17
Ana, me enviar o resumo das emendas até segunda às 10h | ana | Enviar o resumo das emendas | 28/12 10
peça à Rita para digitalizar os processos de 2025 até março | rita | Digitalizar os processos de 2025 | 31/03
quero um levantamento do Marcos sobre os bens da secretaria até dia 20 | marcos | Enviar um levantamento sobre os bens da secretaria | 20/01
preciso de um relatório da Rita sobre a merenda até quinta | rita | Enviar um relatório sobre a merenda | 31/12
quero uma planilha do João Pedro com os contratos até sexta | joaop | Enviar uma planilha com os contratos | 01/01
Ana, marcar a visita do prefeito ao posto até terça | ana | Marcar a visita do prefeito ao posto | 29/12
Carlos, preparar a apresentação das obras para o prefeito até dia 6 às 15h | carlos | Preparar a apresentação das obras para o prefeito | 06/01 15
delega ao João Pedro a revisão da folha de pagamento até dia 28/12 | joaop | Revisão da folha de pagamento | 28/12
solicita à Ana a ata da última reunião até amanhã | ana | Enviar a ata da última reunião | 27/12
a Rita precisa cadastrar os estagiários novos até 4 de janeiro | rita | Cadastrar os estagiários novos | 04/01
Rita, cobrar as respostas dos ofícios atrasados até quarta | rita | Cobrar as respostas dos ofícios atrasados | 30/12
Marcos, arquivar os contratos antigos sem pressa | marcos | Arquivar os contratos antigos |
bota a Ana para falar com o Ministério Público segunda às 14h | ana | Falar com o Ministério Público | 28/12 14
quero que a Ana responda ao vereador sobre o canal até quinta | ana | Responder ao vereador sobre o canal | 31/12
manda a Rita comprar flores para a homenagem de quarta até terça | rita | Comprar flores para a homenagem de quarta | 29/12
o Carlos deve entregar a carteira de obras até 10 de janeiro | carlos | Entregar a carteira de obras | 10/01
Ana, conseguir a assinatura do governador até dia 29 | ana | Conseguir a assinatura do governador | 29/12
será que a Rita pode transcrever o áudio da audiência até sexta? | rita | Transcrever o áudio da audiência | 01/01
Marcos, reservar o teatro para o dia 20 até segunda | marcos | Reservar o teatro para o dia 20 | 28/12
passa para a Ana: conferir o Diário Oficial amanhã cedo | ana | Conferir o Diário Oficial | 27/12
pode pedir ao João Pedro para calcular o reajuste do aluguel até dia 7? | joaop | Calcular o reajuste do aluguel | 07/01
Rita, traduzir o convite para inglês até quarta | rita | Traduzir o convite para inglês | 30/12
quero que alguém avise a guarda sobre o evento, bota a Rita, até sexta | rita | Avisar a guarda sobre o evento | 01/01
cria um comando urgente pra Ana responder ao Ministério Público hoje | ana | Responder ao Ministério Público | 26/12 | u
cria uma tarefa de prioridade média para o Marcos revisar as cadeiras até dia 9 | marcos | Revisar as cadeiras | 09/01 | m
tarefa urgente para o Carlos: cobrir o telhado do arquivo hoje | carlos | Cobrir o telhado do arquivo | 26/12 | u
Ana, sem falta, enviar a folha de ponto até segunda | ana | Enviar a folha de ponto | 28/12
o quanto antes, Marcos, trocar o cadeado do portão | marcos | Trocar o cadeado do portão | | u
Rita, fechar a prestação de contas do evento até o fim do ano | rita | Fechar a prestação de contas do evento | 31/12`,
  'Social, cultura e eventos': `
Rita, cadastrar as famílias do abrigo até quarta | rita | Cadastrar as famílias do abrigo | 30/12
pede pra Ana levar cobertores para o abrigo hoje à noite | ana | Levar cobertores para o abrigo | 26/12
Carlos, montar o palco da festa até dia 31 às 12h | carlos | Montar o palco da festa | 31/12 12
manda o Marcos entregar 200 cestas no Benedito Bentes até terça | marcos | Entregar 200 cestas no Benedito Bentes | 29/12
preciso que a Rita convide as quadrilhas juninas até abril | rita | Convidar as quadrilhas juninas | 30/04
a Ana pode visitar a dona Maria no Vergel amanhã? | ana | Visitar a dona Maria no Vergel | 27/12
quero que a Rita feche a programação do carnaval até 15/01 | rita | Fechar a programação do carnaval | 15/01
fala pro João Silva buscar os idosos da caminhada segunda às 7h | joaos | Buscar os idosos da caminhada | 28/12 7
tem como o Marcos arrumar um microfone para a audiência amanhã? | marcos | Arrumar um microfone para a audiência | 27/12
Rita, organizar o bazar das mães até 9 de maio | rita | Organizar o bazar das mães | 09/05
diz pra Ana marcar a vacinação no abrigo até sexta | ana | Marcar a vacinação no abrigo | 01/01
peça ao Carlos para limpar o campo antes do torneio até sábado | carlos | Limpar o campo antes do torneio | 02/01
o Marcos tem que entregar os brinquedos até o dia 5 | marcos | Entregar os brinquedos | 05/01
cria uma tarefa para a Rita escolher a banda da festa até 12/1 | rita | Escolher a banda da festa | 12/01
Ana, você consegue acompanhar a família do incêndio hoje? | ana | Acompanhar a família do incêndio | 26/12
João Pedro, contratar o som do réveillon até segunda, urgente | joaop | Contratar o som do réveillon | 28/12 | u
bota o João Silva para levar o time de futebol no sábado às 6h | joaos | Levar o time de futebol | 02/01 6
gostaria que a Rita visse a situação do CRAS do Jacintinho até quinta | rita | Ver a situação do CRAS do Jacintinho | 31/12
Rita, inscrever as crianças na colônia de férias até 6 de janeiro | rita | Inscrever as crianças na colônia de férias | 06/01
solicita à Rita o cadastro do Bolsa Família até dia 13 | rita | Enviar o cadastro do Bolsa Família | 13/01
Carlos, iluminar a quadra do conjunto até quinta | carlos | Iluminar a quadra do conjunto | 31/12
o João Silva precisa reservar dois ônibus para o passeio até quarta | joaos | Reservar dois ônibus para o passeio | 30/12
Ana, montar uma tenda de saúde na praia dia 31 | ana | Montar uma tenda de saúde na praia | 31/12
quero que o Marcos guarde os enfeites de Natal até 7 de janeiro | marcos | Guardar os enfeites de Natal | 07/01
pede para a Rita entrevistar os artistas da feira até 22/01 | rita | Entrevistar os artistas da feira | 22/01
manda a Rita ver um lugar para os desabrigados agora, urgente | rita | Ver um lugar para os desabrigados | 26/12 | u
Marcos: entregar colchões no ginásio hoje até 20h | marcos | Entregar colchões no ginásio | 26/12 20
encarrega o Carlos de cercar a área dos fogos até dia 31 | carlos | Cercar a área dos fogos | 31/12
a Rita ficou de ligar para a ONG, cria a tarefa para segunda | rita | Ligar para a ONG | 28/12
comando pro João Silva: levar as cadeiras de rodas até o CRAS amanhã | joaos | Levar as cadeiras de rodas até o CRAS | 27/12`,
  'Esporte, segurança e tecnologia': `
Carlos, marcar as linhas da quadra do Osman Loureiro até quinta | carlos | Marcar as linhas da quadra do Osman Loureiro | 31/12
pede pro Marcos entregar as bolas do torneio até sexta | marcos | Entregar as bolas do torneio | 01/01
Rita, inscrever os atletas nos jogos escolares até 18/01 | rita | Inscrever os atletas nos jogos escolares | 18/01
manda a Ana pedir a ambulância para a corrida de rua até dia 9 | ana | Pedir a ambulância para a corrida de rua | 09/01
quero que o João Silva empreste a van para o time feminino amanhã | joaos | Emprestar a van para o time feminino | 27/12
o Marcos tem que consertar as câmeras da praça até terça | marcos | Consertar as câmeras da praça | 29/12
você pode pedir pro Carlos trocar o refletor do estádio até quarta? | carlos | Trocar o refletor do estádio | 30/12
Ana, planejar o plantão de saúde do carnaval até 20 de janeiro | ana | Planejar o plantão de saúde do carnaval | 20/01
preciso que o João Pedro compre os coletes da guarda até dia 16 | joaop | Comprar os coletes da guarda | 16/01
fala pro João Silva fazer a ronda dos carros parados hoje | joaos | Fazer a ronda dos carros parados | 26/12
Marcos, instalar o wi-fi da biblioteca até segunda | marcos | Instalar o wi-fi da biblioteca | 28/12
pede pro Marcos trocar o computador da recepção até quarta | marcos | Trocar o computador da recepção | 30/12
tem como o Marcos fazer a cópia de segurança dos arquivos hoje? | marcos | Fazer a cópia de segurança dos arquivos | 26/12
cria uma tarefa para o João Pedro renovar as licenças dos programas até dia 30/01 | joaop | Renovar as licenças dos programas | 30/01
Rita, treinar a equipe no sistema novo até 11/01 | rita | Treinar a equipe no sistema novo | 11/01
diz pro Marcos bloquear o acesso dos ex-servidores amanhã | marcos | Bloquear o acesso dos ex-servidores | 27/12
o Carlos precisa iluminar o ponto de ônibus da UFAL até sexta | carlos | Iluminar o ponto de ônibus da UFAL | 01/01
bota o João Silva para levar os fiscais à praia domingo às 8h | joaos | Levar os fiscais à praia | 27/12 8
peça à Ana que oriente os salva-vidas até quinta | ana | Orientar os salva-vidas | 31/12
Carlos, pintar a academia ao ar livre até 27 de janeiro | carlos | Pintar a academia ao ar livre | 27/01`,
  'Meio ambiente e moradia': `
Carlos, plantar 100 mudas no parque municipal até 5 de fevereiro | carlos | Plantar 100 mudas no parque municipal | 05/02
pede pra Ana medir a qualidade da água da lagoa até terça | ana | Medir a qualidade da água da lagoa | 29/12
manda o Carlos recolher o lixo da praia do Francês amanhã às 6h | carlos | Recolher o lixo da praia do Francês | 27/12 6
Rita, visitar as famílias da encosta até quarta | rita | Visitar as famílias da encosta | 30/12
quero que o João Pedro contrate a coleta seletiva até dia 25 | joaop | Contratar a coleta seletiva | 25/01
Ana, você pode recolher os cães soltos do Pinheiro hoje? | ana | Recolher os cães soltos do Pinheiro | 26/12
preciso que o Carlos demarque os lotes do conjunto novo até 29/01 | carlos | Demarcar os lotes do conjunto novo | 29/01
a Rita tem que entregar as chaves das casas até sábado | rita | Entregar as chaves das casas | 02/01
tem como o Marcos doar os pneus velhos até sexta? | marcos | Doar os pneus velhos | 01/01
fala pro Carlos multar quem jogar entulho na lagoa até o fim do mês | carlos | Multar quem jogar entulho na lagoa | 31/12
cria uma tarefa para a Ana combater os caramujos do Bom Parto até dia 12 | ana | Combater os caramujos do Bom Parto | 12/01
Rita, montar a lista do aluguel social até segunda | rita | Montar a lista do aluguel social | 28/12
o Carlos pode refazer a cerca da horta comunitária até dia 7? | carlos | Refazer a cerca da horta comunitária | 07/01
peça ao João Pedro para notificar o dono do terreno até quinta | joaop | Notificar o dono do terreno | 31/12
Marcos, entregar as lixeiras novas nos bairros até 13 de janeiro | marcos | Entregar as lixeiras novas nos bairros | 13/01
diz pra Ana analisar o pó da fábrica até quarta | ana | Analisar o pó da fábrica | 30/12
João Silva, levar as mudas para a escola do Rio Novo amanhã | joaos | Levar as mudas para a escola do Rio Novo | 27/12
gostaria que a Rita ouvisse os moradores do Mutange até dia 8 | rita | Ouvir os moradores do Mutange | 08/01
Carlos, soterrar a vala aberta da rua 22 hoje, urgente | carlos | Soterrar a vala aberta da rua 22 | 26/12 | u
bota a Rita para agendar as mudanças das famílias até 19 de janeiro | rita | Agendar as mudanças das famílias | 19/01`,
  'Para mais de uma pessoa': `
Ana e Rita, organizar a ação de saúde na escola até sexta | ana,rita | Organizar a ação de saúde na escola | 01/01
pede pro Carlos e pro Marcos arrumarem o depósito até terça | carlos,marcos | Arrumar o depósito | 29/12
manda a Ana e o Carlos visitarem o posto do Pontal amanhã | ana,carlos | Visitar o posto do Pontal | 27/12
quero que a Rita e o Marcos entreguem as cestas até quinta | rita,marcos | Entregar as cestas | 31/12
Carlos, Marcos e Rita: limpar o galpão da feira até segunda | carlos,marcos,rita | Limpar o galpão da feira | 28/12
preciso que Ana e João Pedro revisem o contrato do laboratório até dia 8 | ana,joaop | Revisar o contrato do laboratório | 08/01
cria um comando para a Ana e a Rita fazerem o mutirão da vacina até 16/01 | ana,rita | Fazer o mutirão da vacina | 16/01
fala pro Carlos e pra Ana vistoriarem as encostas hoje, urgente | carlos,ana | Vistoriar as encostas | 26/12 | u
Marcos e João Silva, levar os móveis para a escola nova até quarta | marcos,joaos | Levar os móveis para a escola nova | 30/12
o Carlos e a Rita precisam preparar a inauguração da creche até dia 30/01 | carlos,rita | Preparar a inauguração da creche | 30/01
tem como a Ana e o Marcos conferirem os remédios até sexta? | ana,marcos | Conferir os remédios | 01/01
peça à Ana, ao Carlos e ao João Silva que preparem o plano de chuva até 10/01 | ana,carlos,joaos | Preparar o plano de chuva | 10/01
diz pra Rita e pro João Pedro fecharem a compra do leite até terça | rita,joaop | Fechar a compra do leite | 29/12
tarefa para Carlos e João Silva: consertar o caminhão do lixo até amanhã | carlos,joaos | Consertar o caminhão do lixo | 27/12
Ana e Helena, montar o calendário de vacinação nas escolas até 22 de janeiro | ana,edu | Montar o calendário de vacinação nas escolas | 22/01
bota o Marcos e a Rita para contar os alimentos até segunda | marcos,rita | Contar os alimentos | 28/12
Rita e Carlos, vocês podem olhar a cozinha da creche hoje? | rita,carlos | Olhar a cozinha da creche | 26/12
solicite à Ana e ao Marcos a lista de equipamentos quebrados até dia 6 | ana,marcos | Enviar a lista de equipamentos quebrados | 06/01
gostaria que o João Pedro e o Marcos levantassem os contratos de aluguel até sexta | joaop,marcos | Levantar os contratos de aluguel | 01/01
encarrega a Ana e a Rita de receber os turistas do cruzeiro dia 5 | ana,rita | Receber os turistas do cruzeiro | 05/01`,
  'Sem dizer para quem': `
criar tarefa: comprar água para a recepção até segunda | | Comprar água para a recepção | 28/12
cria um comando para trocar o forro da sala 3 até quinta | | Trocar o forro da sala 3 | 31/12
preciso que alguém conserte a impressora do gabinete hoje | | Consertar a impressora do gabinete | 26/12
nova tarefa: limpar o estacionamento até quarta | | Limpar o estacionamento | 30/12
tem que pintar o meio-fio da avenida até dia 9 | | Pintar o meio-fio da avenida | 09/01
quero uma tarefa para revisar os contratos de limpeza até sexta | | Revisar os contratos de limpeza | 01/01
faz um comando pra resolver a falta de água na escola hoje, urgente | | Resolver a falta de água na escola | 26/12 | u
abre um comando para levantar os imóveis alugados até dia 12 | | Levantar os imóveis alugados | 12/01
preciso criar uma tarefa de conferir as notas fiscais até terça | | Conferir as notas fiscais | 29/12
anota uma tarefa: responder o ofício da OAB até quinta | | Responder o ofício da OAB | 31/12
vamos trocar a iluminação da orla até 30/01 | | Trocar a iluminação da orla | 30/01
precisamos desentupir os bueiros do centro até amanhã | | Desentupir os bueiros do centro | 27/12
é preciso consertar o elevador da prefeitura até segunda | | Consertar o elevador da prefeitura | 28/12
tarefa nova, organizar o arquivo morto até 21/01 | | Organizar o arquivo morto | 21/01
monta um comando para fiscalizar os ônibus até dia 7 | | Fiscalizar os ônibus | 07/01
queria pedir para arrumarem o banheiro do térreo até quarta | | Arrumar o banheiro do térreo | 30/12
gera uma tarefa para atualizar o site da saúde até sexta | | Atualizar o site da saúde | 01/01
comando urgente: retirar a árvore caída da rua do Comércio | | Retirar a árvore caída da rua do Comércio | | u
você pode criar uma tarefa para contar os extintores até dia 15? | | Contar os extintores | 15/01
dá para abrir uma tarefa de limpeza do canal até sexta? | | Limpeza do canal | 01/01
alguém precisa buscar as chaves do auditório até 16h | | Buscar as chaves do auditório | 26/12 16
lança uma tarefa: vistoriar os parquinhos até 13/01 | | Vistoriar os parquinhos | 13/01
me ajuda a pedir a troca das cadeiras da recepção até dia 6 | | Troca das cadeiras da recepção | 06/01
registra uma tarefa para renovar o alvará do mercado até 25 de janeiro | | Renovar o alvará do mercado | 25/01
quero mandar limpar a caixa d'água do hospital até quinta | | Limpar a caixa d'água do hospital | 31/12
cria tarefa comprar pilhas para os microfones até amanhã | | Comprar pilhas para os microfones | 27/12
necessito de uma tarefa para refazer o mapa da coleta até dia 19 | | Refazer o mapa da coleta | 19/01
vamos organizar a feira de adoção até 24/01 | | Organizar a feira de adoção | 24/01
temos que entregar a prestação de contas ao Tribunal até 30 de janeiro | | Entregar a prestação de contas ao Tribunal | 30/01
põe na lista de tarefas: revisar o seguro dos prédios até dia 27 | | Revisar o seguro dos prédios | 27/12`,
  'Falando do jeito da rua': `
ô Timi, pede aí pro Carlos dar uma olhada no esgoto da rua 3 amanhã | carlos | Dar uma olhada no esgoto da rua 3 | 27/12
fala pro Marcos agilizar a entrega das carteiras até terça | marcos | Agilizar a entrega das carteiras | 29/12
Aninha não, a Ana mesmo: ver a fila do posto hoje | ana | Ver a fila do posto | 26/12
manda ver com o Carlos o conserto da bomba até segunda | carlos | Conserto da bomba | 28/12
rita, da um pulo na escola do farol amanha de manha | rita | Dar um pulo na escola do farol | 27/12
carlos ajeitar o portao da garagem ate quarta | carlos | Ajeitar o portao da garagem | 30/12
pede p ana ver os exames atrasados ate sexta | ana | Ver os exames atrasados | 01/01
marcos precisa achar as chaves do carro hj | marcos | Achar as chaves do carro | 26/12
pfv pede pra rita mandar o cardapio ate amanha | rita | Mandar o cardapio | 27/12
Timi me faz um favor, manda o João Silva lavar o carro oficial hoje | joaos | Lavar o carro oficial | 26/12
bora, Carlos, terminar a pintura do posto até sexta | carlos | Terminar a pintura do posto | 01/01
diz pro Marcos correr com o inventário até dia 4 | marcos | Correr com o inventário | 04/01
pede pra Ana ir lá no posto do Trapiche ver a reclamação até terça | ana | Ir no posto do Trapiche ver a reclamação | 29/12
eu quero que o Carlos resolva o problema da rua esburacada até quinta | carlos | Resolver o problema da rua esburacada | 31/12
Carlos resolve o semáforo quebrado hoje | carlos | Resolver o semáforo quebrado | 26/12
Ana verifica a denúncia da clínica até segunda | ana | Verificar a denúncia da clínica | 28/12
Rita compra copos descartáveis até amanhã | rita | Comprar copos descartáveis | 27/12
Marcos envia as fotos do galpão até quarta | marcos | Enviar as fotos do galpão | 30/12
João Pedro manda a minuta do contrato até sexta | joaop | Mandar a minuta do contrato | 01/01
João Silva troca o óleo da van até dia 3 | joaos | Trocar o óleo da van | 03/01
Ana faça o relatório da dengue até dia 4 | ana | Fazer o relatório da dengue | 04/01
Carlos veja a infiltração do teatro até terça | carlos | Ver a infiltração do teatro | 29/12
Rita prepare o lanche do conselho para quarta | rita | Preparar o lanche do conselho | 30/12
Marcos leve os cavaletes para a avenida amanhã | marcos | Levar os cavaletes para a avenida | 27/12
João Pedro confira a proposta da gráfica até segunda | joaop | Conferir a proposta da gráfica | 28/12
Ana, vai no hospital universitário buscar os laudos amanhã | ana | Ir no hospital universitário buscar os laudos | 27/12
Carlos, põe uma placa no buraco da rua 10 hoje | carlos | Pôr uma placa no buraco da rua 10 | 26/12
Rita, traz as notas do mercado até segunda | rita | Trazer as notas do mercado | 28/12
Marcos, vê se tem lona no depósito hoje | marcos | Ver se tem lona no depósito | 26/12
João Silva, passa na oficina e pega o orçamento da Kombi até terça | joaos | Passar na oficina e pegar o orçamento da Kombi | 29/12
quero o Carlos na obra da ponte amanhã cedo | carlos | Ir à obra da ponte | 27/12
quem pode ver isso é a Ana: falta de seringa no posto, até segunda | ana | Falta de seringa no posto | 28/12
isso é com o Carlos, arrumar a cerca do parque até dia 8 | carlos | Arrumar a cerca do parque | 08/01
bota aí: Marcos, comprar corda até quarta | marcos | Comprar corda | 30/12
anota aí, Ana tem que renovar o contrato do laboratório até 31 de janeiro | ana | Renovar o contrato do laboratório | 31/01
Timi, tarefa: Rita, revisar as receitas até dia 14 | rita | Revisar as receitas | 14/01
olha, a Rita vai ter que substituir a nutricionista até segunda | rita | Substituir a nutricionista | 28/12
então pede pro João Pedro parar o pagamento da empresa hoje | joaop | Parar o pagamento da empresa | 26/12
é o seguinte, o Marcos precisa entregar o rádio da guarda até amanhã | marcos | Entregar o rádio da guarda | 27/12
manda o Carlos lá na escola do Village consertar a pia até quarta | carlos | Consertar a pia na escola do Village | 30/12`,
  'Com detalhe, hora e prioridade': `
Ana, comprar 300 seringas para o posto do Prado até dia 5 às 10h | ana | Comprar 300 seringas para o posto do Prado | 05/01 10
pede pro Carlos fechar a rua do Livramento no dia 31 às 14h | carlos | Fechar a rua do Livramento | 31/12 14
Rita, entregar 80 lanches na escola do Farol segunda às 9h30 | rita | Entregar 80 lanches na escola do Farol | 28/12 9:30
Marcos, instalar 12 ventiladores no CRAS até 18/01/2027 | marcos | Instalar 12 ventiladores no CRAS | 18/01
João Silva, buscar o palestrante na rodoviária quarta às 7 da manhã | joaos | Buscar o palestrante na rodoviária | 30/12 7
João Pedro, enviar o contrato 45 para assinatura até amanhã ao meio-dia | joaop | Enviar o contrato 45 para assinatura | 27/12 12
Ana, com prioridade média, revisar a escala da UPA até quinta | ana | Revisar a escala da UPA | 31/12 | m
Carlos, prioridade alta, escorar o muro da escola hoje | carlos | Escorar o muro da escola | 26/12 | u
é urgente, pede pra Rita trocar o fornecedor de carne até segunda | rita | Trocar o fornecedor de carne | 28/12 | u
Marcos, imediatamente, mandar o gerador para o hospital | marcos | Mandar o gerador para o hospital | | u
Ana, ligar às 8h de segunda para a central de vagas | ana | Ligar para a central de vagas | 28/12 8
pede pra Rita, até as 15h de amanhã, enviar o número de refeições | rita | Enviar o número de refeições | 27/12 15
até sexta, Carlos, entregar o projeto da passarela | carlos | Entregar o projeto da passarela | 01/01
amanhã às 10h o Marcos tem que receber o caminhão de móveis | marcos | Receber o caminhão de móveis | 27/12 10
segunda-feira a Ana precisa abrir o posto novo às 7h | ana | Abrir o posto novo | 28/12 7
até o dia 20 de janeiro quero que o João Pedro entregue o plano de compras | joaop | Entregar o plano de compras | 20/01
para hoje: Rita, confirmar a entrega do gás | rita | Confirmar a entrega do gás | 26/12
hoje ainda, Carlos, verificar a queda de energia no terminal | carlos | Verificar a queda de energia no terminal | 26/12
em 15 dias a Ana tem que apresentar o plano da raiva animal | ana | Apresentar o plano da raiva animal | 10/01
daqui a 3 dias o Marcos deve entregar as fardas | marcos | Entregar as fardas | 29/12
Carlos, consertar o bueiro da rua A em 48 horas | carlos | Consertar o bueiro da rua A | 28/12
Ana, fazer a busca ativa das crianças sem vacina na semana que vem | ana | Fazer a busca ativa das crianças sem vacina | 08/01
João Silva, consertar o freio do ônibus 12 antes de segunda | joaos | Consertar o freio do ônibus 12 | 27/12
Rita, preparar o cardápio sem glúten para o mês que vem até dia 29 | rita | Preparar o cardápio sem glúten para o mês que vem | 29/12
Marcos, prazo de 5 dias úteis para trocar as lâmpadas do arquivo | marcos | Trocar as lâmpadas do arquivo | 01/01
pede pro Carlos trocar a bomba d'água, prazo dia 8 | carlos | Trocar a bomba d'água | 08/01
Ana, prazo até quarta, listar os postos sem dentista | ana | Listar os postos sem dentista | 30/12
Rita, comprar panelas novas, prazo: 12/01 | rita | Comprar panelas novas | 12/01
João Pedro, renovar o contrato do som. Prazo sexta. | joaop | Renovar o contrato do som | 01/01
Carlos, refazer a pintura da ciclovia. É urgente. | carlos | Refazer a pintura da ciclovia | | u
Marcos, comprar 20 galões de tinta. Até quinta. | marcos | Comprar 20 galões de tinta | 31/12
Ana, sem urgência, organizar as fichas antigas até março | ana | Organizar as fichas antigas | 31/03
Rita, até o fim do dia, mandar a foto do cardápio | rita | Mandar a foto do cardápio | 26/12
Carlos, até o final da semana, medir a quadra do Salvador Lyra | carlos | Medir a quadra do Salvador Lyra | 01/01
João Silva, no primeiro dia útil de janeiro, emplacar os carros novos | joaos | Emplacar os carros novos | 04/01
Ana, conferir as 14 geladeiras dos postos, uma por uma, até dia 9 | ana | Conferir as 14 geladeiras dos postos, uma por uma | 09/01
Marcos, levar mesa, cadeira e som para a praça Deodoro amanhã às 15 horas | marcos | Levar mesa, cadeira e som para a praça Deodoro | 27/12 15
Rita, ver leite, ovos e pão da creche São José até segunda | rita | Ver leite, ovos e pão da creche São José | 28/12
Carlos, tapar buraco na rua Augusta, número 120, até terça | carlos | Tapar buraco na rua Augusta, número 120 | 29/12
João Pedro, responder a empresa Alfa e Beta até dia 6 | joaop | Responder a empresa Alfa e Beta | 06/01`,
  'Em forma de pergunta': `
você pode pedir pro Carlos ver o alagamento da feira hoje? | carlos | Ver o alagamento da feira | 26/12
dá para a Ana conferir o aparelho de pressão do posto até quarta? | ana | Conferir o aparelho de pressão do posto | 30/12
dá pra pedir pro Marcos trazer o quadro branco amanhã? | marcos | Trazer o quadro branco | 27/12
será que dá pra Rita ver o pão estragado da escola hoje? | rita | Ver o pão estragado da escola | 26/12
o João Pedro consegue mandar os três orçamentos até sexta? | joaop | Mandar os três orçamentos | 01/01
Carlos, tem como você tirar a areia da ciclovia até segunda? | carlos | Tirar a areia da ciclovia | 28/12
Ana, consegue atender a comunidade do Flexal amanhã? | ana | Atender a comunidade do Flexal | 27/12
Marcos, pode deixar o auditório pronto até 14h? | marcos | Deixar o auditório pronto | 26/12 14
Rita, poderia fazer o pedido do gás até terça? | rita | Fazer o pedido do gás | 29/12
João Silva, você poderia levar os documentos ao fórum segunda? | joaos | Levar os documentos ao fórum | 28/12
posso pedir para a Ana fazer o teste da água do poço até dia 7? | ana | Fazer o teste da água do poço | 07/01
consegue mandar o Carlos fechar o vazamento da rua 15 agora? | carlos | Fechar o vazamento da rua 15 | 26/12
pode criar uma tarefa pro Marcos trocar a toalha das mesas até quinta? | marcos | Trocar a toalha das mesas | 31/12
Timi, tem como você mandar a Rita comprar café até segunda? | rita | Comprar café | 28/12
a Ana poderia avaliar o laudo do poço até dia 11? | ana | Avaliar o laudo do poço | 11/01
o Carlos poderia soldar o portão da creche até sexta? | carlos | Soldar o portão da creche | 01/01
é possível a Rita enviar o plano da cozinha até quarta? | rita | Enviar o plano da cozinha | 30/12
que tal o Marcos organizar as doações até terça? | marcos | Organizar as doações | 29/12
e se a Ana fizesse uma visita ao abrigo até quinta? | ana | Fazer uma visita ao abrigo | 31/12
podemos pedir ao João Pedro para rever a multa da empresa até dia 8? | joaop | Rever a multa da empresa | 08/01
vamos pedir pro Carlos arrumar a rampa da biblioteca até 12/01? | carlos | Arrumar a rampa da biblioteca | 12/01
Ana, tudo bem? Pode ver a denúncia do canil até segunda? | ana | Ver a denúncia do canil | 28/12
bom dia, a Rita pode me mandar o saldo da merenda até amanhã? | rita | Mandar o saldo da merenda | 27/12
Marcos, quando puder, trocar o relógio da recepção? | marcos | Trocar o relógio da recepção |
teria como o João Silva emprestar um carro para a vigilância amanhã? | joaos | Emprestar um carro para a vigilância | 27/12
você me ajuda a pedir pro Carlos o conserto do ralo do banheiro até quarta? | carlos | Conserto do ralo do banheiro | 30/12
a Helena consegue abrir a escola no sábado às 8h? | edu | Abrir a escola | 02/01 8
Carlos e Ana conseguem vistoriar o prédio antigo até segunda? | carlos,ana | Vistoriar o prédio antigo | 28/12
quero pedir uma coisa pra Ana: verificar o cheiro forte no laboratório hoje | ana | Verificar o cheiro forte no laboratório | 26/12
posso passar uma tarefa pro Marcos? Contar as bandeiras até dia 6 | marcos | Contar as bandeiras | 06/01`,
}
/** Os que não são comando: [frase, o que tem de sair]. */
const em = (q, t = '') => ({ formato: q, titulo: t })
export const OUTROS = {
  'Tarefas para mim mesmo': [
    ['me lembra de ligar para o prefeito amanhã às 9h', em('lembrete', /^Ligar para o prefeito/)], ['me lembre de levar o relatório segunda', em('lembrete', 'Levar o relatório')], ['não deixa eu esquecer do aniversário da Rita dia 3', em('lembrete', /anivers[áa]rio da Rita/i)], ['cria um lembrete para renovar a CNH dia 10', em('lembrete', 'Renovar a CNH')], ['lembrete: pagar o boleto terça', em('lembrete', 'Pagar o boleto')],
    ['anota pra mim comprar remédio hoje', em('lembrete', 'Comprar remédio')], ['preciso lembrar de assinar as férias da Ana até quarta', em('lembrete', /^Assinar as férias da Ana/)], ['me avisa segunda de cobrar o fornecedor', em('lembrete', 'Cobrar o fornecedor')], ['quero ser lembrado de visitar a creche dia 7', em('lembrete', 'Visitar a creche')], ['tarefa para mim: revisar o discurso amanhã', em('lembrete', 'Revisar o discurso')],
    ['cria uma tarefa pra mim: estudar a lei orgânica até sexta', em('lembrete', 'Estudar a lei orgânica')], ['me lembra do almoço com o vereador quinta ao meio-dia', em('lembrete', /almoço com o vereador/i)], ['bota na minha agenda a consulta do dentista dia 12 às 15h', em('lembrete', /consulta do dentista/i)], ['lembrar de trocar a senha do e-mail amanhã', em('lembrete', /^Trocar a senha/)], ['me lembra daqui a 2 dias de ligar para a gráfica', em('lembrete', 'Ligar para a gráfica')],
  ],
  'Acompanhar um serviço ou obra': [
    ['monitorar a limpeza das praias com o Carlos até 31 de janeiro', em('monitoramento', 'Limpeza das praias')], ['cria um monitoramento do estoque de insulina com a Ana até março', em('monitoramento', 'Estoque de insulina')], ['quero monitorar a fila das creches com a Rita até fevereiro', em('monitoramento', 'Fila das creches')], ['Ana, monitorar os casos de dengue no Vergel até 15/02', em('monitoramento', 'Casos de dengue no Vergel')], ['acompanhar a entrega dos ônibus com o João Silva até dia 30', em('monitoramento', 'Entrega dos ônibus')],
    ['cria uma obra: calçamento da rua do Campo, com o Carlos, até 30 de abril', em('obra', 'Calçamento da rua do Campo')], ['nova obra da escola do Graciliano com o Carlos até 20/06/2027', em('obra', 'Escola do Graciliano')], ['obra do posto da Ponta Grossa, responsável Carlos, até maio', em('obra', 'Posto da Ponta Grossa')], ['abre uma obra para a cobertura da quadra com o Carlos até 10/03', em('obra', 'Cobertura da quadra')], ['quero começar a construção da creche do Eustáquio com o Carlos até julho', em('obra', /creche do Eustáquio/)],
  ],
  'Tarefa que vira reunião': [
    ['marca uma reunião com a Ana segunda às 9h sobre a dengue', em('reuniao', 'Dengue')], ['chama o Carlos e o Marcos para uma reunião amanhã às 14h', em('reuniao')], ['preciso me reunir com a Rita quarta às 10h', em('reuniao')], ['agenda com o João Pedro terça às 15h para falar do edital', em('reuniao', /edital/i)], ['convoca a equipe da Ana para reunião dia 5 às 8h', em('reuniao')],
    ['quero conversar com o Marcos amanhã às 11h', em('reuniao')], ['reunião com Ana, Carlos e Rita quinta às 16h no gabinete', em('reuniao')], ['marcar reunião online com a Helena dia 7 às 9h', em('reuniao')], ['você pode marcar uma reunião com o João Silva segunda às 8h sobre os carros?', em('reuniao', 'Carros')], ['reunião de emergência com o Carlos hoje às 17h', em('reuniao')],
  ],
  'Mexer numa tarefa que já existe': [
    ['cobra o Carlos do mutirão', 'cobrar'], ['pede uma posição do mutirão para o Carlos', 'cobrar'], ['cobre o Marcos pelo telhado', 'cobrar'], ['cobra tudo que está atrasado', 'cobrar'], ['Timi, dá uma cobrada no Carlos', 'cobrar'],
    ['aprova o prazo do telhado', 'aprovar_prazo'], ['pode dar mais prazo para o telhado', /^(?:aprovar_)?prazo$/], ['não aprova o prazo do telhado', 'negar_prazo'], ['nega o pedido de prazo do Marcos', 'negar_prazo'], ['aceita o prazo que o Marcos pediu', 'aprovar_prazo'],
    ['conclui a frota', 'concluir'], ['já revisei a frota', 'concluir'], ['pode fechar o ofício do Ministério Público', 'concluir'], ['dá baixa no ofício', 'concluir'], ['terminei o ofício do Ministério', 'concluir'],
    ['reabre as cadeiras', 'reabrir'], ['a compra das cadeiras não acabou, reabre', 'reabrir'], ['apaga o comando do estoque de vacinas', 'excluir'], ['exclui o telhado da escola', 'excluir'], ['cancela o comando do telhado', /excluir|encerrar/],
    ['passa o mutirão para a Rita', 'passar'], ['transfere a frota para o João Silva', 'passar'], ['o Marcos não vai dar conta do telhado, passa para o Carlos', 'passar'], ['pede apoio do João Silva na frota', /apoio|passar/], ['chama a Rita para ajudar no mutirão', /apoio|passar/],
    ['comenta no mutirão que a chuva atrapalhou', 'comentar'], ['escreve no telhado: falta a escada', 'comentar'], ['responde no ofício que segue amanhã', 'comentar'], ['dá ciência no ofício', 'ciencia'], ['estou ciente do ofício', 'ciencia'],
    ['muda o prazo do estoque de vacinas para dia 5', /editar|prazo/], ['adia o mutirão para sexta', /editar|prazo/], ['deixa o mutirão como urgente', /editar|nivel/], ['pede mais prazo na frota até dia 8', 'prazo'], ['preciso de mais 3 dias para a frota', 'prazo'],
  ],
}
