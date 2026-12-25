/*
 * Modelo pronto do Governo do Estado para demonstração (dono 25/12: "secretaria de saúde do estado e perfil do governador
 * com exemplos de tudo já preenchido"; "vai ter todas as funções"). É o segundo kit da Sala de demonstração
 * (functions/demo.js cria, mostra e apaga). Aqui só mora o conteúdo: pessoas, unidades e o trabalho do dia a dia.
 * Dono 25/12 ("alagoas viu"): o estado é Alagoas. Pessoas, unidades ("Modelo" no nome) e trabalho são inventados; nada do que
 * um cliente real escreveu entra aqui. Só os Dados públicos são de verdade: a parte "dados" copia os números oficiais que os
 * robôs já buscaram para o governo do mesmo estado (só leitura) e nunca leva junto quem deu ciência de um alerta.
 * As datas são contadas a partir do dia em que a demonstração é criada. Nenhum comando se repete sozinho (repetir):
 * o robô das repetições não pode criar trabalho na demonstração.
 */
const DIA = 864e5, HORA = 36e5
const INST = 'demonstracao-estado'
const NOME = 'Governo de Alagoas Demonstração'
const MARCA = 'Nosso Time Alagoas Demonstração'
const LUGAR = { codigo: '27', nome: 'Alagoas', tipo: 'estado', uf: 'AL' }
const ORGS = {
  gab: { id: 'demo-est-gabinete', nome: 'Gabinete do Governador', gabinete: true, modulos: { nosso_time: true }, setores: [{ id: 'demo-est-set-gab', nome: 'Gabinete' }] },
  sau: { id: 'demo-est-saude', nome: 'Secretaria de Estado da Saúde', area: 'saude', modulos: { inspecao: true, chamados: true, nosso_time: true }, setores: [
    { id: 'demo-est-set-sau', nome: 'Gabinete da Secretária' }, { id: 'demo-est-set-atencao', nome: 'Atenção Básica e Saúde da Mulher' },
    { id: 'demo-est-set-vigilancia', nome: 'Vigilância em Saúde' }, { id: 'demo-est-set-hospitais', nome: 'Hospitais, Urgência e Regulação' }] },
}
const PESSOAS = [
  { uid: 'demo-est-renato-vilar', nome: 'Renato Vilar', org: 'gab', nt: { tipo: 'prefeito' } },
  { uid: 'demo-est-silvia-monteiro', nome: 'Sílvia Monteiro', org: 'gab', nt: { tipo: 'vice_prefeito' } },
  { uid: 'demo-est-cecilia-rocha', nome: 'Cecília Rocha', org: 'gab', nt: { tipo: 'gabinete_prefeito' } },
  { uid: 'demo-est-beatriz-nogueira', nome: 'Beatriz Nogueira', org: 'sau', nt: { tipo: 'secretario', adm: true }, op: { role: 'adm_operacao', escopo_tela: 'ambos' } },
  { uid: 'demo-est-tiago-farias', nome: 'Tiago Farias', org: 'sau', nt: { tipo: 'gabinete' } },
  { uid: 'demo-est-marcos-pinheiro', nome: 'Marcos Pinheiro', org: 'sau', setor: 1, nt: { tipo: 'setor' } },
  { uid: 'demo-est-joana-freitas', nome: 'Joana Freitas', org: 'sau', setor: 2, nt: { tipo: 'setor' } },
  { uid: 'demo-est-eduardo-matos', nome: 'Eduardo Matos', org: 'sau', setor: 3, nt: { tipo: 'setor' } },
  { uid: 'demo-est-patricia-moura', nome: 'Patrícia Moura', org: 'sau', op: { role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true } } },
  { uid: 'demo-est-fabio-rezende', nome: 'Fábio Rezende', org: 'sau', op: { role: 'operador_chamados', escopo_tela: 'chamados', modulos: { abrir: true, resolver: true } } },
]
const UNIDADES = {
  sau: [
    [301, 'Hospital Modelo do Estado', 'Maceió', 'Hospital', 'Av. das Palmeiras, 1200, Maceió'],
    [302, 'Hospital Modelo da Mulher', 'Maceió', 'Hospital', 'Rua das Hortênsias, 90, Maceió'],
    [303, 'Hospital Modelo da Criança', 'Maceió', 'Hospital', 'Rua do Farol, 410, Maceió'],
    [304, 'Hospital Regional Modelo de Arapiraca', 'Agreste', 'Hospital', 'Av. do Contorno, 55, Arapiraca'],
    [305, 'Hospital Regional Modelo do Sertão', 'Sertão', 'Hospital', 'Rodovia Estadual 12, km 3, Santana do Ipanema'],
    [306, 'UPA Modelo de Maceió', 'Maceió', 'UPA', 'Rua da Estação, 700, Maceió'],
    [307, 'UPA Modelo do Litoral Norte', 'Litoral Norte', 'UPA', 'Av. Beira Lagoa, 230, Maragogi'],
    [308, 'Policlínica Modelo do Sertão', 'Sertão', 'Policlínica', 'Rua Nova, 18, Santana do Ipanema'],
    [309, 'Hemocentro Modelo', 'Maceió', 'Hemocentro', 'Rua da Doação, 45, Maceió'],
    [310, 'Laboratório Modelo', 'Maceió', 'Laboratório', 'Av. da Ciência, 310, Maceió'],
    [311, 'Farmácia Modelo de Remédios Especiais', 'Maceió', 'Farmácia', 'Rua do Mercado, 66, Maceió'],
    [312, 'Central Modelo de Regulação', 'Maceió', 'Central de regulação', 'Av. das Palmeiras, 1350, Maceió'],
  ],
}
const CARGOS = { prefeito: 'Governador(a)', vice_prefeito: 'Vice-governador(a)', gabinete_prefeito: 'Gabinete do Governador', secretario: 'Secretário(a) de Estado', gabinete: 'Gabinete do Secretário(a)', setor: 'Servidor(a)' }

const limpo = (x) => JSON.parse(JSON.stringify(x))
const P = Object.fromEntries(PESSOAS.map((p) => [p.uid.split('-')[2], p]))
const setorDe = (p) => ORGS[p.org].setores[p.setor || 0]
const assina = (p) => (p.nt.tipo === 'setor' ? `${setorDe(p).nome} - ${p.nome}` : `${p.nome} · ${CARGOS[p.nt.tipo]}`)
const no = (orgK, ...c) => [`instituicoes/${INST}/orgaos/${ORGS[orgK].id}`, ...c].join('/')
/** Dia certo, na hora certa de Brasília (UTC−3): as reuniões e a agenda caem em horário de trabalho. */
const noDia = (agora, dias, hora, min = 0) => { const d = new Date(agora - 3 * HORA + dias * DIA); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), hora + 3, min) }

