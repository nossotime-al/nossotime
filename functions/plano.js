/*
 * Plano da gestão (pacotão item 9, peça 1; dono 21/12, desenho Cockpit): o chefe escreve o objetivo e o Nosso Time monta
 * a proposta do plano inteiro: programas, projetos (cada um vira um Monitoramento, que já existe no app) e as fases e
 * etapas de cada projeto (o mesmo formato das etapas do monitoramento). Nada vale antes do chefe aprovar no app.
 * Usa a mesma análise do sistema (comLimite, com o limite de gasto do cliente). Os textos não falam em "IA" (dono 21/12).
 * Grava em instituicoes/{inst}/orgaos/{org}/planos/{pid} = { objetivo, prazo, por, em, estado, proposta }.
 */
const admin = { database: () => require('firebase-admin').database() }
const { limparEtapas } = require('./etapas')

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const NUCLEO = ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete', 'assessoria']
const DIA = 864e5
const linha = (x, max) => String(x ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max)

/** Quem monta o plano: o núcleo da secretaria, o topo (gabinete da instituição) e o Time ADM pela entrada marcada. */
async function podePlanejar(u, inst, org) {
  const db = admin.database()
  if (u.espelho && u.espelho.adm === true && u.espelho.org === org) return true
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).val() === true) return true
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  return Boolean(m && m.ativo === true && NUCLEO.includes(m.tipo))
}

/**
 * Dono 27/12: "Só chefes criam, com exceção das super secretárias". Meta NOVA só de Secretário, Prefeito/Governador, Vice,
 * da super secretaria (Secretário e Gabinete dela) e do dono (também pela entrada marcada do Time ADM). A mesma lista de
 * podeCriarMeta (src/lib/modelo.ts) e de criaMeta (scripts/regras.mjs). Montar os projetos de uma meta que já existe segue podePlanejar.
 */
const CHEFES = ['secretario', 'prefeito', 'vice_prefeito']
async function podeCriarMeta(u, inst, org) {
  if (require('./espelho').ehDono(u)) return true
  if (u.espelho && u.espelho.adm === true && u.espelho.org === org) return true
  const db = admin.database(), membro = async (o) => (o ? (await db.ref(`instituicoes/${inst}/orgaos/${o}/membros/${u.uid}`).get()).val() : null)
  const m = await membro(org)
  if (m && m.ativo === true && (CHEFES.includes(m.tipo) || m.prefeito === true)) return true
  const gab = (await db.ref(`instituicoes/${inst}/config/gabinete_org`).get()).val(), gov = (await db.ref(`instituicoes/${inst}/config/governanca_org`).get()).val()
  const g = typeof gab === 'string' && idOk(gab) ? await membro(gab) : null
  if (g && g.ativo === true && (g.tipo === 'prefeito' || g.tipo === 'vice_prefeito')) return true
  const v = typeof gov === 'string' && idOk(gov) ? await membro(gov) : null
  return Boolean(v && v.ativo === true && (v.tipo === 'secretario' || v.tipo === 'gabinete'))
}

