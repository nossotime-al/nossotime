/*
 * Entrada protegida do pente-fino (dono 22/12: "Pode montar"; "vai ser assim até quando eu quiser").
 * O portal da transparência do Estado não aceita a conexão da coleta de São Paulo, mas abre no computador do dono.
 * O robô do computador dele (robo-computador/robo-portal-al.ps1, ligado pelo próprio Windows às 5h30, 12h30 e 19h30, meia hora antes das rodadas) lê o
 * portal e manda os dados para cá, pela função penteFino, com a chave do robô no cabeçalho X-Robo-Chave.
 *
 * Segurança: só a chave do robô entra (aqui fica só o resumo SHA-256 dela, nunca a chave); só o cliente do Estado
 * (governo-de-alagoas); só estas ações: "meses" (quais meses faltam), "pagos" (um mês de pagamentos já somado por empresa
 * e órgão), "contratos" (uma parte da lista) e, para o robô de filtro (dono 22/12: "Pode montar"), "tipos" (um mês de
 * pagamentos por órgão, elemento e subelemento), "diretas" e "atas" (uma parte das contratações diretas e dos usos de ata). Os dados vão para pentefino_cache, fechado no banco, e a rodada do
 * pente-fino usa como a leitura do portal.
 * Filtro forte (dono 22/12): "itens" (um mês lido dia a dia: por órgão, empresa e subelemento, com os dias de pagamento, o
 * maior dia e os dias perto do limite da dispensa), "estado" (o que já está guardado, para o robô ler só o que falta) e
 * "lista" (listas a mais do portal: restos a pagar, emendas, convênios, imóveis e mobiliário; só guardadas por enquanto,
 * nenhuma regra de alerta sai delas sem o dono aprovar).
 */
const crypto = require('crypto')
const { mesesDoHistorico, contratoAL } = require('./pente-fino-portal')

// resumo da chave que o instalar.bat cria no computador do dono (a chave nunca sai de lá); vazio = nenhum robô entra
const RESUMO_CHAVE = '7c5dffaafbd9b5a6db71cfe8f2ce228b026eb26b37b01065753e0cb08618b92b' // computador do dono, 22/12
const INST = 'governo-de-alagoas'
const MES = /^20\d\d-(0[1-9]|1[0-2])$/
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const LISTAS = ['restos_a_pagar', 'restos_pagos', 'emendas', 'convenios', 'imoveis', 'mobiliario']
const numero = (v) => typeof v === 'number' && Number.isFinite(v)
const numAL = (v) => typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0

function chaveConfere(chave) {
  if (!/^[0-9a-f]{64}$/.test(RESUMO_CHAVE) || typeof chave !== 'string' || chave.length < 20 || chave.length > 200) return false
  const a = Buffer.from(crypto.createHash('sha256').update(chave).digest('hex'))
  return crypto.timingSafeEqual(a, Buffer.from(RESUMO_CHAVE))
}

/**
 * Meses desde dez/2025 que o robô deve ler: os que faltam, o atual e o anterior (sempre de novo) e, 22/12 (dono: "E o resto
 * do ano?"; o portal publicou out e nov pela metade e dez zerado), todo mês lido há menos de 60 dias do fim dele, porque o
 * Estado ainda lança pagamentos com atraso.
 */
// dono 22/12 ("Faz assim"): uma vez por dia o robô relê o ano todo desde dez/2025, para pegar pagamento que o portal mudou para trás
const RELER_TUDO_HORAS = 20
function mesesParaLer(guardados, agora = Date.now(), indiceItens = null) {
  const hoje = new Date(agora - 3 * 3600e3)
  const todos = [], out = []
  for (let m = 0, total = mesesDoHistorico(hoje); m < total; m++) {
    const mes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1)).toISOString().slice(0, 7)
    todos.push(mes)
    const g = (guardados || {})[mes]
    const fim = Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 1)
    if (m < 2 || !g || !(Number(g.em) >= fim + 60 * 864e5)) out.push(mes)
  }
  // a releitura do dia: se algum mês da leitura dia a dia tem mais de 20 horas, todos voltam (o mais antigo manda)
  if (indiceItens && Object.keys(indiceItens).length) {
    const ems = todos.map((m) => Number((indiceItens[m] || {}).em) || 0)
    if (Math.min(...ems) < agora - RELER_TUDO_HORAS * 3600e3) return todos
  }
  return out
}