/** Comandos, tarefas, monitoramentos e obras. x.id é fixo porque as metas, as reuniões e os lembretes apontam para eles. */
function itens(m, agora) {
  const item = (orgK, de, para, x) => {
    const id = `demo-item-${x.id}`, criado = agora - (x.idade ?? 5) * DIA, prazo = agora + x.prazo * DIA, dono = para[0]
    const mon = x.formato === 'monitoramento' || x.formato === 'obra'
    // etapas: [título do cartão, [[texto, prova se já foi feita]]]; a % sai da conta das etapas feitas, como no aplicativo
    const todas = (x.etapas ?? []).flatMap(([, l]) => l), feitas = todas.filter(([, prova]) => prova)
    let k = 0
    const cartoes = x.etapas && Object.fromEntries(x.etapas.map(([titulo, l], i) => [`c${i + 1}`, { titulo, ordem: i, etapas: Object.fromEntries(l.map(([texto, prova], j) => {
      const em = prova ? criado + ((agora - DIA - criado) * ++k) / feitas.length : 0
      return [`e${j + 1}`, { texto, ordem: j, feito: prova ? { uid: dono.uid, nome: dono.nome, em: Math.round(em), prova: { texto: prova } } : undefined }]
    })) }]))
    const progresso = x.etapas ? Math.round((feitas.length / todas.length) * 100) : x.progresso
    const quem = [...para.map((p) => [p, 'destino']), ...(x.apoio ?? []).map((p) => [p, 'apoio']), ...(x.acompanha ?? []).map((p) => [p, 'acompanha'])]
    const andou = x.status && x.status !== 'aberto'
    const registros = Object.fromEntries((x.registros ?? []).map(([p, dias, tipo, texto, pct], i) => [`r${i + 1}`, { uid: p.uid, nome: p.nome, em: agora - dias * DIA, tipo, texto, pct }]))
    m[no(orgK, 'itens', id)] = limpo({
      tipo: 'comando', nivel: x.nivel ?? 'normal', formato: x.formato ?? 'simples', titulo: x.titulo, descricao: x.descricao, local: x.local,
      criador: de.uid, criador_nome: de.nome, criador_assinatura: assina(de), prazo, criado_em: criado, atualizado_em: agora - (x.mexido ?? 1) * DIA, status: x.status ?? 'aberto',
      participantes: Object.fromEntries(quem.map(([p, papel]) => [p.uid, { nome: p.nome, papel, adicionado_por: de.uid, em: criado, aceito: andou || undefined }])),
      responsaveis: Object.fromEntries(para.map((p) => [p.uid, p.nome])), responsavel: dono.uid, responsavel_nome: dono.nome,
      medida: mon ? 'pct' : undefined, progresso: mon ? progresso : undefined,
      etapas: cartoes ? { cartoes, ia: { estado: 'pronto', em: criado } } : undefined, assuntos: x.assuntos && Object.fromEntries(x.assuntos.map((a) => [a, true])),
      registros, da_reuniao: x.da_reuniao ? { ...x.da_reuniao, em: criado } : undefined,
      plano: x.plano ? { pid: x.plano[0], programa: x.plano[1], inicio: criado, orcamento: x.orcamento, fim_base: prazo, veio: 'equipe', por_que: x.por_que } : undefined,
      // o chefe já teve a ciência de tudo; só o que chegou agora (novo) abre a janela "comando novo para você"
      ciencias: x.novo ? undefined : Object.fromEntries(para.map((p) => [p.uid, { nome: p.nome, em: criado + HORA }])),
      cobrancas: x.cobrada ? { c1: { uid: de.uid, nome: de.nome, assinatura: assina(de), texto: x.cobrada, em: agora - DIA, n: 1, para: Object.fromEntries(para.map((p) => [p.uid, p.nome])),
        // já vista e respondida: no "Entrar como" nada se grava, e a janela da cobrança prenderia a tela
        vistas: { [dono.uid]: { nome: dono.nome, em: agora - DIA + 2 * HORA, resposta: 'Entrego amanhã' } } } } : undefined,
      pedido_prazo: x.mais_prazo ? { uid: dono.uid, nome: dono.nome, em: agora - 5 * HORA, de: prazo, para: prazo + x.mais_prazo[0] * DIA, motivo: x.mais_prazo[1] } : undefined,
      fechamento: x.status === 'resolvido' ? { uid: dono.uid, nome: dono.nome, em: agora - (x.mexido ?? 1) * DIA, texto: x.fechou } : undefined, demo: true,
    })
    for (const u of new Set([de.uid, ...quem.map(([p]) => p.uid)])) m[no(orgK, 'caixa', u, id)] = criado
    // o gabinete acha na hora o que mandou para a secretaria
    if (orgK !== de.org) m[`instituicoes/${INST}/comandos_enviados/${de.uid}/${id}`] = { org: ORGS[orgK].id, titulo: x.titulo, em: criado }
  }
  const { renato, silvia, cecilia, beatriz, tiago, marcos, joana, eduardo } = P

  // ---------- Governador e gabinete para a Saúde ----------
  item('sau', renato, [beatriz], { id: 'maternidade', titulo: 'Reduzir as mortes de bebês com pré-natal completo e UTI neonatal', formato: 'monitoramento', nivel: 'urgente', status: 'andamento', prazo: 160, idade: 95,
    plano: ['demo-meta-bebes', 'p1'], orcamento: 18500000, por_que: 'A maior parte das mortes acontece na primeira semana de vida.', assuntos: ['a1'], apoio: [marcos], acompanha: [cecilia],
    etapas: [['Pré-natal nas cidades', [['Levantar as cidades com pré-natal incompleto', '38 cidades levantadas; 11 concentram metade dos casos.'], ['Treinar as equipes das 11 cidades prioritárias', '214 profissionais treinados, lista de presença com a coordenação.'], ['Garantir ultrassom em até 15 dias', 'Fila das gestantes zerada em 9 das 11 cidades.']]],
      ['UTI neonatal', [['Abrir 10 leitos no Hospital Modelo da Mulher', '10 leitos abertos e habilitados.'], ['Abrir 8 leitos no Hospital Regional Modelo de Arapiraca'], ['Contratar equipe de plantão para os novos leitos']]]],
    registros: [[beatriz, 40, 'comentario', 'As 11 cidades prioritárias já assinaram o plano de trabalho.'], [marcos, 12, 'comentario', 'Ultrassom em dia em 9 cidades. Faltam Maragogi e São Luís do Quitunde.']] })
  item('sau', renato, [eduardo], { id: 'cirurgias', titulo: 'Mutirão para baixar a fila de cirurgias marcadas', formato: 'monitoramento', nivel: 'media', status: 'andamento', prazo: 75, idade: 60, plano: ['demo-meta-cirurgias', 'p1'], orcamento: 24000000, por_que: 'Mais de 60% da fila é de catarata, hérnia e vesícula.', assuntos: ['a2'], apoio: [beatriz],
    etapas: [['Fila', [['Revisar o cadastro da fila', 'Fila revisada: 2.310 nomes repetidos ou já atendidos saíram.'], ['Chamar os pacientes por ordem e gravidade', 'Primeira chamada com 4.200 pacientes confirmados.']]],
      ['Mutirões', [['Mutirão de catarata em Maceió', '1.860 cirurgias feitas em 4 fins de semana.'], ['Mutirão de hérnia e vesícula em Arapiraca'], ['Mutirão no Sertão, em Santana do Ipanema']]]],
    registros: [[eduardo, 9, 'comentario', 'O centro cirúrgico de Arapiraca começa os mutirões no próximo sábado.']] })
  item('sau', renato, [beatriz], { id: 'hospital', titulo: 'Construção do Hospital Regional Modelo do Litoral Norte', formato: 'obra', nivel: 'urgente', status: 'andamento', prazo: 210, idade: 240, local: 'Maragogi', plano: ['demo-meta-hospital', 'p1'], orcamento: 96000000, assuntos: ['a3'], apoio: [eduardo], acompanha: [silvia],
    descricao: '120 leitos, 20 de UTI, centro cirúrgico e maternidade para atender 14 cidades.',
    etapas: [['Obra', [['Fundação', 'Fundação concluída e medida pelo fiscal.'], ['Estrutura e lajes', 'Quarto pavimento concretado, laudo entregue.'], ['Paredes e telhado', 'Telhado fechado antes das chuvas.'], ['Instalações elétricas, água e gases'], ['Acabamento']]],
      ['Para funcionar', [['Comprar os equipamentos', 'Edital dos equipamentos publicado e homologado.'], ['Selecionar as equipes'], ['Licença da vigilância sanitária']]]],
    registros: [[beatriz, 20, 'comentario', 'Telhado concluído. A parte elétrica começa com 12 dias de atraso.'], [silvia, 6, 'comentario', 'Visitei a obra: o canteiro está cheio, falta a entrega dos cabos.']] })
  item('sau', renato, [beatriz], { id: 'dengue', titulo: 'Plano de guerra contra a dengue antes do verão', nivel: 'urgente', status: 'andamento', prazo: 6, idade: 9, assuntos: ['a4'], apoio: [joana], cobrada: 'Preciso do plano fechado antes da reunião com os prefeitos.',
    descricao: 'Quero as cidades com mais casos, o que cada uma vai fazer e quem responde por cada parte.', registros: [[joana, 2, 'comentario', 'Mapa das cidades pronto. Falta a confirmação de 3 prefeituras.']] })
  item('sau', renato, [beatriz], { id: 'remedios', titulo: 'Explicar a falta de remédios na Farmácia Modelo de Remédios Especiais', nivel: 'urgente', prazo: -1, idade: 6, assuntos: ['a5'], novo: true })
  item('sau', silvia, [beatriz], { id: 'samu', titulo: 'Entregar as 20 ambulâncias novas nas cidades do Sertão', nivel: 'media', status: 'resolvido', prazo: -4, idade: 25, mexido: 5, fechou: 'As 20 ambulâncias foram entregues, com motorista e equipe treinados.' })
  item('sau', cecilia, [tiago], { id: 'dados-reuniao', titulo: 'Mandar os números da Saúde para a fala do Governador', prazo: 2, idade: 1 })

  // ---------- Gabinete do Governador ----------
  item('gab', renato, [cecilia], { id: 'secretariado', titulo: 'Preparar a reunião do secretariado de segunda', status: 'andamento', prazo: 3, idade: 2 })
  item('gab', renato, [cecilia], { id: 'emendas', titulo: 'Fechar com a bancada as emendas para os hospitais regionais', nivel: 'urgente', status: 'andamento', prazo: 12, idade: 8, registros: [[cecilia, 1, 'comentario', 'Cinco emendas confirmadas, somando R$ 31 milhões. Faltam duas respostas.']] })
  item('gab', renato, [silvia], { id: 'consorcio', titulo: 'Conversar com os prefeitos do Sertão sobre o transporte de pacientes', nivel: 'media', prazo: 9, idade: 3 })
  item('gab', cecilia, [cecilia], { id: 'visita', titulo: 'Organizar a visita à obra do Hospital Regional Modelo', status: 'resolvido', prazo: -6, idade: 15, mexido: 6, fechou: 'Visita feita, com fotos e lista de pendências entregue à secretária.' })
  item('gab', renato, [cecilia], { id: 'decreto', titulo: 'Conferir o texto do decreto das cirurgias', status: 'rejeitado', prazo: -2, idade: 7 })

  // ---------- Dentro da Secretaria de Estado da Saúde ----------
  item('sau', beatriz, [marcos], { id: 'prenatal', titulo: 'Busca das gestantes que faltaram ao pré-natal', formato: 'monitoramento', nivel: 'media', status: 'andamento', prazo: 90, idade: 45, plano: ['demo-meta-prenatal', 'p1'], orcamento: 2100000, assuntos: ['a1'],
    etapas: [['Busca', [['Tirar a lista das gestantes faltosas', '3.140 gestantes na lista das 11 cidades.'], ['Agentes de saúde visitam cada casa', '2.480 visitas feitas, 1.970 com consulta marcada.'], ['Conferir quem voltou ao pré-natal'], ['Repetir a busca nas outras 27 cidades']]]] })
  item('sau', beatriz, [joana], { id: 'vacina', titulo: 'Vacinação nas escolas estaduais', formato: 'monitoramento', nivel: 'media', status: 'andamento', prazo: 50, idade: 30, plano: ['demo-meta-vacina', 'p1'], orcamento: 1350000, assuntos: ['a4'],
    etapas: [['Escolas', [['Combinar o calendário com a Educação', 'Calendário fechado com 212 escolas.'], ['Vacinar na capital', '61 escolas atendidas, 18.400 doses.'], ['Vacinar na Agreste', '34 escolas atendidas, 7.900 doses.'], ['Vacinar no Sertão'], ['Vacinar no Litoral Norte']]]] })
  item('sau', beatriz, [eduardo], { id: 'reforma-upa', titulo: 'Reforma da UPA Modelo do Litoral Norte', formato: 'obra', status: 'andamento', prazo: 35, idade: 80, local: 'Maragogi', orcamento: 3800000, plano: ['demo-meta-vacina', 'p2'], assuntos: ['a3'],
    etapas: [['Obra', [['Trocar o telhado', 'Telhado trocado e testado na chuva.'], ['Refazer a parte elétrica', 'Quadro novo ligado, laudo do engenheiro.'], ['Climatizar as salas', '14 aparelhos instalados.'], ['Pintura e acabamento'], ['Mudança de volta para o prédio']]]] })
  item('sau', beatriz, [eduardo], { id: 'plantoes', titulo: 'Fechar a escala de plantão dos hospitais para o feriado', nivel: 'urgente', status: 'andamento', prazo: 1, idade: 4, mais_prazo: [3, 'Dois médicos pediram troca e a escala do Hospital Modelo do Estado precisa ser refeita.'] })
  item('sau', beatriz, [joana], { id: 'boletim', titulo: 'Boletim da dengue da semana', prazo: 2, idade: 1, assuntos: ['a4'] })
  item('sau', beatriz, [marcos], { id: 'ultrassom', titulo: 'Ultrassom em dia em Maragogi e São Luís do Quitunde', nivel: 'urgente', status: 'andamento', prazo: 5, idade: 7, assuntos: ['a1'], da_reuniao: { id: 'demo-reu-2', assunto: 'Resultado do pré-natal e da UTI neonatal' } })
  item('sau', beatriz, [tiago], { id: 'ministerio', titulo: 'Responder ao Ministério da Saúde sobre os leitos novos', status: 'andamento', prazo: 4, idade: 5, da_reuniao: { id: 'demo-reu-2', assunto: 'Resultado do pré-natal e da UTI neonatal' } })
  item('sau', tiago, [eduardo], { id: 'leitos', titulo: 'Mandar a ocupação dos leitos de UTI por hospital', prazo: -2, idade: 5, assuntos: ['a2'] })
  item('sau', marcos, [joana], { id: 'agentes', titulo: 'Juntar a lista dos agentes de saúde para o treinamento', prazo: 8, idade: 2, assuntos: ['a4'] })
  item('sau', eduardo, [marcos], { id: 'vagas', titulo: 'Conferir as vagas de consulta da Policlínica Modelo do Sertão', status: 'resolvido', prazo: -3, idade: 11, mexido: 3, fechou: 'Vagas conferidas: 320 consultas por semana, 40 estavam sem uso e já foram abertas.' })
  item('sau', beatriz, [joana], { id: 'sangue', titulo: 'Campanha de doação de sangue no Hemocentro Modelo', status: 'resolvido', prazo: -7, idade: 20, mexido: 7, fechou: 'Campanha feita: 1.120 bolsas, estoque para 12 dias.' })
}

