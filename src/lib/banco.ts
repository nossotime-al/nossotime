import { mudarPainel } from './meuPainel'

/*
 * B3-10 (dono 07/12, Modelo A: gaveta ao lado): banco de cartões, botões, efeitos, layouts e cores do painel.
 * Tudo usa os dados que o sistema já tem. O chefe põe na página, arrasta, ajusta, muda a cor e tira.
 * Fica guardado no painel da pessoa (paineis/{uid}): banco, efeitos, layout, tema, metas e monitorados.
 * Só no computador: o celular tem a tela própria (dono 07/12: celular fechado).
 */
export type GrupoBanco = 'comandos' | 'campo' | 'timecampo' | 'resolve' | 'dados' | 'agenda' | 'chefe' | 'cargo' | 'botoes' | 'central'
/** topo = Prefeito/Governador, Vice e o Gabinete deles; vice = só os Vices; sec = Secretário(a) e o Gabinete dele */
export type Cargo = 'topo' | 'vice' | 'sec'
export type ItemBanco = { id: string; titulo: string; texto: string; grupo: GrupoBanco; ia?: boolean; areas?: string[]; col?: 'resumo' | 'meio' | 'lado'; cargos?: Cargo[]; esfera?: 'estado' | 'municipio'; efeitos?: string[] }

export const GRUPOS: { id: GrupoBanco; nome: string }[] = [
  { id: 'comandos', nome: 'Comandos e equipe' },
  { id: 'resolve', nome: 'Chamados (Time Resolve)' },
  { id: 'dados', nome: 'Dados públicos' },
  { id: 'agenda', nome: 'Agenda e reuniões' },
  { id: 'chefe', nome: 'Visão do chefe' },
  { id: 'cargo', nome: 'Por cargo' },
]

