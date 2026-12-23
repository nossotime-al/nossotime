/*
 * Rodada da análise completa do pente-fino, pedida à mão (.github/workflows/pente-fino.yml, entrada "analise"). NÃO muda nada no app.
 *   node pente-fino-ia-rodar.js medir                 conta fichas e tokens (contar tokens é de graça)
 *   node pente-fino-ia-rodar.js rodar {inst} {area}   lê as fichas e guarda o resultado cifrado em resultado.txt
 * O repositório é público: no registro só saem contagens; os casos saem cifrados com a chave pública de quem pediu (analise-chave-publica.pem).
 */
const fs = require('fs'), crypto = require('crypto'), admin = require('firebase-admin')
const F = require('./pente-fino-ia')
const { chaveCredor } = require('./pente-fino-portal')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const db = admin.database(), val = (p) => db.ref(p).get().then((s) => s.val())
const API = 'https://generativelanguage.googleapis.com/v1beta/models'
// dólar por 1 milhão de tokens (ai.google.dev/gemini-api/docs/pricing): [entrada, saída]
const PRECOS = { 'gemini-3.5-flash-lite': [0.3, 2.5], 'gemini-3.8-flash': [0.75, 3.75] }
const DOLAR = Number(process.env.IA_DOLAR || 6), TETO = Number(process.env.TETO_REAIS || 15)

async function chamar(modelo, metodo, corpo) {
  for (let k = 0; ; k++) {
    const r = await fetch(`${API}/${modelo}:${metodo}`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_CHAVE }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(300e3) }).catch((e) => ({ ok: false, status: 0, json: async () => ({ error: { message: e.message } }) }))
    const j = await r.json().catch(() => ({}))
    if (r.ok) return j
    if (k >= 4 || ![0, 429, 500, 503].includes(r.status)) throw new Error(`${r.status} ${String(j.error?.message || '').slice(0, 160)}`)
    await new Promise((ok) => setTimeout(ok, 4000 * 2 ** k))
  }
}

async function dados(inst) {
  const [pagos, itens, pc, mesa] = await Promise.all([val(`pentefino_cache/${inst}/portal_pagos`), val(`pentefino_cache/${inst}/portal_itens`), val(`pentefino_cache/${inst}/portal_contratos`), val(`pentefino/${inst}`)])
  const contratos = Object.values((pc && pc.partes) || {}).flat().filter(Boolean)
  const sinais = new Map(), hoje = new Map()
  const por = (nome, texto, onde, nivel) => { const k = chaveCredor(nome || ''); if (!k) return; if (texto) sinais.set(k, [...(sinais.get(k) || []), texto]); const h = hoje.get(k) || { onde: new Set(), nivel: '' }; h.onde.add(onde); if (nivel === 'grave') h.nivel = 'grave'; hoje.set(k, h) }
  const lista = (x) => Object.values(x || {}).filter(Boolean)
  for (const i of lista(mesa?.itens).filter((x) => x.origem === 'portal' || x.origem === 'pagamentos')) {
    const nomes = new Set([i.fornecedor, i.credor, ...lista(i.fornecedores).map((v) => v.nome)].filter((n) => typeof n === 'string' && n))
    for (const n of nomes) for (const f of lista(i.flags)) por(n, `${f.nome}: ${f.texto || ''}`, i.absurdo ? 'absurdos' : 'mesa', i.nivel)
  }
  for (const c of lista(mesa?.curva?.itens)) por(c.credor, '', 'curva', c.nivel)
  for (const [k, l] of sinais) sinais.set(k, [...new Set(l)].slice(0, 4))
  return { pagos: pagos || {}, itens: Object.fromEntries(Object.entries(itens || {}).map(([m, x]) => [m, x?.itens || []])), contratos, sinais, hoje }
}

async function clientes() {
  const { access_token: tok } = await admin.app().options.credential.getAccessToken()
  return Object.keys((await (await fetch('https://timeoperacao-eb6d2-default-rtdb.firebaseio.com/pentefino.json?shallow=true', { headers: { Authorization: `Bearer ${tok}` } })).json()) || {})
}

async function medir() {
  for (const inst of await clientes()) {
    const d = await dados(inst)
    const linhas = Object.values(d.pagos).reduce((t, m) => t + (m.linhas || []).length, 0)
    console.log(`${inst}: ${linhas} linhas de pagamento, ${d.contratos.length} contratos, ${d.sinais.size} empresas com sinal hoje`)
    for (const area of [null, 'saude']) for (const minimo of area ? [0, F.MINIMO] : [F.MINIMO]) {
      const { fichas, meses, fora } = F.montarFichas(d, { area, minimo })
      const lotes = F.emLotes(fichas), letras = lotes.reduce((t, l) => t + F.pedidoDoLote(l, meses).length, 0)
      const meio = lotes[lotes.length >> 1], tk = meio ? (await chamar('gemini-3.5-flash-lite', 'countTokens', { contents: [{ parts: [{ text: F.pedidoDoLote(meio, meses) }] }] })).totalTokens / F.pedidoDoLote(meio, meses).length : 0
      console.log(`${inst} ${area || 'tudo'} desde R$ ${minimo}: ${fichas.length} fichas, ${lotes.length} lotes, R$ ${Math.round(fichas.reduce((t, f) => t + f.total, 0) / 1e6)} mi, ${Math.round(letras * tk / 1e3)} mil tokens de entrada; sem contrato ${fichas.filter((f) => !f.contratos.length).length}; com tipo ${fichas.filter((f) => Object.keys(f.tipos).length).length}; fora: ${JSON.stringify(fora)}`)
    }
  }
}

