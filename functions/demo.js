/*
 * Sugestão 46 (dono 20/12, desenho C "Sala de demonstração"): cliente de demonstração para vendas.
 * Um toque no Time ADM monta a "Prefeitura Demonstração" completa (Gabinete, Educação e Saúde), com pessoas,
 * unidades, comandos, vistorias e chamados de mentira; outro toque apaga tudo. O dono entra em cada pessoa pelo
 * "Entrar como" (função entrarComo, com a senha de 6 dígitos dele).
 *
 * Segurança: só o dono de verdade (e-mail confirmado, fora da entrada como outra pessoa). Os identificadores são FIXOS
 * (instituição "demonstracao", órgãos "demo-*", contas "demo-*"): o apagar só alcança esses caminhos e nunca um cliente real.
 * As contas de mentira não têm senha (ninguém entra nelas por e-mail); só pelo "Entrar como", que fica registrado.
 * O cliente leva demo: true, e a coleta, a conferência da coleta e as cobranças pulam ele.
 *
 * Dois modelos prontos (dono 25/12): kit 'prefeitura' (o de sempre, e o que vale quando o pedido não diz) e kit 'estado'
 * (Governo de Alagoas: Governador e Secretaria de Estado da Saúde, em demo-estado.js). Um não mexe no outro.
 *
 * Função HTTP "demoCliente": POST { kit, acao: 'estado' } | { kit, acao: 'criar', parte } | { kit, acao: 'apagar' }.
 * Partes: 'base', 'pessoas' e depois as do kit ('trabalho' e 'chamados' na prefeitura; 'trabalho', 'campo' e 'dados' no estado).
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const { ehDono } = require('./espelho')

const ORIGENS = ['https://timeadm.site', 'https://www.timeadm.site']
const INST = 'demonstracao'
const PREFEITURA = 'Prefeitura Demonstração'
const MARCA = 'Nosso Time Demonstração'
const DIA = 864e5
const ORGS = {
  gab: { id: 'demo-gabinete', nome: 'Gabinete do Prefeito', gabinete: true, modulos: { nosso_time: true }, setor: { id: 'demo-set-gab', nome: 'Gabinete' } },
  edu: { id: 'demo-educacao', nome: 'Secretaria de Educação', area: 'educacao', modulos: { inspecao: true, chamados: true, nosso_time: true }, setor: { id: 'demo-set-edu', nome: 'Ensino' } },
  sau: { id: 'demo-saude', nome: 'Secretaria de Saúde', area: 'saude', modulos: { inspecao: true, chamados: true, nosso_time: true }, setor: { id: 'demo-set-sau', nome: 'Atenção Básica' } },
}
/** As 9 pessoas: onde estão no Nosso Time (nt) e no Time em Campo (op). */
const PESSOAS = [
  { uid: 'demo-carlos-prado', nome: 'Carlos Prado', org: 'gab', nt: { tipo: 'prefeito' } },
  { uid: 'demo-helena-duarte', nome: 'Helena Duarte', org: 'gab', nt: { tipo: 'gabinete_prefeito' } },
  { uid: 'demo-ana-lima', nome: 'Ana Lima', org: 'edu', nt: { tipo: 'secretario', adm: true }, op: { role: 'adm_operacao', escopo_tela: 'ambos' } },
  { uid: 'demo-paulo-mendes', nome: 'Paulo Mendes', org: 'edu', nt: { tipo: 'setor' } },
  { uid: 'demo-rafael-souza', nome: 'Rafael Souza', org: 'edu', op: { role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true } } },
  { uid: 'demo-marta-braga', nome: 'Marta Braga', org: 'sau', nt: { tipo: 'secretario', adm: true }, op: { role: 'adm_operacao', escopo_tela: 'ambos' } },
  { uid: 'demo-jorge-tavares', nome: 'Jorge Tavares', org: 'sau', nt: { tipo: 'setor' } },
  { uid: 'demo-lucia-campos', nome: 'Lúcia Campos', org: 'sau', op: { role: 'inspetor', escopo_tela: 'inspecao', modulos: { inspecao: true } } },
  { uid: 'demo-bruno-teles', nome: 'Bruno Teles', org: 'sau', op: { role: 'operador_chamados', escopo_tela: 'chamados', modulos: { abrir: true, resolver: true } } },
]
const UNIDADES = {
  edu: [
    [101, 'Escola Municipal Monteiro Lobato', 'Região Norte', 'Escola', 'Rua das Acácias, 120, Centro'],
    [102, 'Escola Municipal Cecília Meireles', 'Região Norte', 'Escola', 'Av. Brasil, 845, Jardim Alto'],
    [103, 'Escola Municipal Paulo Freire', 'Região Sul', 'Escola', 'Rua do Sol, 33, Vila Nova'],
    [104, 'Creche Municipal Pequeno Príncipe', 'Região Sul', 'Creche', 'Rua das Flores, 210, Bela Vista'],
    [105, 'Escola Municipal Rui Barbosa', 'Região Leste', 'Escola', 'Av. Central, 1500, São José'],
    [106, 'Escola Municipal Anísio Teixeira', 'Região Leste', 'Escola', 'Rua Projetada, 18, Morada Verde'],
  ],
  sau: [
    [201, 'UBS Jardim Alto', 'Distrito 1', 'UBS', 'Rua dos Ipês, 400, Jardim Alto'],
    [202, 'UBS Vila Nova', 'Distrito 2', 'UBS', 'Rua do Comércio, 77, Vila Nova'],
    [203, 'UPA 24 horas Central', 'Distrito 1', 'UPA', 'Av. Brasil, 2000, Centro'],
    [204, 'Policlínica Municipal', 'Distrito 3', 'Policlínica', 'Rua da Saúde, 50, São José'],
  ],
}
/** O login (a trava de teste troca por um login falso em memória). */
let login = () => admin.auth()
const idOk = (x) => typeof x === 'string' && /^demo-[a-z0-9-]{1,60}$/.test(x)
const limpo = (x) => JSON.parse(JSON.stringify(x))
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)
const CARGOS = { prefeito: 'Prefeito', gabinete_prefeito: 'Gabinete do Prefeito', secretario: 'Secretário(a)', setor: 'Servidor(a)' }
const roleNome = { adm_operacao: 'ADM do Time em Campo', inspetor: 'Vistoriador(a)', operador_chamados: 'Equipe de chamados' }

