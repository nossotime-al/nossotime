/*
 * Assistente do dono no Time ADM (pedido do dono 07/12, Modelo A "conversa ao lado").
 * Usa o CLAUDE (API da Anthropic, segredo ANTHROPIC_CHAVE, cobrança na conta do dono), não o Gemini.
 * Só o dono usa. O assistente NUNCA grava nada: devolve uma PROPOSTA de mudança, presa ao cliente aberto na tela.
 * O Time ADM mostra a proposta pintada (verde = novo, amarelo = mudou) e só grava depois do "Salvar" com a
 * senha de 6 dígitos. A mudança vale SÓ para aquele cliente (dono 07/12): os outros clientes não mudam.
 *
 * Pedidos (POST, crachá do Firebase no Authorization):
 *  - { tipo: 'conversar', cliente_id, tela, mensagens: [{ papel: 'user'|'assistant', texto, anexos?: [{ mime, b64, nome }] }] }
 *    -> { texto, proposta }  (foto e PDF vão direto para o Claude)
 *  - { tipo: 'transcrever', audio: { mime, b64 } } -> { texto }  (a fala vira texto pelo Gemini; o dono vê antes de enviar)
 *  - { tipo: 'apagar_conta', uid } -> { apagada, motivo }  (depois de apagar a pessoa: libera o e-mail se ela não tem mais acesso a nada)
 * Gasto guardado em timeadm/consumo_claude/{AAAA-MM} (para o contador de gastos do fim do Bloco 3).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')

const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site']
const DONO = 'bene.jr84@gmail.com'
const MODELO = process.env.CLAUDE_MODELO || 'claude-opus-5-5'
const MIMES_IMG = ['image/jpeg', 'image/png', 'image/gif', 'image/webp']
const MAX_B64 = 14 * 1024 * 1024 // por anexo (~10 MB de arquivo)
const MAX_TOTAL = 28 * 1024 * 1024
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const mesDe = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }).slice(0, 7)
const erro = (msg, codigo) => Object.assign(new Error(msg), { codigo })

/* ------------------------------------------------------------------ formato da resposta (saída estruturada) */
const nulo = (s) => ({ anyOf: [s, { type: 'null' }] })
const txt = { type: 'string' }
const lista = (items) => ({ type: 'array', items })
const obj = (properties) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false })
const PERGUNTA = obj({
  id: txt, texto: txt,
  tipo: { type: 'string', enum: ['sim_nao', 'escolha', 'varias', 'numero', 'texto'] },
  opcoes: lista(txt), ruim: lista(txt), indice: { type: 'boolean' }, opcional: { type: 'boolean' },
})
const ESQUEMA = obj({
  resposta: txt,
  cliente: nulo(obj({
    nome: nulo(txt), prefeitura: nulo(txt), marca_nome: nulo(txt), ibge_codigo: nulo(txt),
    area: nulo({ type: 'string', enum: ['educacao', 'saude', 'infraestrutura', 'assistencia', 'outra'] }),
    ambientes: nulo(lista(txt)),
  })),
  formularios: lista(obj({
    acao: { type: 'string', enum: ['criar', 'editar', 'apagar'] },
    id: txt, nome: txt, descricao: txt,
    local: { type: 'string', enum: ['endereco', 'unidade'] },
    foto: { type: 'string', enum: ['obrigatoria', 'opcional'] },
    cor: txt, perguntas: lista(PERGUNTA),
  })),
  acessos: lista(obj({ uid: txt, formulario: txt, liberar: { type: 'boolean' } })),
})