const C = (grupo: GrupoBanco, id: string, titulo: string, texto: string, extra: Partial<ItemBanco> = {}): ItemBanco => ({ id, titulo, texto, grupo, ...extra })
export const CARTOES: ItemBanco[] = [
  C('comandos', 'termometro', 'Termômetro da secretaria', 'Quanto dos comandos do mês foi entregue no prazo, com a seta de subiu ou caiu.', { efeitos: ['seta', 'mini', 'meta'] }),
  C('comandos', 'placar', 'Placar do dia', 'Abertos hoje, fechados hoje e atrasados agora, ao vivo.'),
  C('comandos', 'contagem', 'Contagem regressiva', 'Os 5 prazos mais próximos, com o relógio correndo.'),
  C('comandos', 'calor', 'Mapa de calor da semana', 'Dias e horas em que a equipe mais entrega (últimos 30 dias).'),
  C('comandos', 'sobrecarga', 'Quem está sobrecarregado', 'Pessoas com mais comandos abertos que a média da equipe.'),
  C('comandos', 'sumiu', 'Quem sumiu', 'Pessoas sem nenhuma ação há 3 dias ou mais.'),
  C('comandos', 'ciencia', 'Ciência pendente', 'Comandos seus em que alguém ainda não deu ciência.'),
  C('comandos', 'cobrancas', 'Cobranças sem resposta', 'Cobranças suas que ainda não foram vistas, com o tempo de espera.'),
  C('comandos', 'gargalos', 'Gargalos', 'Setores onde os comandos mais ficam atrasados.'),
  C('comandos', 'linha', 'Linha do tempo do mês', 'Entregas dia a dia no mês.', { efeitos: ['mini'] }),
  C('comandos', 'destaque', 'Destaque da semana', 'A pessoa e o setor que mais entregaram no prazo nos últimos 7 dias.'),
  C('comandos', 'previsao', 'Previsão de atraso', 'Aponta os comandos com risco de atrasar, antes de atrasar.', { ia: true }),
  C('campo', 'unidades-nota', 'Unidades por nota', 'Semáforo das unidades pela última vistoria: boas, regulares e péssimas.'),
  C('campo', 'piorou', 'Quem piorou', 'Unidades que caíram de nota desde a vistoria anterior.'),
  C('campo', 'melhorou', 'Quem melhorou', 'Unidades que subiram de nota desde a vistoria anterior.'),
  C('campo', 'mapa-vistorias', 'Mapa das vistorias', 'Onde foram as vistorias, com a cor da nota.'),
  C('campo', 'ambientes', 'Ambientes mais ruins', 'Os ambientes que mais aparecem como péssimos.'),
  C('campo', 'sem-vistoria', 'Unidades sem vistoria', 'Unidades sem visita há mais de 30, 60 ou 90 dias.'),
  C('resolve', 'reincidentes', 'Chamados reincidentes', 'O mesmo problema voltando na mesma unidade.'),
  C('resolve', 'antes-depois', 'Antes e depois', 'Fotos dos chamados resolvidos, passando sozinhas.'),
  C('resolve', 'conserto', 'Tempo de conserto', 'Média de dias até resolver um chamado, por tipo de problema.'),
  C('campo', 'em-campo', 'Equipes em campo hoje', 'Quem fez vistoria ou visita hoje.'),
  C('campo', 'formularios', 'Formulários do mês', 'Visitas de cada formulário das equipes e quantas deram problema.'),
  C('campo', 'fora', 'Vistorias fora da unidade', 'Vistorias com a foto de chegada tirada longe da unidade.'),
  C('dados', 'meta-real', 'Meta x realizado', 'Indicadores da área contra a meta, com barra.', { efeitos: ['meta'] }),
  C('dados', 'vizinhos', 'Comparar com os vizinhos', 'Repasses do Estado: o município contra os da mesma região.'),
  C('dados', 'fugiu', 'Fugiu da média', 'Indicadores que saíram do normal na última coleta.', { areas: ['saude'] }),
  C('dados', 'vacina', 'Vacina', 'Cobertura de vacinação, com alerta abaixo da meta de 95%.', { areas: ['saude'], efeitos: ['meta'] }),
  C('dados', 'escola', 'Alfabetização e escola', 'Alfabetização, abandono e matrículas.', { areas: ['educacao'] }),
  C('dados', 'doencas', 'Doenças em alta', 'Doenças com mais casos que o normal.', { areas: ['saude'] }),
  C('dados', 'dinheiro', 'Dinheiro que chegou', 'Repasses do Estado e emendas pagas.'),
  C('dados', 'parados', 'Recursos parados', 'Emendas empenhadas e ainda não pagas.'),
  C('dados', 'minimo', 'Gasto mínimo da lei', 'Quanto foi aplicado em saúde (15%) e educação (25%).', { efeitos: ['meta'] }),
  C('dados', 'cadunico', 'Cadastro Único', 'Famílias e pessoas por faixa de renda.', { areas: ['assistencia-social'] }),
  C('dados', 'leitos', 'Leitos e atendimentos', 'Leitos, internações e atendimentos do mês.', { areas: ['saude'] }),
  C('dados', 'resumo-numero', 'Resumo de um número', 'Escolha um indicador e veja a explicação em poucas linhas.', { ia: true }),
  C('agenda', 'proximo', 'Próximo compromisso', 'A próxima reunião, com contagem regressiva.'),
  C('agenda', 'semana', 'Semana em blocos', 'As reuniões da semana numa grade.'),
  C('agenda', 'sem-ata', 'Reuniões sem ata', 'Reuniões que já passaram e ainda não têm ata.'),
  C('agenda', 'decisoes', 'Decisões de reunião', 'Comandos criados a partir de reuniões, com o andamento.'),
  C('agenda', 'time-reunido', 'Time reunido', 'Reuniões que a equipe marcou entre si.'),
  C('agenda', 'convites', 'Convites esperando', 'Convites de reunião ainda sem resposta.'),
  C('chefe', 'bom-dia', 'Bom dia, chefe', 'O que mais importa hoje, em poucas linhas.'),
  C('chefe', 'ranking-sec', 'Ranking das secretarias', 'Ótima, boa, média e atenção, pelo índice do mês.'),
  C('chefe', 'dois-meses', 'Comparar dois meses', 'Este mês contra o anterior, lado a lado.'),
  C('chefe', 'risco', 'Radar de risco', 'As 5 coisas com mais chance de dar problema.'),
  C('chefe', 'impacto', 'Painel de impacto', 'O que foi resolvido no mês: comandos e chamados.'),
  C('chefe', 'metas', 'Minhas metas', 'Você define a meta de entrega no prazo e vê quanto falta.', { efeitos: ['meta'] }),
  // Por cargo (dono 07/12: "pensando em todos, gov e vices, prefeitos e vices e secretários")
  C('cargo', 'municipios', 'Municípios do estado', 'Os municípios do estado comparados pelos repasses.', { cargos: ['topo'], esfera: 'estado' }),
  C('cargo', 'secretarias', 'Secretarias lado a lado', 'Entrega, atrasos e vistorias de cada secretaria.', { cargos: ['topo'] }),
  C('cargo', 'mandei', 'Comandos que mandei às secretarias', 'Os comandos que você mandou direto para as secretarias, com o andamento.', { cargos: ['topo'] }),
  C('cargo', 'titular', 'O que o titular me passou', 'Comandos do Prefeito ou do Governador para você.', { cargos: ['vice'] }),
  C('cargo', 'diretorias', 'Diretorias lado a lado', 'Abertos, atrasados e entregues de cada diretoria.', { cargos: ['sec'] }),
  C('cargo', 'me-cobrou', 'O que o chefe me cobrou', 'Cobranças do Prefeito ou do Governador para você.', { cargos: ['sec'] }),
]

