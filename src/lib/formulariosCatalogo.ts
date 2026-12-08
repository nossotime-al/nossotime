/*
 * B3-04 (dono 07/12, Modelo A "Cartões"): formulários das equipes técnicas, um por ASSUNTO.
 * Não repetem a vistoria dos prédios (escolas, unidades de saúde, CRAS): são o trabalho de campo que ainda não era registrado.
 * Regras da vistoria (dono 07/12): foto de ENTRADA do local com GPS para começar; toda foto com carimbo de data, hora e
 * endereço; foto obrigatória nos formulários que pedem prova. Sem IA nesses formulários por enquanto.
 * Cada pessoa só vê os formulários liberados para ela no Time ADM (convite ou Editar acesso).
 * ESTE ARQUIVO É IGUAL nos 3 repositórios (timeoperacao, timeadm, nossotime). Mudou aqui, copie para os outros.
 */
export type TipoPergunta = 'sim_nao' | 'escolha' | 'varias' | 'numero' | 'texto'
export type Pergunta = {
  id: string; texto: string; tipo: TipoPergunta; opcoes?: string[]
  /** respostas que contam como "ruim" (ficam vermelhas e entram no índice) */
  ruim?: string[]
  /** vai para "Outros dados" no painel do chefe */
  indice?: boolean
  /** texto e várias escolhas podem ficar em branco */
  opcional?: boolean
}
export type AreaForm = 'educacao' | 'saude' | 'infraestrutura' | 'assistencia' | 'todas'
export type ModeloFormulario = {
  id: string; nome: string; area: AreaForm; cor: string
  /** onde acontece: no endereço (GPS) ou numa unidade cadastrada (escola, UBS, CRAS...) */
  local: 'endereco' | 'unidade'
  descricao?: string; perguntas: Pergunta[]
  /** fotos além da foto de entrada: obrigatória (padrão) ou só se quiser */
  foto?: 'obrigatoria' | 'opcional'
  /** criado pelo cliente (colar lista, PDF com IA ou digitado) */
  proprio?: boolean; criado_em?: number
  /** dono 07/12: formulário PRONTO editado neste cliente (a cópia do cliente vale no lugar do pronto) */
  editado?: boolean
  /** dono 07/12: formulário pronto tirado deste cliente (some da lista; dá para voltar no Time ADM) */
  oculto?: boolean
}

const SN = ['Sim', 'Não']
const BRR = ['Bom', 'Regular', 'Ruim']
const ACHOU = ['Família encontrada', 'Casa fechada', 'Mudou de endereço']