const ehObra = (m) => m?.de === 'obra' && linha(m.nome, 120).length >= 4
/** O que o chefe já disse na meta: o Nosso Time precisa partir daí, sem perguntar nem sugerir outra coisa (dono 24/12 9h55). */
function sobreAMeta(m) {
  if (!m) return []
  if (ehObra(m)) return [
    `A meta é UMA OBRA JÁ DECIDIDA: ${linha(m.nome, 120)}.${m.local ? ` Fica em: ${linha(m.local, 120)}.` : ''}${Number(m.dinheiro) > 0 ? ` Dinheiro previsto: R$ ${Math.round(Number(m.dinheiro)).toLocaleString('pt-BR')}.` : ''}`,
    'Leia o nome da obra e entenda o que ela é: reforma, ampliação ou construção, e de quê (hospital, escola, estrada, praça). Tudo o que você sugerir é para ESTA obra.',
    'O primeiro projeto do primeiro programa é a própria obra, com 4 a 5 fases na ordem certa e etapas próprias desse tipo de obra e de lugar. Exemplo: reforma de hospital funcionando pede obra por setores, remanejar o atendimento, limpeza e controle de infecção, vistoria dos bombeiros e da vigilância sanitária.',
    'Depois dela, no máximo 3 projetos, e só o que esta obra precisa para acontecer e ser usada (ex.: para onde vai o atendimento durante a obra, equipamentos, equipe para a reabertura).',
    'Não sugira outra obra, não sugira decidir se a obra deve ser feita e não repita a obra como se fosse outro projeto.',
  ]
  const n = (v) => (Number.isFinite(Number(v)) && v != null ? `${m.u === 'R$' ? 'R$ ' : ''}${Number(v).toLocaleString('pt-BR')}${m.u === '%' ? '%' : ''}` : '')
  return m.nome && n(m.meta) ? [`O número da meta: ${linha(m.nome, 120)}${n(m.base) ? `, hoje ${n(m.base)}` : ''}, precisa ${m.sentido === 'descer' ? 'baixar' : 'subir'} para ${n(m.meta)}. Todo projeto precisa mexer nesse número.`] : []
}

/** Confere e arruma a proposta: 1 a 4 programas, 1 a 4 projetos cada, datas dentro do prazo do objetivo. Null se não der. */
function limparPlano(o, agora, prazo, meta) {
  const progs = Array.isArray(o?.programas) ? o.programas : []
  const meses = Math.max(1, Math.round((prazo - agora) / (30 * DIA)))
  const out = []
  for (const p of progs.slice(0, 4)) {
    const nome = linha(p?.nome, 60)
    const projetos = []
    for (const j of (Array.isArray(p?.projetos) ? p.projetos : []).slice(0, 4)) {
      const titulo = linha(j?.titulo, 90)
      const cartoes = limparEtapas({ cartoes: j?.fases })
      if (!titulo || !cartoes) continue
      const ini = Math.min(meses - 1, Math.max(0, Math.round(Number(j?.mes_inicio) || 0)))
      const fim = Math.min(meses, Math.max(ini + 1, Math.round(Number(j?.mes_fim) || meses)))
      const orc = Number(j?.orcamento_reais)
      // a obra da meta é o primeiro projeto; nas outras metas, só o que for construção ou reforma de verdade (dono 24/12 9h55)
      const obra = ehObra(meta) ? !out.length && !projetos.length : j?.obra === true
      projetos.push({
        titulo: obra && ehObra(meta) ? linha(meta.nome, 90) : titulo, formato: obra ? 'obra' : 'monitoramento',
        responsavel: linha(j?.responsavel, 60), por_que: linha(j?.por_que, 200),
        inicio: agora + ini * 30 * DIA, fim: Math.min(prazo, agora + fim * 30 * DIA),
        ...(Number.isFinite(orc) && orc > 0 ? { orcamento: Math.round(orc) } : {}), cartoes,
      })
    }
    if (nome && projetos.length) out.push({ nome, projetos })
  }
  return out.length ? { programas: out } : null
}

function montarPrompt(objetivo, prazo, secretaria, contexto, meta) {
  const dataBr = (t) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })
  return [
    'Você é o planejamento da gestão pública brasileira (prefeitura ou governo). Monte o plano para cumprir o objetivo abaixo.',
    'Divida em 1 a 4 programas; cada programa com 1 a 4 projetos; cada projeto com 2 a 4 fases; cada fase com 2 a 5 etapas.',
    'Regras:',
    '- Português do Brasil simples, sem jargão. Etapa começa com verbo no infinitivo e pode ser comprovada com foto ou texto curto.',
    '- Responsável é uma função ou setor (ex.: "Diretoria de Atenção Especializada"), nunca nome de pessoa.',
    '- mes_inicio e mes_fim contam meses a partir de hoje (0 = este mês) e terminam até o prazo do objetivo.',
    '- orcamento_reais só quando houver base razoável; se não souber, deixe 0. Não invente números do lugar.',
    '- por_que: uma frase dizendo como o projeto ajuda o objetivo.',
    '- obra: true só quando o projeto é construir, reformar ou ampliar alguma coisa; nos outros, false.',
    'Responda só com JSON: {"programas":[{"nome":"...","projetos":[{"titulo":"...","obra":false,"responsavel":"...","por_que":"...","mes_inicio":0,"mes_fim":3,"orcamento_reais":0,"fases":[{"titulo":"...","etapas":["..."]}]}]}]}',
    '',
    `Secretaria: ${linha(secretaria, 120)}`,
    `Objetivo: ${linha(objetivo, 300)}`,
    ...sobreAMeta(meta),
    `Prazo do objetivo: ${dataBr(prazo)} (hoje é ${dataBr(Date.now())})`,
    contexto ? `${ehObra(meta) ? 'Outros trabalhos da secretaria, só para não repetir (não têm relação com esta obra)' : 'O que a secretaria já acompanha (não repita)'}: ${linha(contexto, 1200)}` : '',
  ].filter(Boolean).join('\n')
}