/** Cliente no mesmo formato que o Time ADM grava (lib.ts salvarCliente), com a marca demo. */
function caminhosCliente(kit, o, agora) {
  const cli = limpo({ id: o.id, nome: o.nome, modelo: kit.modelo, status: 'ativo', modulos: o.modulos, prefeitura: kit.nome, instituicao: kit.inst,
    marca_nome: kit.marca, gabinete: o.gabinete || undefined, area: o.area, criado_em: agora, atualizado_em: agora, demo: true })
  return {
    [`timeadm/clientes/${o.id}`]: cli,
    [`orgaos/${o.id}/config`]: limpo({ nome: o.nome, modelo: kit.numero, logo_url: '', cor: '#103656', modulos: o.modulos, suspenso: false, prefeitura: kit.nome,
      marca_nome: kit.marca, instituicao: kit.inst, area: o.area, demo: true }),
    [`instituicoes/${kit.inst}/orgaos/${o.id}/config`]: { nome: o.nome, suspenso: false },
    [`instituicoes/${kit.inst}/config/orgaos/${o.id}`]: o.nome,
    ...Object.fromEntries(setoresDe(o).map((s) => [`instituicoes/${kit.inst}/orgaos/${o.id}/setores/${s.id}`, { nome: s.nome, criado_por: 'demo', criado_em: agora }])),
  }
}
const setoresDe = (o) => o.setores || [o.setor]

async function base(db, agora, kit = PREF) {
  const m = {
    [`instituicoes/${kit.inst}/config/nome`]: kit.nome,
    [`instituicoes/${kit.inst}/config/marca_nome`]: kit.marca,
    [`instituicoes/${kit.inst}/config/gabinete_org`]: kit.orgs.gab.id,
    [`instituicoes/${kit.inst}/config/demo`]: true,
    [kit.meta]: { criado_em: agora, por: 'dono', inst: kit.inst, orgs: Object.values(kit.orgs).map((o) => o.id) },
  }
  for (const o of Object.values(kit.orgs)) Object.assign(m, caminhosCliente(kit, o, agora))
  await db.ref().update(m)
}