/*
 * Parte "Time em Campo" do banco (dono 21/12): um lugar só dela, numa aba própria da gaveta.
 * Grupos dentro da aba: o que o Painel da rede do Time em Campo mostrava, os formulários e a visão do chefe.
 * Os cartões de vistoria que já existiam ('campo') também ficam nesta aba.
 */
export const GRUPOS_CAMPO: { id: string; nome: string; ids: string[] }[] = [
  { id: 'rede', nome: 'Situação da rede (inspeção)', ids: ['tc-ranking', 'tc-resolver', 'tc-problemas', 'tc-regioes', 'tc-faltam', 'tc-visitadas', 'tc-relatorios'] },
  { id: 'vistorias', nome: 'Vistorias', ids: ['unidades-nota', 'piorou', 'melhorou', 'mapa-vistorias', 'ambientes', 'sem-vistoria', 'em-campo', 'fora'] },
  { id: 'equipe', nome: 'Equipes e o seu painel', ids: ['tc-secretarias', 'tc-vistoriadores', 'tc-meu-painel', 'tc-formularios', 'formularios'] },
]
const T = (id: string, titulo: string, texto: string, extra: Partial<ItemBanco> = {}) => C('timecampo', id, titulo, texto, extra)
export const CARTOES_CAMPO: ItemBanco[] = [
  T('tc-ranking', 'Ranking das unidades', 'Unidades da pior para a melhor, pela última inspeção: péssimas, regulares e boas.'),
  T('tc-resolver', 'O que resolver primeiro', 'Ambientes péssimos na última inspeção de cada unidade.'),
  T('tc-problemas', 'Principais problemas', 'Os tipos de problema que mais aparecem nos ambientes (elétrica, telhado, limpeza...).'),
  T('tc-regioes', 'Situação por região', 'Média de cada região (bairro, RA ou distrito), da pior para a melhor.'),
  T('tc-faltam', 'Unidades que faltam', 'Unidades que nunca tiveram inspeção e quanto da rede já foi visitada.'),
  T('tc-visitadas', 'Visitas do mês', 'Vistorias concluídas no mês, unidades e vistoriadores.', { efeitos: ['mini'] }),
  T('tc-relatorios', 'Relatórios das vistorias', 'As últimas vistorias concluídas, com o relatório no Time em Campo.'),
  T('tc-secretarias', 'Secretarias em campo', 'Cada secretaria: vistorias e formulários do mês e unidades péssimas.', { cargos: ['topo'] }),
  T('tc-vistoriadores', 'Quem foi a campo', 'Vistorias e formulários de cada pessoa no mês.'),
  T('tc-meu-painel', 'Meu painel do Time em Campo', 'O que você fixou dentro do Time em Campo, aqui no painel.'),
  T('tc-formularios', 'Formulários configurados', 'Os formulários que cada secretaria tem no Time em Campo e os que ficaram parados no mês.'),
]
/** Cartão do Time em Campo: por dentro ele segue o estilo escolhido (src/cartoes-do-campo.css). */
export const ehDoCampo = (id: string) => id.startsWith('tcf-') || GRUPOS_CAMPO.some((g) => g.ids.includes(id))
/** Cartão de um formulário do Time em Campo: id "tcf-{formulário}". O nome vem de quem pôs (fica guardado no painel). */
export const ehFormCampo = (id: string) => id.startsWith('tcf-')
export const itemFormCampo = (form: string, nome: string, area?: string): ItemBanco => T('tcf-' + form, nome, `Formulário do Time em Campo${area ? ' · ' + area : ''}: visitas do mês, quantas deram problema e os índices.`)