async function montarPlano({ u, inst, org, corpo, comLimite, lerJson }) {
  if (!idOk(inst) || !idOk(org)) throw Object.assign(new Error('Pedido inválido.'), { codigo: 400 })
  const objetivo = linha(corpo?.objetivo, 300)
  const prazo = Number(corpo?.prazo)
  const agora = Date.now()
  if (objetivo.length < 8) throw Object.assign(new Error('Escreva o objetivo com um pouco mais de detalhe.'), { codigo: 400 })
  if (!(prazo > agora + 14 * DIA && prazo < agora + 4 * 365 * DIA)) throw Object.assign(new Error('Escolha um prazo entre 2 semanas e 4 anos.'), { codigo: 400 })
  if (!(await podePlanejar(u, inst, org))) throw Object.assign(new Error('Só o chefe e o gabinete da secretaria montam o plano.'), { codigo: 403 })
  const db = admin.database()
  const base = db.ref(`instituicoes/${inst}/orgaos/${org}`)
  const pid = idOk(corpo?.pid) ? corpo.pid : base.child('planos').push().key
  const ref = base.child('planos').child(pid)
  const antes = (await ref.get()).val()
  // dono 27/12: meta nova só dos chefes e da super secretaria
  if (!antes && !(await podeCriarMeta(u, inst, org))) throw Object.assign(new Error('Quem cria meta são os chefes e a super secretaria.'), { codigo: 403 })
  if (antes && antes.estado === 'valendo') throw Object.assign(new Error('Este plano já está valendo.'), { codigo: 409 })
  if (antes && antes.estado === 'montando' && agora - (antes.em || 0) < 90e3) return { pid, estado: 'montando' }
  await ref.update({ objetivo, prazo, por: antes?.por || u.uid, em: agora, estado: 'montando', erro: null })
  try {
    // a meta já guardada (dado público, número ou obra) vai inteira: a sugestão é para ela
    const meta = idOk(antes?.para) ? (await base.child(`planos/${antes.para}/meta`).get()).val() : antes?.meta || null
    const nome = (await base.child('config/nome').get()).val() || org
    const itens = (await base.child('itens').orderByChild('criado_em').limitToLast(40).get()).val() || {}
    const contexto = Object.values(itens).filter((i) => i && i.status !== 'cancelado' && i.formato !== 'simples').map((i) => i.titulo).slice(0, 20).join('; ')
    const { texto, modelo } = await comLimite(inst, montarPrompt(objetivo, prazo, nome, contexto, meta), 3500, true, { org, parte: 'analise' })
    const proposta = limparPlano(lerJson(texto), agora, prazo, meta)
    if (!proposta) throw Object.assign(new Error('O plano veio incompleto. Tente de novo.'), { codigo: 502 })
    await ref.update({ estado: 'proposta', proposta, modelo: modelo || null, em: Date.now() })
    return { pid, estado: 'proposta' }
  } catch (e) {
    await ref.update({ estado: 'erro', erro: e.codigo ? e.message : 'Não foi possível montar o plano agora. Tente de novo em instantes.', em: Date.now() })
    throw e
  }
}

module.exports = { podeCriarMeta, montarPlano, limparPlano, montarPrompt, podePlanejar }