async function pessoas(db, agora, kit = PREF) {
  const m = {}
  for (const p of kit.pessoas) {
    const email = `${p.uid.slice(5)}@demo.nossotime.site`
    const u = await login().getUser(p.uid).catch(() => null)
    if (!u) await login().createUser({ uid: p.uid, email, emailVerified: true, displayName: p.nome })
    const o = kit.orgs[p.org], s = setoresDe(o)[p.setor || 0]
    if (p.nt) {
      m[`instituicoes/${kit.inst}/orgaos/${o.id}/membros/${p.uid}`] = limpo({ nome: p.nome, tipo: p.nt.tipo, setor_id: s.id, setor_nome: s.nome, ativo: true, adm: p.nt.adm || undefined, criado_em: agora, dado_por: 'demo', demo: true })
      m[`instituicoes/${kit.inst}/orgaos/${o.id}/contatos/${p.uid}`] = { email }
      m[`nossotime_orgaos/${p.uid}/${kit.inst}/${o.id}`] = true
      if (o.gabinete) m[`instituicoes/${kit.inst}/gabinete/${p.uid}`] = true
    }
    if (p.op) {
      m[`orgaos/${o.id}/usuarios/${p.uid}`] = limpo({ nome: p.nome, email, ...p.op, ativo: true, criado_em: agora, dado_por: 'demo', demo: true })
      m[`usuarios_orgao/${p.uid}`] = o.id
    }
  }
  for (const [k, l] of Object.entries(kit.unidades)) for (const [id, name, district, kind, address] of l) {
    m[`orgaos/${kit.orgs[k].id}/unidades/${id}`] = { id, name, district, kind, address, cnes: '', status: 'ativa', origem: 'manual' }
  }
  await db.ref().update(m)
}

