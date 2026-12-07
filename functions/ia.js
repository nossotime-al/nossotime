/*
 * IA do app (pedido do dono 05/12): TODAS as IAs dos apps usam o Gemini, com limite de gasto por cliente no Time ADM.
 * Função HTTP "ia": o app manda o crachá (ID token) e o pedido; o servidor confere quem é, monta o texto com os dados
 * do banco (o app nunca manda o texto para a IA), confere o limite do mês e chama o Gemini.
 *
 * Gasto: instituicoes_extensoes/{inst}/consumo_ia/meses/{AAAA-MM} = { reais, chamadas, entrada, saida }.
 * Limite: instituicoes_extensoes/{inst}/consumo_ia/limite_reais (Time ADM; sem valor = LIMITE_PADRAO). Passou, a IA
 * para naquele cliente até o mês seguinte.
 * Segredos (GitHub > publicar-firebase.yml): GEMINI_CHAVE. Opcionais: GEMINI_MODELO, IA_PRECO_ENTRADA / IA_PRECO_SAIDA
 * (dólar por 1 milhão de tokens; o padrão é de propósito acima do preço do modelo leve) e IA_DOLAR.
 *
 * Tipos de pedido:
 *  - auditoria (B2-27): avaliação inicial da diligência, só auxílio ao chefe, nunca a palavra final.
 *  - analise / reuniao (B3-20): dossiê de um quadro de Dados públicos e resumo para a reunião com os técnicos.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')

const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site', 'https://timeoperacao.site', 'https://www.timeoperacao.site', 'https://timeadm.site', 'https://www.timeadm.site']
const DONO = 'bene.jr84@gmail.com'
const LIMITE_PADRAO = 50
const MODELO = process.env.GEMINI_MODELO || 'gemini-3.5-flash-lite'
const PRECO_ENTRADA = Number(process.env.IA_PRECO_ENTRADA || 1.5)
const PRECO_SAIDA = Number(process.env.IA_PRECO_SAIDA || 9)
const DOLAR = Number(process.env.IA_DOLAR || 6)
const CHEFES = ['prefeito', 'vice_prefeito', 'gabinete_prefeito', 'secretario', 'gabinete']
const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const mesDe = (t) => new Date(t).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' }).slice(0, 7)

/** Chama o Gemini. Devolve { texto, entrada, saida }. */
async function gemini(prompt, maxSaida = 1200, json = false) {
  const chave = process.env.GEMINI_CHAVE
  if (!chave) throw Object.assign(new Error('A IA ainda não foi ligada (falta a chave do Gemini).'), { codigo: 503 })
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({ contents: [{ role: 'user', parts: Array.isArray(prompt) ? prompt : [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: maxSaida, ...(json ? { responseMimeType: 'application/json' } : {}) } }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(`Gemini respondeu ${r.status}: ${j.error?.message || ''}`.trim()), { codigo: 502 })
  const texto = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text || '').join('').trim()
  const u = j.usageMetadata || {}
  return { texto, entrada: u.promptTokenCount || 0, saida: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) }
}

/** Confere o limite do mês do cliente, chama a IA e soma o gasto. */
async function comLimite(inst, prompt, maxSaida, json = false) {
  const base = admin.database().ref(`instituicoes_extensoes/${inst}/consumo_ia`)
  const [lim, mes] = await Promise.all([base.child('limite_reais').get(), base.child('meses').child(mesDe(Date.now())).get()])
  const limite = typeof lim.val() === 'number' ? lim.val() : LIMITE_PADRAO
  const gasto = mes.val()?.reais || 0
  if (gasto >= limite) throw Object.assign(new Error(`O limite de gasto com IA deste mês (R$ ${limite.toFixed(2)}) já foi alcançado. Volta no mês que vem ou com um limite maior no Time ADM.`), { codigo: 429 })
  const g = await gemini(prompt, maxSaida, json)
  const reais = ((g.entrada * PRECO_ENTRADA + g.saida * PRECO_SAIDA) / 1e6) * DOLAR
  await base.child('meses').child(mesDe(Date.now())).transaction((v) => ({
    reais: Math.round(((v?.reais || 0) + reais) * 1e4) / 1e4, chamadas: (v?.chamadas || 0) + 1,
    entrada: (v?.entrada || 0) + g.entrada, saida: (v?.saida || 0) + g.saida,
  }))
  return g.texto
}

const pct = (v) => (typeof v === 'number' ? `${v}%` : '-')
const dataBr = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Maceio' })

