/*
 * Pente-fino, Diário Oficial do Tribunal de Contas de Alagoas (dono 22/12: "Só o 1": ler o TCE-AL e os dados abertos
 * esta noite, só leitura de dados públicos). O TCE publica no seu Diário as decisões sobre os órgãos que fiscaliza:
 * medidas cautelares que suspendem licitações, representações e denúncias, contas julgadas irregulares e multas.
 *
 * Fonte pública, sem chave, no mesmo formato do Diário do Estado: doe.tceal.tc.br/api/api/editions/downloadPdf/{id}
 * (uma edição por id, ids em sequência; 10290 = 06/11/2025, conferida). Lida em partes desde 01/12/2025, como o Diário
 * do Estado: cada edição lida fica guardada só com as decisões que tocam o cliente e nunca é baixada de novo.
 * Se o site recusar a coleta de São Paulo, o vigia mostra e nada é contornado.
 */
const { textoDoPdf, dataDaEdicao } = require('./pente-fino-diario')

const BASE = 'https://doe.tceal.tc.br/api/api/editions'
const LINK = 'https://doe.tceal.tc.br/'
const SEMENTE = 10290
const INICIO = '2025-12-01'
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const sem = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const reaisNum = (t) => { const m = String(t || '').match(/R\$\s*([\d.]+,\d{2})/); return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : 0 }
const UA = { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' }

async function existe(id, buscar) {
  try {
    const r = await buscar(`${BASE}/downloadPdf/${id}`, { signal: AbortSignal.timeout(30e3), headers: UA })
    try { if (r.body && r.body.cancel) await r.body.cancel() } catch { /* nada */ }
    return r.ok && !/html|json/i.test(String(r.headers && r.headers.get ? r.headers.get('content-type') : ''))
  } catch { return false }
}
async function maisNova(desde, buscar) {
  let ok = desde
  let passo = 16
  for (let k = 0; k < 12; k++) {
    let achou = false
    for (let b = 0; b < 6 && !achou; b++) if (await existe(ok + passo + b, buscar)) { ok = ok + passo + b; achou = true }
    if (!achou) break
    passo *= 2
  }
  for (let falhas = 0, id = ok + 1; falhas < 6; id++) { if (await existe(id, buscar)) { ok = id; falhas = 0 } else falhas++ }
  return ok
}

/** Rótulo "Campo: valor" (até 300 letras ou a próxima linha com rótulo). */
function campo(bloco, rotulos) {
  for (const r of rotulos) {
    const m = bloco.match(new RegExp(`(?:^|\\s)${r}\\s*(?:\\(es\\)|\\(a\\))?\\s*:\\s*([^\\n]{2,300})`, 'i'))
    if (m) return curto(m[1], 200)
  }
  return ''
}

/** O jurisdicionado é do cliente? Estado: órgãos estaduais; município: o nome da cidade. */
function doCliente(jur, lugar) {
  const j = sem(jur).toLowerCase()
  if (!j) return false
  if (lugar.tipo === 'estado') return !/munic|prefeit|camara/.test(j) && /estad|alagoas|amgesp|uncisal|uneal|detran|ipaseal|iteral|adeal|arsal|seplag|sefaz|sesau|seduc|seinfra|seris|semarh|desenvolve|cepal|imprensa oficial|fapeal|policia|bombeiro|gabinete civil|procuradoria geral do estado|controladoria geral do estado/.test(j)
  return j.includes(sem(lugar.nome).toLowerCase())
}

/** Dono 23/12 ("Irregular com zero?"): a palavra "irregular" solta no texto não é julgamento. Só conta quando o Tribunal JULGA
 *  irregular ("julgar irregulares as contas", "contas julgadas irregulares"), sem "não" antes. */
const NEGA = /\b(?:nao|sem|nem|nenhum\w*|se|caso|poder\w*|possivel|supost\w*)\b/
const julgouIrregular = (s) => [...s.matchAll(/\bjulg\w*\b[^.;:]{0,60}?\birregular(?:es)?\b|\b(?:consider|declar)\w*\b[^.;:]{0,40}?\birregular(?:es)?\b(?=[^.;:]{0,40}\bcontas\b)|\bcontas\b[^.;:]{0,60}?\b(?:consider|declar)ad\w*\s+irregular(?:es)?\b/g)]
  .some((m) => !NEGA.test(m[0]) && !NEGA.test(s.slice(Math.max(0, m.index - 45), m.index).split(/[.;:]/).pop()))
/** Aposentadoria, reserva, reforma e pensão: aqui o Tribunal registra ou nega o registro do ato; não julga contas. */
const atoDePessoal = (assunto) => /aposentador|reserva|reforma|pensao|pensoes|admissao/.test(sem(assunto).toLowerCase())
const negouRegistro = (s) => /\b(?:negar|nega|negou|negado|recusar|recusa|recusou|denegar|denega|denegou)\b[^.;:]{0,40}\bregistro\b/.test(s)
/** Versão da leitura: edição guardada com a regra antiga é lida de novo. */
const VERSAO = 2

/**
 * Decisões de uma edição que tocam o cliente: [{ processo, tipo, assunto, jurisdicionado, interessado, valor, nivel, nome, texto }].
 * Só entram decisões com sinal claro: cautelar, suspensão, irregularidade, multa, representação ou denúncia.
 */
function lerEdicaoTce(texto, lugar) {
  const t = String(texto || '').replace(/\r/g, '')
  const re = /(?:PROCESSO|Processo)\s*:?\s*(?:N\.?\s*[ºo°]\.?\s*)?:?\s*(TC[\s/.\-]*[\d][\d./\-]{3,20})/g
  const ini = []
  for (let m; (m = re.exec(t));) ini.push({ i: m.index, proc: m[1].replace(/\s+/g, '') })
  const out = []
  const vistos = new Set()
  for (let k = 0; k < ini.length; k++) {
    const bloco = t.slice(ini[k].i, Math.min(k + 1 < ini.length ? ini[k + 1].i : t.length, ini[k].i + 5000))
    const jur = campo(bloco, ['Jurisdicionado', 'UNIDADE', 'Unidade', 'ÓRGÃO', 'Órgão', 'ENTIDADE', 'Entidade'])
    if (!doCliente(jur, lugar)) continue
    const s = sem(bloco).toLowerCase()
    const assunto = campo(bloco, ['Assunto', 'ASSUNTO'])
    const interessado = campo(bloco, ['Interessado', 'INTERESSADO', 'Representante', 'Denunciante'])
    let nivel = null, nome = '', texto2 = ''
    if (/cautelar/.test(s) && /(deferi|concedi|suspens|suspend)/.test(s) && !/indeferi/.test(s)) { nivel = 'grave'; nome = 'TCE suspendeu ou mandou parar'; texto2 = 'O Tribunal de Contas deu medida cautelar neste processo. Conferir se a licitação ou o contrato foi suspenso e o que precisa ser corrigido.' }
    else if (atoDePessoal(assunto)) {
      if (negouRegistro(s)) { nivel = 'atencao'; nome = 'TCE negou o registro'; texto2 = 'O Tribunal de Contas negou o registro deste ato de pessoal (aposentadoria, reserva, pensão ou admissão). Ler a decisão e ver o que precisa ser corrigido.' }
    } else if (julgouIrregular(s) && !/regulares? com ressalva/.test(s)) { nivel = 'grave'; nome = 'TCE julgou irregular'; texto2 = 'O Tribunal de Contas apontou irregularidade. Ler a decisão e ver quem responde e o que foi determinado.' }
    else if (/\bmulta\b/.test(s) && /(aplic|condena)/.test(s)) { nivel = 'grave'; nome = 'TCE aplicou multa'; texto2 = 'O Tribunal de Contas aplicou multa a gestor deste órgão. Ver o motivo e o prazo.' }
    else if (/representac|denuncia/.test(s) && /(licitac|pregao|contrat|concorrencia|dispensa)/.test(s)) { nivel = 'atencao'; nome = 'Representação ou denúncia no TCE'; texto2 = 'Alguém levou ao Tribunal de Contas uma queixa sobre licitação ou contrato deste órgão. Acompanhar a decisão.' }
    if (!nivel) continue
    const chave = `${ini[k].proc}|${nome}`
    if (vistos.has(chave)) continue
    vistos.add(chave)
    out.push({ processo: ini[k].proc, assunto: curto(assunto || 'Decisão do Tribunal de Contas', 160), jurisdicionado: jur, interessado: curto(interessado, 120), valor: reaisNum(bloco), nivel, nome, texto: texto2 })
  }
  return out
}

/** Lê o Diário do TCE em partes. Nunca lança: devolve { ok, erro } para o vigia. */
async function coletarTce(lugar, { buscar = fetch, cache = {}, ate = Infinity, baixar, _texto, salvar, pausa = 600, so_cache = false } = {}) {
  const lerTexto = _texto || textoDoPdf
  const tentado_em = Date.now()
  const base = { nome: 'Diário Oficial do Tribunal de Contas de Alagoas', fonte_nome: 'TCE-AL', link: LINK, tentado_em, unidade: 'edições' }
  const pegar = baixar || (async (id) => {
    const r = await buscar(`${BASE}/downloadPdf/${id}`, { signal: AbortSignal.timeout(180e3), headers: UA })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return Buffer.from(await r.arrayBuffer())
  })
  const edicoes = { ...(cache.edicoes || {}) }
  let lidasAgora = 0, falhas = 0, parcial = false, semTempo = false
  const motivos = new Map()
  try {
    // dono 29/12: procura edição nova uma vez por dia; nas outras rodadas vale o que está guardado
    const guardada = so_cache && Number(cache.mais_nova) > 0 && Object.keys(edicoes).length > 0
    const nova = guardada ? Number(cache.mais_nova) : await maisNova(Math.max(Number(cache.mais_nova) || 0, SEMENTE), buscar)
    if (!guardada && nova === SEMENTE && !(await existe(SEMENTE, buscar))) throw new Error('o Diário do TCE não abriu')
    let velha = Number(cache.mais_velha) || 0
    for (let id = nova; !guardada && id >= (velha || SEMENTE); id--) {
      if (edicoes[id] && (edicoes[id].v === VERSAO || edicoes[id].vazio || edicoes[id].antiga)) continue
      if (Date.now() > ate) { parcial = true; semTempo = true; break }
      try {
        const tx = await lerTexto(await pegar(id))
        const dia = dataDaEdicao(tx) || ''
        if (dia && dia < INICIO) { velha = id + 1; edicoes[id] = { dia, antiga: true }; break }
        edicoes[id] = { v: VERSAO, dia, decisoes: lerEdicaoTce(tx, lugar) }
        lidasAgora++
        if (salvar && lidasAgora % 10 === 0) { try { await salvar({ mais_nova: nova, mais_velha: velha, edicoes }) } catch { /* no fim */ } }
      } catch (e) {
        if (/HTTP 404/.test(String(e && e.message))) edicoes[id] = { vazio: true }
        else { parcial = true; falhas++; const m = curto((e && e.message) || e, 60); motivos.set(m, (motivos.get(m) || 0) + 1); if (falhas >= 5) break }
      }
      await espera(pausa)
    }
    for (const [id, e] of Object.entries(edicoes)) if (e.antiga || (velha && Number(id) < velha)) delete edicoes[id]
    const de = velha || SEMENTE
    const total = Math.max(1, nova - de + 1)
    // edição da regra antiga que ainda não foi relida: o "irregular" dela não aparece
    const lidas = Object.keys(edicoes).filter((id) => Number(id) >= de && Number(id) <= nova).length
    const decisoes = Object.entries(edicoes).flatMap(([id, e]) => (e.decisoes || []).filter((d) => e.v === VERSAO || d.nome !== 'TCE julgou irregular').map((d) => ({ ...d, edicao: Number(id), dia: e.dia || '', link: `${BASE}/viewPdf/${id}` })))
    console.log(`[pente_fino] TCE-AL (${lugar.nome}): edições ${de} a ${nova}, ${lidas} de ${total} lidas (${lidasAgora} nesta rodada), ${decisoes.length} decisões sobre o cliente${falhas ? `, ${falhas} falhas (${[...motivos].slice(0, 2).map(([m, n]) => `${n}x ${m}`).join('; ')})` : ''}${parcial ? ', parcial' : ''}`)
    // uma edição que o site do TCE nunca abre não faz procurar de novo no mesmo dia; falta de tempo, sim
    return { ...base, ok: true, ...(guardada ? { so_cache: true } : {}), visto_em: guardada ? cache.visto_em || 0 : semTempo || falhas >= 5 ? 0 : tentado_em, mais_nova: nova, mais_velha: velha, edicoes, total, lidas, lidas_agora: lidasAgora, parcial, decisoes, extratos: decisoes, fiscais: [] }
  } catch (e) {
    console.log(`[pente_fino] TCE-AL (${lugar.nome}): não abriu (${curto((e && e.message) || e, 120)})`)
    return { ...base, ok: false, erro: `O Diário do TCE-AL não abriu para a coleta (${curto((e && e.message) || e, 80)}).`, edicoes, lidas_agora: 0 }
  }
}

/** Decisões viram itens da Mesa de investigação (origem "tce", etiqueta "TCE-AL", "Ver na fonte" abre a edição). */
function comprasDoTce(t, secretariaDe) {
  if (!t || !t.ok) return []
  return t.decisoes.map((d) => {
    const s = secretariaDe({ unidadeOrgao: { nomeUnidade: d.jurisdicionado }, orgaoEntidade: { razaoSocial: d.jurisdicionado } })
    return {
      id: `tce-${d.processo.replace(/[^\w]/g, '')}-${d.edicao}`, origem: 'tce', sec: s.chave, sec_nome: s.nome, area: s.area,
      objeto: `${d.assunto} (${d.jurisdicionado})`, mod: 0, modalidade: `Processo ${d.processo} no TCE-AL`, amparo: '',
      estimado: d.valor, homologado: d.valor, dia: d.dia, srp: false, link: d.link, fornecedor: d.interessado, vigencia: ['', ''], fiscal: '',
      extra: [{ peso: d.nivel === 'grave' ? 40 : 18, nivel: d.nivel, nome: d.nome, texto: d.texto }],
    }
  })
}

module.exports = { BASE, LINK, SEMENTE, doCliente, lerEdicaoTce, coletarTce, comprasDoTce }