/** Comandos e tarefas (Nosso Time) e vistorias (Time em Campo), em vários estados, com datas de agora. */
async function trabalho(db, agora) {
  const m = {}
  const P = Object.fromEntries(PESSOAS.map((p) => [p.uid.replace('demo-', '').split('-')[0], p]))
  let n = 0
  const item = (orgK, de, para, x) => {
    const o = ORGS[orgK]
    const id = `demo-item-${++n}`
    const criado = agora - (x.idade ?? 5) * DIA
    const quem = [...new Set([de.uid, ...para.map((p) => p.uid)])]
    m[`instituicoes/${INST}/orgaos/${o.id}/itens/${id}`] = limpo({
      tipo: 'comando', nivel: x.nivel ?? 'normal', formato: x.formato ?? 'simples', titulo: x.titulo, descricao: x.descricao,
      criador: de.uid, criador_nome: de.nome, criador_assinatura: `${de.nome} · ${CARGOS[de.nt.tipo]}`, prazo: agora + x.prazo * DIA,
      criado_em: criado, atualizado_em: agora - (x.mexido ?? 1) * DIA, status: x.status ?? 'aberto',
      participantes: Object.fromEntries(para.map((p) => [p.uid, { nome: p.nome, papel: 'destino', adicionado_por: de.uid, em: criado, aceito: (x.status && x.status !== 'aberto') || undefined }])),
      responsaveis: Object.fromEntries(para.map((p) => [p.uid, p.nome])), responsavel: para[0].uid, responsavel_nome: para[0].nome,
      medida: x.formato === 'monitoramento' || x.formato === 'obra' ? 'pct' : undefined, progresso: x.progresso,
      fechamento: x.status === 'resolvido' ? { uid: para[0].uid, nome: para[0].nome, em: agora - DIA, texto: x.fechou ?? 'Feito e conferido.' } : undefined,
      demo: true,
    })
    for (const u of quem) m[`instituicoes/${INST}/orgaos/${o.id}/caixa/${u}/${id}`] = criado
  }
  const { carlos, helena, ana, paulo, marta, jorge } = P
  item('edu', carlos, [ana], { titulo: 'Reforma das salas da Escola Monteiro Lobato antes das aulas', nivel: 'urgente', formato: 'obra', status: 'andamento', progresso: 60, prazo: 20, idade: 30 })
  item('edu', carlos, [ana], { titulo: 'Plano para subir o IDEB nas escolas da Região Sul', nivel: 'media', formato: 'monitoramento', status: 'andamento', progresso: 35, prazo: 45, idade: 12 })
  item('edu', ana, [paulo], { titulo: 'Levantar as turmas sem professor de Matemática', status: 'andamento', prazo: 2, idade: 6 })
  item('edu', ana, [paulo], { titulo: 'Enviar a lista de alunos para o transporte escolar', nivel: 'urgente', prazo: -1, idade: 8 })
  item('edu', ana, [paulo], { titulo: 'Conferir a entrega da merenda na Creche Pequeno Príncipe', status: 'resolvido', prazo: -3, idade: 10, fechou: 'Entrega conferida, faltaram 2 caixas de leite e o fornecedor repôs.' })
  item('edu', helena, [ana], { titulo: 'Agenda do Prefeito na inauguração da quadra da Escola Rui Barbosa', prazo: 9, idade: 2 })
  item('sau', carlos, [marta], { titulo: 'Reduzir a fila de consultas na UBS Jardim Alto', nivel: 'urgente', formato: 'monitoramento', status: 'andamento', progresso: 45, prazo: 30, idade: 21 })
  item('sau', carlos, [marta], { titulo: 'Campanha de vacinação nas escolas em março', nivel: 'media', status: 'andamento', prazo: 60, idade: 4 })
  item('sau', marta, [jorge], { titulo: 'Repor os remédios em falta na UBS Vila Nova', nivel: 'urgente', prazo: 0, idade: 3 })
  item('sau', marta, [jorge], { titulo: 'Escala de plantão da UPA para o feriado', status: 'resolvido', prazo: -2, idade: 9, fechou: 'Escala fechada e publicada no mural.' })
  item('sau', marta, [jorge], { titulo: 'Relatório mensal de atendimentos da Policlínica', prazo: 5, idade: 1 })
  item('gab', carlos, [helena], { titulo: 'Preparar a reunião com os secretários na segunda', prazo: 3, idade: 1 })
  item('gab', carlos, [helena], { titulo: 'Responder o ofício do Ministério Público sobre as creches', nivel: 'urgente', status: 'andamento', prazo: 4, idade: 6 })
  item('gab', helena, [helena], { titulo: 'Organizar a visita do Prefeito às obras da Região Leste', status: 'resolvido', prazo: -5, idade: 14, fechou: 'Visita feita, fotos no álbum do gabinete.' })

  // vistorias concluídas: notas por ambiente (Bom, Regular, Péssimo), como o Time em Campo grava
  const vist = [
    ['edu', 101, 'rafael', 3, [['Sala de aula 1', 'Bom'], ['Banheiros', 'Péssimo', 'Hidráulica', 'Vazamento na pia e duas descargas sem funcionar.'], ['Cozinha', 'Regular', 'Limpeza / Outros', 'Azulejos soltos perto do fogão.']]],
    ['edu', 102, 'rafael', 6, [['Sala de aula 1', 'Bom'], ['Pátio', 'Bom'], ['Banheiros', 'Regular', 'Hidráulica', 'Torneira pingando.']]],
    ['edu', 103, 'rafael', 9, [['Sala de aula 1', 'Regular', 'Climatização', 'Ventilador parado.'], ['Biblioteca', 'Bom'], ['Telhado', 'Péssimo', 'Estrutura / Telhado', 'Goteira sobre a sala 3.']]],
    ['edu', 104, 'rafael', 12, [['Berçário', 'Bom'], ['Cozinha', 'Bom'], ['Pátio', 'Bom']]],
    ['sau', 201, 'lucia', 2, [['Recepção', 'Regular', 'Mobiliário', 'Cadeiras quebradas na espera.'], ['Consultório 1', 'Bom'], ['Farmácia', 'Bom']]],
    ['sau', 203, 'lucia', 5, [['Sala de espera', 'Bom'], ['Sala de medicação', 'Péssimo', 'Elétrica', 'Tomada solta e fiação aparente.'], ['Banheiros', 'Bom']]],
  ]
  vist.forEach(([k, unit, q, dias, amb], i) => {
    const p = P[q]; const o = ORGS[k]; const quando = agora - dias * DIA; const id = `demo-vist-${i + 1}`
    const rooms = amb.map(([name, situacao, categoria_problema, descricao], j) => limpo({ id: `a${j + 1}`, name, situacao, categoria_problema, descricao: descricao ?? 'Tudo em ordem.' }))
    const pess = rooms.filter((r) => r.situacao === 'Péssimo').length, reg = rooms.filter((r) => r.situacao === 'Regular').length
    m[`orgaos/${o.id}/inspecoes/${id}`] = limpo({
      id, unit_id: unit, owner: p.uid, inspected_on: iso(quando), inspector: p.nome, status: 'completed', rooms, modo_ia: true,
      general_reason: pess ? 'Há problema grave que precisa de conserto.' : reg ? 'Unidade em condição regular, com pontos a melhorar.' : 'Unidade em boa condição.', general_by: p.nome,
      created_at: new Date(quando).toISOString(), updated_at: new Date(quando).toISOString(),
      summary: { nivel: pess ? 'Péssimo' : reg ? 'Regular' : 'Bom', pontos: rooms.length, problemas: pess + reg, imediatas: pess, principais: rooms.filter((r) => r.situacao !== 'Bom').map((r) => r.name) },
      demo: true,
    })
  })
  await db.ref().update(m)
}