/*
 * Parte "Central" do banco (dono 23/12 19h46): o que a Central mostra, em cartões para acompanhar direto no painel.
 * Quem desenha é src/telas/banco/central.tsx.
 */
const E = (id: string, titulo: string, texto: string, extra: Partial<ItemBanco> = {}) => C('central', id, titulo, texto, extra)
export const CARTOES_CENTRAL: ItemBanco[] = [
  E('ce-situacao', 'Situação da gestão', 'Quantos projetos estão no ritmo, atrasando e atrasados, e por onde começar.'),
  E('ce-fazer', 'O que fazer hoje', 'As decisões que os projetos pedem de você agora, da mais grave para a menos.'),
  E('ce-objetivos', 'Metas da gestão', 'Cada meta: o que está feito e onde devia estar hoje.'),
  E('ce-atrasados', 'Projetos fora do ritmo', 'Os projetos atrasados ou atrasando, do pior para o melhor.'),
  E('ce-parados', 'Projetos sem novidade', 'Projetos em que ninguém registra nada há mais de 7 dias.'),
  E('ce-entregas', 'Próximas etapas dos projetos', 'A próxima etapa de cada projeto, com o prazo e quem cuida.'),
  E('ce-responsaveis', 'Quem cuida dos projetos', 'Cada responsável: quantos projetos tem e quantos estão fora do ritmo.'),
  E('ce-metas', 'Metas da gestão', 'O número de hoje, a meta e se o ritmo dá, com as atrasadas primeiro.'),
  E('ce-pioraram', 'Números públicos que pioraram', 'O que piorou nos dados públicos e o projeto que pode ter ligação.'),
  E('ce-acompanho', 'O que eu acompanho', 'Tudo o que você mandou acompanhar. O que mudou vem primeiro, com o botão Ciente.'),
  E('ce-riscos', 'Riscos sem resposta', 'Riscos dos projetos que ainda não têm resposta definida.'),
  E('ce-dinheiro', 'Dinheiro dos projetos', 'O previsto em cada meta e o que falta liberar dos convênios.'),
  E('ce-promessas', 'Promessas da gestão', 'Cada promessa e quanto já foi entregue pelos projetos.'),
  E('ce-pauta', 'Pauta da reunião dos projetos', 'O dia da próxima reunião e os assuntos que já estão na pauta.'),
]
/** Cartão de uma coisa só: "ceo-" objetivo, "cep-" projeto, "cem-" meta e "cea-" o que a pessoa acompanha. O nome fica guardado no painel. */
export type UmDaCentral = 'ceo' | 'cep' | 'cem' | 'cea'
export const partesDaCentral = (id: string) => { const m = /^(ceo|cep|cem|cea)-(.+)$/.exec(id); return m ? { tipo: m[1] as UmDaCentral, id: m[2] } : null }
export const itemDaCentral = (tipo: UmDaCentral, id: string, nome: string, texto = ''): ItemBanco => E(`${tipo}-${id}`, nome, texto, tipo === 'cea' ? { efeitos: ['seta', 'mini'] } : {})
/** Cartões que nascem de algo que a pessoa criou: o nome deles fica guardado no painel. */
export const nomeFicaGuardado = (id: string) => ehFormCampo(id) || Boolean(partesDaCentral(id))

