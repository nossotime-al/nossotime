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
async function gemini(prompt, maxSaida = 1200) {
  const chave = process.env.GEMINI_CHAVE
  if (!chave) throw Object.assign(new Error('A IA ainda não foi ligada (falta a chave do Gemini).'), { codigo: 503 })
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODELO}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, maxOutputTokens: maxSaida } }),
  })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(`Gemini respondeu ${r.status}: ${j.error?.message || ''}`.trim()), { codigo: 502 })
  const texto = (j.candidates?.[0]?.content?.parts ?? []).map((p) => p.text || '').join('').trim()
  const u = j.usageMetadata || {}
  return { texto, entrada: u.promptTokenCount || 0, saida: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) }
}

/** Confere o limite do mês do cliente, chama a IA e soma o gasto. */
async function comLimite(inst, prompt, maxSaida) {
  const base = admin.database().ref(`instituicoes_extensoes/${inst}/consumo_ia`)
  const [lim, mes] = await Promise.all([base.child('limite_reais').get(), base.child('meses').child(mesDe(Date.now())).get()])
  const limite = typeof lim.val() === 'number' ? lim.val() : LIMITE_PADRAO
  const gasto = mes.val()?.reais || 0
  if (gasto >= limite) throw Object.assign(new Error(`O limite de gasto com IA deste mês (R$ ${limite.toFixed(2)}) já foi alcançado. Volta no mês que vem ou com um limite maior no Time ADM.`), { codigo: 429 })
  const g = await gemini(prompt, maxSaida)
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
    const { tipo, inst, org, item } = req.body || {}
    if (tipo !== 'auditoria' || !idOk(inst) || !idOk(org) || !idOk(item)) return res.status(400).json({ erro: 'Pedido inválido.' })
    if (!(await podePedir(u, inst, org, item))) return res.status(403).json({ erro: 'Só o chefe pode pedir esta avaliação.' })
    return res.json({ texto: await auditoria(inst, org, item, u.uid) })
  } catch (e) {
    console.error('ia', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'A IA não respondeu agora. Tente de novo em instantes.' })
  }
})

module.exports = { gemini, comLimite }