/** B2-27: avaliação inicial da diligência de auditoria. */
async function auditoria(inst, org, itemId, uid) {
  const B = admin.database().ref(`instituicoes/${inst}/orgaos/${org}`)
  const [it, dl] = await Promise.all([B.child('itens').child(itemId).get(), B.child('diligencias').child(itemId).get()])
  const i = it.val(), d = dl.val()
  if (!i || !d) throw Object.assign(new Error('Diligência não encontrada.'), { codigo: 404 })
  const regs = Object.values(i.registros || {}).filter((r) => ['progresso', 'parte_pct', 'fechamento'].includes(r.tipo)).sort((a, b) => a.em - b.em)
  const prompt = [
    'Você ajuda um chefe da gestão pública (prefeitura ou governo) a avaliar uma diligência de auditoria interna.',
    'Regras: escreva em português simples, frases curtas, sem jargão. Seja neutro: não acuse ninguém; aponte só o que os registros mostram.',
    'Isto é uma AVALIAÇÃO INICIAL, um auxílio. A decisão final é do chefe. Termine dizendo o que vale conferir pessoalmente.',
    'Formato: 1) Resumo em 2 frases. 2) Onde os números não batem. 3) O que os textos e anexos sustentam ou não. 4) O que conferir.',
    '',
    `Demanda: ${i.titulo}`,
    i.descricao ? `Descrição: ${String(i.descricao).slice(0, 1500)}` : '',
    `Prazo: ${i.prazo ? dataBr(i.prazo) : '-'}`,
    `Responsável pelo %: ${d.responsavel_nome}, marcou ${pct(d.pct_responsavel)} do projeto.`,
    'Partes declaradas pelos participantes:',
    ...Object.values(d.partes || {}).map((x) => `- ${x.nome}: ${pct(x.pct)}`),
    'Registros em ordem (data | quem | tipo | % | texto | anexos):',
    ...regs.slice(-60).map((r) => `- ${dataBr(r.em)} | ${r.nome} | ${r.tipo === 'parte_pct' ? 'parte informada' : r.tipo === 'fechamento' ? 'fechamento' : 'progresso do projeto'} | ${pct(r.pct)} | ${String(r.texto || '-').slice(0, 400)} | ${(r.anexos || []).length} anexo(s)`),
  ].filter(Boolean).join('\n')
  const texto = await comLimite(inst, prompt, 1500)
  await B.child('diligencias').child(itemId).child('ia').set({ texto, em: Date.now(), modelo: MODELO, por: uid })
  return texto
}


/* ------------------------------------------------------------------ B3-20: análise dos Dados públicos (pedido do dono 06/12)
 * "Veja a nossa análise": dossiê completo de um quadro (IA só roda quando o chefe aperta). Robô da memória: a análise anterior
 * do mesmo quadro vai junto no pedido, e a IA compara e não repete. "Reunião com o time de técnicos": só depois de o chefe
 * abrir a análise (analises_vistas/{uid}). Guardado em instituicoes_extensoes/{inst}/analises_ia/{escopo}/{quadro}/{id}.
 */
const QUADROS = { ibge: ['alfabetizacao', 'ibge_perfil'], emendas: ['emendas'], siconfi: ['siconfi'], repasses: ['repasses_estado'],
  educacao: ['educacao_inep'], datasus: ['sinan', 'sih', 'sia', 'sim', 'sinasc', 'siscan', 'sisvan', 'cnes', 'leitos', 'pni'], assistencia: ['cadunico'] }
const NOMES_QUADRO = { ibge: 'Dados do IBGE (perfil e alfabetização)', emendas: 'Emendas parlamentares', siconfi: 'Contas oficiais (Siconfi)',
  repasses: 'Repasses e convênios do Estado', educacao: 'Educação (INEP: IDEB, matrículas, rendimento)', datasus: 'Saúde (DATASUS)', assistencia: 'Assistência Social (CadÚnico e Bolsa Família)' }