/** As metas da Central: 3 do Governador (os projetos moram na Saúde) e 2 da Secretária, com uma lida nos dados públicos. */
function planos(m, agora) {
  const plano = (orgK, id, por, x) => {
    const desde = agora - x.desde * DIA
    const leituras = x.lidas && Object.fromEntries(x.lidas.map(([dias, v], i) => [`l${i + 1}`, { v, em: agora - dias * DIA, por: por.nome }]))
    const ultima = x.lidas?.[x.lidas.length - 1]
    m[no(orgK, 'planos', id)] = limpo({ objetivo: x.objetivo, prazo: agora + x.prazo * DIA, por: por.uid, em: desde, estado: 'valendo', aprovado_em: desde, aprovado_por: por.nome,
      programas: Object.fromEntries(x.programas.map(([nome, l], i) => [`p${i + 1}`, { nome, ordem: i, itens: Object.fromEntries(l.map((k) => [`demo-item-${k}`, true])) }])),
      fora: orgK === 'gab' ? Object.fromEntries(x.programas.flatMap(([, l]) => l).map((k) => [`demo-item-${k}`, ORGS.sau.id])) : undefined,
      meta: { ...x.meta, desde, leituras, atual: ultima?.[1], atual_em: ultima && agora - ultima[0] * DIA, atual_por: ultima && por.nome }, demo: true })
  }
  plano('gab', 'demo-meta-bebes', P.renato, { objetivo: 'Baixar de 14,8 para 11 as mortes de bebês por mil nascidos', prazo: 370, desde: 330, programas: [['Mãe e bebê', ['maternidade']]],
    meta: { de: 'mao', nome: 'Mortes de bebês por mil nascidos', u: '', casas: 1, sentido: 'descer', base: 14.8, meta: 11 }, lidas: [[300, 14.8], [210, 14.1], [120, 13.4], [15, 12.7]] })
  plano('gab', 'demo-meta-cirurgias', P.renato, { objetivo: 'Baixar a fila de cirurgias de 18.400 para 6.000 pessoas', prazo: 190, desde: 180, programas: [['Mutirões de cirurgia', ['cirurgias']]],
    meta: { de: 'mao', nome: 'Pessoas na fila de cirurgia', u: 'un', casas: 0, sentido: 'descer', base: 18400, meta: 6000 }, lidas: [[170, 18400], [110, 16900], [50, 15200], [8, 13900]] })
  plano('gab', 'demo-meta-hospital', P.renato, { objetivo: 'Entregar o Hospital Regional Modelo do Litoral Norte', prazo: 210, desde: 240, programas: [['Hospital Regional', ['hospital']]],
    meta: { de: 'obra', nome: 'Hospital Regional Modelo do Litoral Norte', u: '%', casas: 0, sentido: 'subir', base: 0, meta: 100, local: 'Maragogi', dinheiro: 96000000 } })
  plano('sau', 'demo-meta-prenatal', P.beatriz, { objetivo: 'Levar o pré-natal completo a 80% das mães', prazo: 370, desde: 300, programas: [['Cuidado com a gestante', ['prenatal']]],
    meta: { de: 'publico', k: 'prenatal7', nome: 'Mães com 7 ou mais consultas de pré-natal', u: '%', casas: 1, sentido: 'subir', base: 66.2, meta: 80 } })
  plano('sau', 'demo-meta-vacina', P.beatriz, { objetivo: 'Vacinar 60 mil alunos nas escolas estaduais', prazo: 60, desde: 60, programas: [['Vacina na escola', ['vacina']], ['Rede pronta para atender', ['reforma-upa']]],
    meta: { de: 'mao', nome: 'Alunos vacinados na escola', u: 'un', casas: 0, sentido: 'subir', base: 0, meta: 60000 }, lidas: [[40, 6200], [21, 18400], [4, 26300]] })
  const risco = (orgK, k, resposta, quem, ate) => { m[no(orgK, 'riscos', `demo-item-${k}`)] = { resposta, responsavel: quem.nome, ate: agora + ate * DIA, por: quem.nome, em: agora - 3 * DIA } }
  risco('gab', 'hospital', 'Segunda equipe de elétrica trabalhando à noite até tirar o atraso.', P.beatriz, 30)
  risco('sau', 'reforma-upa', 'Pintura começa pelas salas já prontas, sem esperar o prédio todo.', P.eduardo, 14)
  const promessa = (orgK, id, texto, l) => { m[no(orgK, 'promessas', id)] = { texto, fonte: 'plano de governo', itens: Object.fromEntries(l.map((k) => [`demo-item-${k}`, true])), por: P.cecilia.nome, em: agora - 200 * DIA } }
  promessa('gab', 'demo-prom-1', 'Um hospital regional novo no Litoral Norte', ['hospital'])
  promessa('gab', 'demo-prom-2', 'Nenhuma cirurgia com mais de um ano de espera', ['cirurgias'])
  promessa('sau', 'demo-prom-3', 'Pré-natal completo perto de casa', ['prenatal'])
}