/** Soma as linhas de um mês por empresa e órgão (o mesmo formato que a coleta de São Paulo grava). */
function somarLinhas(linhas) {
  const m = new Map()
  for (const l of linhas || []) {
    const credor = curto(l.nome_favorecido ?? l.credor, 140), ug = curto(l.orgao_descricao ?? l.ug, 120), v = numAL(l.valor_pago ?? l.pago ?? l.valor)
    if (!credor || !v) continue
    const k = `${credor}|${ug}`
    const x = m.get(k) || { credor, ug, valor: 0, n: 0 }
    x.valor += v; x.n += Number(l.n) || 1
    m.set(k, x)
  }
  return [...m.values()].map((x) => ({ ...x, valor: Math.round(x.valor * 100) / 100 }))
}

/**
 * Trata um pedido do robô. Devolve { status, corpo }. db = admin.database().
 * 22/12 (dono: "Ele não tem que passar de novo amanhã... enquanto meu computador tiver ligado ele vai revendo e filtrando
 * de novo"): toda leitura nova gravada marca pentefino_rodada/leitura_nova; a rotina do Google, de hora em hora, pede uma
 * rodada do pente-fino (o filtro inteiro) quando a leitura nova é mais nova que a última rodada (pente-fino-vigia-rodada.js).
 */
/*
 * Corte de gasto 3 (dono 22/12, "Aplicar os 4"): o robô relê o portal a cada 2 horas e quase sempre manda o mesmo dado.
 * Antes, toda leitura marcava "leitura nova" e pedia a rodada inteira do filtro (job de 8 GB em São Paulo). Agora só marca
 * quando a parte lida mudou de verdade (impressão digital do conteúdo, guardada por parte). Nenhum dado deixa de ser gravado.
 */
const ACOES_SEM_MARCA = ['meses', 'estado', 'versao']
function impressao(b) {
  const parte = crypto.createHash('sha1').update(JSON.stringify({ a: b.acao, n: b.nome ?? null, m: b.mes ?? null, p: b.parte ?? b.pagina ?? null, d: b.dia ?? null, t: b.tipo ?? null })).digest('hex').slice(0, 20)
  return { parte, conteudo: crypto.createHash('sha1').update(JSON.stringify(b)).digest('hex') }
}
async function entrada(db, chave, b, agora = Date.now()) {
  const r = await tratarPedido(db, chave, b, agora)
  if (r.status === 200 && b && !ACOES_SEM_MARCA.includes(b.acao)) {
    const { parte, conteudo } = impressao(b)
    const ref = db.ref(`pentefino_rodada/impressoes/${parte}`)
    const antes = (await ref.get()).val()
    if (antes !== conteudo) {
      await ref.set(conteudo)
      await db.ref('pentefino_rodada/leitura_nova').set(agora)
    }
  }
  return r
}

