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
const { textoDoPdf, lerEdicao, VERSAO_LEITOR } = require('./pente-fino-diario')
const { idDaUrl } = require('./diario-textos')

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

/** Tudo o que os dias guardados têm; cada extrato leva o número e o arquivo da edição: "Ver na fonte" abre o PDF de onde veio. */
function juntar(dias) {
  const eds = Object.entries(dias).flatMap(([dia, x]) => Object.values(x.edicoes || {}).map((e) => ({ dia, e })))
  const de = (k) => eds.flatMap(({ dia, e }) => Object.values(e[k] || {}).map((s) => ({ ...s, edicao: e.numero, dia, link: e.url })))
  return { extratos: de('extratos'), conferir: de('conferir'), fiscais: eds.flatMap(({ e }) => Object.values(e.fiscais || {})), ultima: eds.reduce((m, { dia }) => (dia > m ? dia : m), '') }
}
const baixarPdf = (buscar) => async (url) => {
  const r = await buscar(url, { signal: AbortSignal.timeout(60e3), headers: UA })
  if (!r.ok) throw new Error(`HTTP ${r.status}`)
  return Buffer.from(await r.arrayBuffer())
}
/** O que o serviço de fundo relê no Diário do Município, do mais novo para o mais velho. */
function pendentesDoSigpub(dias, { pegar, gravar }) {
  return Object.keys(dias).sort().reverse().flatMap((dia) => Object.entries(dias[dia].edicoes || {}).filter(([, e]) => !e.txt || e.v !== VERSAO_LEITOR)
    .map(([k, e]) => ({ id: idDaUrl(dia, e.url), tem_texto: Boolean(e.txt), pegar: () => pegar(e.url), gravar: (l) => gravar(dia, k, { numero: e.numero, url: e.url, extra: Boolean(e.extra), ...l }) })))
}
/** Um dia de antes de dez/2025 por vez, para trás até `desde`. */
function antigosDoSigpub(entidade, desde, buscar) {
  let sessao = null
  return async (est) => {
    const dia = new Date(Date.parse(est.dia || INICIO) - DIA_MS).toISOString().slice(0, 10)
    if (dia < desde) return null
    if (est.pular) return { achadas: [], estado: { dia } }
    try {
      sessao ||= await abrirSessao(entidade, buscar)
      const achadas = []
      for (const e of await edicoesDoDia(entidade, dia, sessao, buscar)) achadas.push({ id: idDaUrl(dia, e.url), buf: await baixarPdf(buscar)(e.url) })
      return { achadas, estado: { dia } }
    } catch (e) { sessao = null; throw e }
  }
}

/**
 * Lê o diário em partes. cache = { dias: { 'AAAA-MM-DD': { edicoes: [{ numero, url, extratos, fiscais }] } | { vazio: true } } }.
 * Nunca lança: devolve { ok, erro } para o vigia, como o Diário do Estado. O formato da volta é o do Diário do Estado
 * (extratos, fiscais, total, lidas), para contratosDoDiario e vigiaDiario servirem aos dois.
 */
async function coletarSigpub(entidade, { buscar = fetch, cache = {}, agora = Date.now(), ate = Infinity, baixar, _texto, salvar, pausa = 500, guardarTexto, so_cache = false } = {}) {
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
  // já procurou hoje, ou o site não abriu: vale a leitura guardada (antes, site fora do ar tirava os contratos do Diário da rodada)
  const temCache = Object.keys(dias).length > 0
  const doCache = (aviso) => {
    const j = juntar(dias)
    console.log(`[pente_fino] ${info.nome}: ${aviso || 'já procurou edição nova hoje'}; vale a leitura guardada (edição mais nova de ${j.ultima || 'data não lida'}), ${j.extratos.length} súmulas e extratos, ${j.conferir.length} para conferir`)
    return { ...base, ok: true, so_cache: true, visto_em: cache.visto_em || 0, ...(aviso ? { aviso } : {}), dias, total: todos.length, lidas: todos.filter((d) => dias[d]).length, lidas_agora: 0, parcial: false, ...j }
  }
  if (so_cache && temCache) return doCache('')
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
          lidas.push({ numero: e.numero, url: e.url, extra: e.extra, extratos: r.extratos, fiscais: r.fiscais, conferir: r.conferir, v: VERSAO_LEITOR })
          if (guardarTexto) { try { await guardarTexto(idDaUrl(dia, e.url), tx); lidas[lidas.length - 1].txt = true } catch { /* o serviço de fundo guarda depois */ } }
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
    const { extratos, fiscais, conferir, ultima } = juntar(dias)
    const nEd = Object.values(dias).reduce((t, x) => t + (x.edicoes || []).length, 0)
    console.log(`[pente_fino] ${info.nome}: ${lidos} de ${todos.length} dias lidos (${lidosAgora} nesta rodada, ${edicoesAgora} edições baixadas), ${nEd} edições guardadas, ${extratos.length} súmulas e extratos, ${fiscais.length} fiscais nomeados, ${conferir.length} para conferir, a edição mais nova de ${ultima || 'data não lida'}${falhas ? `, ${falhas} falhas (${[...motivos].slice(0, 3).map(([m, n]) => `${n}x ${m}`).join('; ')})` : ''}${parcial ? ', parcial' : ''}`)
    return { ...base, ok: true, dias, total: todos.length, lidas: lidos, lidas_agora: lidosAgora, parcial, extratos, fiscais, conferir, ultima, visto_em: parcial ? 0 : tentado_em }
  } catch (e) {
    if (temCache) return doCache(`o site não abriu nesta rodada (${curto((e && e.message) || e, 60)})`)
    return { ...base, ok: false, erro: `O ${info.nome} não respondeu (${curto((e && e.message) || e, 80)}).`, dias, lidas_agora: 0 }
  }
}

module.exports = { baixarPdf, pendentesDoSigpub, antigosDoSigpub, SITE, DIARIOS, ENTIDADE, INICIO, diasDoHistorico, abrirSessao, edicoesDoDia, coletarSigpub }