/** Reuniões, agenda, lembretes, assuntos, avisos, chat e férias. */
function diaADia(m, agora) {
  const { renato, silvia, cecilia, beatriz, tiago, marcos, joana, eduardo } = P
  const reuniao = (orgK, id, de, com, x) => {
    m[no(orgK, 'reunioes', id)] = limpo({ assunto: x.assunto, pauta: x.pauta, quando: x.quando, local: x.local, criador: de.uid, criador_nome: de.nome, criador_tipo: de.nt.tipo, criada_em: agora - (x.idade ?? 3) * DIA, status: x.status ?? 'agendada',
      participantes: Object.fromEntries(com.map(([p, status, justificativa]) => [p.uid, { nome: p.nome, status, justificativa, em: agora - 2 * DIA }])),
      ata_de: x.ata_de && { id: x.ata_de.uid, nome: x.ata_de.nome }, ata: x.ata && { ...x.ata, em: x.quando + 2 * HORA, por: x.ata_de.nome }, meta: x.meta, assuntos: x.assuntos, demo: true })
  }
  reuniao('gab', 'demo-reu-g1', renato, [[silvia, 'ciente'], [cecilia, 'ciente']], { assunto: 'Metas da Saúde com o Governador', quando: noDia(agora, 3, 9), local: 'Sala de reuniões do Palácio', ata_de: cecilia, meta: 'demo-meta-bebes',
    pauta: '1. Mortes de bebês\n2. Fila de cirurgias\n3. Obra do Hospital Regional', assuntos: [{ item: 'demo-item-maternidade' }, { item: 'demo-item-cirurgias' }, { t: 'Emendas dos hospitais regionais' }] })
  reuniao('gab', 'demo-reu-g2', renato, [[silvia, 'participando'], [cecilia, 'participando']], { assunto: 'Balanço do mês com o gabinete', quando: noDia(agora, -8, 15), local: 'Gabinete do Governador', status: 'encerrada', idade: 12, ata_de: cecilia,
    ata: { texto: 'O Governador ouviu o balanço do mês. As emendas dos hospitais ficaram com a chefia de gabinete e a conversa com os prefeitos do Sertão ficou com a vice-governadora.', decisoes: [{ t: 'Conversar com os prefeitos do Sertão sobre o transporte de pacientes', quem: silvia.uid, quem_nome: silvia.nome, prazo: agora + 9 * DIA, item: 'demo-item-consorcio' }, { t: 'Marcar visita à obra do hospital em janeiro', quem: cecilia.uid, quem_nome: cecilia.nome, prazo: agora + 20 * DIA }] } })
  reuniao('sau', 'demo-reu-1', beatriz, [[marcos, 'ciente'], [joana, 'ciente'], [eduardo, 'convidado'], [tiago, 'ciente']], { assunto: 'Plano contra a dengue com as regiões', quando: noDia(agora, 1, 10), local: 'Auditório da Secretaria', ata_de: tiago, meta: 'demo-meta-vacina', assuntos: [{ item: 'demo-item-dengue' }, { item: 'demo-item-vacina' }, { t: 'Compra de larvicida' }], pauta: '1. Cidades com mais casos\n2. Equipes de cada região\n3. Compra de larvicida' })
  reuniao('sau', 'demo-reu-2', beatriz, [[marcos, 'participando'], [eduardo, 'participando'], [tiago, 'participando']], { assunto: 'Resultado do pré-natal e da UTI neonatal', quando: noDia(agora, -7, 14), local: 'Sala da Secretária', status: 'encerrada', idade: 11, ata_de: tiago, meta: 'demo-meta-prenatal',
    ata: { texto: 'A equipe mostrou o avanço do pré-natal: 1.970 gestantes voltaram às consultas. Duas cidades ainda estão sem ultrassom em dia. Os 8 leitos de Arapiraca dependem da resposta do Ministério da Saúde.', decisoes: [
      { t: 'Ultrassom em dia em Maragogi e São Luís do Quitunde', quem: marcos.uid, quem_nome: marcos.nome, prazo: agora + 5 * DIA, item: 'demo-item-ultrassom' },
      { t: 'Responder ao Ministério da Saúde sobre os leitos novos', quem: tiago.uid, quem_nome: tiago.nome, prazo: agora + 4 * DIA, item: 'demo-item-ministerio' },
      { t: 'Levar a equipe volante de pré-natal ao Sertão', quem: marcos.uid, quem_nome: marcos.nome, prazo: agora + 15 * DIA }] } })
  reuniao('sau', 'demo-reu-3', marcos, [[joana, 'aceito'], [eduardo, 'recusado', 'Estarei no mutirão de cirurgias em Arapiraca.']], { assunto: 'Treinamento dos agentes de saúde', quando: noDia(agora, 5, 14, 30), local: 'Escola de Saúde do Estado' })

  const agenda = (orgK, id, por, dia, hora, x) => { m[no(orgK, 'agenda', id)] = { ...x, quando: noDia(agora, dia, hora), por: por.uid, por_nome: por.nome } }
  agenda('gab', 'demo-ag-1', cecilia, 1, 16, { titulo: 'Entrevista sobre os mutirões de cirurgia', local: 'Rádio Estadual', tipo: 'Entrevista', obs: 'Levar os números do mutirão de catarata.' })
  agenda('gab', 'demo-ag-2', cecilia, 4, 9, { titulo: 'Entrega das ambulâncias novas', local: 'Praça Central de Santana do Ipanema', tipo: 'Evento', obs: 'Prefeitos do Sertão confirmados.' })
  agenda('gab', 'demo-ag-3', cecilia, 7, 8, { titulo: 'Visita à obra do Hospital Regional Modelo', local: 'Maragogi', tipo: 'Visita', obs: 'A secretária da Saúde acompanha.' })
  agenda('gab', 'demo-ag-4', cecilia, 12, 7, { titulo: 'Reunião no Ministério da Saúde', local: 'Brasília', tipo: 'Viagem', obs: 'Tema: habilitação dos leitos de UTI neonatal.' })
  agenda('sau', 'demo-ag-5', tiago, 2, 9, { titulo: 'Reunião com os secretários municipais de Saúde', local: 'Auditório da Secretaria', tipo: 'Reunião externa', obs: 'Pauta: vacina e dengue.' })
  agenda('sau', 'demo-ag-6', tiago, 6, 15, { titulo: 'Visita ao Hospital Modelo da Mulher', local: 'Maceió', tipo: 'Visita', obs: 'Ver os leitos novos.' })

  // lembretes (o antigo "comando aberto"): cada um só vê os seus
  const lembrete = (p, id, titulo, dias, prioridade, descricao, feito) => { m[no(p.org, 'abertos', p.uid, id)] = limpo({ titulo, descricao, prioridade, data: noDia(agora, dias, 9), criado_em: agora - 4 * DIA, resolvido_em: feito ? agora - DIA : undefined }) }
  lembrete(renato, 'demo-lem-1', 'Ligar para o ministro sobre os leitos de UTI', 0, 'urgente', 'Pedir a habilitação dos 8 leitos de Arapiraca.')
  lembrete(renato, 'demo-lem-2', 'Agradecer à equipe do mutirão de catarata', 2, 'normal')
  lembrete(renato, 'demo-lem-3', 'Conferir o número da fila de cirurgias', -1, 'alta')
  lembrete(silvia, 'demo-lem-1', 'Ligar para a prefeitura de Santana do Ipanema', 1, 'normal')
  lembrete(cecilia, 'demo-lem-1', 'Confirmar os carros da visita à obra', 3, 'alta')
  lembrete(beatriz, 'demo-lem-1', 'Assinar o contrato dos equipamentos do hospital', 0, 'urgente', 'O jurídico já deu o parecer.')
  lembrete(beatriz, 'demo-lem-2', 'Rever a lista das cidades prioritárias do pré-natal', 4, 'normal')
  lembrete(beatriz, 'demo-lem-3', 'Mandar a mensagem do Dia do Agente de Saúde', -2, 'baixa', undefined, true)
  lembrete(tiago, 'demo-lem-1', 'Imprimir a pauta da reunião da dengue', 1, 'alta')
  lembrete(marcos, 'demo-lem-1', 'Cobrar o ultrassom de Maragogi', 1, 'alta')
  lembrete(joana, 'demo-lem-1', 'Pedir larvicida ao almoxarifado', 2, 'normal')
  lembrete(eduardo, 'demo-lem-1', 'Conferir o centro cirúrgico de Arapiraca', 2, 'alta')

  ;[['a1', 'Mãe e bebê', 'coral'], ['a2', 'Hospitais e filas', 'azul'], ['a3', 'Obras', 'ambar'], ['a4', 'Vigilância e vacina', 'verde'], ['a5', 'Remédios', 'roxo']]
    .forEach(([id, nome, cor]) => { m[no('sau', 'assuntos', id)] = { nome, cor, criado_por: beatriz.uid, em: agora - 60 * DIA } })

  // aviso fixado já lido por todos: aparece no quadro, sem abrir uma janela a cada entrada de demonstração
  const fixado = (orgK, id, por, titulo, texto, urgente) => { m[no(orgK, 'fixados', id)] = { titulo, texto, urgente, por: por.uid, por_nome: por.nome, por_cargo: CARGOS[por.nt.tipo], org: ORGS[orgK].id, para_nome: 'Todos', em: agora - 2 * DIA, lidos: Object.fromEntries(PESSOAS.filter((p) => p.nt && p.org === orgK).map((p) => [p.uid, agora - DIA])) } }
  fixado('gab', 'demo-fix-1', renato, 'Reunião do secretariado na segunda', 'Todos os secretários levam as três metas da pasta e o que falta para cada uma.', false)
  fixado('sau', 'demo-fix-1', beatriz, 'Plantão reforçado contra a dengue', 'De hoje até o fim do verão, as regiões mandam o número de casos toda sexta até as 12h.', true)

  const aviso = (p, id, titulo, texto, horas, x = {}) => { m[no(p.org, 'avisos', p.uid, id)] = { titulo, texto, em: agora - horas * HORA, ...x } }
  aviso(beatriz, 'demo-av-1', 'Novo comando do Governador', 'Explicar a falta de remédios na Farmácia Modelo de Remédios Especiais', 20, { item: 'demo-item-remedios', urgente: true })
  aviso(beatriz, 'demo-av-2', 'Pedido de mais prazo', 'Eduardo Matos pediu mais 3 dias na escala de plantão.', 5, { item: 'demo-item-plantoes' })
  aviso(renato, 'demo-av-1', 'Comando concluído', 'As 20 ambulâncias do Sertão foram entregues.', 30)
  aviso(marcos, 'demo-av-1', 'Reunião marcada', 'Plano contra a dengue com as regiões', 26, { reuniao: 'demo-reu-1' })

  // chat: a conversa do Governador com a Secretária mora na secretaria dela, como no aplicativo
  const chat = (orgK, a, b, falas) => {
    const p = [a.uid, b.uid].sort().join('_')
    falas.forEach(([de, horas, texto], i) => { m[no(orgK, 'chats', p, 'msgs', `demo-msg-${i + 1}`)] = { de: de.uid, texto, em: agora - horas * HORA } })
    const [de, horas, texto] = falas[falas.length - 1], u = { ultimo: texto.slice(0, 80), em: agora - horas * HORA }
    m[no(orgK, 'conversas', a.uid, p)] = { outro: b.uid, nome: b.nome, ...u, lida: de === a }
    m[no(orgK, 'conversas', b.uid, p)] = { outro: a.uid, nome: a.nome, ...u, lida: de === b }
  }
  chat('sau', renato, beatriz, [[renato, 26, 'Secretária, como estão os leitos novos da UTI neonatal?'], [beatriz, 25, 'Governador, os 10 do Hospital Modelo da Mulher já estão funcionando. Os 8 de Arapiraca dependem da resposta do Ministério.'], [renato, 24, 'Vou ligar para o ministro. Me mande o número do processo.'], [beatriz, 3, 'O Tiago manda ainda hoje, com o resumo de uma página.']])
  chat('sau', beatriz, marcos, [[beatriz, 8, 'Marcos, faltam só duas cidades no ultrassom, certo?'], [marcos, 7, 'Isso, Maragogi e São Luís do Quitunde. O aparelho chega na quinta.']])
  chat('gab', renato, cecilia, [[cecilia, 6, 'A visita à obra está confirmada, com a secretária junto.'], [renato, 5, 'Perfeito. Leve a lista do que ficou pendente na última visita.']])
  m[no('sau', 'ferias', joana.uid)] = { de: noDia(agora, 45, 0), ate: noDia(agora, 60, 23), substituto: marcos.uid, substituto_nome: marcos.nome, por: joana.uid, em: agora - 3 * DIA }
}

