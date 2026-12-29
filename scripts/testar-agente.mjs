// Frases do dia a dia no agente de regras (dono 27/12): o que ele tem de entender sozinho, o que tem de passar para o Muse, e o que não pode errar.
// Pessoas e cartões inventados; não toca no banco nem na internet. Rodar: node scripts/testar-agente.mjs (as travas também rodam).
import { readFileSync, writeFileSync } from 'node:fs'
import { acoes, ajustarFicha, doManual, entender, MANUAL, naoEntendi, sobreQuem, voltaAoAssunto } from './agente-carregar.mjs'
import { conferirManual } from './testar-manual.mjs'
import { conferirCalma } from './testar-calma.mjs'

const D = 864e5, H = 3600e3
/** sábado, 26/12/2026, 10h em Maceió */
export const AGORA = Date.UTC(2026, 11, 26, 13)
const em = (dia, h = 18, m = 0) => { const [d, mm, a] = dia.split('/').map(Number); return Date.UTC(a ?? 2026, mm - 1, d, h + 3, m) }
const p = (id, nome, mais = {}) => ({ id, nome, tipo: 'setor', ativo: true, setor_nome: '', ...mais })
const eu = p('eu', 'Paulo Mendes', { tipo: 'secretario' })
const membros = [eu, p('ana', 'Ana Souza', { setor_nome: 'Vigilância' }), p('carlos', 'Carlos Lima', { setor_nome: 'Obras' }), p('marcos', 'Marcos Dias', { setor_nome: 'Almoxarifado', usuario: 'marcosd' }), p('rita', 'Rita Alves', { setor_nome: 'Merenda' }), p('joaos', 'João Silva', { setor_nome: 'Frota' }), p('joaop', 'João Pedro Rocha', { setor_nome: 'Compras' })]
const possiveis = [...membros.slice(1), p('edu', 'Helena Costa', { tipo: 'secretario', org: 'o2', org_nome: 'Secretaria de Educação' })]
const item = (id, titulo, prazo, criador, com, mais = {}) => ({ id, titulo, prazo, criador, criador_nome: membros.find((m) => m.id === criador).nome, criador_assinatura: '', criado_em: AGORA - 9 * D, tipo: 'comando', formato: 'simples', nivel: 'normal', status: 'aberto', responsavel: com, responsavel_nome: membros.find((m) => m.id === com).nome, participantes: { [com]: { nome: membros.find((m) => m.id === com).nome, papel: 'destino', em: 0, adicionado_por: criador } }, ...mais })
const itens = [
  item('mutirao', 'Mutirão de limpeza', AGORA - 2 * D, 'eu', 'carlos'), item('vacina', 'Levantar o estoque de vacinas', AGORA + 3 * D, 'eu', 'ana', { nivel: 'urgente' }),
  item('telhado', 'Consertar o telhado da escola', AGORA - D, 'eu', 'marcos', { pedido_prazo: { uid: 'marcos', nome: 'Marcos', para: AGORA + 5 * D, de: AGORA - D, em: AGORA, motivo: 'chuva' } }), item('creche', 'Reforma da creche Ana Maria', AGORA + 20 * D, 'eu', 'carlos', { formato: 'monitoramento' }),
  item('oficio', 'Responder ao ofício do Ministério Público', AGORA + 4 * H, 'ana', 'eu'), item('frota', 'Revisar a frota', AGORA + 6 * D, 'rita', 'eu', { ciencias: { eu: { nome: 'Paulo', em: 1 } } }),
  item('cadeiras', 'Comprar cadeiras', AGORA - 3 * D, 'eu', 'rita', { status: 'resolvido', fechamento: { uid: 'rita', nome: 'Rita Alves', em: AGORA - 2 * D, texto: 'Entregues 40 cadeiras' } }),
]
const reuniao = (id, assunto, quando, criador, parts, mais = {}) => ({ id, assunto, quando, criador, criador_nome: membros.find((m) => m.id === criador).nome, criador_tipo: 'setor', criada_em: 0, status: 'agendada', participantes: Object.fromEntries(parts.map(([k, s]) => [k, { nome: k, status: s }])), ...mais })
const reunioes = [reuniao('merenda', 'Merenda escolar', em('28/12', 9), 'eu', [['rita', 'aceito']]), reuniao('orcam', 'Orçamento 2027', em('29/12', 14), 'ana', [['eu', 'convidado']], { local: 'Sala 2' })]
const vida = { eu, itens, reunioes, membros, online: new Set(['ana', 'rita']), abertos: [{ id: 'l1', titulo: 'Ligar para o Conselho', prioridade: 'normal', data: AGORA, criado_em: 0 }], conversas: [{ par: 'x', outro: 'ana', nome: 'Ana Souza', em: AGORA, lida: false }], avisos: [], fixados: [], ferias: {} }
const cores = [['marinho', 'Meia-noite e ouro (padrão)'], ['vinho', 'Vinho e areia'], ['mata', 'Verde mata e dourado']].map(([id, titulo]) => ({ id, titulo }))
const fechado = (i) => i.status === 'resolvido'
/** o mesmo sentido das regras de src/lib/acoesTimi.ts, resumido */
const pode = (a, i) => a === 'reabrir' ? fechado(i) : a === 'excluir' ? i.criador === 'eu' : fechado(i) ? false : a === 'cobrar' ? i.prazo < AGORA && i.criador === 'eu' : a === 'ciencia' ? Boolean(i.participantes.eu) && !i.ciencias?.eu : a === 'iniciar' ? Boolean(i.participantes.eu) : /_prazo$/.test(a) ? Boolean(i.pedido_prazo) : a === 'registrar' ? i.formato !== 'simples' : /_apoio$/.test(a) ? false : true
export const base = { vida, possiveis, cria: true, podeObra: true, nomeTipo: 'Comando', cores, pode, ultimos: [], agora: AGORA }
/** Servidor(a) como o app monta (dono 27/12 21h33): usa tudo o que o Timi faz, cria também; obra e cobrar continuam só de chefe. */
export const SERVIDOR = { cria: true, podeObra: false, nomeTipo: 'Tarefa', vida: { ...vida, eu: { ...eu, tipo: 'setor' } } }