const SISTEMA = `Você é o assistente do dono da empresa Nosso Time dentro do Time ADM, o painel onde ele configura os clientes
(prefeituras, governos e secretarias) dos apps Nosso Time e Time em Campo. Fale em português do Brasil, simples, frases curtas,
sem jargão técnico e sem emoji. O dono não é programador.

O que você pode propor (nunca grava nada sozinho; o dono vê a proposta pintada na tela e salva com a senha dele):
1. Dados do cliente ("cliente"): nome, prefeitura (ou governo), marca_nome (nome que vai junto da marca "Nosso Time ..."),
   ibge_codigo (7 números cidade, 2 números estado), area (educacao, saude, infraestrutura, assistencia) e ambientes
   (lista dos ambientes da vistoria do prédio). Mande só os campos que mudam; os outros em null. Sem mudança: cliente = null.
2. Formulários das equipes ("formularios"): trabalho de campo que NÃO é a vistoria do prédio (a vistoria de escola, unidade de
   saúde, CRAS etc. já existe). Cada assunto é um formulário separado. Regras fixas: a foto de entrada do local com GPS é
   sempre obrigatória (não precisa pergunta para isso); foto = 'obrigatoria' na maioria, 'opcional' só quando prova por foto
   não faz sentido; sem IA no preenchimento.
   - acao 'criar': id novo começando com "p_" (letras minúsculas, números e _), nome, descricao curta, local ('endereco' = vai
     a um endereço com GPS; 'unidade' = numa unidade cadastrada), foto, cor em hex (#rrggbb, escura o bastante para texto branco),
     perguntas.
   - acao 'editar': qualquer formulário da tela, pronto ou próprio (tudo é editável no Time ADM). Use o MESMO id e mande o
     formulário inteiro já com a mudança (nome, perguntas etc.). O pronto editado vale só para este cliente.
   - acao 'apagar': mande id e nome, o resto vazio. Próprio é apagado; pronto sai só deste cliente (dá para voltar).
   Perguntas: id curto (minúsculas e _), texto, tipo (sim_nao, escolha, varias, numero, texto). sim_nao usa opcoes ["Sim","Não"].
   escolha/varias precisam de pelo menos 2 opcoes. "ruim" = respostas que contam como ruins (ficam vermelhas e entram no
   índice). indice = true quando a resposta deve aparecer em "Outros dados" no painel do chefe (sim/não, escolhas e números
   importantes). opcional = true só para texto livre ou várias escolhas que podem ficar em branco. Use [] quando não houver.
3. Acesso das pessoas aos formulários ("acessos"): uid da pessoa (da lista de pessoas da tela), id do formulário, liberar
   true/false.

Regras:
- Tudo vale SÓ para o cliente aberto na tela. Nunca proponha mudar outro cliente. Se o dono pedir algo de outro cliente,
  diga que ele precisa abrir aquele cliente.
- Se o pedido não estiver claro, pergunte antes de propor (proposta vazia: cliente null, formularios [], acessos []).
- Se vier foto ou PDF (ex.: uma ficha de papel), leia e transforme em formulário fiel ao documento.
- Em "resposta", diga em poucas linhas o que você propõe e lembre que ele confere na tela e salva com a senha.
  Não repita a proposta inteira na resposta.
- Não invente dados que você não tem (código IBGE, por exemplo): pergunte.`

/** Chama o Claude com saída estruturada; soma o gasto. Devolve o JSON, ou null se ele recusar. */
async function pedirClaude(chave, sistema, msgs, esquema) {
  const Anthropic = require('@anthropic-ai/sdk').default
  const claude = new Anthropic({ apiKey: chave })
  const pedido = {
    model: MODELO, max_tokens: 32000, system: sistema, messages: msgs,
    cache_control: { type: 'ephemeral' },
    output_config: { format: { type: 'json_schema', schema: esquema } },
  }
  let r
  try {
    // se o Claude recusar por engano, a Anthropic tenta de novo no modelo reserva recomendado (fallbacks "default")
    r = await claude.beta.messages.stream({ ...pedido, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }).finalMessage()
  } catch (e) {
    if (!(e instanceof Anthropic.BadRequestError)) throw e
    r = await claude.messages.stream(pedido).finalMessage()
  }
  const uso = r.usage || {}
  await admin.database().ref(`timeadm/consumo_claude/${mesDe(Date.now())}`).transaction((v) => ({
    chamadas: (v?.chamadas || 0) + 1,
    entrada: (v?.entrada || 0) + (uso.input_tokens || 0),
    cache_lido: (v?.cache_lido || 0) + (uso.cache_read_input_tokens || 0),
    cache_gravado: (v?.cache_gravado || 0) + (uso.cache_creation_input_tokens || 0),
    saida: (v?.saida || 0) + (uso.output_tokens || 0),
  })).catch(() => undefined)
  if (r.stop_reason === 'refusal') return null
  if (r.stop_reason === 'max_tokens') throw erro('A resposta ficou grande demais. Peça uma parte de cada vez.', 502)
  const bruto = r.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
  try { return JSON.parse(bruto) } catch { throw erro('O assistente respondeu fora do formato. Tente de novo.', 502) }
}