async function trabalho(db, agora) {
  const m = {}
  itens(m, agora); planos(m, agora); diaADia(m, agora)
  await db.ref().update(m)
}

/** Time em Campo: vistorias, chamados e formulários respondidos. */
async function campo(db, agora) {
  const m = {}, org = ORGS.sau.id, nomeUn = Object.fromEntries(UNIDADES.sau.map(([id, n]) => [id, n])), { patricia, fabio } = P
  const vistorias = [
    [301, 2, [['Recepção', 'Bom'], ['Sala de emergência', 'Regular', 'Mobiliário', 'Duas macas com rodas travando.'], ['Banheiros', 'Péssimo', 'Hidráulica', 'Vazamento no teto e uma descarga sem funcionar.'], ['Farmácia', 'Bom']]],
    [302, 5, [['Maternidade', 'Bom'], ['UTI neonatal', 'Bom'], ['Recepção', 'Bom'], ['Cozinha', 'Regular', 'Limpeza / Outros', 'Coifa precisa de limpeza.']]],
    [304, 8, [['Centro cirúrgico', 'Regular', 'Climatização', 'Um dos aparelhos não chega à temperatura certa.'], ['Enfermaria', 'Bom'], ['Lavanderia', 'Bom']]],
    [305, 11, [['Sala de espera', 'Bom'], ['Enfermaria', 'Regular', 'Mobiliário', 'Quatro camas com grade solta.'], ['Telhado', 'Péssimo', 'Estrutura / Telhado', 'Goteira sobre o corredor da enfermaria.']]],
    [306, 14, [['Recepção', 'Bom'], ['Sala de medicação', 'Bom'], ['Consultórios', 'Bom']]],
    [308, 18, [['Consultórios', 'Bom'], ['Sala de exames', 'Regular', 'Elétrica', 'Lâmpadas queimadas.'], ['Recepção', 'Bom']]],
    [311, 21, [['Balcão de entrega', 'Regular', 'Limpeza / Outros', 'Fila sem senha e pouco espaço.'], ['Depósito', 'Bom'], ['Geladeiras', 'Bom']]],
  ]
  vistorias.forEach(([unit, dias, amb], i) => {
    const quando = agora - dias * DIA, id = `demo-vist-${i + 1}`
    const rooms = amb.map(([name, situacao, categoria_problema, descricao], j) => limpo({ id: `a${j + 1}`, name, situacao, categoria_problema, descricao: descricao ?? 'Tudo em ordem.' }))
    const pess = rooms.filter((r) => r.situacao === 'Péssimo').length, reg = rooms.filter((r) => r.situacao === 'Regular').length
    m[`orgaos/${org}/inspecoes/${id}`] = { id, unit_id: unit, owner: patricia.uid, inspected_on: new Date(quando).toISOString().slice(0, 10), inspector: patricia.nome, status: 'completed', rooms, modo_ia: true,
      general_reason: pess ? 'Há problema grave que precisa de conserto.' : reg ? 'Unidade em condição regular, com pontos a melhorar.' : 'Unidade em boa condição.', general_by: patricia.nome,
      created_at: new Date(quando).toISOString(), updated_at: new Date(quando).toISOString(),
      summary: { nivel: pess ? 'Péssimo' : reg ? 'Regular' : 'Bom', pontos: rooms.length, problemas: pess + reg, imediatas: pess, principais: rooms.filter((r) => r.situacao !== 'Bom').map((r) => r.name) }, demo: true }
  })
  const chamados = [
    [301, 'Banheiros', 'Hidráulica', 'Vazamento no teto do banheiro da emergência.', 'alta', 'aberto', 2],
    [305, 'Telhado', 'Estrutura / Telhado', 'Goteira sobre o corredor da enfermaria.', 'alta', 'andamento', 9],
    [304, 'Centro cirúrgico', 'Climatização', 'Aparelho de ar não chega à temperatura certa.', 'alta', 'andamento', 6],
    [308, 'Sala de exames', 'Elétrica', 'Lâmpadas queimadas.', 'baixa', 'resolvido', 15],
    [306, 'Recepção', 'Mobiliário', 'Três cadeiras quebradas na espera.', 'media', 'resolvido', 20],
    [311, 'Balcão de entrega', 'Mobiliário', 'Instalar o painel de senhas.', 'media', 'aberto', 1],
  ]
  chamados.forEach(([unidade_id, ambiente, categoria_problema, descricao, prioridade, status, dias], i) => {
    const em = agora - dias * DIA, feito = status === 'resolvido'
    m[`orgaos/${org}/chamados/demo-ch-${i + 1}`] = limpo({ unidade_id, unidade_nome: nomeUn[unidade_id], ambiente, categoria_problema, descricao, prioridade, status, prazo: em + 7 * DIA, aberto_em: em, aberto_por_nome: patricia.nome,
      responsavel_uid: fabio.uid, responsavel_nome: fabio.nome, iniciado_em: status !== 'aberto' ? em + DIA : undefined, resolvido_em: feito ? em + 3 * DIA : undefined, resolvido_por_nome: feito ? fabio.nome : undefined,
      relato: feito ? 'Serviço feito e testado com a equipe da unidade.' : undefined, historico: { h1: { em, nome: patricia.nome, acao: 'abriu' } }, demo: true })
  })
  const resposta = (form, i, dias, x) => { const id = `demo-resp-${form.replace('_', '-')}-${i}`; m[`orgaos/${org}/formularios_respostas/${form}/${id}`] = { id, form, por: patricia.uid, por_nome: patricia.nome, em: agora - dias * DIA, ...x, demo: true } }
  ;[[1, 1, 'Rua das Acácias, 120, Maragogi', { entrou: 'Sim', focos: 2, onde: ['Pneu', "Caixa d'água"], larvicida: 'Sim', eliminados: 3 }], [2, 1, 'Rua do Farol, 88, Maragogi', { entrou: 'Sim', focos: 0, larvicida: 'Não', eliminados: 0 }],
    [3, 2, 'Av. Beira Lagoa, 410, Maragogi', { entrou: 'Casa fechada', focos: 0, eliminados: 0 }], [4, 3, 'Rua Nova, 52, Santana do Ipanema', { entrou: 'Sim', focos: 1, onde: ['Vaso de planta'], larvicida: 'Sim', eliminados: 2 }]]
    .forEach(([i, dias, endereco, r]) => resposta('dengue', i, dias, { endereco, r }))
  ;[[1, 2, 'Rua da Estação, 15, Maceió', { quem: 'Gestante faltosa ao pré-natal', achou: 'Encontrado', motivo: ['Sem transporte'], agendou: 'Sim' }], [2, 4, 'Rua do Mercado, 210, Maceió', { quem: 'Criança com vacina atrasada', achou: 'Encontrado', motivo: ['Esqueceu'], agendou: 'Sim' }]]
    .forEach(([i, dias, endereco, r]) => resposta('busca_vacina', i, dias, { endereco, r }))
  await db.ref().update(m)
}