export const BOTOES: ItemBanco[] = [
  C('botoes', 'b-cobrar', 'Cobrar todos os atrasados', 'Manda cobrança para cada responsável atrasado.'),
  C('botoes', 'b-ciencia', 'Pedir ciência de quem falta', 'Reenvia o aviso para quem ainda não deu ciência.'),
  C('botoes', 'b-comando-dado', 'Comando a partir de um dado', 'Transforma um alerta dos Dados públicos em comando.'),
  C('botoes', 'b-monitorar', 'Monitorar este número', 'Guarda o valor de um indicador e avisa quando ele mudar.'),
  C('botoes', 'b-vistoria', 'Mandar vistoria agora', 'Cria o comando de vistoria para a unidade que piorou.'),
  C('botoes', 'b-relampago', 'Reunião relâmpago', 'Marca uma reunião de 15 minutos com os responsáveis.'),
  C('botoes', 'b-whatsapp', 'Resumo para o WhatsApp', 'Copia um resumo pronto para colar no WhatsApp.'),
  C('botoes', 'b-relatorio', 'Relatório da semana', 'Gera o PDF dos últimos 7 dias.'),
  C('botoes', 'b-elogiar', 'Elogiar a equipe', 'Manda um parabéns para quem entregou no prazo na semana.'),
  C('botoes', 'b-fechar-dia', 'Fechar o dia', 'O que foi feito hoje e o que fica para amanhã.'),
  C('botoes', 'b-apresentacao', 'Modo apresentação', 'Tela cheia, passando as páginas sozinha (TV ou reunião).'),
  C('botoes', 'b-foco', 'Foco', 'Esconde tudo, menos o que pede ação agora.'),
  C('botoes', 'b-periodo', 'Comparar períodos', 'Os cartões do banco passam a mostrar o mês anterior.'),
  C('botoes', 'b-pauta', 'Preparar reunião com técnicos', 'Monta a pauta com os comandos e os dados da secretaria.', { ia: true }),
  C('botoes', 'b-explicar', 'Explicar esta página', 'Resume o momento da secretaria em poucas linhas.', { ia: true }),
  C('botoes', 'b-atualizar', 'Atualizar tudo', 'Busca de novo os dados públicos e a página.'),
]
export const TODOS_BANCO = [...CARTOES, ...CARTOES_CAMPO, ...CARTOES_CENTRAL, ...BOTOES]
/** titulo: o nome guardado no painel (cartões de formulário e de uma coisa só da Central, que não estão na lista fixa). */
export const itemBanco = (id: string, titulo?: string): ItemBanco | undefined => { const c = partesDaCentral(id); return c ? itemDaCentral(c.tipo, c.id, titulo || 'Cartão da Central') : TODOS_BANCO.find((x) => x.id === id) ?? (ehFormCampo(id) ? itemFormCampo(id.slice(4), titulo || 'Formulário do Time em Campo') : undefined) }
/** O Secretário vê só os itens da área dele; Prefeito, Governador e Gabinete veem todos. */
export function servePara(b: ItemBanco, area: string | null, cargo: Cargo, estado: boolean) {
  if (b.areas && area != null && !b.areas.includes(area)) return false
  if (b.cargos && !b.cargos.includes(cargo) && !(cargo === 'vice' && b.cargos.includes('topo'))) return false
  if (b.esfera && b.esfera !== (estado ? 'estado' : 'municipio')) return false
  return true
}
/** Cargo para o banco: Vice conta também como topo (vê o mesmo que o titular). */
export const cargoBanco = (tipo: string): Cargo => (tipo === 'vice_prefeito' ? 'vice' : tipo === 'prefeito' || tipo === 'gabinete_prefeito' ? 'topo' : 'sec')