/** Monta o conteúdo de uma mensagem do dono: anexos (foto/PDF) + texto. */
function conteudo(m) {
  const partes = []
  for (const a of Array.isArray(m.anexos) ? m.anexos.slice(0, 8) : []) {
    if (!a || typeof a.b64 !== 'string' || a.b64.length > MAX_B64) throw erro('Anexo grande demais (até 10 MB cada).', 400)
    const nome = String(a.nome || '').slice(0, 120)
    if (a.mime === 'application/pdf') partes.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: a.b64 }, ...(nome ? { title: nome } : {}) })
    else if (MIMES_IMG.includes(a.mime)) partes.push({ type: 'image', source: { type: 'base64', media_type: a.mime, data: a.b64 } })
    else throw erro('Só dá para anexar foto (JPG, PNG, WEBP) ou PDF.', 400)
  }
  partes.push({ type: 'text', text: String(m.texto || '(sem texto, veja o anexo)').slice(0, 20000) })
  return partes
}

async function conversar(u, corpo) {
  const chave = process.env.ANTHROPIC_CHAVE
  if (!chave) throw erro('O assistente ainda não foi ligado (falta a chave do Claude, ANTHROPIC_CHAVE).', 503)
  const { cliente_id, tela, mensagens } = corpo
  if (!idOk(cliente_id) || !Array.isArray(mensagens) || !mensagens.length || mensagens.length > 60) throw erro('Pedido inválido.', 400)
  if (JSON.stringify(mensagens).length > MAX_TOTAL) throw erro('A conversa ficou grande demais com os anexos. Comece uma conversa nova.', 413)
  const existe = (await admin.database().ref(`timeadm/clientes/${cliente_id}/id`).get()).exists()
  if (!existe) throw erro('Cliente não encontrado.', 404)
  const msgs = mensagens.map((m) => (m.papel === 'assistant'
    ? { role: 'assistant', content: String(m.texto || '').slice(0, 20000) || '.' }
    : { role: 'user', content: conteudo(m) }))
  if (msgs[0].role !== 'user' || msgs[msgs.length - 1].role !== 'user') throw erro('Pedido inválido.', 400)
  // a tela atual do cliente vai junto da última mensagem (assim o começo da conversa fica no cache)
  const telaTxt = JSON.stringify({ cliente_id, ...(tela && typeof tela === 'object' ? tela : {}) }).slice(0, 120000)
  msgs[msgs.length - 1].content.unshift({ type: 'text', text: `TELA ATUAL DO CLIENTE ABERTO (só ele pode mudar):\n${telaTxt}` })

  const j = await pedirClaude(chave, SISTEMA, msgs, ESQUEMA)
  if (!j) return { texto: 'O assistente não quis responder este pedido. Tente escrever de outro jeito.', proposta: null }
  const proposta = { cliente: j.cliente || null, formularios: j.formularios || [], acessos: j.acessos || [] }
  const vazia = !proposta.cliente && !proposta.formularios.length && !proposta.acessos.length
  return { texto: String(j.resposta || ''), proposta: vazia ? null : { ...proposta, cliente_id } }
}