const MUSE = null
/** [frase, o que tem de sair, contexto a mais]. Só os campos escritos são conferidos; /regex/ confere o texto. */
export const CASOS = [
  // das rodadas de conferência de 27/12, com frases que ele nunca tinha visto
  ['Ana, você pode ver o estoque de soro até terça?', { formato: 'simples', pessoas: ['ana'], titulo: 'Ver o estoque de soro' }],
  ['quero um relatório da Ana sobre vacinas até sexta', { formato: 'simples', pessoas: ['ana'], titulo: 'Enviar um relatório sobre vacinas', prazo: em('1/1/2027') }],
  ['quero falar com a Ana amanhã', { formato: 'reuniao', pessoas: ['ana'] }],
  ['agenda reunião geral com Carlos e Marcos terça 9 horas no gabinete', { formato: 'reuniao', pessoas: ['carlos', 'marcos'] }],
  ['não me deixa esquecer da consulta dia 3', { formato: 'lembrete', titulo: 'Consulta' }],
  ['cobra todo mundo que está atrasado', { formato: 'acao', acao: 'cobrar', itens: ['mutirao', 'telhado'], descricao: '' }],
  ['dou ciência em tudo', { formato: 'acao', acao: 'ciencia', itens: ['oficio'] }],
  ['não aceito o prazo do telhado', { formato: 'acao', acao: 'negar_prazo', itens: ['telhado'] }],
  ['ofício resolvido', { formato: 'acao', acao: 'concluir', itens: ['oficio'] }],
  ['fala com a Rita que a merenda chegou', { formato: 'acao', acao: 'mensagem', pessoas: ['rita'] }],
  ['o Carlos já concluiu o mutirão?', { formato: 'resposta', itens: ['mutirao'] }],
  ['como faço uma reunião?', { formato: 'resposta' }],
  // criar comando
  ['Ana, levantar o estoque de vacinas até sexta', { formato: 'simples', pessoas: ['ana'], titulo: 'Levantar o estoque de vacinas', prazo: em('1/1/2027') }],
  ['Pede para a Ana levantar o estoque de vacinas dos postos até sexta-feira às 18 horas, é urgente.', { formato: 'simples', pessoas: ['ana'], titulo: 'Levantar o estoque de vacinas dos postos', nivel: 'urgente', prazo: em('1/1/2027') }],
  ['manda o Carlos resolver o mutirão do Benedito Bentes amanhã', { formato: 'simples', pessoas: ['carlos'], titulo: 'Resolver o mutirão do Benedito Bentes', prazo: em('27/12') }],
  ['cria um comando para o Carlos e a Ana visitar as escolas até dia 30', { formato: 'simples', pessoas: ['carlos', 'ana'], titulo: 'Visitar as escolas', prazo: em('30/12') }],
  ['cria um comando para levantar os contratos vencidos em 5 dias', { formato: 'simples', pessoas: [], titulo: 'Levantar os contratos vencidos', prazo: em('31/12') }],
  ['quero que o Marcos faça o inventário do almoxarifado em 3 dias úteis', { formato: 'simples', pessoas: ['marcos'], titulo: 'Fazer o inventário do almoxarifado', prazo: em('30/12') }],
  ['@marcosd, entregar as chaves hoje', { formato: 'simples', pessoas: ['marcos'], titulo: 'Entregar as chaves', prazo: em('26/12') }],
  ['pede ao secretário de Educação para enviar a lista de alunos até 10/01', { formato: 'simples', pessoas: ['edu'], titulo: 'Enviar a lista de alunos', prazo: em('10/1/2027') }],
  ['pede pro chefe do almoxarifado contar as cadeiras até segunda', { formato: 'simples', pessoas: ['marcos'], titulo: 'Contar as cadeiras', prazo: em('28/12') }],
  ['Carlos precisa entregar o relatório da Ana até quarta', { formato: 'simples', pessoas: ['carlos'], titulo: 'Entregar o relatório da Ana', prazo: em('30/12') }],
  ['bom dia Timi, pede pra Rita revisar o cardápio de sexta até quinta', { formato: 'simples', pessoas: ['rita'], titulo: 'Revisar o cardápio de sexta', prazo: em('31/12') }],
  ['pede pro João ver os carros', { formato: 'resposta', resposta: /João Silva[\s\S]*João Pedro/ }], ['pede pro João Pedro ver as notas', { formato: 'simples', pessoas: ['joaop'], titulo: 'Ver as notas' }],
  ['novo comando', { formato: 'resposta', resposta: /Para quem/ }],
  // monitoramento e obra (dono 27/12: viraram meta; o Timi explica e não monta)
  ['monitorar a pintura do posto central, com o Carlos, até dia 30', { formato: 'resposta', resposta: /^Monitoramento agora é meta/ }],
  ['cria um monitoramento da vacinação nas escolas com a Ana até março', { formato: 'resposta', resposta: /^Monitoramento agora é meta/ }],
  ['obra da praça do Jacintinho, com o Carlos, até 15 de março', { formato: 'resposta', resposta: /^Monitoramento agora é meta/ }],
  // reunião
  ['Marca uma reunião com a Rita amanhã às 10h sobre a merenda', { formato: 'reuniao', pessoas: ['rita'], titulo: 'Merenda', prazo: em('27/12', 10) }],
  ['marca reunião com Ana e Carlos na quinta às 3 da tarde na sala 2 sobre volta às aulas', { formato: 'reuniao', pessoas: ['ana', 'carlos'], titulo: 'Volta às aulas', prazo: em('31/12', 15), local: 'Sala 2' }],
  ['agenda uma reunião com a Ana', { formato: 'resposta', resposta: /Para que dia/ }], ['reunião com o Zé amanhã às 9h', MUSE],
  // lembrete
  ['me lembre de ligar para o Conselho na terça', { formato: 'lembrete', titulo: 'Ligar para o Conselho', prazo: em('29/12', 9) }], ['me lembra de assinar o contrato amanhã às 15h', { formato: 'lembrete', titulo: 'Assinar o contrato, às 15:00' }],
  ['não me deixe esquecer de pagar a conta', { formato: 'lembrete', titulo: 'Pagar a conta' }],
  // agir no que existe
  ['cobra o Carlos', { formato: 'acao', acao: 'cobrar', itens: ['mutirao'] }], ['cobra o Carlos do mutirão', { formato: 'acao', acao: 'cobrar', itens: ['mutirao'] }], ['cobra todos os atrasados', { formato: 'acao', acao: 'cobrar', itens: ['mutirao', 'telhado'] }],
  ['cobra', { formato: 'resposta', resposta: /Qual deles/, itens: ['mutirao', 'telhado'] }], ['cobra a Ana', { formato: 'resposta', resposta: /não tem nada atrasado/ }],
  ['dá ciência em tudo que chegou', { formato: 'acao', acao: 'ciencia', itens: ['oficio'] }], ['conclui o ofício do Ministério Público: resposta enviada', { formato: 'acao', acao: 'concluir', itens: ['oficio'], descricao: 'Resposta enviada' }],
  ['cancela o mutirão porque choveu muito', { formato: 'acao', acao: 'encerrar', itens: ['mutirao'], descricao: 'Choveu muito' }], ['começa a frota', { formato: 'acao', acao: 'iniciar', itens: ['frota'] }],
  ['comenta no mutirão que o caminhão já chegou', { formato: 'acao', acao: 'comentar', itens: ['mutirao'], descricao: 'O caminhão já chegou' }], ['registra na reforma da creche que o piso ficou pronto', { formato: 'acao', acao: 'registrar', itens: ['creche'], descricao: 'O piso ficou pronto' }],
  ['passa o telhado para a Rita', { formato: 'acao', acao: 'passar', itens: ['telhado'], pessoas: ['rita'] }], ['pede ajuda da Rita no mutirão', { formato: 'acao', acao: 'apoio', itens: ['mutirao'], pessoas: ['rita'] }],
  ['muda o prazo do mutirão para sexta', { formato: 'acao', acao: 'prazo', itens: ['mutirao'], prazo: em('1/1/2027') }], ['dá mais 5 dias para o telhado', { formato: 'acao', acao: 'prazo', itens: ['telhado'], prazo: AGORA + 5 * D }], ['pede mais prazo no ofício até quarta porque falta documento', { formato: 'acao', acao: 'prazo', itens: ['oficio'], prazo: em('30/12'), descricao: 'Falta documento' }],
  ['pedir etapas no ofício: levantar os dados; escrever a resposta', { formato: 'acao', acao: 'pedir_etapas', itens: ['oficio'], descricao: 'Levantar os dados; escrever a resposta' }], ['quero fazer em etapas o ofício', { formato: 'acao', acao: 'pedir_etapas', itens: ['oficio'] }],
  ['quero fazer o ofício em etapas', { formato: 'acao', acao: 'pedir_etapas', itens: ['oficio'] }], ['Carlos, fazer o relatório em etapas até sexta', { formato: 'simples' }],
  ['aprova as etapas do mutirão', { formato: 'acao', acao: 'aprovar_etapas', itens: ['mutirao'] }], ['nega as etapas do mutirão porque é urgente', { formato: 'acao', acao: 'negar_etapas', itens: ['mutirao'], descricao: 'É urgente' }],
  ['aprova o prazo do telhado', { formato: 'acao', acao: 'aprovar_prazo', itens: ['telhado'] }], ['nega o prazo do telhado porque já atrasou', { formato: 'acao', acao: 'negar_prazo', itens: ['telhado'], descricao: 'Já atrasou' }],
  ['coloca o mutirão como urgente', { formato: 'acao', acao: 'editar', itens: ['mutirao'], valor: 'nivel', nivel: 'urgente' }], ['muda o assunto do mutirão para Limpeza geral', { formato: 'acao', acao: 'editar', itens: ['mutirao'], titulo: 'Limpeza geral' }],
  ['monitora o mutirão', { formato: 'acao', acao: 'monitorar', itens: ['mutirao'] }], ['para de monitorar o mutirão', { formato: 'acao', acao: 'nao_monitorar', itens: ['mutirao'] }], ['reabre as cadeiras', { formato: 'acao', acao: 'reabrir', itens: ['cadeiras'] }], ['apaga o mutirão', { formato: 'acao', acao: 'excluir', itens: ['mutirao'] }],
  ['aceita o apoio', { formato: 'resposta', resposta: /Não há pedido de apoio/ }], ['aceita o apoio do mutirão', { formato: 'acao', acao: 'aceitar_apoio', itens: ['mutirao'] }], ['recusa o apoio do mutirão porque estou de férias', { formato: 'acao', acao: 'recusar_apoio', itens: ['mutirao'], descricao: 'Estou de férias' }],
  ['responde a cobrança dizendo que termino hoje', { formato: 'acao', acao: 'responder_cobranca', descricao: 'Termino hoje' }], ['cobra esse', { formato: 'acao', acao: 'cobrar', itens: ['telhado'] }, { ultimos: ['telhado'] }],
  ['manda mensagem para a Ana avisando que a reunião mudou', { formato: 'acao', acao: 'mensagem', pessoas: ['ana'], descricao: 'A reunião mudou' }], ['avisa o Marcos que o caminhão chega amanhã', { formato: 'acao', acao: 'mensagem', pessoas: ['marcos'], descricao: 'O caminhão chega amanhã' }],
  ['aceita a reunião do orçamento', { formato: 'acao', acao: 'reuniao_aceitar', itens: ['orcam'] }], ['recusa a reunião da Ana porque estarei viajando', { formato: 'acao', acao: 'reuniao_recusar', itens: ['orcam'], descricao: 'Estarei viajando' }],
  ['muda a reunião da merenda para quarta às 10h', { formato: 'acao', acao: 'reuniao_mudar', itens: ['merenda'], prazo: em('30/12', 10) }], ['muda a reunião da merenda para as 11h', { formato: 'acao', acao: 'reuniao_mudar', itens: ['merenda'], prazo: em('28/12', 11) }],
  ['cancela a reunião de segunda', { formato: 'acao', acao: 'reuniao_cancelar', itens: ['merenda'] }], ['convida o Carlos para a reunião da merenda', { formato: 'acao', acao: 'reuniao_convidar', itens: ['merenda'], pessoas: ['carlos'] }],
  ['marca o lembrete do Conselho como feito', { formato: 'acao', acao: 'lembrete_feito', itens: ['l1'] }], ['apaga o lembrete do Conselho', { formato: 'acao', acao: 'lembrete_apagar', itens: ['l1'] }],
  ['muda a cor para vinho', { formato: 'acao', acao: 'configurar', valor: 'cor:vinho' }], ['desliga o som', { formato: 'acao', valor: 'som:nao' }], ['liga as notificações', { formato: 'acao', valor: 'notificacoes' }], ['quero trocar minha senha', { formato: 'acao', valor: 'abrir:senha' }],
  ['vou entrar de férias de 5 a 20 de janeiro, a Ana fica no meu lugar', { formato: 'acao', valor: 'ferias:2027-01-05:2027-01-20', pessoas: ['ana'] }],
  // responder sobre os dados da pessoa
  ['o que está atrasado?', { formato: 'resposta', resposta: /2 atrasados que você mandou/, itens: ['mutirao', 'telhado'] }], ['quantos comandos eu tenho?', { formato: 'resposta', resposta: /2 em aberto com você e 4 em aberto que você mandou/ }], ['o que está com o Carlos?', { formato: 'resposta', resposta: /Com Carlos: 2 em aberto, 1 atrasado/, itens: ['mutirao', 'creche'] }],
  ['como está o mutirão?', { formato: 'resposta', resposta: /Está com Carlos Lima[\s\S]*atrasado/, itens: ['mutirao'] }], ['com quem está o telhado?', { formato: 'resposta', resposta: /Está com Marcos Dias/ }], ['quando vence o estoque de vacinas?', { formato: 'resposta', resposta: /Prazo: 29\/12/ }], ['cadê as cadeiras?', { formato: 'resposta', resposta: /Resolvido em 24\/12\/2026 por Rita: Entregues/ }],
  ['o que eu tenho para hoje?', { formato: 'resposta', resposta: /1 vence hoje/ }], ['me atualiza', { formato: 'resposta', resposta: /ciência/ }], ['quais são minhas reuniões?', { formato: 'resposta', resposta: /2 reuniões/, itens: ['merenda', 'orcam'] }], ['tenho reunião amanhã?', { formato: 'resposta', resposta: /não tem reunião amanhã/ }], ['qual minha próxima reunião?', { formato: 'resposta', resposta: /Merenda escolar/, itens: ['merenda'] }],
  ['quem está online?', { formato: 'resposta', resposta: /Ana e Rita/ }], ['meus lembretes', { formato: 'resposta', resposta: /Conselho/ }], ['quem me mandou comando?', { formato: 'resposta', resposta: /Ana Souza: 1/ }], ['o que vence essa semana?', { formato: 'resposta', itens: ['oficio'] }], ['tem comando sobre vacina?', { formato: 'resposta', itens: ['vacina'] }], ['tem mensagem nova?', { formato: 'resposta', resposta: /Ana Souza/ }], ['quais comandos urgentes?', { formato: 'resposta', itens: ['vacina'] }], ['o que foi concluído esta semana?', { formato: 'resposta', itens: ['cadeiras'] }],
  // explicar e ensinar
  ['o que é ciência?', { formato: 'resposta', resposta: /você viu o comando/ }], ['o que é um monitoramento?', { formato: 'resposta', resposta: /etapas/ }], ['para que serve o radar?', { formato: 'resposta', resposta: /acompanhar de perto/ }], ['como eu mando um comando?', { formato: 'resposta', resposta: /1\. Me diga para quem/ }], ['como faço para cobrar alguém?', { formato: 'resposta', resposta: /cobra o Carlos/ }], ['como marco uma reunião?', { formato: 'resposta', resposta: /Me diga o assunto/ }], ['como gero um relatório?', { formato: 'resposta', resposta: /Gerar relatório/ }], ['como peço mais prazo?', { formato: 'resposta', resposta: /data nova/ }],
  ['abre o chat', { formato: 'resposta', abrir: 'chat' }], ['oi', { formato: 'resposta', resposta: /Oi, Paulo/ }], ['o que você faz?', { formato: 'resposta', resposta: /assessor/ }],
  // o Muse entra: solto, comprido, dois pedidos, gente que não achei, sentido em dúvida
  ['não cobra o Carlos', MUSE], ['cobra o Carlos e marca uma reunião com a Ana', MUSE], ['pede para o Zé da oficina arrumar o carro', MUSE], ['acho que o pessoal está cansado, o que você sugere?', MUSE], ['toda segunda pede para a Ana mandar o balanço', MUSE], ['por que o Carlos atrasa tanto?', MUSE], ['qual a população de Maceió?', { formato: 'resposta', resposta: /Não achei esse dado/ }], ['escreve um discurso para a inauguração', { formato: 'resposta', resposta: /ainda não faço/ }], ['Ana mandou bem hoje', MUSE], ['o Carlos já resolveu o problema da chuva?', MUSE], ['como resolver a falta de médicos?', MUSE], ['cancela o contrato da empresa de lixo', MUSE], ['pede para a escola mandar a lista', MUSE], ['muda para quinta', MUSE, { comFicha: true }],
  // dono 27/12 21h33: o Servidor(a) usa tudo o que o Timi faz, sem exceção: monta tarefa, reunião e lembrete pela conversa
  ['cria uma tarefa para a Ana revisar o arquivo', { formato: 'simples', pessoas: ['ana'] }, SERVIDOR], ['me lembre de ligar na terça', { formato: 'lembrete' }, SERVIDOR], ['Ana, levantar o estoque até sexta', { formato: 'simples', pessoas: ['ana'], titulo: 'Levantar o estoque', prazo: em('1/1/2027') }, SERVIDOR],
  ['marca uma reunião com a Ana amanhã às 10h sobre a merenda', { formato: 'reuniao', pessoas: ['ana'], prazo: em('27/12', 10) }, SERVIDOR],
  // quem cria de antes (formulário fechado para quem não cria) continua respeitado
  ['cria uma tarefa para a Ana revisar o arquivo', { formato: 'resposta', abrir: 'formulario' }, { cria: false }],
]
/** Conversas de mais de uma volta: [falas da pessoa, o resultado da última]. */
/** Fotos do dono de 27/12 12h08 a 12h12: agenda, chefe e demandas do mês. [fala, resposta, itens, itens para acompanhar] */
export const AGENDA = [
  ...['Terça qual a minha agenda ?', 'agenda de terça', 'o que tem marcado pra mim na terça-feira', 'tô livre terça?', 'e na terça, o que tem?', 'dá uma olhada na minha agenda de terça'].map((f) => [f, /^Terça, 29\/12: 1 reunião\.$/, ['orcam'], ['vacina']]),
  ...['Qual a minha agenda hoje ?', 'Me conte meu dia hoje', 'me conta meu dia', 'O que preciso fazer hoje', 'agenda'].map((f) => [f, /^1 vence hoje/]),
  ...['Amanhã tem o que pra mim', 'Amanhã vou fazer o que ?', 'quais meus compromissos de amanhã', 'tenho alguma coisa amanhã?', 'oq tenho amanhã', 'como vai ser meu dia amanhã', 'estou livre amanhã de manhã?'].map((f) => [f, /^Você não tem nada marcado amanhã\.$/]),
  ['Essa semana', /^Esta semana: /], ['minha agenda da semana que vem', /^Na semana que vem: 2 reuniões/], ['minha agenda do mês', /^Este mês: 2 reuniões/], ['agenda de janeiro', /^Em janeiro: 1 prazo para você fazer/, ['frota'], ['creche']], ['minha agenda do mês que vem', /^No mês que vem: 1 prazo para você fazer/, ['frota'], ['creche']],
  ...['O que vou fazer nos próximos 15 dias ?', 'minha agenda dos próximos quinze dias', 'o que tenho na próxima quinzena'].map((f) => [f, /^Nos próximos 15 dias: 2 reuniões/]), ['minhas demandas dos próximos 15 dias', /^Nos próximos 15 dias/, ['oficio', 'frota', 'vacina']], ['o que vence nas próximas duas semanas?', /^Nas próximas 2 semanas/, ['oficio', 'frota', 'vacina']], ['minha agenda dos próximos dias', /^Nos próximos 7 dias:/], ['Qual a pendência de hoje', /^1 vence hoje com você/, ['oficio']],
  ...['Quais as minhas demandas do mês ?', 'demandas deste mês', 'o que vence este mês?'].map((f) => [f, /^Este mês: 1 com você e 3 que você mandou/, ['oficio', 'mutirao', 'telhado', 'vacina']]), ['demandas do mês que vem', /^No mês que vem/, ['frota', 'creche']], ['minhas tarefas desta semana', /^Esta semana/, ['oficio', 'mutirao', 'telhado']], ['quais minhas demandas', /em aberto/, ['oficio', 'frota', 'mutirao', 'telhado', 'vacina', 'creche']],
  ...['O que é o chefe me mandou?', 'o que o chefe me mandou', 'chefe mandou o que', 'o que o prefeito quer de mim'].map((f) => [f, /^Nada do (?:chefe|gabinete) em aberto com você\. De outras pessoas, 2/]), ...['Quem me mandou convite de reuniões?', 'quem me chamou pra reunião'].map((f) => [f, /^Ana Souza: 1 reunião\nFalta a sua resposta em 1/, ['orcam']]), ...['Quem me enviou comando ?', 'quem me mandou comandos?', 'quem me pediu tarefa'].map((f) => [f, /^Ana Souza: 1\nRita Alves: 1/]), ['O que o Paulão me mandou ?', /^Não achei nada em aberto de Paulao com você/], ['o que a Ana me mandou?', /^Ana mandou 1/, ['oficio']],
  ['o que me mandaram', /^Mandaram para você 2/, ['oficio', 'frota']],
]
/** Parecem agenda, mas não são: continuam pedido, ou assunto de outra regra. */
export const NAO_E_AGENDA = ['agenda reunião com a Ana amanhã às 10h', 'Ana, montar a agenda da semana até sexta', 'Carlos, me manda o que o chefe pediu até sexta', 'que dia é hoje?', 'cancela minha agenda de amanhã', 'amanhã', 'qual a agenda do hospital amanhã']
export const CONVERSAS = [
  [['Comigo é Nalva no gabinete as 15h no dia 27/01'], { formato: 'reuniao', local: 'Gabinete', prazo: em('27/1/2027', 15), duvida: /Não achei Nalva/ }], [['Ana e Carlos amanhã às 10h'], { formato: 'reuniao', pessoas: ['ana', 'carlos'], prazo: em('27/12', 10) }],
  // dono 27/12 1h51: depois da pergunta do Timi, a fala seguinte é a resposta dela. Nalva não está na lista de propósito
  [['Crie uma reunião', 'Comigo é Nalva no gabinete as 15h no dia 27/01'], { formato: 'reuniao', pessoas: [], local: 'Gabinete', prazo: em('27/1/2027', 15), duvida: /Não achei Nalva/ }],
  [['Crie uma reunião', 'Comigo é Rita no gabinete as 15h no dia 27/01'], { formato: 'reuniao', pessoas: ['rita'], local: 'Gabinete', prazo: em('27/1/2027', 15), titulo: 'Reunião com Rita' }],
  [['Crie uma reunião', 'xpto qwe?', 'Estava falando da reunião', 'eu e a Ana', 'dia 27/01 às 15h'], { formato: 'reuniao', pessoas: ['ana'], prazo: em('27/1/2027', 15) }],
  [['Crie uma reunião', 'o que está atrasado?', 'estava falando da reunião'], { formato: 'resposta', resposta: /Para que dia e hora, e com quem/ }],
  [['marca uma reunião', 'dia 27/01 às 15h', 'nalva'], { formato: 'reuniao', prazo: em('27/1/2027', 15), duvida: /Não achei Nalva/ }],
  [['marca uma reunião', 'com a Nalva', 'pode ser amanhã às 10h'], { formato: 'reuniao', prazo: em('27/12', 10), duvida: /Não achei Nalva/ }],
  [['marca reunião com a Nalva dia 27/01 às 15h'], { formato: 'reuniao', prazo: em('27/1/2027', 15), duvida: /Não achei Nalva/ }],
  [['marca uma reunião', 'sobre a merenda com a Rita e o Carlos quinta às 9'], { formato: 'reuniao', pessoas: ['rita', 'carlos'], titulo: 'Merenda' }],
  [['cria um comando', 'é para a Ana revisar os contratos até sexta'], { formato: 'simples', pessoas: ['ana'], titulo: 'Revisar os contratos' }],
  [['cria um comando para a Ana', 'levantar o estoque de soro até sexta'], { formato: 'simples', pessoas: ['ana'], titulo: 'Levantar o estoque de soro' }],
  [['me lembra', 'pagar o fornecedor dia 5'], { formato: 'lembrete', titulo: 'Pagar o fornecedor' }],
  [['cobra', 'blablabla xis', 'o do telhado'], { formato: 'acao', acao: 'cobrar', itens: ['telhado'] }],
  [['agenda uma reunião com a Ana', 'sexta às 10h'], { formato: 'reuniao', pessoas: ['ana'], prazo: em('1/1/2027', 10) }], [['marca reunião amanhã às 9h sobre merenda', 'Ana e Rita'], { formato: 'reuniao', pessoas: ['ana', 'rita'], titulo: 'Merenda', prazo: em('27/12', 9) }],
  [['cobra', 'o do telhado'], { formato: 'acao', acao: 'cobrar', itens: ['telhado'] }], [['cobra', 'todos'], { formato: 'acao', acao: 'cobrar', itens: ['mutirao', 'telhado'] }], [['cobra', 'o segundo'], { formato: 'acao', itens: ['telhado'] }], [['cobra', 'deixa pra lá'], { formato: 'resposta', resposta: /não fiz nada/ }],
  [['pede pro João ver os carros até sexta', 'Silva'], { formato: 'simples', pessoas: ['joaos'], titulo: 'Ver os carros' }], [['novo comando', 'para a Ana, revisar os contratos até sexta'], { formato: 'simples', pessoas: ['ana'], titulo: 'Revisar os contratos', prazo: em('1/1/2027') }],
]
/** o formulário na tela também é uma pergunta (dono 27/12 1h51) */
const valores = { titulo: 'Reunião com Ana', pessoas: 'ana', prazo: '2027-01-27T15:00', local: 'Gabinete', texto: '' }
const reuniaoAberta = [{ k: 'titulo', nome: 'Assunto', tipo: 'texto' }, { k: 'pessoas', nome: 'Com', tipo: 'pessoas', pessoas: possiveis }, { k: 'prazo', nome: 'Quando', tipo: 'data' }, { k: 'local', nome: 'Onde', tipo: 'texto', opcional: true }, { k: 'texto', nome: 'Pauta', tipo: 'longo', opcional: true }].map((c) => ({ ...c, valor: valores[c.k] }))
const FORMULARIO = [
  ['muda para as 16h', { prazo: '2027-01-27T16:00' }], ['dia 28', { prazo: '2026-12-28T15:00' }], ['na verdade é dia 29/01 às 9h', { prazo: '2027-01-29T09:00' }], ['e o Carlos também', { pessoas: 'ana,carlos', titulo: 'Reunião com Ana e Carlos' }], ['tira a Ana e coloca o Marcos', { pessoas: 'marcos' }],
  ['não, é com a Rita', { pessoas: 'rita' }], ['vai ser na sala 2', { local: 'Sala 2' }], ['o assunto é vacinas', { titulo: 'Vacinas' }], ['muda o assunto para falta de vacinas', { titulo: 'Falta de vacinas' }],
  ['o que está atrasado?', null], ['cobra o Carlos do mutirão', null], ['cancela', null],
]
const av = (acao, id) => ({ formato: 'acao', transcricao: '', resposta: '', acao, itens: [id], pessoas: [], titulo: '', descricao: '', prazo: 0, nivel: 'normal', local: '', valor: '' })
const convite = [av('reuniao_aceitar', 'orcam'), av('reuniao_recusar', 'orcam')], cobranca = [av('responder_cobranca', 'oficio')]
const AVISOS = [
  ['aceito', { aviso: convite, sai: { acao: 'reuniao_aceitar', itens: ['orcam'] } }], ['vou sim', { aviso: convite, sai: { acao: 'reuniao_aceitar' } }], ['não posso, estou viajando', { aviso: convite, sai: { acao: 'reuniao_recusar', descricao: 'Estou viajando' } }],
  ['ainda hoje termino de assinar', { aviso: cobranca, sai: { acao: 'responder_cobranca', itens: ['oficio'], descricao: 'Ainda hoje termino de assinar' } }], ['ciente', { aviso: [av('ciencia', 'oficio')], sai: { acao: 'ciencia', itens: ['oficio'] } }],
  ['pode', { aviso: [av('aprovar_prazo', 'telhado'), av('negar_prazo', 'telhado')], sai: { acao: 'aprovar_prazo' } }], ['o que está atrasado?', { aviso: convite, sai: { formato: 'resposta' } }], ['sim', { aviso: [av('ciencia', 'oficio'), av('ciencia', 'frota')], sai: { formato: 'resposta', resposta: /a qual/ } }],
]
/** A conversa como na tela (conversar, em src/telas/ComandoVoz.tsx): com o formulário aberto, a fala mexe nele. Devolve, a cada fala, o que o Timi disse e o formulário. */
export function conversa(falas, mais = {}) {
  let ficha = null, deixada, pendente, anterior, ultimaFala, ultimos = [], perdido = 0; const c0 = { ...base, ...mais }
  const chefe = c0.vida.eu.tipo !== 'setor', age = { eu: c0.vida.eu, vida: c0.vida, veTudo: chefe && c0.cria, adm: false, possiveis, nomeTipo: c0.nomeTipo, arquivos: [], ir() {}, criar: async () => '' }
  return falas.map((f) => {
    const aberta = ficha, sai = (texto, j) => ({ fala: f, texto, j, nome: ficha?.nome, titulo: ficha?.titulo, v: ficha && Object.fromEntries(ficha.campos.map((c) => [c.k, c.valor])) }); ficha = null
    if (!aberta && !pendente && voltaAoAssunto(f) && deixada) { ficha = deixada; deixada = undefined; return sai('Certo, vamos terminar isso. Confira:') }
    const m = aberta && ajustarFicha(f, aberta.campos, Object.fromEntries(aberta.campos.map((c) => [c.k, c.valor])), AGORA, { titulo: aberta.titulo }), poe = (x) => { ficha = { ...aberta, campos: aberta.campos.map((c) => ({ ...c, valor: x.v[c.k] ?? c.valor })) } }
    if (m) { poe(m); return sai(m.pergunta ?? (m.mudou ? `Mudei ${m.mudou}. Confira:` : 'É esse mesmo. Confira:')) }
    const c = { ...c0, pendente, anterior, ultimos, ultimaFala, comFicha: Boolean(aberta), daFicha: aberta?.acao }, r = entender(f, c) ?? entender(f, { ...c, sozinho: true }) ?? (aberta ? null : sobreQuem(f, c) ?? naoEntendi(c, false, perdido, f))
    if (r?.j.formato === 'resposta') ultimaFala = r.acompanhar?.texto ?? r.j.resposta
    if (r?.calma && aberta) { ficha = aberta; return sai(`${r.j.resposta} O formulário continua aqui.`) }
    if (!r) { const x = ajustarFicha(f, aberta.campos, Object.fromEntries(aberta.campos.map((c) => [c.k, c.valor])), AGORA, { resto: true }); if (x) { poe(x); return sai(x.pergunta) } ficha = aberta; return sai('Não entendi essa parte. O formulário continua aqui') }
    perdido = /^(?:Não entendi\. |Ainda não entendi)/.test(r.j.resposta ?? '') ? perdido + 1 : 0
    deixada = aberta || undefined; pendente = r.pendente; if (pendente) anterior = pendente; else if (r.j.formato !== 'resposta') anterior = undefined
    if (r.j.formato === 'resposta') { ultimos = [...r.j.itens, ...(r.acompanhar?.itens ?? [])]; return { ...sai(r.j.resposta, r.j), acompanhar: r.acompanhar } }
    const fi = r.j.formato === 'acao' ? acoes.fichaDaAcao(r.j, age) : acoes.fichaDeCriar(r.j, age)
    if (typeof fi === 'string') { ultimos = r.j.itens ?? []; return sai(fi, r.j) }
    ficha = fi; return sai('formulário', r.j)
  })
}
/** Conversas já conferidas, fala a fala (dono 27/12 2h03: "corrija e trave todas as falhas"). O que ele respondeu certo uma vez não pode mudar sem querer.
 * Para travar uma conversa nova: escrever num arquivo, uma por linha, falas separadas por |, e rodar com --gravar arquivo [servidor]. Conferir a lista antes. */