async function tratarPedido(db, chave, b, agora) {
  if (!chaveConfere(chave)) return { status: 401, corpo: { erro: 'chave do robô não confere' } }
  if (!b || b.inst !== INST) return { status: 400, corpo: { erro: 'cliente inválido' } }
  const base = `pentefino_cache/${INST}`
  if (b.acao === 'meses') {
    const guardados = (await db.ref(`${base}/portal_pagos`).get()).val() || {}
    const indice = (await db.ref(`${base}/portal_itens_indice`).get()).val() || {}
    return { status: 200, corpo: { meses: mesesParaLer(guardados, agora, indice) } }
  }
  if (b.acao === 'pagos') {
    if (!MES.test(String(b.mes)) || !Array.isArray(b.linhas) || b.linhas.length > 50000) return { status: 400, corpo: { erro: 'mês ou linhas inválidos' } }
    const linhas = somarLinhas(b.linhas)
    await db.ref(`${base}/portal_pagos/${b.mes}`).set({ em: agora, linhas, por: 'computador do dono' })
    return { status: 200, corpo: { ok: true, mes: b.mes, linhas: linhas.length, total: Math.round(linhas.reduce((t, x) => t + x.valor, 0)) } }
  }
  if (b.acao === 'contratos') {
    const parte = Number(b.parte)
    if (!Number.isInteger(parte) || parte < 0 || parte > 200 || !Array.isArray(b.linhas) || b.linhas.length > 1000) return { status: 400, corpo: { erro: 'parte inválida' } }
    const lista = b.linhas.map(contratoAL).filter((c) => c.credor).map((c) => JSON.parse(JSON.stringify(c)))
    await db.ref(`${base}/portal_contratos/partes/${parte}`).set(lista)
    if (b.ultima) {
      // a lista acabou nesta parte: apaga partes velhas depois dela e marca a leitura
      const partes = (await db.ref(`${base}/portal_contratos/partes`).get()).val() || {}
      for (const k of Object.keys(partes)) if (Number(k) > parte) await db.ref(`${base}/portal_contratos/partes/${k}`).remove()
      await db.ref(`${base}/portal_contratos/em`).set(agora)
    }
    return { status: 200, corpo: { ok: true, parte, contratos: lista.length } }
  }
  if (b.acao === 'tipos') {
    if (!MES.test(String(b.mes)) || !Array.isArray(b.linhas) || b.linhas.length > 50000) return { status: 400, corpo: { erro: 'mês ou linhas inválidos' } }
    const linhas = somarTipos(b.linhas)
    await db.ref(`${base}/portal_tipos/${b.mes}`).set({ em: agora, linhas, por: 'computador do dono' })
    return { status: 200, corpo: { ok: true, mes: b.mes, linhas: linhas.length } }
  }
  if (b.acao === 'diretas' || b.acao === 'atas') {
    const parte = Number(b.parte)
    if (!Number.isInteger(parte) || parte < 0 || parte > 400 || !Array.isArray(b.linhas) || b.linhas.length > 1000) return { status: 400, corpo: { erro: 'parte inválida' } }
    const lista = b.linhas.map((x) => limparLista(x)).filter((x) => x.ano)
    const ref = `${base}/portal_${b.acao}`
    await db.ref(`${ref}/partes/${parte}`).set(lista)
    if (b.ultima) {
      const partes = (await db.ref(`${ref}/partes`).get()).val() || {}
      for (const k of Object.keys(partes)) if (Number(k) > parte) await db.ref(`${ref}/partes/${k}`).remove()
      await db.ref(`${ref}/em`).set(agora)
    }
    return { status: 200, corpo: { ok: true, parte, linhas: lista.length } }
  }
  if (b.acao === 'itens') {
    const linhasOk = (l, n, txt) => Array.isArray(l) && l.length === n && l.every((x, i) => (txt.includes(i) ? typeof x === 'string' : numero(x)))
    if (!MES.test(String(b.mes)) || typeof b.completo !== 'boolean' || !Array.isArray(b.itens) || b.itens.length > 30000 || !Array.isArray(b.pagos) || b.pagos.length > 20000
      || !b.itens.every((l) => linhasOk(l, 6, [0, 1, 2, 3])) || !b.pagos.every((l) => linhasOk(l, l.length === 7 ? 7 : 6, [0, 1])))
      return { status: 400, corpo: { erro: 'mês ou linhas inválidos' } }
    const r2 = (v) => Math.round(v * 100) / 100
    const itens = b.itens.map(([o, c, el, sub, t, d]) => [curto(o, 120), curto(c, 140), curto(el, 120), curto(sub, 140), r2(t), Math.round(d)]).filter((l) => l[1] && l[4])
    // 7º campo (dono 27/12, robô novo): o que saiu de 22 a 31 de dezembro (mês 12) ou de 1º a 15 de janeiro (mês 01), para a corrida de fim de ano
    const corrida = (f) => (f > 0 ? (/-12$/.test(b.mes) ? { fim10: r2(f) } : /-01$/.test(b.mes) ? { jan15: r2(f) } : {}) : {})
    const linhas = b.pagos.map(([o, c, t, d, mx, q, f]) => ({ credor: curto(c, 140), ug: curto(o, 120), valor: r2(t), n: Math.round(d), max: r2(mx), quase: Math.round(q), ...corrida(Number(f) || 0) })).filter((l) => l.credor && l.valor)
    // os tipos de despesa do mês saem somados dos itens (o filtro de antes continua igual)
    const tipos = new Map()
    for (const [o, , el, sub, t] of itens) { const k = `${o}|${el}|${sub}`; tipos.set(k, (tipos.get(k) || 0) + t) }
    const por = 'computador do dono'
    await db.ref(`${base}/portal_itens/${b.mes}`).set({ em: agora, completo: b.completo, itens, por })
    await db.ref(`${base}/portal_pagos/${b.mes}`).set({ em: agora, linhas, por })
    await db.ref(`${base}/portal_tipos/${b.mes}`).set({ em: agora, linhas: [...tipos.entries()].map(([k, v]) => [...k.split('|'), r2(v)]), por })
    await db.ref(`${base}/portal_itens_indice/${b.mes}`).set({ em: agora, completo: b.completo })
    return { status: 200, corpo: { ok: true, mes: b.mes, completo: b.completo, itens: itens.length, pagos: linhas.length, total: Math.round(linhas.reduce((t, x) => t + x.valor, 0)) } }
  }
  // dono 22/12 ("Faz assim"): o robô do computador se atualiza sozinho. A versão nova fica em pentefino_robo/versao, gravada e
  // assinada pelo robô de publicação (.github/workflows/robo-assinar.yml); o computador confere a assinatura com a chave pública dele.
  if (b.acao === 'versao') {
    const v = (await db.ref('pentefino_robo/versao').get()).val()
    if (!v || !v.versao || !v.arquivo || !v.assinatura) return { status: 200, corpo: { nada: true } }
    if (String(b.atual || '') === v.versao) return { status: 200, corpo: { igual: true, versao: v.versao } }
    return { status: 200, corpo: { versao: v.versao, arquivo: v.arquivo, assinatura: v.assinatura } }
  }
  if (b.acao === 'estado') {
    // leituras pequenas: o índice dos meses e as datas de cada lista (nunca o cache inteiro)
    const val = (p) => db.ref(`${base}/${p}`).get().then((x) => x.val())
    // meses de pagamentos: só o "em" de cada mês desde dez/2025 (o mês inteiro é grande)
    const hoje = new Date(agora - 3 * 3600e3)
    const mesesPagos = Array.from({ length: mesesDoHistorico(hoje) }, (_, m) => new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1)).toISOString().slice(0, 7)).filter((m) => m >= '2025-12').sort()
    const [indice, contratos, diretas, atas, ...resto] = await Promise.all(['portal_itens_indice', 'portal_contratos/em', 'portal_diretas/em', 'portal_atas/em', ...LISTAS.map((n) => `portal_listas/${n}/em`), ...mesesPagos.map((m) => `portal_pagos/${m}/em`)].map(val))
    const listas = resto.slice(0, LISTAS.length), pagosEm = resto.slice(LISTAS.length)
    const itens = {}
    for (const [m, x] of Object.entries(indice || {})) if (MES.test(m)) itens[m] = { em: (x && x.em) || 0, completo: Boolean(x && x.completo) }
    return { status: 200, corpo: { itens, pagos_meses: mesesPagos.filter((m, i) => pagosEm[i]), contratos_em: contratos || 0, diretas_em: diretas || 0, atas_em: atas || 0, listas: Object.fromEntries(LISTAS.map((n, i) => [n, listas[i] || 0])) } }
  }
  if (b.acao === 'lista') {
    // o erro nunca diz "desconhecida": o robô usa essa palavra para saber se a ação existe (teste com nome 'x' e parte -1)
    const parte = Number(b.parte)
    if (!LISTAS.includes(b.nome)) return { status: 400, corpo: { erro: 'lista inválida' } }
    if (!Number.isInteger(parte) || parte < 0 || parte > 400 || !Array.isArray(b.linhas) || b.linhas.length > 1000) return { status: 400, corpo: { erro: 'parte inválida' } }
    const lista = b.linhas.map(limparLinha).filter((x) => Object.keys(x).length)
    const ref = `${base}/portal_listas/${b.nome}`
    await db.ref(`${ref}/partes/${parte}`).set(lista)
    await db.ref(`${ref}/contagem/${parte}`).set(lista.length)
    if (b.ultima) {
      const cont = (await db.ref(`${ref}/contagem`).get()).val() || {}
      let n = 0
      for (const [k, v] of Object.entries(cont)) {
        if (Number(k) > parte) { await db.ref(`${ref}/partes/${k}`).remove(); await db.ref(`${ref}/contagem/${k}`).remove() } else n += Number(v) || 0
      }
      await db.ref(`${ref}/n`).set(n)
      await db.ref(`${ref}/em`).set(agora)
    }
    return { status: 200, corpo: { ok: true, nome: b.nome, parte, linhas: lista.length } }
  }
  return { status: 400, corpo: { erro: 'ação desconhecida' } }
}