async function rodar(inst, area) {
  const d = await dados(inst), { fichas, meses, fora } = F.montarFichas(d, { area: area === 'tudo' ? null : area })
  console.log(`${d.contratos.length} contratos; nas fichas ${fichas.reduce((t, f) => t + f.contratos.length, 0)}`)
  const lotes = F.emLotes(fichas), saida = { anterior: fichas.reduce((t, f) => t + f.anterior, 0), total: fichas.reduce((t, f) => t + f.total, 0), inst, area, fora, fichas: fichas.length, modelos: {} }
  for (const pedido of String(process.env.ANALISE_MODELOS || 'gemini-3.5-flash-lite').split(',')) {
    const [modelo, pensar] = pedido.split(':')
    const t0 = Date.now(), casos = [], normais = [], desc = {}, falhas = []
    let reais = 0, ent = 0, sai = 0, i = 0
    const [pe, ps] = PRECOS[modelo]
    await Promise.all(Array.from({ length: 16 }, async () => {
      while (i < lotes.length) {
        const lote = lotes[i++]
        if (reais > TETO) { falhas.push('teto de gasto'); continue }
        try {
          const j = await chamar(modelo, 'generateContent', { contents: [{ role: 'user', parts: [{ text: F.pedidoDoLote(lote, meses) }] }], generationConfig: { maxOutputTokens: 32000, responseMimeType: 'application/json', ...(pensar ? { thinkingConfig: { thinkingLevel: pensar } } : {}) } })
          const u = j.usageMetadata || {}, e = u.promptTokenCount || 0, s = (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0)
          ent += e; sai += s; reais += (e * pe + s * ps) / 1e6 * DOLAR
          const r = F.conferirResposta(JSON.parse((j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')), lote, meses)
          casos.push(...r.casos); normais.push(...r.normais); for (const [k, n] of Object.entries(r.descartados)) desc[k] = (desc[k] || 0) + n
        } catch (x) { falhas.push(String(x.message).slice(0, 120)) }
      }
    }))
    for (const c of casos) { const h = d.hoje.get(c.k); c.hoje = h ? { onde: [...h.onde], nivel: h.nivel } : null }
    const novos = casos.filter((c) => !c.hoje), g = (l) => l.filter((c) => c.nivel === 'grave').length
    const conta = {}; for (const c of casos) for (const s of c.sinais) conta[s] = (conta[s] || 0) + 1
    console.log(`${pedido} ${inst} ${area}: ${fichas.length} fichas em ${lotes.length} lotes, ${Math.round((Date.now() - t0) / 1e3)} s, ${ent} tokens lidos, ${sai} escritos, R$ ${reais.toFixed(2)}; casos ${casos.length} (graves ${g(casos)}), novos ${novos.length} (graves ${g(novos)}); vistos e normais ${normais.length}; sinais ${JSON.stringify(conta)}; descartados ${JSON.stringify(desc)}; falhas ${falhas.length} ${[...new Set(falhas)].join(' | ')}`)
    const vistos = new Set(casos.map((c) => c.k))
    console.log(`${pedido}: casos que o filtro de hoje tem nestas fichas e a análise não marcou: ${fichas.filter((f) => d.hoje.has(f.k) && !vistos.has(f.k)).length} de ${fichas.filter((f) => d.hoje.has(f.k)).length} (graves de hoje ${fichas.filter((f) => d.hoje.get(f.k)?.nivel === 'grave' && !vistos.has(f.k)).length})`)
    saida.modelos[pedido] = { casos, normais, reais, segundos: (Date.now() - t0) / 1e3 }
  }
  saida.textos = Object.fromEntries(fichas.map((f) => [f.chave, F.textoDaFicha(f, meses)]))
  saida.hoje = Object.fromEntries([...d.hoje].map(([k, h]) => [k, { onde: [...h.onde], nivel: h.nivel }]))
  const chave = crypto.randomBytes(32), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', chave, iv)
  const corpo = Buffer.concat([c.update(require('zlib').gzipSync(JSON.stringify(saida))), c.final()])
  const kc = crypto.publicEncrypt({ key: fs.readFileSync(__dirname + '/analise-chave-publica.pem'), oaepHash: 'sha256' }, chave)
  fs.writeFileSync('resultado.txt', Buffer.concat([kc, iv, c.getAuthTag(), corpo]).toString('base64').replace(/.{1,8000}/g, (l) => `CIFRADO:${l}\n`))
}

const [, , modo, inst, area] = process.argv
;(modo === 'rodar' ? rodar(inst, area) : medir()).then(() => process.exit(0)).catch((x) => { console.error(String(x.message || x).slice(0, 300)); process.exit(1) })