/* ------------------------------------------------------------------ novo cliente por texto, foto ou PDF (dono 07/12) */
const AREAS_ENUM = ['educacao', 'saude', 'infraestrutura', 'assistencia', 'outra']
const ESQUEMA_NOVO = obj({
  resposta: txt,
  cliente: nulo(obj({
    modelo: { type: 'string', enum: ['secretaria', 'prefeitura', 'governo'] },
    prefeitura: txt, marca_nome: txt,
    secretarias: lista(obj({ nome: txt, area: { type: 'string', enum: AREAS_ENUM }, ambientes: lista(txt), setores: lista(txt) })),
  })),
})
const SISTEMA_NOVO = `Você ajuda o dono da empresa Nosso Time a CADASTRAR um cliente novo no Time ADM (prefeitura, governo ou secretaria
única). Fale em português do Brasil, simples, sem emoji. Leia o pedido, o texto colado, a foto ou o PDF (ex.: organograma, lei de
estrutura, lista de secretarias) e preencha:
- modelo: 'prefeitura' (várias secretarias de um município), 'governo' (estado) ou 'secretaria' (uma secretaria só).
- prefeitura: nome oficial ("Prefeitura de Arapiraca", "Governo de Alagoas"); no modelo secretaria, o município ou estado.
- marca_nome: nome curto que vai junto da marca ("Arapiraca", "Alagoas").
- secretarias: cada secretaria que deve nascer agora, com o nome oficial e a área mais próxima (educacao, saude,
  infraestrutura, assistencia). Se não for nenhuma delas (Turismo, Cultura, Fazenda, Esporte, Meio Ambiente...), use 'outra'. O Gabinete do Prefeito/Governador nasce sozinho: NÃO coloque o gabinete na lista.
  ambientes: deixe [] para usar os ambientes padrão da área, ou liste se o documento trouxer os prédios/ambientes.
  setores: se o documento for um organograma ou lei de estrutura, liste os setores (departamentos, diretorias, coordenações)
  de cada secretaria, com o nome oficial curto; senão []. O dono escolhe quais setores ficam ativos.
Se faltar algo essencial, pergunte em "resposta" e mande cliente = null. Nada é criado sem o dono conferir e digitar a senha.`

async function novoCliente(corpo) {
  const chave = process.env.ANTHROPIC_CHAVE
  if (!chave) throw erro('O assistente ainda não foi ligado (falta a chave do Claude, ANTHROPIC_CHAVE).', 503)
  const { mensagens } = corpo
  if (!Array.isArray(mensagens) || !mensagens.length || mensagens.length > 40) throw erro('Pedido inválido.', 400)
  if (JSON.stringify(mensagens).length > MAX_TOTAL) throw erro('Anexos grandes demais. Comece de novo.', 413)
  const msgs = mensagens.map((m) => (m.papel === 'assistant' ? { role: 'assistant', content: String(m.texto || '.').slice(0, 20000) } : { role: 'user', content: conteudo(m) }))
  if (msgs[0].role !== 'user' || msgs[msgs.length - 1].role !== 'user') throw erro('Pedido inválido.', 400)
  const r = await pedirClaude(chave, SISTEMA_NOVO, msgs, ESQUEMA_NOVO)
  if (!r) return { texto: 'O assistente não quis responder este pedido. Tente escrever de outro jeito.', cliente: null }
  return { texto: String(r.resposta || ''), cliente: r.cliente || null }
}

/* ------------------------------------------------------------------ B3-13: setores de uma secretaria pelo organograma */
const ESQUEMA_SETORES = obj({ resposta: txt, setores: lista(txt) })
async function lerSetores(corpo) {
  const chave = process.env.ANTHROPIC_CHAVE
  if (!chave) throw erro('O assistente ainda não foi ligado (falta a chave do Claude, ANTHROPIC_CHAVE).', 503)
  const m = corpo.mensagem
  if (!m || typeof m !== 'object') throw erro('Pedido inválido.', 400)
  if (JSON.stringify(m).length > MAX_TOTAL) throw erro('Anexos grandes demais.', 413)
  const sec = String(corpo.secretaria || '').slice(0, 200)
  const sistema = `Você lê organogramas, leis de estrutura e listas para o Time ADM do Nosso Time. Português do Brasil, simples, sem emoji.
Liste em "setores" os setores (departamentos, diretorias, coordenações, gerências, núcleos) da secretaria "${sec}", com o nome oficial
curto, sem repetir e sem o próprio gabinete do secretário. Se o documento tiver várias secretarias, use só a pedida. Em "resposta",
diga em uma frase o que achou. O dono escolhe quais ficam ativos.`
  const r = await pedirClaude(chave, sistema, [{ role: 'user', content: conteudo(m) }], ESQUEMA_SETORES)
  if (!r) return { texto: 'O assistente não quis ler este documento.', setores: [] }
  return { texto: String(r.resposta || ''), setores: (r.setores || []).map((x) => String(x).trim()).filter((x) => x.length > 1).slice(0, 200) }
}