/** Uma linha das listas a mais do portal: até 40 campos, texto até 300 letras, números como vieram (nada mais). */
function limparLinha(x) {
  const out = {}
  if (!x || typeof x !== 'object' || Array.isArray(x)) return out
  for (const [k, v] of Object.entries(x)) {
    if (Object.keys(out).length >= 40) break
    const chave = String(k).replace(/[.#$/[\]\s]/g, '_').slice(0, 60)
    if (!chave) continue
    if (typeof v === 'string') out[chave] = curto(v, 300)
    else if (numero(v)) out[chave] = v
    else if (typeof v === 'boolean') out[chave] = v
  }
  return out
}

/** Um mês de pagamentos por órgão, elemento e subelemento: [órgão, elemento, subelemento, valor], somados. */
function somarTipos(linhas) {
  const m = new Map()
  for (const l of linhas || []) {
    const org = curto(l.orgao_descricao ?? l[0], 120), el = curto(l.descricao_natureza6 ?? l[1], 120), sub = curto(l.descricao_natureza ?? l[2], 140), v = numAL(l.valor_pago ?? l[3])
    if (!org || !v) continue
    const k = `${org}|${el}|${sub}`
    m.set(k, (m.get(k) || 0) + v)
  }
  return [...m.entries()].map(([k, v]) => [...k.split('|'), Math.round(v * 100) / 100])
}
/** Uma linha das contratações diretas ou dos usos de ata, só com o que o filtro usa. */
function limparLista(x) {
  return { ano: Number(x && x.ano) || 0, tipo: curto(x && x.tipo, 40), numero: curto(x && x.numero, 40), objeto: curto(x && x.objeto, 300), orgao__sigla: curto(x && x.orgao__sigla, 30),
    orgao__descricao_orgao: curto(x && x.orgao__descricao_orgao, 120), numero_pregao: curto(x && x.numero_pregao, 40) }
}

/**
 * O que o computador do dono mandou para o robô de filtro (tipos, itens, diretas e atas), no formato de pente-fino-filtro.js,
 * mais a contagem das listas a mais (só para a página dizer que foram lidas). O maior dia e os dias perto do limite da
 * dispensa ficam nas linhas de portal_pagos (max e quase), que a rodada já lê.
 */
async function leituraDoFiltro(db, inst) {
  if (inst !== INST) return null
  const base = `pentefino_cache/${INST}`
  const [t, it, dir, at] = await Promise.all(['portal_tipos', 'portal_itens', 'portal_diretas', 'portal_atas'].map((k) => db.ref(`${base}/${k}`).get().then((s) => s.val())))
  const ls = await Promise.all(LISTAS.map((n) => Promise.all([db.ref(`${base}/portal_listas/${n}/n`).get(), db.ref(`${base}/portal_listas/${n}/em`).get()]).then(([a, b]) => ({ n: Number(a.val()) || 0, em: Number(b.val()) || 0 }))))
  const listas = {}
  LISTAS.forEach((n, i) => { if (ls[i].em) listas[n] = ls[i] })
  const tipos = {}
  for (const [m, x] of Object.entries(t || {})) tipos[m] = (x && x.linhas) || []
  const itens = {}
  for (const [m, x] of Object.entries(it || {})) itens[m] = (x && x.itens) || []
  const partes = (x) => Object.values((x && x.partes) || {}).flat().filter(Boolean)
  if (!Object.keys(tipos).length && !Object.keys(itens).length && !dir && !at && !Object.keys(listas).length) return null
  return { tipos, itens, diretas: partes(dir), atas: partes(at), listas,
    em: Math.max(0, ...Object.values(t || {}).map((x) => (x && x.em) || 0), ...Object.values(it || {}).map((x) => (x && x.em) || 0), (dir && dir.em) || 0, (at && at.em) || 0) }
}

/** Os contratos e pagamentos que o computador do dono mandou, no formato da leitura do portal (para a rodada). */
async function leituraDoComputador(db, inst) {
  if (inst !== INST) return null
  const c = (await db.ref(`pentefino_cache/${INST}/portal_contratos`).get()).val()
  if (!c || !c.em) return null
  const todos = Object.values(c.partes || {}).flat().filter(Boolean)
  return { em: c.em, todos }
}

module.exports = { impressao, INST, LISTAS, RELER_TUDO_HORAS, limparLinha, chaveConfere, mesesParaLer, somarLinhas, somarTipos, entrada, leituraDoComputador, leituraDoFiltro }