const semAcento = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
function areaDoOrgao(nome) {
  const n = semAcento(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  return null
}
const AREA_QUADRO = { educacao: 'educacao', datasus: 'saude', assistencia: 'assistencia-social' }
/** Corta listas grandes para caber no pedido (a IA recebe o essencial, não a planilha inteira). */
function enxuto(v, prof = 0) {
  if (Array.isArray(v)) return v.slice(0, prof ? 15 : 40).map((x) => enxuto(x, prof + 1))
  if (v && typeof v === 'object') {
    const o = {}
    const chaves = Object.keys(v)
    for (const k of chaves.slice(0, prof > 1 ? 25 : 80)) o[k] = enxuto(v[k], prof + 1)
    if (chaves.length > (prof > 1 ? 25 : 80)) o._mais = `${chaves.length} itens no total`
    return o
  }
  return typeof v === 'string' ? v.slice(0, 300) : v
}
/** Escopo de quem pede: prefeito/governador/gabinete/dono = tudo; secretaria com área = só a área dela. */
async function escopoDe(u, inst, org) {
  const db = admin.database()
  const nome = (await db.ref(`instituicoes/${inst}/orgaos/${org}/config/nome`).get()).val() || org
  const gab = (await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).exists()
  const area = gab ? null : areaDoOrgao(nome)
  return { area, escopo: area || 'todas', nome }
}
async function podeDados(u, inst, org) {
  if (u.email === DONO && u.email_verified) return true
  const db = admin.database()
  if ((await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true) return true
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).exists()) return true
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  return Boolean(m && m.ativo === true && (CHEFES.includes(m.tipo) || m.prefeito === true))
}
const REGRAS_TEXTO = [
  'Você é o analista de dados públicos de um chefe da gestão pública brasileira (prefeito, governador ou secretário).',
  'Escreva em português simples, frases curtas, sem jargão. Use só os números que estão nos dados; se faltar dado, diga que falta. Nunca invente número.',
  'Seja um auxiliar na resolução dos problemas: concreto, com prazos reais e responsáveis por função (ex.: "Diretoria de Atenção Básica"), nunca nomes de pessoas.',
].join('\n')

async function analiseDados(u, inst, org, quadro) {
  const db = admin.database()
  const { area, escopo, nome } = await escopoDe(u, inst, org)
  if (area && AREA_QUADRO[quadro] && AREA_QUADRO[quadro] !== area) throw Object.assign(new Error('Este quadro não é da sua área.'), { codigo: 403 })
  const base = db.ref(`instituicoes_extensoes/${inst}`)
  const lugar = (await base.child('indicadores/lugar').get()).val() || {}
  const dados = {}
  for (const f of QUADROS[quadro]) { const v = (await base.child(`indicadores/${f}`).get()).val(); if (v) dados[f] = enxuto(v) }
  if (!Object.keys(dados).length) throw Object.assign(new Error('Este quadro ainda não tem dados coletados para analisar.'), { codigo: 409 })
  const hist = base.child(`analises_ia/${escopo}/${quadro}`)
  const ult = (await hist.orderByChild('em').limitToLast(1).get()).val()
  const anterior = ult ? Object.values(ult)[0] : null
  const prompt = [
    REGRAS_TEXTO,
    `Lugar: ${lugar.nome || nome} (${lugar.tipo === 'estado' ? 'estado inteiro' : 'município'}).${area ? ` Quem pede é a secretaria da área "${area}": olhe só para essa área.` : ''}`,
    `Quadro: ${NOMES_QUADRO[quadro]}. Hoje: ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}.`,
    anterior
      ? `ROBÔ DA MEMÓRIA: a análise anterior deste quadro foi em ${new Date(anterior.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}. Ela disse: ${JSON.stringify({ resumo: anterior.resumo, mudou: anterior.mudou, prioridades: anterior.prioridades, numeros: anterior.numeros }).slice(0, 6000)}. NÃO repita o que já foi dito: compare, diga o que melhorou, o que piorou e o que continua igual, e traga só o que é novo.`
      : 'Esta é a primeira análise deste quadro: em "mudou", deixe a lista vazia e diga no resumo que é a primeira.',
    'Responda SÓ com um JSON neste formato:',
    '{"situacao":"bom|atencao|critico","resumo":"2 frases","prazo":"até quando resolver antes de virar problema maior, com data ou mês",' +
      '"numeros":[{"indicador":"","valor":""}],' +
      '"mudou":[{"indicador":"","antes":"","agora":"","direcao":"melhorou|piorou|igual"}],' +
      '"melhorar":[{"ponto":"o que pode melhorar","como":"como melhorar"}],"se_nao_melhorar":"o que acontece",' +
      '"impacto":{"resolver":"","deixar":""},"prioridades":[{"ordem":1,"titulo":"","urgencia":"urgente|alta|normal"}],' +
      '"cobrar":[{"quem":"função ou setor","oque":"","ate":"dd/mm/aaaa"}]}',
    'Use até 8 números principais em "numeros" (eles servem para a próxima comparação). Prioridades em ordem, da mais urgente para a menos.',
    'DADOS:', JSON.stringify(dados).slice(0, 60000),
  ].join('\n')
  const bruto = await comLimite(inst, prompt, 3000, true)
  let a
  try { a = JSON.parse(bruto.replace(/^```(json)?|```$/g, '').trim()) } catch { throw Object.assign(new Error('A IA respondeu fora do formato. Tente de novo.'), { codigo: 502 }) }
  const reg = { ...a, em: Date.now(), por: u.uid, modelo: MODELO, quadro, escopo, anterior_em: anterior?.em || null }
  const ref = hist.push()
  await ref.set(reg)
  await db.ref(`instituicoes_extensoes/${inst}/analises_vistas/${u.uid}/${escopo}_${quadro}`).set(reg.em)
  return { id: ref.key, ...reg }
}