/* ------------------------------------------------------------------ IA Extra 3: leitor de documentos (unidades e servidores) */
const ESQUEMA_DOC = obj({
  resposta: txt,
  unidades: lista(obj({ nome: txt, codigo: txt, tipo: txt, endereco: txt, bairro: txt, regional: txt, telefone: txt, gestor: txt })),
  servidores: lista(obj({ nome: txt, email: txt, whatsapp: txt, cargo: txt, setor: txt })),
})
async function lerDocumento(corpo) {
  const chave = process.env.ANTHROPIC_CHAVE
  if (!chave) throw erro('O assistente ainda não foi ligado (falta a chave do Claude, ANTHROPIC_CHAVE).', 503)
  const m = corpo.mensagem
  if (!m || typeof m !== 'object') throw erro('Pedido inválido.', 400)
  if (JSON.stringify(m).length > MAX_TOTAL) throw erro('Anexos grandes demais.', 413)
  const sec = String(corpo.secretaria || '').slice(0, 200)
  const sistema = `Você lê documentos (ofício, PDF escaneado, planilha, foto, recorte do Diário Oficial, lista colada) para o Time ADM do
Nosso Time, cliente "${sec}". Português do Brasil, sem emoji. Extraia:
- unidades: escolas, unidades de saúde, CRAS, prédios. nome oficial, codigo (INEP, CNES ou outro, só números; '' se não houver), tipo,
  endereco, bairro, regional, telefone, gestor (diretor/gerente). Use '' no que não houver.
- servidores: pessoas da equipe. nome completo, email, whatsapp (com DDD, só números), cargo, setor. Use '' no que não houver.
Não invente nada que não esteja no documento. Em "resposta", diga em uma frase o que achou e o que ficou faltando.`
  const r = await pedirClaude(chave, sistema, [{ role: 'user', content: conteudo(m) }], ESQUEMA_DOC)
  if (!r) return { texto: 'O assistente não quis ler este documento.', unidades: [], servidores: [] }
  return { texto: String(r.resposta || ''), unidades: (r.unidades || []).slice(0, 1000), servidores: (r.servidores || []).slice(0, 1000) }
}

/* ------------------------------------------------------------------ IA Extra 7: Fábrica de Secretarias e Modelos */
const ESQUEMA_FAB = obj({
  resposta: txt,
  formulario: nulo(obj({
    nome: txt, descricao: txt,
    local: { type: 'string', enum: ['endereco', 'unidade'] },
    foto: { type: 'string', enum: ['obrigatoria', 'opcional'] },
    perguntas: lista(obj({
      texto: txt, tipo: { type: 'string', enum: ['sim_nao', 'escolha', 'varias', 'numero', 'texto'] },
      opcoes: lista(txt), ruim: lista(txt), indice: { type: 'boolean' }, opcional: { type: 'boolean' },
    })),
  })),
})
async function fabrica(corpo) {
  const chave = process.env.ANTHROPIC_CHAVE
  if (!chave) throw erro('O assistente ainda não foi ligado (falta a chave do Claude, ANTHROPIC_CHAVE).', 503)
  const pedido = String(corpo.pedido || '').slice(0, 4000)
  if (pedido.trim().length < 3) throw erro('Escreva o nome da pasta e o que ela fiscaliza.', 400)
  const sistema = `Você cria formulários de trabalho de campo para equipes técnicas de prefeituras e governos (app Time em Campo).
Português do Brasil, simples, sem emoji. A partir do nome da pasta e de uma frase sobre o que ela fiscaliza, monte UM formulário
completo e prático para o celular:
- local: 'unidade' se acontece num prédio cadastrado (escola, UBS, CRAS), senão 'endereco' (rua, obra, comércio, área de risco).
- foto: 'obrigatoria' quando a prova importa (quase sempre), senão 'opcional'. Toda visita já começa com foto de entrada e GPS.
- perguntas: 8 a 20, objetivas, na ordem da visita. tipo sim_nao (opcoes ['Sim','Não']), escolha (uma opção), varias (várias),
  numero ou texto (opcoes []). ruim = as respostas que indicam problema (gravidade; ficam vermelhas e entram no índice; [] se nenhuma).
  indice = true nas 2 a 5 perguntas mais importantes para o painel do chefe. opcional = true só em texto e observações.
Não repita a vistoria de prédios (estrutura, limpeza, banheiro): o formulário é do trabalho de campo da pasta. Em "resposta",
explique em uma frase o que montou. Se o pedido não der para entender, pergunte em "resposta" e mande formulario = null.`
  const r = await pedirClaude(chave, sistema, [{ role: 'user', content: pedido }], ESQUEMA_FAB)
  if (!r) return { texto: 'O assistente não quis montar este formulário.', formulario: null }
  return { texto: String(r.resposta || ''), formulario: r.formulario || null }
}