/** Governo de verdade do mesmo estado, já com a coleta feita (só para ler os dados públicos dele). */
async function governoComDados(db) {
  const clientes = Object.values((await db.ref('timeadm/clientes').get()).val() || {})
  const insts = new Set(clientes.filter((c) => c && c.modelo === 'governo' && !c.demo).map((c) => c.instituicao || c.id))
  for (const inst of insts) {
    const l = (await db.ref(`instituicoes_extensoes/${inst}/indicadores/lugar`).get()).val()
    if (l && l.tipo === 'estado' && String(l.codigo) === LUGAR.codigo) return inst
  }
  return null
}
/** Copia um nó filho por filho: os quadros são grandes e a função tem pouca memória. */
async function copiar(db, de, para) {
  for (let ultima = null; ;) {
    const q = db.ref(de).orderByKey()
    const parte = (await (ultima ? q.startAfter(ultima) : q).limitToFirst(4).get()).val()
    if (!parte) return
    await db.ref(para).update(parte)
    ultima = Object.keys(parte).sort().pop()
  }
}

/** Metas dos dados públicos: começam no número do ano anterior e pedem um passo a mais do que o de hoje. */
const METAS = [
  ['prenatal7', 'sinasc/ultimo/prenatal7_pct', 'sinasc/ano_anterior/prenatal7_pct', 5, 'sau'],
  ['crianca_alfabetizada', 'educacao_aprendizagem/alfabetizacao/alfabetizados', 'educacao_aprendizagem/alfabetizacao/anterior', 6, 'gab'],
  ['desemprego', 'desemprego_pnad/taxa', 'desemprego_pnad/ano_passado', -1, 'gab'],
  ['homicidios_taxa', 'homicidios/taxa', 'homicidios/ano_anterior/taxa', -4, 'gab'],
]