export const CATALOGO: ModeloFormulario[] = [
  // ---------------- Educação ----------------
  { id: 'busca_ativa', foto: 'opcional', nome: 'Busca ativa de aluno faltoso', area: 'educacao', cor: '#b45309', local: 'endereco', descricao: 'Visita à família do aluno que está faltando', perguntas: [
    { id: 'aluno', texto: 'Nome do aluno', tipo: 'texto' },
    { id: 'achou', texto: 'Encontrou a família?', tipo: 'escolha', opcoes: ACHOU, ruim: ['Mudou de endereço'], indice: true },
    { id: 'dias', texto: 'Dias de falta no mês', tipo: 'numero', indice: true },
    { id: 'motivo', texto: 'Motivo das faltas', tipo: 'varias', opcoes: ['Doença', 'Trabalho', 'Falta de transporte', 'Cuida dos irmãos', 'Desinteresse', 'Violência ou bullying', 'Gravidez', 'Outro'], indice: true, opcional: true },
    { id: 'volta', texto: 'A família se comprometeu com a volta?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'enc', texto: 'Encaminhado para', tipo: 'varias', opcoes: ['Conselho Tutelar', 'CRAS', 'Saúde', 'Nenhum'], opcional: true },
  ] },
  { id: 'acomp_pedagogico', foto: 'opcional', nome: 'Acompanhamento pedagógico em sala', area: 'educacao', cor: '#1d4ed8', local: 'unidade', descricao: 'O técnico observa a aula', perguntas: [
    { id: 'turma', texto: 'Turma', tipo: 'escolha', opcoes: ['Educação infantil', '1º ano', '2º ano', '3º ano', '4º ano', '5º ano', '6º ao 9º ano', 'EJA'] },
    { id: 'plano', texto: 'Professor com plano de aula?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'material', texto: 'Material didático em uso?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'leitura', texto: 'Teve momento de leitura?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'presentes', texto: 'Alunos presentes', tipo: 'numero', indice: true },
    { id: 'matriculados', texto: 'Alunos matriculados na turma', tipo: 'numero' },
    { id: 'clima', texto: 'Clima da turma', tipo: 'escolha', opcoes: BRR, ruim: ['Ruim'], indice: true },
  ] },
  { id: 'teste_leitura', foto: 'opcional', nome: 'Teste de leitura (alfabetização)', area: 'educacao', cor: '#7c3aed', local: 'unidade', descricao: 'A criança lê e o técnico marca o nível', perguntas: [
    { id: 'aluno', texto: 'Nome do aluno', tipo: 'texto' },
    { id: 'ano', texto: 'Ano', tipo: 'escolha', opcoes: ['1º ano', '2º ano', '3º ano'] },
    { id: 'nivel', texto: 'Nível de leitura', tipo: 'escolha', opcoes: ['Não leitor', 'Lê sílabas', 'Lê palavras', 'Lê frases', 'Lê texto sem fluência', 'Leitor fluente'], ruim: ['Não leitor', 'Lê sílabas'], indice: true },
  ] },
  { id: 'transporte', nome: 'Fiscalização do transporte escolar', area: 'educacao', cor: '#0f766e', local: 'endereco', descricao: 'Rota, horário e condição do veículo', perguntas: [
    { id: 'rota', texto: 'Rota ou placa do veículo', tipo: 'texto' },
    { id: 'horario', texto: 'Chegou no horário?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'alunos', texto: 'Alunos transportados', tipo: 'numero', indice: true },
    { id: 'condicao', texto: 'Condição do veículo', tipo: 'escolha', opcoes: BRR, ruim: ['Ruim'], indice: true },
    { id: 'monitor', texto: 'Tem monitor no veículo?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'] },
    { id: 'cinto', texto: 'Cintos funcionando?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'] },
  ] },
  // ---------------- Saúde ----------------
  { id: 'dengue', nome: 'Visita contra a dengue', area: 'saude', cor: '#0f6b4f', local: 'endereco', descricao: 'Agente de endemias, casa por casa', perguntas: [
    { id: 'entrou', texto: 'O morador deixou entrar?', tipo: 'escolha', opcoes: ['Sim', 'Recusou', 'Casa fechada'], ruim: ['Recusou', 'Casa fechada'], indice: true },
    { id: 'focos', texto: 'Focos com larva encontrados', tipo: 'numero', indice: true },
    { id: 'onde', texto: 'Onde estava o foco', tipo: 'varias', opcoes: ["Caixa d'água", 'Pneu', 'Vaso de planta', 'Lixo', 'Calha', 'Piscina', 'Outro'], ruim: ["Caixa d'água", 'Pneu', 'Vaso de planta', 'Lixo', 'Calha', 'Piscina', 'Outro'], indice: true, opcional: true },
    { id: 'larvicida', texto: 'Larvicida aplicado?', tipo: 'sim_nao', opcoes: SN },
    { id: 'eliminados', texto: 'Depósitos eliminados', tipo: 'numero', indice: true },
  ] },
  { id: 'visa', nome: 'Vigilância sanitária em comércio', area: 'saude', cor: '#9333ea', local: 'endereco', descricao: 'Restaurante, mercado, farmácia e outros', perguntas: [
    { id: 'nome', texto: 'Nome do estabelecimento', tipo: 'texto' },
    { id: 'tipo', texto: 'Tipo', tipo: 'escolha', opcoes: ['Restaurante', 'Lanchonete', 'Mercado', 'Farmácia', 'Padaria', 'Açougue', 'Salão de beleza', 'Outro'] },
    { id: 'alvara', texto: 'Alvará sanitário em dia?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'higiene', texto: 'Higiene', tipo: 'escolha', opcoes: ['Boa', 'Regular', 'Ruim'], ruim: ['Ruim'], indice: true },
    { id: 'vencidos', texto: 'Produtos vencidos?', tipo: 'sim_nao', opcoes: SN, ruim: ['Sim'], indice: true },
    { id: 'resultado', texto: 'Resultado', tipo: 'escolha', opcoes: ['Sem irregularidade', 'Orientado', 'Notificado', 'Interditado'], ruim: ['Notificado', 'Interditado'], indice: true },
  ] },
  { id: 'busca_vacina', foto: 'opcional', nome: 'Busca ativa de vacina e gestante', area: 'saude', cor: '#db2777', local: 'endereco', descricao: 'Criança com vacina atrasada ou gestante faltosa', perguntas: [
    { id: 'quem', texto: 'Quem foi procurado', tipo: 'escolha', opcoes: ['Criança com vacina atrasada', 'Gestante faltosa ao pré-natal'], indice: true },
    { id: 'achou', texto: 'Encontrou?', tipo: 'escolha', opcoes: ['Encontrado', 'Casa fechada', 'Mudou de endereço'], ruim: ['Mudou de endereço'] },
    { id: 'motivo', texto: 'Motivo do atraso', tipo: 'varias', opcoes: ['Esqueceu', 'Sem tempo', 'Medo ou desinformação', 'Doente', 'Sem transporte', 'Outro'], indice: true, opcional: true },
    { id: 'agendou', texto: 'Saiu com dia marcado na unidade?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
  ] },
  // ---------------- Infraestrutura ----------------
  { id: 'diario_obra', nome: 'Diário e medição de obra', area: 'infraestrutura', cor: '#c2620a', local: 'endereco', descricao: 'Etapa, % feito, equipe e problemas', perguntas: [
    { id: 'obra', texto: 'Nome da obra', tipo: 'texto' },
    { id: 'etapa', texto: 'Etapa', tipo: 'escolha', opcoes: ['Fundação', 'Estrutura', 'Alvenaria', 'Cobertura', 'Instalações', 'Acabamento', 'Pavimentação', 'Entrega'], indice: true },
    { id: 'pct', texto: 'Porcentagem feita (%)', tipo: 'numero', indice: true },
    { id: 'pessoas', texto: 'Trabalhadores no local', tipo: 'numero', indice: true },
    { id: 'maquinas', texto: 'Máquinas trabalhando', tipo: 'numero' },
    { id: 'clima', texto: 'Tempo', tipo: 'escolha', opcoes: ['Sol', 'Chuva fraca', 'Chuva forte'] },
    { id: 'parada', texto: 'Obra parada?', tipo: 'sim_nao', opcoes: SN, ruim: ['Sim'], indice: true },
    { id: 'problema', texto: 'Problemas', tipo: 'varias', opcoes: ['Falta de material', 'Falta de pessoal', 'Chuva', 'Projeto', 'Pagamento atrasado'], ruim: ['Falta de material', 'Falta de pessoal', 'Chuva', 'Projeto', 'Pagamento atrasado'], indice: true, opcional: true },
  ] },
  { id: 'ordem_servico', nome: 'Ordem de serviço executada', area: 'infraestrutura', cor: '#a16207', local: 'endereco', descricao: 'Buraco, poste, boca de lobo e outros', perguntas: [
    { id: 'servico', texto: 'Serviço', tipo: 'escolha', opcoes: ['Tapa-buraco', 'Iluminação', 'Boca de lobo', 'Capina e limpeza', 'Calçada', 'Sinalização', 'Outro'], indice: true },
    { id: 'os', texto: 'Número da OS', tipo: 'texto', opcional: true },
    { id: 'feito', texto: 'Foi feito?', tipo: 'escolha', opcoes: ['Concluído', 'Parcial', 'Não feito'], ruim: ['Não feito'], indice: true },
    { id: 'qtd', texto: 'Quantidade (buracos, postes, bocas…)', tipo: 'numero', indice: true },
    { id: 'porque', texto: 'Se não concluiu, por quê', tipo: 'varias', opcoes: ['Falta de material', 'Chuva', 'Falta de equipe', 'Sem acesso'], opcional: true },
  ] },
  { id: 'defesa_civil', nome: 'Defesa Civil: área de risco', area: 'infraestrutura', cor: '#dc2626', local: 'endereco', descricao: 'Risco, imóveis e famílias', perguntas: [
    { id: 'risco', texto: 'Tipo de risco', tipo: 'escolha', opcoes: ['Deslizamento', 'Alagamento', 'Desabamento', 'Erosão', 'Outro'], indice: true },
    { id: 'nivel', texto: 'Nível do risco', tipo: 'escolha', opcoes: ['Baixo', 'Médio', 'Alto', 'Muito alto'], ruim: ['Alto', 'Muito alto'], indice: true },
    { id: 'imoveis', texto: 'Imóveis afetados', tipo: 'numero', indice: true },
    { id: 'familias', texto: 'Famílias para retirar', tipo: 'numero', indice: true },
    { id: 'interditado', texto: 'Imóvel interditado?', tipo: 'sim_nao', opcoes: SN },
  ] },
  // ---------------- Assistência Social ----------------
  { id: 'visita_cras', foto: 'opcional', nome: 'Visita domiciliar do CRAS', area: 'assistencia', cor: '#0891b2', local: 'endereco', descricao: 'Situação da família e encaminhamentos', perguntas: [
    { id: 'achou', texto: 'Encontrou a família?', tipo: 'escolha', opcoes: ACHOU, ruim: ['Mudou de endereço'] },
    { id: 'situacao', texto: 'Situação encontrada', tipo: 'varias', opcoes: ['Fome', 'Desemprego', 'Violência', 'Criança fora da escola', 'Idoso sozinho', 'Pessoa com deficiência', 'Moradia precária'], ruim: ['Fome', 'Desemprego', 'Violência', 'Criança fora da escola', 'Idoso sozinho', 'Pessoa com deficiência', 'Moradia precária'], indice: true, opcional: true },
    { id: 'cadunico', texto: 'CadÚnico atualizado?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'enc', texto: 'Encaminhado para', tipo: 'varias', opcoes: ['CREAS', 'Saúde', 'Educação', 'Conselho Tutelar', 'Benefício eventual', 'Nenhum'], indice: true, opcional: true },
    { id: 'acomp', texto: 'Entra em acompanhamento?', tipo: 'sim_nao', opcoes: SN, indice: true },
  ] },
  { id: 'abordagem_rua', foto: 'opcional', nome: 'Abordagem de pessoa em situação de rua', area: 'assistencia', cor: '#475569', local: 'endereco', descricao: 'Local, quantas pessoas e o que aceitaram', perguntas: [
    { id: 'pessoas', texto: 'Pessoas abordadas', tipo: 'numero', indice: true },
    { id: 'criancas', texto: 'Crianças ou adolescentes', tipo: 'numero', indice: true },
    { id: 'aceitou', texto: 'Aceitou abrigo?', tipo: 'escolha', opcoes: ['Aceitou', 'Recusou', 'Já tem acompanhamento'], ruim: ['Recusou'], indice: true },
    { id: 'precisa', texto: 'Do que precisa', tipo: 'varias', opcoes: ['Alimentação', 'Saúde', 'Documentos', 'Dependência química', 'Trabalho', 'Voltar para a família'], indice: true, opcional: true },
  ] },
  { id: 'bolsa_familia', foto: 'opcional', nome: 'Bolsa Família em descumprimento', area: 'assistencia', cor: '#16a34a', local: 'endereco', descricao: 'Motivo e o que foi feito', perguntas: [
    { id: 'de', texto: 'Descumprimento de', tipo: 'escolha', opcoes: ['Frequência escolar', 'Vacinação', 'Pré-natal', 'Acompanhamento de saúde'], indice: true },
    { id: 'achou', texto: 'Encontrou a família?', tipo: 'escolha', opcoes: ACHOU, ruim: ['Mudou de endereço'] },
    { id: 'causa', texto: 'Causa', tipo: 'varias', opcoes: ['Doença', 'Falta de vaga', 'Transporte', 'Desinformação', 'Trabalho infantil', 'Outro'], indice: true, opcional: true },
    { id: 'resolvido', texto: 'Resolvido na visita?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
  ] },
  // ---------------- Todas as secretarias ----------------
  { id: 'contrato', nome: 'Fiscalização de contrato terceirizado', area: 'todas', cor: '#334155', local: 'unidade', descricao: 'Vigilante, limpeza e outros no posto', perguntas: [
    { id: 'servico', texto: 'Serviço', tipo: 'escolha', opcoes: ['Vigilância', 'Limpeza', 'Portaria', 'Manutenção', 'Cozinha', 'Outro'], indice: true },
    { id: 'posto', texto: 'Posto ocupado?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'horario', texto: 'No horário certo?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'], indice: true },
    { id: 'uniforme', texto: 'Uniformizado e identificado?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'] },
    { id: 'material', texto: 'Com material e equipamento?', tipo: 'sim_nao', opcoes: SN, ruim: ['Não'] },
    { id: 'nota', texto: 'Serviço', tipo: 'escolha', opcoes: BRR, ruim: ['Ruim'], indice: true },
  ] },
]

/** Formulários da área do cliente (os de "todas" entram em qualquer área) + os próprios do cliente.
 *  Dono 07/12: tudo é editável. Um formulário pronto editado no cliente (mesmo id) vale no lugar do pronto;
 *  um pronto marcado `oculto` sai da lista daquele cliente. Use `comOcultos` no Time ADM para poder voltar. */
export function formulariosDaArea(area: string | undefined, proprios: ModeloFormulario[] = [], comOcultos = false): ModeloFormulario[] {
  const a = /sa[uú]de/i.test(area ?? '') ? 'saude' : /infra/i.test(area ?? '') ? 'infraestrutura' : /assist/i.test(area ?? '') ? 'assistencia' : /outra/i.test(area ?? '') ? 'outra' : 'educacao'
  const doCliente = new Map(proprios.map((f) => [f.id, f]))
  const prontos = CATALOGO.filter((f) => f.area === a || f.area === 'todas').map((f) => {
    const c = doCliente.get(f.id)
    return c ? (c.oculto ? { ...f, oculto: true } : { ...f, ...c, id: f.id, editado: true, proprio: false, oculto: false }) : f
  })
  const ids = new Set(CATALOGO.map((f) => f.id))
  return [...prontos, ...proprios.filter((f) => !ids.has(f.id) && !f.oculto).map((f) => ({ ...f, proprio: true }))].filter((f) => comOcultos || !f.oculto)
}

/** Acha o modelo de um formulário: a versão do cliente (editada) vale antes da pronta. */
export const modeloDe = (id: string, proprios: ModeloFormulario[] = []) => proprios.find((f) => f.id === id && !f.oculto && f.perguntas?.length) ?? CATALOGO.find((f) => f.id === id)

export type Entrada = { foto: { url: string; path: string }; lat: number; lng: number; precisao?: number; em: number; endereco?: string; distancia_m?: number; fora?: boolean }
export type Resposta = {
  id: string; form: string; por: string; por_nome?: string; em: number
  /** foto de entrada do local com GPS (obrigatória, como na vistoria) */
  entrada?: Entrada
  lat?: number; lng?: number; precisao?: number; endereco?: string
  unidade_id?: number; unidade_nome?: string
  r: Record<string, string | number | string[]>
  fotos?: { url: string; path: string }[]; audios?: { url: string; path: string; dur?: number }[]; obs?: string
}

export const respostaRuim = (p: Pergunta, v: unknown) =>
  !!p.ruim?.length && (Array.isArray(v) ? v.some((x) => p.ruim!.includes(x)) : typeof v === 'string' && p.ruim.includes(v))

/** Índices de um formulário num período: quantas respostas, soma/média dos números e % de respostas ruins. */
export type Indice = { pergunta: Pergunta; texto: string; ruim?: boolean }
export function indicesDe(f: ModeloFormulario, rs: Resposta[]): Indice[] {
  const out: Indice[] = []
  for (const p of f.perguntas.filter((x) => x.indice)) {
    const vs = rs.map((r) => r.r?.[p.id]).filter((v) => v !== undefined && v !== '')
    if (!vs.length) continue
    if (p.tipo === 'numero') {
      const ns = vs.map(Number).filter((n) => Number.isFinite(n))
      const soma = ns.reduce((a, b) => a + b, 0)
      const media = soma / (ns.length || 1)
      out.push({ pergunta: p, texto: /%|porcent/i.test(p.texto) ? `média ${media.toFixed(0)}%` : `${soma} no total · média ${media.toFixed(1).replace('.', ',')}` })
    } else if (p.tipo === 'varias') {
      const cont: Record<string, number> = {}
      vs.forEach((v) => (Array.isArray(v) ? v : [v]).forEach((x) => { cont[String(x)] = (cont[String(x)] ?? 0) + 1 }))
      const top = Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} (${n})`).join(', ')
      out.push({ pergunta: p, texto: top })
    } else {
      const ruins = vs.filter((v) => respostaRuim(p, v)).length
      if (p.ruim?.length) out.push({ pergunta: p, texto: `${Math.round((ruins / vs.length) * 100)}% ${p.ruim.join(' / ').toLowerCase()}`, ruim: ruins / vs.length >= 0.3 })
      else {
        const cont: Record<string, number> = {}
        vs.forEach((v) => { cont[String(v)] = (cont[String(v)] ?? 0) + 1 })
        out.push({ pergunta: p, texto: Object.entries(cont).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} (${n})`).join(', ') })
      }
    }
  }
  return out
}