/** Fala do dono vira texto pelo Gemini (gasto pequeno, fora do limite dos clientes). */
async function transcrever(audio) {
  if (!audio || typeof audio.b64 !== 'string' || audio.b64.length > MAX_B64 || !/^audio\/[\w.+-]+$/.test(String(audio.mime))) throw erro('Áudio inválido.', 400)
  const { gemini } = require('./ia')
  const g = await gemini([
    { text: 'Transcreva em português do Brasil, palavra por palavra, o que a pessoa fala neste áudio. Responda só com o texto falado, sem comentários. Se não houver fala, não escreva nada.' },
    { inline_data: { mime_type: audio.mime, data: audio.b64 } },
  ], 2000)
  return { texto: String(g.texto || '').trim().slice(0, 8000) }
}

/** Dono 08/12 (Time ADM > Pessoas > Editar): troca o e-mail de ENTRADA de uma pessoa. A senha continua a mesma. */
async function trocarEmail({ uid, email }) {
  email = String(email || '').trim().toLowerCase()
  if (!uid || typeof uid !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { const e = new Error('E-mail inválido.'); e.codigo = 400; throw e }
  const atual = await admin.auth().getUser(uid)
  if (atual.email === DONO) { const e = new Error('O e-mail do dono não muda por aqui.'); e.codigo = 403; throw e }
  if (atual.email === email) return { ok: true }
  try { await admin.auth().updateUser(uid, { email, emailVerified: false }) } catch (x) {
    const e = new Error(x.code === 'auth/email-already-exists' ? 'Já existe outra conta com esse e-mail.' : 'Não deu para trocar o e-mail de entrada.'); e.codigo = 400; throw e
  }
  return { ok: true }
}

/** Dono 10/12: depois de apagar a pessoa no Time ADM, apaga a conta de login se não sobrou acesso nenhum (o e-mail fica livre). */
async function apagarConta({ uid }) {
  if (!idOk(uid)) throw erro('Pedido inválido.', 400)
  const r = await require('./contas').apagarContaSemAcesso(uid)
  return { apagada: r.apagada, motivo: r.apagada ? '' : r.motivo }
}

functions.http('assistenteAdm', async (req, res) => {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no Time ADM.' })
    if (!(u.email === DONO && u.email_verified)) return res.status(403).json({ erro: 'Só o dono usa o assistente.' })
    const corpo = req.body || {}
    if (corpo.tipo === 'transcrever') return res.json(await transcrever(corpo.audio))
    if (corpo.tipo === 'conversar') return res.json(await conversar(u, corpo))
    if (corpo.tipo === 'novo_cliente') return res.json(await novoCliente(corpo))
    if (corpo.tipo === 'setores') return res.json(await lerSetores(corpo))
    if (corpo.tipo === 'documento') return res.json(await lerDocumento(corpo))
    if (corpo.tipo === 'fabrica') return res.json(await fabrica(corpo))
    if (corpo.tipo === 'trocar_email') return res.json(await trocarEmail(corpo))
    if (corpo.tipo === 'apagar_conta') return res.json(await apagarConta(corpo))
    return res.status(400).json({ erro: 'Pedido inválido.' })
  } catch (e) {
    console.error('assistenteAdm', e.status || '', e.message)
    const status = e.codigo || (e.status === 401 ? 503 : e.status === 429 || e.status === 529 ? 429 : 500)
    const msg = e.codigo ? e.message
      : e.status === 401 ? 'A chave do Claude não foi aceita. Confira o segredo ANTHROPIC_CHAVE.'
      : e.status === 429 || e.status === 529 ? 'O Claude está ocupado agora. Tente de novo em 1 minuto.'
      : e.status === 400 && /credit|billing/i.test(e.message) ? 'Sem crédito na conta da Anthropic. Coloque crédito em console.anthropic.com.'
      : 'O assistente não respondeu agora. Tente de novo em instantes.'
    return res.status(status).json({ erro: msg })
  }
})