export const EFEITOS: { id: string; titulo: string; texto: string; so?: 'banco' }[] = [
  { id: 'pulso', titulo: 'Pulso de alerta', texto: 'A borda pulsa em vermelho.' },
  { id: 'contar', titulo: 'Número que conta', texto: 'Os números sobem até o valor ao abrir a página.' },
  { id: 'brilho', titulo: 'Brilho de novidade', texto: 'O cartão brilha quando chega algo novo.' },
  { id: 'seta', titulo: 'Seta de tendência', texto: 'Seta verde ou vermelha ao lado do número.', so: 'banco' },
  { id: 'mini', titulo: 'Mini gráfico', texto: 'Linha pequena dos últimos 30 dias.', so: 'banco' },
  { id: 'virar', titulo: 'Virar o cartão', texto: 'Um toque no verso mostra o detalhe.' },
  { id: 'carrossel', titulo: 'Carrossel automático', texto: 'O cartão alterna sozinho entre a frente e o verso.' },
  { id: 'regressiva', titulo: 'Contagem regressiva', texto: 'Relógio correndo até o prazo mais próximo.' },
  { id: 'meta', titulo: 'Selo de meta', texto: 'Selo dourado quando a meta é batida.', so: 'banco' },
  { id: 'noite', titulo: 'Modo noite', texto: 'O cartão escurece fora do horário de trabalho.' },
]
export const LAYOUTS: { id: string; titulo: string; texto: string }[] = [
  { id: 'tres', titulo: 'Três colunas', texto: 'O de hoje.' },
  { id: 'central', titulo: 'Comando central', texto: 'A coluna do meio larga, as outras em volta.' },
  { id: 'duas', titulo: 'Duas colunas largas', texto: 'Para ler com calma.' },
  { id: 'mosaico', titulo: 'Mosaico', texto: 'Cartões de tamanhos diferentes, encaixados.' },
  { id: 'faixa', titulo: 'Faixa de números + lista', texto: 'Números no topo e listas embaixo.' },
  { id: 'tv', titulo: 'Painel de TV', texto: 'Letras grandes, para a tela da sala.' },
  { id: 'foco-dia', titulo: 'Foco no dia', texto: 'Uma coluna só, no centro.' },
  { id: 'linha-tempo', titulo: 'Linha do tempo', texto: 'Os cartões lado a lado, deslizando para a direita.' },
  { id: 'sala', titulo: 'Sala de situação', texto: 'Um cartão grande à esquerda e os números ao lado.' },
  { id: 'compacto', titulo: 'Compacto', texto: 'Muitos cartões pequenos, para telas grandes.' },
]
export const TEMAS: { id: string; titulo: string; fundo: string; cartao: string; acento: string; ouro: string; texto: string; claro?: boolean }[] = [
  { id: 'marinho', titulo: 'Meia-noite e ouro (padrão)', fundo: '#0b1f3f', cartao: '#10294f', acento: '#2a7de1', ouro: '#d9a637', texto: '#e8eef7' },
  // 9 cores novas aprovadas pelo dono (07/12): o cockpit não muda, só a cor
  { id: 'esmeralda', titulo: 'Grafite esmeralda', fundo: '#111417', cartao: '#1d2227', acento: '#19c38a', ouro: '#d9c27a', texto: '#e6ece9' },
  { id: 'oceano', titulo: 'Oceano turquesa', fundo: '#04232b', cartao: '#0a3440', acento: '#21d4d0', ouro: '#ffd27a', texto: '#e4f6f8' },
  { id: 'champanhe', titulo: 'Vinho e champanhe', fundo: '#1e0a12', cartao: '#2e1420', acento: '#e0607e', ouro: '#e9cf9a', texto: '#f6e9ec' },
  { id: 'aurora', titulo: 'Violeta e turquesa', fundo: '#0b0b1f', cartao: '#17172f', acento: '#7b6cff', ouro: '#22e3c4', texto: '#ecebff' },
  { id: 'lima', titulo: 'Carbono e lima', fundo: '#08090a', cartao: '#15181b', acento: '#b5f23d', ouro: '#b5f23d', texto: '#eef2ea' },
  { id: 'cobre', titulo: 'Floresta e cobre', fundo: '#0c1f17', cartao: '#142b21', acento: '#3fbf86', ouro: '#d58a4f', texto: '#e9f3ee' },
  { id: 'artico', titulo: 'Ártico (claro)', fundo: '#f4f7fb', cartao: '#ffffff', acento: '#2a5bd7', ouro: '#c8901e', texto: '#0f2236', claro: true },
  { id: 'areia', titulo: 'Areia e marinho (claro)', fundo: '#f6f1e8', cartao: '#fffdf8', acento: '#1f3b6e', ouro: '#c2622f', texto: '#1d2433', claro: true },
  { id: 'eletrico', titulo: 'Azul elétrico', fundo: '#030712', cartao: '#0b1426', acento: '#3b82f6', ouro: '#60a5fa', texto: '#e5edff' },
  { id: 'grafite', titulo: 'Grafite e champanhe', fundo: '#111827', cartao: '#1f2937', acento: '#9ca3af', ouro: '#b8976a', texto: '#f3f4f6' },
  { id: 'petroleo', titulo: 'Petróleo e verde-água', fundo: '#072f39', cartao: '#0b3d4a', acento: '#2fbf9f', ouro: '#f2c14e', texto: '#e6f4f1' },
  { id: 'claro', titulo: 'Claro institucional', fundo: '#f3f6fa', cartao: '#ffffff', acento: '#2563eb', ouro: '#d9a637', texto: '#0f2236', claro: true },
  { id: 'noite', titulo: 'Noite profunda', fundo: '#05070d', cartao: '#0e1526', acento: '#3b82f6', ouro: '#fbbf24', texto: '#e2e8f0' },
  { id: 'vinho', titulo: 'Vinho e areia', fundo: '#2a0a12', cartao: '#3b0d17', acento: '#e7d3b0', ouro: '#e7c07a', texto: '#fbeee6' },
  { id: 'mata', titulo: 'Verde mata e dourado', fundo: '#0a2216', cartao: '#0f2e1f', acento: '#34d399', ouro: '#d9a637', texto: '#e8f5ee' },
  { id: 'ardosia', titulo: 'Ardósia e laranja', fundo: '#151d2b', cartao: '#1e293b', acento: '#ea580c', ouro: '#f59e0b', texto: '#e2e8f0' },
  { id: 'real', titulo: 'Azul real e prata', fundo: '#0a1640', cartao: '#0f1f57', acento: '#93c5fd', ouro: '#cbd5e1', texto: '#eef2ff' },
  { id: 'contraste', titulo: 'Alto contraste', fundo: '#000000', cartao: '#000000', acento: '#ffd400', ouro: '#ffd400', texto: '#ffffff' },
  { id: 'cliente', titulo: 'Cores do cliente', fundo: '', cartao: '', acento: '', ouro: '', texto: '' },
  { id: 'auto', titulo: 'Automático (claro de dia, escuro à noite)', fundo: '', cartao: '', acento: '', ouro: '', texto: '' },
]

