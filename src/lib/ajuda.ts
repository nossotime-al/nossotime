/*
 * Ajuda "?" (dono 07/12, Modelo A): cada cartão e função tem um "?" que abre um balão ao lado explicando.
 * Os textos foram aprovados pelo dono no documento "Textos da ajuda (?)". Mudou lá, muda aqui.
 */
import { AJUDA_G1 } from './ajuda/g1'
import { AJUDA_G2 } from './ajuda/g2'
import { AJUDA_G3 } from './ajuda/g3'
import { AJUDA_G4 } from './ajuda/g4'
import { AJUDA_G5 } from './ajuda/g5'
import { AJUDA_G6 } from './ajuda/g6'
import { AJUDA_G7 } from './ajuda/g7'
export const AJUDA: Record<string, string> = {
  // "?" dos botões principais de cada tela (dono 27/12, "coloca nos principais"), um arquivo por parte do app
  ...AJUDA_G1, ...AJUDA_G2, ...AJUDA_G3, ...AJUDA_G4, ...AJUDA_G5, ...AJUDA_G6, ...AJUDA_G7,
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
  formato: 'Comando: uma entrega com prazo. Monitoramento: um trabalho dividido em etapas; quem recebe conclui cada uma com uma foto ou uma frase. Obra: um monitoramento com local e fotos. Lembrete: uma anotação de trabalho só sua, sem ninguém marcado.',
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