const COBRADOS = [['datasus_rx_prenatal', 'Pré-natal', 'maternidade', 95, 160], ['datasus_rx_cir', 'Cirurgias marcadas e de urgência', 'cirurgias', 60, 75], ['datasus_sinan', 'Dengue e arboviroses', 'dengue', 9, 6]]

/** Dados públicos oficiais, com a leitura, a história e os alertas, e as metas sobre eles. */
async function dados(db, agora) {
  const raiz = `instituicoes_extensoes/${INST}`, m = { [`${raiz}/indicadores/lugar`]: LUGAR }
  const de = await governoComDados(db)
  if (de) {
    for (const k of ['indicadores', 'indicadores_leitura', 'indicadores_historico']) await copiar(db, `instituicoes_extensoes/${de}/${k}`, `${raiz}/${k}`)
    for (const k of ['alertas_saude', 'alertas_recursos']) {
      const l = Object.entries((await db.ref(`instituicoes_extensoes/${de}/${k}`).get()).val() || {}).sort(([, x], [, y]) => (y.criado_em || 0) - (x.criado_em || 0)).slice(0, 8)
      for (const [id, { cientes: _, ...a }] of l) m[`${raiz}/${k}/${id}`] = a
    }
    const ler = async (c) => { const v = (await db.ref(`${raiz}/indicadores/${c}`).get()).val(); return typeof v === 'number' ? v : null }
    for (const [id, hoje, antes, passo, orgK] of METAS) {
      const atual = await ler(hoje), base = await ler(antes)
      if (atual == null || base == null) continue
      const meta = Math.round(Math.max(0, passo > 0 ? Math.max(atual, base) + passo : Math.min(atual, base) + passo) * 10) / 10
      m[`${raiz}/metas/${id}`] = { meta, ate: new Date(agora).getUTCFullYear() + 1, base, desde: agora - 300 * DIA, por: orgK === 'sau' ? P.beatriz.uid : P.renato.uid, em: agora - 300 * DIA, org: ORGS[orgK].id }
      if (id === 'prenatal7') Object.assign(m, { [no('sau', 'planos', 'demo-meta-prenatal', 'meta', 'base')]: base, [no('sau', 'planos', 'demo-meta-prenatal', 'meta', 'meta')]: meta,
        [no('sau', 'planos', 'demo-meta-prenatal', 'objetivo')]: `Levar o pré-natal completo a ${String(meta).replace('.', ',')}% das mães` })
    }
    // cobranças feitas a partir de um dado: o resultado aparece no dia em que chegar dado novo, como no aplicativo
    for (const [quadro, nome, item, dias, prazo] of COBRADOS) {
      const n = Object.values((await db.ref(`${raiz}/indicadores_leitura/${quadro}/numeros`).get()).val() || {})[0]
      if (!n || typeof n.valor !== 'number') continue
      m[`${raiz}/cobrancas_dados/${P.renato.uid}/demo-item-${item}`] = { quadro, numero: n.id, nome: String(n.nome).slice(0, 160), nome_quadro: nome, v0: n.valor, mostra0: String(n.mostra ?? '').slice(0, 40),
        quem: P.beatriz.nome, prazo: agora + prazo * DIA, org: ORGS.sau.id, dia: new Date(agora - dias * DIA).toISOString().slice(0, 10), em: agora - dias * DIA }
    }
  }
  await db.ref().update(m)
}

module.exports = { id: 'estado', meta: 'timeadm/demo_estado', inst: INST, nome: NOME, marca: MARCA, modelo: 'governo', numero: 2, orgs: ORGS, pessoas: PESSOAS, unidades: UNIDADES, cargos: CARGOS, partes: { trabalho, campo, dados } }