async function reuniaoTecnicos(u, inst, org, quadro, id) {
  const db = admin.database()
  const { escopo } = await escopoDe(u, inst, org)
  const vista = (await db.ref(`instituicoes_extensoes/${inst}/analises_vistas/${u.uid}/${escopo}_${quadro}`).get()).val()
  if (!vista) throw Object.assign(new Error('Abra primeiro "Veja a nossa análise" deste quadro.'), { codigo: 409 })
  const ref = db.ref(`instituicoes_extensoes/${inst}/analises_ia/${escopo}/${quadro}/${id}`)
  const a = (await ref.get()).val()
  if (!a) throw Object.assign(new Error('Análise não encontrada.'), { codigo: 404 })
  const prompt = [
    REGRAS_TEXTO,
    `Prepare o chefe para uma reunião com a equipe técnica do assunto "${NOMES_QUADRO[quadro]}", com base nesta análise de ${new Date(a.em).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' })}:`,
    JSON.stringify({ situacao: a.situacao, resumo: a.resumo, numeros: a.numeros, mudou: a.mudou, melhorar: a.melhorar, prioridades: a.prioridades, cobrar: a.cobrar, prazo: a.prazo }).slice(0, 12000),
    'Se os dados forem bons, as ações são para continuar dando certo.',
    'Responda SÓ com um JSON: {"quadro_atual":"3 frases com os dados atualizados","manter":["o que está dando certo"],"corrigir":["o que está dando errado"],' +
      '"acoes":[{"tecnico":"função do técnico","acao":"","prazo":"dd/mm/aaaa"}],"cobrar_proxima":["o que o chefe cobra na próxima reunião"],"nao_esperar":["o que não pode ficar para depois"]}',
  ].join('\n')
  const bruto = await comLimite(inst, prompt, 2500, true)
  let r
  try { r = JSON.parse(bruto.replace(/^```(json)?|```$/g, '').trim()) } catch { throw Object.assign(new Error('A IA respondeu fora do formato. Tente de novo.'), { codigo: 502 }) }
  const reg = { ...r, em: Date.now(), por: u.uid }
  await ref.child('reuniao').set(reg)
  return reg
}

/** Quem pode pedir: dono / equipe do Time ADM, chefes e gabinete do órgão, gabinete da instituição ou quem criou o item. */
async function podePedir(u, inst, org, itemId) {
  if (u.email === DONO && u.email_verified) return true
  const db = admin.database()
  if ((await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true) return true
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).exists()) return true
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  if (!m || m.ativo !== true) return false
  if (CHEFES.includes(m.tipo) || m.adm === true) return true
  return (await db.ref(`instituicoes/${inst}/orgaos/${org}/itens/${itemId}/criador`).get()).val() === u.uid
}

functions.http('ia', async (req, res) => {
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
    if (!u) return res.status(401).json({ erro: 'Entre de novo no app.' })
    const { tipo, inst, org, item, quadro, id, midias, audio } = req.body || {}
    if (tipo === 'transcrever' && idOk(org)) {
      const { transcrever } = require('./iaVistoria')
      return res.json(await transcrever({ u, org, audio, comLimite }))
    }
    if (tipo === 'vistoria' && idOk(org) && idOk(id)) {
      const { notasVistoria } = require('./iaVistoria')
      return res.json(await notasVistoria({ u, org, id, midias, comLimite, modelo: MODELO }))
    }
    if ((tipo === 'analise' || tipo === 'reuniao') && idOk(inst) && idOk(org) && Object.prototype.hasOwnProperty.call(QUADROS, quadro)) {
      if (!(await podeDados(u, inst, org))) return res.status(403).json({ erro: 'Só os chefes pedem a análise dos dados públicos.' })
      if (tipo === 'analise') return res.json(await analiseDados(u, inst, org, quadro))
      if (!idOk(id)) return res.status(400).json({ erro: 'Pedido inválido.' })
      return res.json(await reuniaoTecnicos(u, inst, org, quadro, id))
    }
    if (tipo !== 'auditoria' || !idOk(inst) || !idOk(org) || !idOk(item)) return res.status(400).json({ erro: 'Pedido inválido.' })
    if (!(await podePedir(u, inst, org, item))) return res.status(403).json({ erro: 'Só o chefe pode pedir esta avaliação.' })
    return res.json({ texto: await auditoria(inst, org, item, u.uid) })
  } catch (e) {
    console.error('ia', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'A IA não respondeu agora. Tente de novo em instantes.' })
  }
})

module.exports = { gemini, comLimite }
