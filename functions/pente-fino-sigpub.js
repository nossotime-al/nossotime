/*
 * Pente-fino, Diário Oficial do Município de Maceió (dono 22/12: "Pode, nessa ordem": Diário de Maceió, Diário dos
 * Municípios de Alagoas, TCE-AL e dados abertos). Os dois diários ficam no SIGPub (www.diariomunicipal.com.br/<entidade>).
 *
 * Fonte pública, sem chave, do jeito que o Querido Diário (OKFN) lê esses diários: a página do diário entrega um token
 * do calendário; "materia/calendario" (e ".../extra") diz, para cada dia, quais edições saíram e o arquivo PDF de cada
 * uma. Roda na coleta de São Paulo, como o Diário do Estado.
 *
 * Leitura em partes, como o Diário do Estado: cada rodada lê os dias novos e, no tempo que sobrar, os mais antigos até
 * 01/12/2025. Cada dia lido fica guardado só com o que interessa (súmulas e extratos de contratos e aditivos, e fiscais
 * nomeados), então nunca é baixado de novo. Maceió publica "SÚMULA" (não "EXTRATO"); lerEdicao lê os dois.
 */
const { textoDoPdf, lerEdicao } = require('./pente-fino-diario')

const SITE = 'https://www.diariomunicipal.com.br'
const DIARIOS = {
  maceio: { nome: 'Diário Oficial do Município de Maceió', curto: 'Diário Oficial do Município' },
}
/** Município do pente-fino que tem diário no SIGPub (código IBGE → entidade). */
const ENTIDADE = { 2704302: 'maceio' }
const INICIO = '2025-12-01'
const DIA_MS = 864e5
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const UA = { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' }

/** Dias de hoje (no fuso de Maceió) até 01/12/2025, do mais novo para o mais velho. */
function diasDoHistorico(agora = Date.now(), inicio = INICIO) {
  const hoje = new Date(agora - 3 * 3600e3).toISOString().slice(0, 10)
  const out = []
  for (let t = Date.parse(hoje); t >= Date.parse(inicio); t -= DIA_MS) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

/** Token do calendário e cookie da sessão (o token só vale com o cookie da mesma visita). */
async function abrirSessao(entidade, buscar) {
  const r = await buscar(`${SITE}/${entidade}/`, { signal: AbortSignal.timeout(60e3), headers: UA })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  const html = await r.text()
  const token = (html.match(/id=["']calendar__token["'][^>]*value=["']([^"']+)/) || html.match(/value=["']([^"']+)["'][^>]*id=["']calendar__token["']/) || [])[1]
  if (!token) throw new Error('a página do diário não trouxe o calendário')
  const sc = r.headers && typeof r.headers.getSetCookie === 'function' ? r.headers.getSetCookie() : [r.headers && r.headers.get ? r.headers.get('set-cookie') : ''].filter(Boolean)
  const cookie = sc.map((c) => String(c).split(';')[0]).filter(Boolean).join('; ')
  return { token, cookie }
}

/** Edições de um dia: [{ numero, url, extra }]. Dia sem edição devolve []. */
async function edicoesDoDia(entidade, dia, sessao, buscar) {
  const [y, m, d] = dia.split('-').map(Number)
  const corpo = new URLSearchParams({ 'calendar[_token]': sessao.token, 'calendar[day]': String(d), 'calendar[month]': String(m), 'calendar[year]': String(y) }).toString()
  const out = []
  for (const extra of [false, true]) {
    const r = await buscar(`${SITE}/${entidade}/materia/calendario${extra ? '/extra' : ''}`, {
      method: 'POST', body: corpo, signal: AbortSignal.timeout(60e3),
      headers: { ...UA, 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest', ...(sessao.cookie ? { Cookie: sessao.cookie } : {}) },
    })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    let j
    try { j = JSON.parse(await r.text()) } catch { throw new Error('o calendário não respondeu em JSON') }
    if (!j || j.error || !Array.isArray(j.edicao)) continue
    for (const e of j.edicao) if (e && e.link_diario) out.push({ numero: String(e.numero_edicao || ''), url: `${j.url_arquivos || ''}${e.link_diario}.pdf`, extra })
  }
  return out
}

/**
 * Lê o diário em partes. cache = { dias: { 'AAAA-MM-DD': { edicoes: [{ numero, url, extratos, fiscais }] } | { vazio: true } } }.
 * Nunca lança: devolve { ok, erro } para o vigia, como o Diário do Estado. O formato da volta é o do Diário do Estado
 * (extratos, fiscais, total, lidas), para contratosDoDiario e vigiaDiario servirem aos dois.
 */
async function coletarSigpub(entidade, { buscar = fetch, cache = {}, agora = Date.now(), ate = Infinity, baixar, _texto, salvar, pausa = 500 } = {}) {
  const info = DIARIOS[entidade] || { nome: `Diário Oficial (${entidade})`, curto: 'Diário Oficial' }
  const lerTexto = _texto || textoDoPdf
  const tentado_em = Date.now()
  const base = { nome: info.nome, fonte_nome: info.curto, link: `${SITE}/${entidade}/`, tentado_em, unidade: 'dias' }
  const pegar = baixar || (async (url) => {
    const r = await buscar(url, { signal: AbortSignal.timeout(180e3), headers: UA })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  })
  const dias = { ...(cache.dias || {}) }
  const todos = diasDoHistorico(agora)
  const hoje = todos[0]
  let lidosAgora = 0
  let edicoesAgora = 0
  let falhas = 0
  const motivos = new Map()
  let parcial = false
  try {
    const sessao = await abrirSessao(entidade, buscar)
    for (const dia of todos) {
      // hoje e ontem são lidos de novo a cada rodada (a edição do dia pode sair depois da rodada da manhã)
      const recente = Date.parse(hoje) - Date.parse(dia) <= DIA_MS
      if (dias[dia] && !recente) continue
      if (Date.now() > ate) { parcial = true; break }
      try {
        const eds = await edicoesDoDia(entidade, dia, sessao, buscar)
        const antes = (dias[dia] && dias[dia].edicoes) || []
        const lidas = []
        for (const e of eds) {
          const ja = antes.find((a) => a.url === e.url)
          if (ja) { lidas.push(ja); continue }
          const tx = await lerTexto(await pegar(e.url))
          const r = lerEdicao(tx)
          lidas.push({ numero: e.numero, url: e.url, extra: e.extra, extratos: r.extratos, fiscais: r.fiscais })
          edicoesAgora++
          await espera(pausa)
        }
        dias[dia] = lidas.length ? { edicoes: lidas } : { vazio: true }
        lidosAgora++
        if (salvar && lidosAgora % 10 === 0) {
          console.log(`[pente_fino] ${info.nome}: ${lidosAgora} dias lidos nesta rodada (até ${dia}), ${edicoesAgora} edições`)
          try { await salvar({ dias }) } catch { /* salva no fim */ }
        }
      } catch (e) { parcial = true; falhas++; const m = curto((e && e.message) || e, 60); motivos.set(m, (motivos.get(m) || 0) + 1); if (falhas >= 5) break }
      await espera(pausa)
    }
    if (!lidosAgora && falhas && !Object.keys(dias).length) throw new Error([...motivos.keys()][0] || 'nenhum dia abriu')
    for (const dia of Object.keys(dias)) if (dia < INICIO || dia > hoje) delete dias[dia]
    const lidos = todos.filter((d) => dias[d]).length
    // cada extrato leva o número e o arquivo da edição: "Ver na fonte" abre o PDF do diário de onde veio
    const extratos = Object.entries(dias).flatMap(([dia, x]) => (x.edicoes || []).flatMap((e) => (e.extratos || []).map((s) => ({ ...s, edicao: e.numero, dia, link: e.url }))))
    const fiscais = Object.values(dias).flatMap((x) => (x.edicoes || []).flatMap((e) => e.fiscais || []))
    const nEd = Object.values(dias).reduce((t, x) => t + (x.edicoes || []).length, 0)
    console.log(`[pente_fino] ${info.nome}: ${lidos} de ${todos.length} dias lidos (${lidosAgora} nesta rodada, ${edicoesAgora} edições baixadas), ${nEd} edições guardadas, ${extratos.length} súmulas e extratos, ${fiscais.length} fiscais nomeados${falhas ? `, ${falhas} falhas (${[...motivos].slice(0, 3).map(([m, n]) => `${n}x ${m}`).join('; ')})` : ''}${parcial ? ', parcial' : ''}`)
    return { ...base, ok: true, dias, total: todos.length, lidas: lidos, lidas_agora: lidosAgora, parcial, extratos, fiscais }
  } catch (e) {
    return { ...base, ok: false, erro: `O ${info.nome} não respondeu (${curto((e && e.message) || e, 80)}).`, dias, lidas_agora: 0 }
  }
}

module.exports = { SITE, DIARIOS, ENTIDADE, INICIO, diasDoHistorico, abrirSessao, edicoesDoDia, coletarSigpub }