const ARQUIVO = new URL('./agente-conversas.json', import.meta.url)
const resumida = (falas, serv) => conversa(falas, serv ? SERVIDOR : {}).map((r) => (r.v ? `${r.nome} | ${r.titulo} | ${Object.entries(r.v).filter(([, x]) => x).map(([k, x]) => `${k}=${x}`).join('; ')}` : `${r.texto.split('\n')[0].slice(0, 40)}${r.j?.itens?.length ? ` [${r.j.itens}]` : ''}`))
/** O relógio parado no dia do teste: sem isto, "atrasado" mudaria com o tempo. */
const parado = (faz) => { const h = Date.now; Date.now = () => AGORA; try { return faz() } finally { Date.now = h } }
const igual = (a, q) => q instanceof RegExp ? q.test(String(a)) : JSON.stringify(a) === JSON.stringify(q)
const errado = (r, q) => (q === null ? (r ? r.j : '') : !r ? 'passou para o Muse' : Object.entries(q).some(([k, v]) => !igual(r.j[k], v)) ? r.j : '')
export const conferir = () => parado(() => {
  const falhas = [], gravadas = JSON.parse(readFileSync(ARQUIVO, 'utf8'))
  for (const [quem, l] of Object.entries(gravadas)) for (const [f, q] of Object.entries(l)) { const x = resumida(f.split('|'), quem === 'servidor'), k = q.findIndex((y, n) => y !== x[n]); if (k >= 0) falhas.push([`${quem}: ${f}`, `era:   ${q[k]}\n      agora: ${x[k]}`]) }
  for (const [f, q, mais] of CASOS) { const r = entender(f, { ...base, ...mais }), e = errado(r, q); if (e) falhas.push([f, e]) }
  for (const [l, q] of CONVERSAS) { let r = null, pendente, anterior; for (const f of l) { const c = { ...base, pendente, anterior }; r = entender(f, c) ?? entender(f, { ...c, sozinho: true }); pendente = r?.pendente; if (pendente) anterior = pendente } const e = errado(r, q); if (e) falhas.push([l.join(' / '), e]) }
  for (const [f, q] of FORMULARIO) { const r = ajustarFicha(f, reuniaoAberta, valores, AGORA), e = q === null ? (r ? r.v : '') : !r ? 'não mexeu' : Object.entries(q).some(([k, v]) => r.v[k] !== v) ? r.v : ''; if (e) falhas.push([`formulário aberto: ${f}`, e]) }
  { const m = ajustarFicha('que a reunião atrasou', [{ k: 'pessoa', nome: 'Para', tipo: 'pessoa', valor: 'ana', pessoas: possiveis }, { k: 'texto', nome: 'Mensagem', tipo: 'longo', valor: '' }], { pessoa: 'ana', texto: '' }, AGORA); if (m?.v.texto !== 'A reunião atrasou') falhas.push(['mensagem que faltava', m]) }
  for (const [f, q] of AVISOS) { const c = { ...base, aviso: q.aviso }, r = entender(f, c) ?? entender(f, { ...c, sozinho: true }), e = errado(r, q.sai); if (e) falhas.push([`resposta ao aviso: ${f}`, e]) }
  { const f = 'a parada do gabinete dia 27/01 às 15h', c = { ...base, sozinho: true }, n = [0, 1, 2].map((k) => naoEntendi(base, false, k, f)), r = entender('reunião', { ...c, pendente: n[1].pendente }), l = entender('é um lembrete', { ...c, pendente: n[1].pendente })
    if (new Set(n.map((x) => x.j.resposta)).size < 3 || !r || r.j.formato === 'resposta' && !r.pendente) falhas.push(['não repetir a mesma resposta', r]); if (l?.j.formato !== 'lembrete') falhas.push(['escolheu lembrete', l]) }
  for (const [f, q, itens, ac] of AGENDA) { const x = conversa([f])[0]; if (!q.test(x.texto) || (itens && !igual(x.j?.itens, itens)) || (ac && !igual(x.acompanhar?.itens, ac))) falhas.push([`agenda: ${f}`, `${x.texto} [${x.j?.itens}]`]) }
  for (const f of NAO_E_AGENDA) { const x = conversa([f])[0]; if (/vence hoje|nada marcado|^(?:Terça|Quarta|Esta semana|Amanhã)|^Nada do chefe/.test(x.texto)) falhas.push([`não é agenda: ${f}`, x.texto]) }
  { const x = conversa(['Qual a minha agenda hoje ?', 'e amanhã?', 'e terça?']), y = conversa(['marca uma reunião com a Ana', 'qual a minha agenda terça?']), k = conversa(['marca uma reunião com a Ana', 'amanhã']), w = conversa(['O que o chefe me mandou'], { vida: { ...vida, itens: itens.map((i) => (i.id === 'oficio' ? { ...i, criador: 'gov', criador_assinatura: 'Prefeito - José' } : i)) } })
    if (!/nada marcado amanhã/.test(x[1].texto) || !/^Terça, 29/.test(x[2].texto)) falhas.push(['agenda que continua', x.map((r) => r.texto).join(' / ')]); if (!/^Terça, 29/.test(y[1].texto)) falhas.push(['agenda no meio de um pedido', y[1].texto]); if (k[1].titulo !== 'Nova reunião') falhas.push(['amanhã responde a pergunta', k[1].texto]); if (!/^O chefe mandou 1/.test(w[0].texto) || !igual(w[0].j.itens, ['oficio'])) falhas.push(['o que o chefe mandou', w[0].texto]) }
  // "o que tem pra mim": o que é para FAZER e, à parte, o que a pessoa mandou e só ACOMPANHA; o da equipe nunca entra (dono 28/12 6h46 e 6h50)
  { const aman = AGORA + D, mandei = [item('mercado', 'Fechar o mercado', aman, 'eu', 'ana'), item('mercado2', 'Fechar o mercado 2', aman, 'eu', 'carlos'), item('acompanho', 'Obra que acompanho', aman, 'ana', 'carlos', { participantes: { carlos: { nome: 'Carlos', papel: 'destino' }, eu: { nome: 'Paulo', papel: 'acompanha' } } })], equipe = item('equipe', 'Da equipe', aman, 'ana', 'carlos'), meus = [item('meu', 'Assinar o contrato', aman, 'ana', 'eu'), item('demim', 'Ler o plano', aman, 'eu', 'eu')]
    const so = (l, ...f) => conversa(f, { vida: { ...vida, itens: l } }).at(-1), ve = (nome, x, texto, ids, ac) => { if (!texto.test(x.texto) || !igual(x.j.itens, ids) || !igual(x.acompanhar?.itens ?? [], ac)) falhas.push([nome, `${x.texto} [${x.j.itens}] ${x.acompanhar?.texto ?? ''} [${x.acompanhar?.itens ?? ''}]`]) }, tres = ['mercado', 'mercado2', 'acompanho']
    for (const f of ['O que tem pra mim amanhã', 'o que tenho amanhã?', 'o que preciso fazer amanhã', 'minha agenda de amanhã', 'como vai ser meu dia amanhã']) {
      ve(`só acompanha: ${f}`, so([...mandei, equipe], f), /^Amanhã, para você acompanhar: 3 prazos\.$/, tres, [])
      ve(`faz e acompanha: ${f}`, so([...mandei, equipe, ...meus], f), /^Amanhã: 2 prazos para você fazer\.$/, ['meu', 'demim'], tres)
      ve(`só da equipe: ${f}`, so([equipe], f), /^Você não tem nada marcado amanhã\.$/, [], [])
    }
    for (const f of ['O que tem pra mim hoje', 'o que preciso fazer hoje', 'o que tenho para fazer']) {
      ve(f, so(itens, f), /^1 vence hoje\.\n(?!.*você mandou)/, ['oficio', 'telhado', 'orcam'].slice(0, 2), ['mutirao'])
      ve(`só acompanha: ${f}`, conversa([f], { vida: { ...vida, abertos: [], conversas: [], reunioes: [], itens: [item('mercado', 'Fechar o mercado', AGORA + H, 'eu', 'ana'), item('atraso', 'Atrasou', AGORA - D, 'eu', 'ana')] } })[0], /^Nada para você fazer hoje\.\nPara você acompanhar: 1 vence hoje e 1 atrasado\.$/, ['atraso', 'mercado'], [])
    }
    ve('continua na agenda depois de acompanhar', so([...mandei, ...meus], 'o que tem pra mim amanhã', 'e terça?'), /^Terça, 29\/12: 1 reunião\.$/, ['orcam'], [])
    const r = so(itens, 'me atualiza'); if (!/Dos que você mandou, 2 estão atrasados/.test(r.texto) || r.acompanhar) falhas.push(['o resumo geral continua com os mandados', r.texto]) }
  // pergunta que ele não sabe nunca vira comando, nem com a seguinte (dono 27/12 12h15)
  for (const l of [['O que o vereador falou do canal ?', 'Quem me trouxe convite da festa?', 'Quem me enviou comando ?'], ['qual a cor do prédio?', 'quando chove?', 'quem ganhou o jogo?']]) { const x = conversa(l); if (x.some((r) => r.titulo || /É uma reunião, um comando/.test(r.texto)) || x[0].texto === x[1].texto) falhas.push([`pergunta virou comando: ${l.join(' / ')}`, x.map((r) => r.texto).join(' / ')]) }
  { const com = { vida: { ...vida, itens: itens.map((i) => (i.id === 'frota' ? { ...i, plano: { pid: 'p1', programa: 'a', inicio: 0 }, descricao: 'Meta: Renovar a frota\nPrograma: a' } : i)) } }, x = conversa(['Em quais metas eu fui marcado?'], com)[0], y = conversa(['em que metas me colocaram'])[0]
    if (!/^Você está em 1 projeto de 1 meta\.\nRenovar a frota/.test(x.texto) || !igual(x.j.itens, ['frota']) || !/^Nenhum projeto de meta/.test(y.texto)) falhas.push(['metas com a pessoa', `${x.texto} / ${y.texto}`]) }
  // o período sozinho continua o assunto; sem assunto antes, segue sendo prazo (dono 27/12 12h18)
  { const x = conversa(['O que está atrasado pra mim fazer hj', 'E amanhã?', 'Essa semana', 'e o mês que vem?', 'segunda'])
    if (!/^Nada atrasado/.test(x[0].texto) || !/nada marcado amanhã/.test(x[1].texto) || !/^Esta semana: /.test(x[2].texto) || !/^No mês que vem: /.test(x[3].texto) || !/^Segunda, 28/.test(x[4].texto)) falhas.push(['período que continua o assunto', x.map((r) => r.texto).join(' / ')]) }
  // pedido de etapas esperando o chefe: entra em "o que espera por mim" e no resumo do dia (dono 27/12 13h14: "avisa tudo")
  { const pede = { uid: 'ana', nome: 'Ana Souza', em: AGORA, etapas: { e1: { texto: 'Contar', ordem: 1 }, e2: { texto: 'Conferir', ordem: 2 } } }, com = { vida: { ...vida, itens: itens.map((i) => (i.id === 'vacina' ? { ...i, pedido_etapas: pede } : i)) } }, x = conversa(['O que espera por mim?', 'o que tenho hoje?'], com)
    if (!/1 pedido de mais prazo, 1 pedido para fazer em etapas e 1 convite/.test(x[0].texto) || !igual(x[0].j.itens, ['telhado', 'vacina', 'orcam']) || !/1 pedido de etapas para você decidir/.test(x[1].texto)) falhas.push(['pedido de etapas esperando resposta', x.map((r) => r.texto).join(' / ')]) }
  // o nome no fim que não está na lista: monta o comando e diz quem não achou (dono 27/12 12h21)
  { const x = conversa(['me ajuda', 'Fazer urgente plano de contenção da encosta da favela da grota do arroz, Paula Soares.'])[1]
    if (x.titulo !== 'Novo comando' || x.v.nivel !== 'urgente' || !/^Não achei Paula Soares/.test(x.j.duvida)) falhas.push(['nome no fim fora da lista', x.texto]) }
  const calma = conferirCalma({ base, entender, conversa }); falhas.push(...calma.falhas)
  const manual = conferirManual({ conversa, doManual, MANUAL }); falhas.push(...manual.falhas)
  return { total: calma.total + manual.total + Object.values(gravadas).reduce((n, l) => n + Object.keys(l).length, 0) + 2 + CASOS.length + CONVERSAS.length + FORMULARIO.length + AVISOS.length + 1 + AGENDA.length + NAO_E_AGENDA.length + 10, falhas }
})
if (process.argv[1]?.endsWith('testar-agente.mjs')) {
  const g = process.argv.indexOf('--gravar')
  if (g > 0) {
    const quem = process.argv[g + 2] === 'servidor' ? 'servidor' : 'chefe', l = JSON.parse(readFileSync(ARQUIVO, 'utf8'))
    for (const f of readFileSync(process.argv[g + 1], 'utf8').trim().split('\n')) { l[quem][f] = parado(() => resumida(f.split('|'), quem === 'servidor')); console.log(`${f}\n  ${l[quem][f].join('\n  ')}`) }
    writeFileSync(ARQUIVO, JSON.stringify(l, null, 1) + '\n')
  }
  const { total, falhas } = conferir()
  for (const [f, e] of falhas) console.log(`ERRO  ${f}\n      ${typeof e === 'string' ? e : JSON.stringify(e, (k, v) => (v === '' || (Array.isArray(v) && !v.length) ? undefined : k === 'prazo' && v > 0 ? new Date(v - 3 * H).toISOString().slice(0, 16) : v))}`)
  console.log(`${total - falhas.length} de ${total} certas`)
  process.exit(falhas.length ? 1 : 0)
}
