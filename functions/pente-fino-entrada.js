/*
 * Entrada protegida do pente-fino (dono 22/12: "Pode montar"; "vai ser assim até quando eu quiser").
 * O portal da transparência do Estado não aceita a conexão da coleta de São Paulo, mas abre no computador do dono.
 * O robô do computador dele (robo-computador/robo-portal-al.ps1, ligado pelo próprio Windows às 5h30, 12h30 e 19h30, meia hora antes das rodadas) lê o
 * portal e manda os dados para cá, pela função penteFino, com a chave do robô no cabeçalho X-Robo-Chave.
 *
 * Segurança: só a chave do robô entra (aqui fica só o resumo SHA-256 dela, nunca a chave); só o cliente do Estado
 * (governo-de-alagoas); só três ações: "meses" (quais meses faltam), "pagos" (um mês de pagamentos já somado por empresa
 * e órgão) e "contratos" (uma parte da lista). Os dados vão para pentefino_cache, fechado no banco, e a rodada do
 * pente-fino usa como a leitura do portal.
 */
const crypto = require('crypto')
const { mesesDoHistorico, contratoAL } = require('./pente-fino-portal')

// resumo da chave que o instalar.bat cria no computador do dono (a chave nunca sai de lá); vazio = nenhum robô entra
const RESUMO_CHAVE = '7c5dffaafbd9b5a6db71cfe8f2ce228b026eb26b37b01065753e0cb08618b92b' // computador do dono, 22/12
const INST = 'governo-de-alagoas'
const MES = /^20\d\d-(0[1-9]|1[0-2])$/
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const numAL = (v) => typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')) || 0

function chaveConfere(chave) {
  if (!/^[0-9a-f]{64}$/.test(RESUMO_CHAVE) || typeof chave !== 'string' || chave.length < 20 || chave.length > 200) return false
  const a = Buffer.from(crypto.createHash('sha256').update(chave).digest('hex'))
  return crypto.timingSafeEqual(a, Buffer.from(RESUMO_CHAVE))
}

/** Meses desde dez/2025 que o robô deve ler: os que faltam, mais o atual e o anterior (sempre de novo). */
function mesesParaLer(guardados, agora = Date.now()) {
  const hoje = new Date(agora - 3 * 3600e3)
  const out = []
  for (let m = 0, total = mesesDoHistorico(hoje); m < total; m++) {
    const mes = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1)).toISOString().slice(0, 7)
    if (m < 2 || !(guardados || {})[mes]) out.push(mes)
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

/** Trata um pedido do robô. Devolve { status, corpo }. db = admin.database(). */
async function entrada(db, chave, b, agora = Date.now()) {
  if (!chaveConfere(chave)) return { status: 401, corpo: { erro: 'chave do robô não confere' } }
  if (!b || b.inst !== INST) return { status: 400, corpo: { erro: 'cliente inválido' } }
  const base = `pentefino_cache/${INST}`
  if (b.acao === 'meses') {
    const guardados = (await db.ref(`${base}/portal_pagos`).get()).val() || {}
    return { status: 200, corpo: { meses: mesesParaLer(guardados, agora) } }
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
  return { status: 400, corpo: { erro: 'ação desconhecida' } }
}

/** Os contratos e pagamentos que o computador do dono mandou, no formato da leitura do portal (para a rodada). */
async function leituraDoComputador(db, inst) {
  if (inst !== INST) return null
  const c = (await db.ref(`pentefino_cache/${INST}/portal_contratos`).get()).val()
  if (!c || !c.em) return null
  const todos = Object.values(c.partes || {}).flat().filter(Boolean)
  return { em: c.em, todos }
}

module.exports = { INST, chaveConfere, mesesParaLer, somarLinhas, entrada, leituraDoComputador }