async function chamados(db, agora) {
  const o = ORGS.sau
  const bruno = PESSOAS.find((p) => p.uid === 'demo-bruno-teles')
  const lista = [
    ['demo-ch-1', 203, 'UPA 24 horas Central', 'Sala de medicação', 'Elétrica', 'Tomada solta e fiação aparente.', 'alta', 'aberto', 5],
    ['demo-ch-2', 201, 'UBS Jardim Alto', 'Recepção', 'Mobiliário', 'Cadeiras quebradas na espera.', 'media', 'andamento', 2],
    ['demo-ch-3', 202, 'UBS Vila Nova', 'Banheiros', 'Hidráulica', 'Descarga sem funcionar.', 'baixa', 'resolvido', 8],
  ]
  const m = {}
  for (const [id, unidade_id, unidade_nome, ambiente, categoria_problema, descricao, prioridade, status, dias] of lista) {
    const aberto = agora - dias * DIA
    m[`orgaos/${o.id}/chamados/${id}`] = limpo({
      unidade_id, unidade_nome, ambiente, categoria_problema, descricao, prioridade, status, prazo: aberto + 7 * DIA, aberto_em: aberto,
      aberto_por_nome: 'Lúcia Campos', responsavel_uid: bruno.uid, responsavel_nome: bruno.nome,
      iniciado_em: status !== 'aberto' ? aberto + DIA : undefined, resolvido_em: status === 'resolvido' ? aberto + 3 * DIA : undefined,
      resolvido_por_nome: status === 'resolvido' ? bruno.nome : undefined, relato: status === 'resolvido' ? 'Peça trocada e testada.' : undefined,
      historico: { h1: { em: aberto, nome: 'Lúcia Campos', acao: 'abriu' } }, demo: true,
    })
  }
  await db.ref().update(m)
}

/** O kit da prefeitura; o do estado mora em demo-estado.js, no mesmo formato. */
const PREF = { id: 'prefeitura', meta: 'timeadm/demo', inst: INST, nome: PREFEITURA, marca: MARCA, modelo: 'prefeitura', numero: 1, orgs: ORGS, pessoas: PESSOAS, unidades: UNIDADES, cargos: CARGOS, partes: { trabalho, chamados } }
const KITS = { prefeitura: PREF, estado: require('./demo-estado') }
const partesDe = (kit) => ({ base, pessoas, ...kit.partes })