/** Põe um item do banco numa página (1, 2 ou 3). */
export function porNoBanco(item: string, pagina: number, titulo?: string) {
  const id = 'bk-' + item
  mudarPainel((c) => ({
    ...c,
    banco: { ...(c.banco ?? {}), [item]: titulo ? { em: Date.now(), titulo } : { em: Date.now() } },
    paginas: { ...(c.paginas ?? {}), [id]: pagina },
    ocultos: (c.ocultos ?? []).filter((x) => x !== id),
  }))
}
export function tirarDoBanco(item: string) {
  const id = 'bk-' + item
  mudarPainel((c) => {
    const b = { ...(c.banco ?? {}) }; delete b[item]
    const ef = { ...(c.efeitos ?? {}) }; delete ef[id]
    return { ...c, banco: b, efeitos: ef, ocultos: (c.ocultos ?? []).filter((x) => x !== id) }
  })
}
export function alternarEfeito(peca: string, ef: string) {
  mudarPainel((c) => {
    const l = c.efeitos?.[peca] ?? []
    return { ...c, efeitos: { ...(c.efeitos ?? {}), [peca]: l.includes(ef) ? l.filter((x) => x !== ef) : [...l, ef] } }
  })
}
export const usarLayout = (id: string) => mudarPainel((c) => ({ ...c, layout: id === 'tres' ? undefined : id }))
export const usarTema = (id: string) => { verCorPadrao(false); mudarPainel((c) => ({ ...c, tema: id === 'marinho' ? undefined : id })) }

/* Ver a cor padrão do modelo (dono 14/12): com outra cor escolhida, a pessoa pode olhar a cor padrão do seu modelo
   (Aurora, Cockpit ou Marca) sem perder a escolha. Só vale enquanto a tela de cores está aberta; nada é gravado. */
export const EVENTO_VER_PADRAO = 'nt-ver-cor-padrao'
let vendoPadrao = false
export const vendoCorPadrao = () => vendoPadrao
export function verCorPadrao(sim: boolean) { if (vendoPadrao === sim) return; vendoPadrao = sim; dispatchEvent(new Event(EVENTO_VER_PADRAO)) }

/* Comparar períodos (botão 13): os cartões do banco mostram o mês anterior. Vale só nesta aba. */
let mesAtras = 0
let ouv: (() => void)[] = []
export const lerMesAtras = () => mesAtras
export function trocarPeriodo() { mesAtras = mesAtras ? 0 : 1; ouv.forEach((f) => f()) }
export const ouvirPeriodo = (f: () => void) => { ouv = [...ouv, f]; return () => { ouv = ouv.filter((x) => x !== f) } }
/** Início e fim do mês (com o "comparar períodos" aplicado). */
export function mesBanco(atras = mesAtras) {
  const d = new Date(); const ini = new Date(d.getFullYear(), d.getMonth() - atras, 1).getTime(); const fim = new Date(d.getFullYear(), d.getMonth() - atras + 1, 1).getTime()
  return { ini, fim, nome: new Date(ini).toLocaleDateString('pt-BR', { month: 'long' }) }
}