/** O que existe agora, para a Sala de demonstração. */
async function estado(db, kit = PREF) {
  const meta = (await db.ref(kit.meta).get()).val()
  if (!meta) return { existe: false }
  const conta = (p) => db.ref(p).get().then((x) => x.numChildren())
  const nt = (no) => Promise.all(Object.values(kit.orgs).map((o) => conta(`instituicoes/${kit.inst}/orgaos/${o.id}/${no}`)))
  const op = (no) => Promise.all(Object.keys(kit.unidades).map((k) => conta(`orgaos/${kit.orgs[k].id}/${no}`)))
  const [itens, vist, un] = await Promise.all([nt('itens'), op('inspecoes'), op('unidades')])
  const soma = (l) => l.reduce((a, b) => a + b, 0)
  return {
    existe: true, criado_em: meta.criado_em, inst: kit.inst,
    numeros: { unidades: soma(un), comandos: soma(itens), vistorias: soma(vist), pessoas: kit.pessoas.length },
    pessoas: kit.pessoas.map((p) => ({ uid: p.uid, nome: p.nome, org: kit.orgs[p.org].id, org_nome: kit.orgs[p.org].nome,
      nt: p.nt ? { tipo: p.nt.tipo, adm: p.nt.adm === true, ativo: true, cargo: kit.cargos[p.nt.tipo] } : null,
      op: p.op ? { role: p.op.role, ativo: true, cargo: roleNome[p.op.role] } : null })),
  }
}

/** Apaga só os caminhos fixos da demonstração pedida e as contas demo-* dela. */
async function apagar(db, kit = PREF) {
  const m = { [kit.meta]: null, [`instituicoes/${kit.inst}`]: null, [`instituicoes_extensoes/${kit.inst}`]: null }
  for (const o of Object.values(kit.orgs)) { m[`timeadm/clientes/${o.id}`] = null; m[`timeadm/apagados/${o.id}`] = null; m[`orgaos/${o.id}`] = null }
  for (const p of kit.pessoas) {
    if (!idOk(p.uid)) continue
    for (const no of ['nossotime_orgaos', 'usuarios_orgao', 'paineis', 'pins', 'push_tokens', 'seguranca/espelho_ativo', 'seguranca/pin_erros', 'contatos']) m[`${no}/${p.uid}`] = null
  }
  // os dados públicos copiados são grandes: saem quadro por quadro, para não passar do tamanho de um pedido só
  const ext = db.ref(`instituicoes_extensoes/${kit.inst}/indicadores`)
  for (let s; (s = await ext.orderByKey().limitToFirst(4).get()).exists();) await ext.update(Object.fromEntries(Object.keys(s.val()).map((k) => [k, null])))
  await db.ref().update(m)
  await login().deleteUsers(kit.pessoas.map((p) => p.uid).filter(idOk)).catch(() => null)
  return { existe: false }
}

async function tratar(req, res) {
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  try {
    const u = await login().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no Time ADM.' })
    if (!ehDono(u)) return res.status(403).json({ erro: 'Só o dono cria a demonstração.' })
    const db = admin.database()
    const { acao, parte } = req.body || {}
    const nomeKit = (req.body || {}).kit ?? 'prefeitura'
    const kit = Object.hasOwn(KITS, nomeKit) ? KITS[nomeKit] : null
    if (!kit) return res.status(400).json({ erro: 'Pedido inválido.' })
    const partes = partesDe(kit)
    if (acao === 'estado') return res.json(await estado(db, kit))
    if (acao === 'apagar') return res.json(await apagar(db, kit))
    if (acao === 'criar' && Object.hasOwn(partes, parte)) {
      // as partes vêm em ordem; a primeira não roda por cima de uma demonstração que já existe
      const existe = (await db.ref(kit.meta).get()).exists()
      if (parte === 'base' && existe) return res.status(409).json({ erro: 'A demonstração já existe. Apague antes de criar outra.' })
      if (parte !== 'base' && !existe) return res.status(409).json({ erro: 'Comece pela primeira parte.' })
      await partes[parte](db, Date.now(), kit)
      return res.json({ ok: true, parte })
    }
    return res.status(400).json({ erro: 'Pedido inválido.' })
  } catch (e) {
    console.error('demoCliente', e && e.message)
    return res.status(500).json({ erro: 'Não deu agora. Tente de novo em instantes.' })
  }
}
functions.http('demoCliente', tratar)
module.exports = { usarLogin: (f) => { login = f }, tratar, estado, apagar, KITS, PESSOAS, ORGS, INST }
