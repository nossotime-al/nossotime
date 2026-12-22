/*
 * Pente-fino, parte do PORTAL DA TRANSPARÊNCIA do próprio cliente (dono 21/12: "tem que consultar no portal da
 * transparência de cada estrutura também, estado do estado, prefeitura da prefeitura"; "incluir tudo que der, do
 * portal deles e de fora se for preciso, mas que isso não deixe de ser pego, tem que ser super vigiado").
 *
 * Cada cliente tem o seu portal em PORTAIS (pelo código IBGE). Para um cliente novo, somar a entrada dele aqui.
 *
 * Prefeitura de Maceió (portal novo, portal.transparencia.maceio.al.gov.br, que busca os dados em
 * api.transparencia.maceio.al.gov.br/transparencia-api/api/transparencia; os mesmos pedidos que a página faz):
 *  - POST /contrato/ {anoContrato}            contratos do ano (credor, objeto, vigência, valor, órgão, fiscal);
 *  - GET  /credores_pago/?anoSchema&periodoInicial=AAAA-MM-DD&periodoFinal=   pagamentos do período (um por
 *    ordem de pagamento: credor, unidade gestora, valor pago e anulado). ~40 s por mês: cada mês fechado é lido
 *    uma vez e guardado somado por credor (pentefino_cache/{inst}/portal_pagos/{AAAA-MM}).
 * Governo de Alagoas (transparencia.al.gov.br): o portal não abre de máquinas de nuvem, nem da coleta em São Paulo.
 * O robô tenta todo dia e o vigia mostra na página desde quando está fechado (nada é inventado no lugar).
 *
 * Alertas que saem daqui (mesma régua da página: sinal para conferir, não acusação):
 *  - Contrato sem fiscal informado (Lei 14.133, art. 117);
 *  - Publicidade (mais de R$ 1 mi) e, em ano de eleição do cliente, perto do voto;
 *  - Festa, evento, show ou buffet;
 *  - Aluguel alto pago a pessoa física;
 *  - Pago a empresa sem contrato publicado no portal (R$ 1 mi ou mais em 12 meses);
 *  - Pago acima do valor dos contratos publicados da empresa.
 */
const { secretariaDe } = require('./pncp')

const PORTAIS = {
  2704302: {
    nome: 'Portal da Transparência da Prefeitura de Maceió',
    tipo: 'maceio',
    base: 'https://api.transparencia.maceio.al.gov.br/transparencia-api/api/transparencia',
    link: 'https://portal.transparencia.maceio.al.gov.br/portal/compras/contratos-vigentes',
  },
  27: {
    nome: 'Portal da Transparência do Governo de Alagoas',
    tipo: 'alagoas',
    base: 'https://transparencia.al.gov.br',
    // 22/12: a rodada das 01h56 caiu com "fetch failed" logo no primeiro pedido; tenta https e http, com espera
    bases: ['https://transparencia.al.gov.br', 'http://transparencia.al.gov.br'],
    link: 'https://transparencia.al.gov.br/despesa/despesas-por-contratos/',
  },
}
const portalDe = (lugar) => PORTAIS[lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)] || null

const sem = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const curto = (t, n) => { const s = String(t ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const reais = (v) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v).toLocaleString('pt-BR')}`)
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const so = (t) => String(t || '').replace(/\D/g, '')

/** CNPJ ou CPF escrito no meio do nome do credor ("EMPRESA X, CNPJ 03.598.189/0002-35"). */
function documentoNoNome(t) {
  const s = String(t || '')
  const cnpj = s.match(/\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}/)
  if (cnpj) return { tipo: 'cnpj', doc: so(cnpj[0]) }
  if (/\bcpf\b/i.test(s) || /\d{3}\.\d{3}\.\d{3}-\d{2}/.test(s)) return { tipo: 'cpf', doc: '' }
  return null
}
/** Nome do credor sem o documento e sem o que vem depois ("(Contrato nº...)", ", inscrita no CNPJ..."). */
function nomeCredor(t) {
  return curto(String(t || '').split(/,|\s[-–—]\s*(cpf|cnpj)|\(|\binscrit|\bcnpj\b|\bcpf\b/i)[0].replace(/^\s*(o|a)\s+/i, ''), 120)
}
/** Chave de comparação do credor: sem acento, sem "ltda/me/epp/s.a." e só as 4 primeiras palavras. */
function chaveCredor(t) {
  return sem(nomeCredor(t)).replace(/[^a-z0-9 ]/g, ' ').replace(/\b(ltda|me|epp|eireli|s ?a|cia|e|de|da|do|das|dos)\b/g, ' ').split(/\s+/).filter(Boolean).slice(0, 4).join(' ')
}
const PALAVRA_FRACA = new Set(['ltda', 'me', 'epp', 'eireli', 'sa', 'cia', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'servicos', 'servico', 'comercio', 'empresa', 'agencia', 'grupo', 'brasil', 'maceio', 'alagoas', 'nordeste', 'construcoes', 'engenharia', 'distribuidora'])
/** Palavras fortes do nome do credor (para casar "AGENCIA UM BCA PROPAGANDA LTDA" com "BCA PROPAGANDA LTDA"). */
const palavras = (t) => new Set(sem(nomeCredor(t)).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !PALAVRA_FRACA.has(w)))
function mesmoCredor(a, b) {
  const x = palavras(a), y = palavras(b)
  const [m, M] = x.size <= y.size ? [x, y] : [y, x]
  if (!m.size) return false
  let n = 0
  for (const w of m) if (M.has(w)) n++
  return m.size === 1 ? n === 1 && M.size <= 2 : n >= Math.min(2, m.size) && n / m.size >= 0.66
}
// quem recebe pagamento que não é compra (folha, imposto, conta de consumo, outro órgão público, banco)
/**
 * Histórico (dono 22/12): "valendo dos últimos 12 meses em diante ... do início de dezembro de 2025 em diante".
 * Tudo o que foi lido a partir de 01/12/2025 fica guardado; a janela não apaga mais o mês que passa dos 12 meses.
 */
const INICIO_HISTORICO = '2025-12-01'
/** Quantos meses ler, do mês atual para trás: de dez/2025 até hoje (no mínimo 12). */
function mesesDoHistorico(hoje = new Date()) {
  const n = (hoje.getUTCFullYear() - 2025) * 12 + hoje.getUTCMonth() - 11 + 1
  return Math.max(12, n)
}
const NAO_COMPRA = /estagiar|servidor|pensionist|aposentad|folha|consignac|inss|previd|fgts|receita federal|imposto|tribut|sindicat|banco|caixa economica|equatorial|eletrobras|energia|brk|casal|saneamento de alagoas|correios|telemar|\boi\b|claro|vivo|tim |municipio|prefeitura|governo|secretaria|fundo |fundacao|camara|tribunal|ministerio|instituto de previdencia|conselho|universidade|uncisal|detran|autarquia|servico social autonomo|consorcio publico|associacao dos municipios/
const EMPRESA = /\bltda\b|\bs\/?\.?a\.?$|\bs\.a\b|\beireli\b|\bepp\b|\bme\b|servicos|comercio|construt|engenharia|distribuid|tecnologia|consultoria|empreend|industria|locac|transport|propaganda|publicidade|eventos|produc/
// a Câmara e o Tribunal aparecem no portal, mas não são da Prefeitura nem do Governo
const FORA_DO_EXECUTIVO = /camara municipal|assembleia|tribunal|ministerio publico|defensoria/
const FESTA = /\bshows?\b|artist|festiv|\bfesta|festejo|patrocin|camarote|\bbanda\b|carnaval|reveillon|buffet|coquetel|evento/
const PUBLI = /publicidade|propaganda|divulgac|comunicacao visual|marketing/
const ALUGUEL = /locac[a-z]* d[eo] imove|aluguel/

async function pedir(url, { buscar = fetch, metodo = 'GET', corpo, tentativas = 3, tempo = 120e3 } = {}) {
  let ult
  for (let k = 0; k < tentativas; k++) {
    try {
      const r = await buscar(url, {
        method: metodo, signal: AbortSignal.timeout(tempo),
        headers: { Accept: 'application/json', ...(corpo ? { 'Content-Type': 'application/json' } : {}), 'User-Agent': 'Mozilla/5.0 (painel de gestao)' },
        ...(corpo ? { body: JSON.stringify(corpo) } : {}),
      })
      if (!r.ok) throw new Error(`HTTP ${r.status}`)
      return await r.json()
    } catch (e) { ult = e; await espera(3000 * (k + 1)) }
  }
  throw ult
}

/* ---------- Maceió ---------- */
const ymd = (d) => d.toISOString().slice(0, 10)
/** Soma os pagamentos de um mês por credor e unidade gestora (o mês inteiro vira poucas linhas). */
function somarPagos(linhas) {
  const m = new Map()
  for (const l of linhas || []) {
    const v = (Number(l.valorPago) || 0) - (Number(l.valorAnulado) || 0)
    if (!v) continue
    const k = `${l.nomeCredor}|${l.descricaoUnidadeGestora}`
    const x = m.get(k) || { credor: curto(l.nomeCredor, 140), ug: curto(l.descricaoUnidadeGestora, 120), valor: 0, n: 0 }
    x.valor += v; x.n++
    m.set(k, x)
  }
  return [...m.values()].map((x) => ({ ...x, valor: Math.round(x.valor * 100) / 100 }))
}

async function coletarMaceio(p, { buscar, cachePagos = {}, agora = Date.now(), ate = Infinity }) {
  const hoje = new Date(agora)
  const ano = hoje.getUTCFullYear()
  // contratos dos últimos 7 anos: os que valeram nos últimos 12 meses entram na análise; os mais velhos só servem
  // para saber que a empresa tem contrato (não acusar "pago sem contrato" quem tem contrato antigo ainda pagando)
  const inicio12 = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - 11, 1)).toISOString().slice(0, 10)
  const contratos = []
  const antigos = []
  for (let a = ano; a >= ano - 6; a--) {
    let l
    try { l = await pedir(`${p.base}/contrato/`, { buscar, metodo: 'POST', corpo: { anoContrato: a } }) } catch (e) { if (a >= ano - 1) throw e; continue }
    if (!Array.isArray(l)) throw new Error('a lista de contratos veio em outro formato')
    for (const c of l) {
      const fim = String(c.dataVigenciaFinal || '')
      if (a >= ano - 1 || fim >= inicio12) contratos.push(c)
      else antigos.push({ credor: curto(c.nomeCredor, 140), valor: Number(c.valorContrato) || 0, fim })
    }
  }
  // pagamentos desde dez/2025 (histórico): o mês atual e o anterior sempre de novo; os outros só se faltam
  const pagos = { ...cachePagos }
  const validos = new Set()
  let parcial = false
  let lidosAgora = 0 // dono 21/12: mesma leitura em partes de AL ("a mesma estratégia para Maceió")
  for (let m = 0, total = mesesDoHistorico(hoje); m < total; m++) {
    const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1))
    const fim = m === 0 ? hoje : new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 0))
    const mes = ymd(ini).slice(0, 7)
    validos.add(mes)
    if (m >= 2 && pagos[mes]) continue
    if (Date.now() > ate) { parcial = true; continue }
    try {
      const l = await pedir(`${p.base}/credores_pago/?anoSchema=${ini.getUTCFullYear()}&periodoInicial=${ymd(ini)}&periodoFinal=${ymd(fim)}`, { buscar, tempo: 170e3, tentativas: 2 })
      pagos[mes] = { em: Date.now(), linhas: somarPagos(Array.isArray(l) ? l : l.content) }
      lidosAgora++
    } catch { parcial = true }
  }
  for (const k of Object.keys(pagos)) if (!validos.has(k)) delete pagos[k]
  return {
    contratos: contratos.map((c) => ({
      cod: c.codContrato, numero: String(c.numeroContrato || ''), ano: c.anoContrato, credor: String(c.nomeCredor || ''),
      objeto: curto(c.objetivo, 400), ini: c.dataVigenciaInicial || '', fim: c.dataVigenciaFinal || '', assinado: c.dataAssinatura || '',
      valor: Number(c.valorContrato) || 0, orgao: (c.orgaoTransparenciaDTO && c.orgaoTransparenciaDTO.orgNome) || 'Outros órgãos',
      fiscal: String(c.fiscaisDoContratoPorExtenso || '').replace(/[-–]?\s*cpf:?\s*$/i, '').trim(),
    })),
    antigos, pagos, parcial, lidos_agora: lidosAgora,
  }
}

/* ---------- Alagoas (dono 21/12: "busque os dados por São Paulo"): o portal abre da coleta de São Paulo, mas é lento
 * com consultas grandes (a do gasto por órgão passou de 80 s e caiu). Por isso lê em pedaços pequenos: um mês por vez,
 * 500 linhas por pedido, e guarda cada mês fechado (como Maceió). ---------- */
/** Campos que o próprio portal oferece no "visualizar" da consulta avançada (lidos da página, nada chutado se ela abrir). */
const CREDOR_TENTAR = ['nome_favorecido', 'credor_descricao', 'credor_nome', 'nome_credor', 'credor', 'favorecido_descricao', 'favorecido_nome', 'nome_favorecido', 'favorecido', 'credor_id__descricao_credor', 'credor_id__nome']
const PAGINAS_AL = ['/despesa/despesas-por-contratos/', '/despesa/consulta-avancada/', '/despesa/despesas-por-favorecido/', '/despesa/despesas-por-credor/']
/** Da página do portal: opções do "visualizar" e endereços json-... que ela usa. */
function lerPaginaAL(html) {
  const t = String(html || '')
  const opcoes = new Set()
  for (const m of t.matchAll(/value\s*=\s*["']([a-z][a-z0-9_]{2,60})["']/gi)) opcoes.add(m[1])
  const jsons = new Set()
  for (const m of t.matchAll(/["'`](\/?[a-z0-9_/-]*json-[a-z0-9_-]+\/?)/gi)) jsons.add('/' + m[1].replace(/^\/+/, '').replace(/\/?$/, '/'))
  return { opcoes: [...opcoes], jsons: [...jsons] }
}
const campoCredor = (opcoes) => opcoes.filter((o) => /credor|favorecid|benefici/i.test(o)).sort((a, b) => (/descri|nome/i.test(b) ? 1 : 0) - (/descri|nome/i.test(a) ? 1 : 0))[0] || null
const dmy = (x) => `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}/${x.getUTCFullYear()}`
function urlAvancada(base, de, ate, campos, limit, offset) {
  const q = new URLSearchParams({ data_registro_dti_: dmy(de), data_registro_dtf_: dmy(ate) })
  for (const c of campos) q.append('visualizar', c)
  q.append('valor', 'pago')
  q.set('limit', String(limit)); q.set('offset', String(offset))
  return `${base}/despesa/json-despesa-avancada-filtro/?${q}`
}
/** Linhas da resposta: lista pura, rows/results/data, ou a primeira lista que aparecer dentro do objeto. */
const linhasDe = (r) => {
  if (Array.isArray(r)) return r
  if (!r || typeof r !== 'object') return []
  for (const k of ['rows', 'results', 'data', 'content', 'items', 'contratos']) if (Array.isArray(r[k])) return r[k]
  const l = Object.values(r).find((v) => Array.isArray(v))
  return l || []
}
const numAL = (v) => { if (typeof v === 'number') return v; const t = String(v ?? '').replace(/[^\d,.-]/g, ''); const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(n) ? n : 0 }
/** Primeiro campo da linha cujo nome bate com a regra. */
const campoDa = (l, re) => { for (const [k, v] of Object.entries(l || {})) if (re.test(k) && v != null && v !== '') return v; return null }

/** Contratos do Estado pelo endereço json de contratos que a página usa (formato lido pelo nome dos campos). */
/**
 * Contrato que não vale mais desde dez/2025: acabou antes, ou (22/12) não tem data nenhuma e é de antes de 2025
 * (no portal do Estado muitos vêm só com o ano; sem isso, 16 mil contratos velhos entravam como se fossem de agora).
 */
const antigoAL = (c) => (c.fim && c.fim < INICIO_HISTORICO && (!c.assinado || c.assinado < INICIO_HISTORICO)) || (!c.fim && !c.ini && !c.assinado && Number(c.ano) > 0 && Number(c.ano) < 2025)
/** Data do portal (dd/mm/aaaa ou aaaa-mm-dd) em aaaa-mm-dd; vazio se não tiver. */
function isoDe(v) {
  const t = String(v ?? '').trim()
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  return /^\d{4}-\d{2}-\d{2}/.test(t) ? t.slice(0, 10) : ''
}
/**
 * Um contrato do portal de AL. 22/12 (amostra pelo Chrome do dono): o portal chama os campos nome_favorecido,
 * cpf_cnp_favorecido, val_total, descricao_ug, contrato, data_celebracao, data_inicio_vigencia, data_fim_vigencia e não
 * tem fiscal. Os nomes conhecidos vêm primeiro; o resto é palpite pelo nome (tipo_favorecido "PJ" virava o credor).
 */
function contratoAL(c) {
  const doc = String(c.cpf_cnp_favorecido ?? c.cnpj ?? '').replace(/\D/g, '')
  const nome = String(c.nome_favorecido ?? c.credor_descricao ?? campoDa(c, /^(nome_)?(credor|favorecid|contratad|fornecedor|razao)/i) ?? '').trim()
  return {
    cod: String(c.contrato ?? campoDa(c, /^(id|codigo|cod_?contrato|contrato_id)$/i) ?? campoDa(c, /numero_?contrato/i) ?? ''),
    numero: String(c.contrato ?? campoDa(c, /numero_?contrato|n_?contrato/i) ?? ''), ano: String(c.ano_exercicio ?? campoDa(c, /^ano/i) ?? ''),
    credor: nome ? nome + (doc.length === 14 ? `, CNPJ ${doc}` : '') : '',
    objeto: curto(campoDa(c, /objeto|descricao_contrato|finalidade/i), 400),
    ini: isoDe(c.data_inicio_vigencia ?? campoDa(c, /inicio|vigencia_?ini|data_?ini/i)), fim: isoDe(c.data_fim_vigencia ?? campoDa(c, /termino|vigencia_?fim|data_?fim/i)),
    assinado: isoDe(c.data_celebracao ?? campoDa(c, /assinatura|data_?contrato|celebra/i)),
    valor: numAL(c.val_total ?? campoDa(c, /^val(or)?_?(global|total|contrato|inicial)$|^valor$/i)),
    orgao: String(c.descricao_ug ?? c.orgao_descricao ?? campoDa(c, /orgao|unidade|secretaria|descricao_ug/i) ?? 'Outros órgãos'),
    fiscal: String(campoDa(c, /fiscal/i) ?? '').trim(),
    // o portal de AL não tem o campo do fiscal: sem ele, "sem fiscal" não vira alerta (só o Diário ou o portal confirmam)
    ...(Object.keys(c || {}).some((k) => /fiscal/i.test(k)) ? {} : { fiscal_desconhecido: true }),
  }
}

/** Motivo de verdade de uma falha de rede: o "fetch failed" do Node esconde o código (ECONNRESET, ETIMEDOUT, ENOTFOUND...). */
function motivo(e) {
  const m = String((e && e.message) || e)
  const c = e && e.cause ? (e.cause.code || e.cause.errno || e.cause.message || '') : ''
  return c && !m.includes(String(c)) ? `${m}: ${c}` : m
}
/**
 * Abre o portal de AL antes de ler (22/12): tenta https e http, e espera e tenta de novo se não abrir
 * (10 s, 1 min, 2 min). Devolve o endereço que abriu e o diagnóstico de cada tentativa para o registro.
 */
async function abrirAL(p, { buscar, ate = Infinity, esperas = [10e3, 60e3, 120e3] } = {}) {
  const tentativas = []
  const bases = p.bases || [p.base]
  for (let k = 0; k <= esperas.length; k++) {
    for (const b of bases) {
      const t0 = Date.now()
      try {
        const r = await buscar(`${b}${PAGINAS_AL[0]}`, { signal: AbortSignal.timeout(60e3), headers: { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' } })
        if (r.ok) return { base: b, tentativas, html: await r.text() }
        tentativas.push(`${b.split(':')[0]} HTTP ${r.status} (${Math.round((Date.now() - t0) / 1000)} s)`)
      } catch (e) { tentativas.push(`${b.split(':')[0]} ${curto(motivo(e), 80)} (${Math.round((Date.now() - t0) / 1000)} s)`) }
    }
    if (k === esperas.length || Date.now() + esperas[k] > ate) break
    await espera(esperas[k])
  }
  const e = new Error(`fetch failed: o portal não abriu em ${tentativas.length} tentativas (${tentativas.slice(-4).join('; ')})`)
  e.tentativas = tentativas
  throw e
}

async function coletarAlagoas(p, { buscar, cachePagos = {}, credorGuardado = '', agora = Date.now(), ate = Infinity, esperas, amostra = false }) {
  const hoje = new Date(agora)
  // 0) abre o portal (https ou http) e segue com o endereço que abriu
  const aberto = await abrirAL(p, { buscar, ate, esperas })
  if (aberto.tentativas.length) console.log(`[pente_fino] portal de AL abriu por ${aberto.base} depois de: ${aberto.tentativas.join('; ')}`)
  p = { ...p, base: aberto.base }
  // 1) o que a página do portal oferece (campo do credor e endereço dos contratos)
  const opcoes = new Set()
  const jsons = new Set()
  { const x = lerPaginaAL(aberto.html); x.opcoes.forEach((o) => opcoes.add(o)); x.jsons.forEach((j) => jsons.add(j)) }
  for (const pg of PAGINAS_AL.slice(1)) {
    try {
      const r = await buscar(`${p.base}${pg}`, { signal: AbortSignal.timeout(60e3), headers: { 'User-Agent': 'Mozilla/5.0 (painel de gestao)' } })
      if (!r.ok) continue
      const x = lerPaginaAL(await r.text())
      x.opcoes.forEach((o) => opcoes.add(o)); x.jsons.forEach((j) => jsons.add(j))
    } catch { /* página que não abre: segue com as outras */ }
  }
  // 2) campo do credor: o da página; se a página não disser, o primeiro que o próprio portal aceitar num dia só
  let credor = campoCredor([...opcoes]) || credorGuardado
  if (!credor) {
    const dia = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth(), 1))
    for (const c of CREDOR_TENTAR) {
      if (Date.now() > ate) break
      try {
        const l = linhasDe(await pedir(urlAvancada(p.base, dia, hoje, ['orgao_descricao', c], 1, 0), { buscar, tentativas: 1, tempo: 90e3 }))
        if (l.length && l[0][c] != null) { credor = c; break }
      } catch (e) { if (!/HTTP 4/.test(String(e && e.message))) throw e }
    }
  }
  if (!credor) throw new Error('o portal não mostrou o campo do credor na consulta de despesas')
  // 3) pagamentos desde dez/2025 por credor e órgão, um mês por vez; o mês atual e o anterior sempre de novo
  const pagos = { ...cachePagos }
  const validos = new Set()
  let parcial = false
  let lidosAgora = 0
  let falhaMes = ''
  for (let m = 0, total = amostra ? 1 : mesesDoHistorico(hoje); m < total; m++) {
    // amostra (dono 22/12: "monte um dia"): só o dia de ontem no horário de Maceió
    const ontem = new Date(Date.UTC(new Date(agora - 3 * 3600e3).getUTCFullYear(), new Date(agora - 3 * 3600e3).getUTCMonth(), new Date(agora - 3 * 3600e3).getUTCDate() - 1))
    const ini = amostra ? ontem : new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1))
    const fim = amostra ? ontem : m === 0 ? hoje : new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 0))
    const mes = ini.toISOString().slice(0, 7)
    validos.add(mes)
    if (m >= 2 && pagos[mes]) continue
    if (Date.now() > ate) { parcial = true; continue }
    try {
      const soma = new Map()
      for (let off = 0, k = 0; k < (amostra ? 1 : 40); k++, off += 500) {
        const l = linhasDe(await pedir(urlAvancada(p.base, ini, fim, ['orgao_descricao', credor], 500, off), { buscar, tentativas: 2, tempo: 150e3 }))
        for (const x of l) {
          const nome = curto(x[credor], 140), ug = curto(x.orgao_descricao, 120), v = numAL(x.pago ?? x.valor_pago ?? x.valor)
          if (!nome || !v) continue
          const ch = `${nome}|${ug}`
          const y = soma.get(ch) || { credor: nome, ug, valor: 0, n: 0 }
          y.valor += v; y.n++
          soma.set(ch, y)
        }
        if (l.length < 500) break
      }
      pagos[mes] = { em: Date.now(), linhas: [...soma.values()].map((x) => ({ ...x, valor: Math.round(x.valor * 100) / 100 })) }
      lidosAgora++
    } catch (e) { parcial = true; falhaMes = falhaMes || `${mes}: ${curto(motivo(e), 100)}` }
  }
  for (const k of Object.keys(pagos)) if (!validos.has(k) && !amostra) delete pagos[k]
  if (!Object.keys(pagos).length) throw new Error(`o portal não deixou ler nenhum mês de pagamentos${falhaMes ? ` (${falhaMes})` : ' (demorou demais)'}`)
  // 4) contratos com fiscal, se a página mostrar o endereço deles. O portal não diz o filtro: tenta por data de
  // registro, por ano e sem filtro, e fica com o primeiro jeito que trouxer linhas (o registro diz qual foi).
  let contratos = []
  let jeitoContratos = ''
  let camposContrato = ''
  const endContratos = [...jsons].find((j) => /contrat/i.test(j))
  if (endContratos && Date.now() <= ate) {
    const de = new Date(Date.UTC(hoje.getUTCFullYear() - 1, 0, 1))
    // 22/12: só "sem filtro" funciona (ano e data respondem com erro 500); os outros ficam de reserva
    const jeitos = [
      ['sem filtro', ''],
      ['data', `data_registro_dti_=${dmy(de)}&data_registro_dtf_=${dmy(hoje)}&`],
      ['ano', `ano=${hoje.getUTCFullYear()}&`],
    ]
    for (const [nome, filtro] of jeitos) {
      if (contratos.length || Date.now() > ate) break
      try {
        for (let off = 0, k = 0; k < (amostra ? 1 : 60); k++, off += 500) {
          const l = linhasDe(await pedir(`${p.base}${endContratos}?${filtro}limit=500&offset=${off}`, { buscar, tentativas: 2, tempo: 150e3 }))
          if (!camposContrato && l[0]) camposContrato = Object.keys(l[0]).slice(0, 30).join(',')
          contratos.push(...l.map(contratoAL).filter((c) => c.credor))
          if (l.length < 500) break
        }
        if (contratos.length) jeitoContratos = nome
      } catch { parcial = true }
    }
  }
  // contratos que acabaram antes de dez/2025 não viram item: ficam só para não acusar "pago sem contrato" à toa
  const antigos = contratos.filter(antigoAL)
  contratos = contratos.filter((c) => !antigos.includes(c))
  // trava (22/12): o portal mudou o nome dos campos e o robô leu valor zero; se a maioria vier sem valor ou sem órgão, avisa
  const todos = [...contratos, ...antigos]
  const semValor = todos.filter((c) => !c.valor).length
  const semOrgao = todos.filter((c) => !c.orgao || c.orgao === 'Outros órgãos').length
  const camposMudaram = todos.length >= 10 && (semValor > todos.length / 2 || semOrgao > todos.length / 2)
  if (camposMudaram) console.log(`[pente_fino] portal de AL: ATENÇÃO, ${semValor} de ${todos.length} contratos sem valor e ${semOrgao} sem órgão (o portal pode ter mudado o nome dos campos: ${camposContrato})`)
  const pagoLido = Object.values(pagos).reduce((t, m) => t + (m.linhas || []).reduce((a, x) => a + x.valor, 0), 0)
  const linhasLidas = Object.values(pagos).reduce((t, m) => t + (m.linhas || []).length, 0)
  console.log(`[pente_fino] portal de AL: credor pelo campo "${credor}", ${Object.keys(pagos).length} meses de pagamentos (${linhasLidas} credores por órgão, ${reais(pagoLido)} pagos), ${contratos.length} contratos desde dez/2025 e ${antigos.length} mais antigos (${reais(todos.reduce((t, c) => t + c.valor, 0))})${endContratos ? ` (${endContratos}${jeitoContratos ? `, filtro: ${jeitoContratos}` : ''}${camposContrato ? `, campos: ${camposContrato}` : ''})` : ' (endereço de contratos não achado na página)'}${parcial ? ', parcial' : ''}${falhaMes ? `, primeira falha: ${falhaMes}` : ''}`)
  return { contratos, antigos, pagos, parcial, lidos_agora: lidosAgora, sem_contratos_no_portal: !todos.length, campo_credor: credor, pago_lido: Math.round(pagoLido), ...(camposMudaram ? { campos_mudaram: `${semValor} de ${todos.length} contratos sem valor, ${semOrgao} sem órgão` } : {}) }
}

/** Lê o portal do cliente. Nunca lança: devolve { ok, erro } para o vigia. */
async function coletarPortal(lugar, { buscar = fetch, cachePagos, credorGuardado = '', agora, ate, esperas, amostra } = {}) {
  const p = portalDe(lugar)
  if (!p) return null
  const base = { nome: p.nome, link: p.link, tentado_em: Date.now() }
  try {
    const r = p.tipo === 'maceio' ? await coletarMaceio(p, { buscar, cachePagos, agora, ate }) : await coletarAlagoas(p, { buscar, cachePagos, credorGuardado, agora, ate, esperas, amostra })
    return { ...base, ok: true, ...r }
  } catch (e) {
    const msg = motivo(e)
    console.log(`[pente_fino] portal ${p.nome}: falhou (${curto(msg, 300)})`)
    const fechado = /HTTP 403|HTTP 503|ECONN|ETIMEDOUT|UND_ERR|fetch failed|aborted|timeout/i.test(msg)
    return { ...base, ok: false, motivo: curto(msg, 200), erro: fechado ? 'O portal não deixou o robô entrar hoje (fecha para acessos de fora).' : `O portal respondeu com erro (${curto(msg, 100)}).` }
  }
}

/**
 * Regras das despesas (dono 22/12), só com o que o portal mostra: total, número de pagamentos, órgãos e meses.
 * Nenhuma acusa sozinha: são pontos para conferir, e só entram em empresa com R$ 1 milhão ou mais no ano.
 *  - muitos pagamentos pequenos sem contrato: média por pagamento abaixo do limite de dispensa (pode ser compra dividida)
 *  - vários órgãos pagando a mesma empresa sem contrato publicado
 *  - metade ou mais do ano pago num mês só (fim de ano ou um mês fora do ritmo)
 */
const ARTISTICO = /\bshows?\b|artist|\bbanda\b|apresentacao musical|festiv|festejo|carnaval|reveillon|cultural/
const ORGAO_DE_EVENTO = /cultura|turismo|teatro|zumbi dos palmares|esporte|juventude|fundacao municipal de acao cultural|fmac|museu|diretoria de teatros/
const DISPENSA_SERVICO = 65492.11 // limite de dispensa de 2026 para serviços (o mesmo de LIMITE_DISPENSA em pente-fino.js)
function regrasDespesa(x, contratado) {
  const r = []
  const media = x.n ? x.valor / x.n : 0
  if (!contratado && x.n >= 10 && media < DISPENSA_SERVICO && x.valor >= 2 * DISPENSA_SERVICO)
    r.push({ peso: 18, nivel: 'atencao', nome: 'Muitos pagamentos pequenos', texto: `${x.n} pagamentos com média de ${reais(media)}, abaixo do limite de dispensa (${reais(DISPENSA_SERVICO)}), somando ${reais(x.valor)}. Conferir se a compra foi dividida para não fazer licitação.` })
  if (!contratado && x.ugs.size >= 3)
    r.push({ peso: 12, nivel: 'atencao', nome: 'Vários órgãos pagam a mesma empresa', texto: `${x.ugs.size} órgãos pagaram esta empresa desde dezembro de 2025, e nenhum contrato dela foi achado. Conferir se existe ata de registro de preço ou contrato comum.` })
  const meses = x.meses ? [...x.meses.entries()] : []
  if (meses.length >= 3) {
    const [mes, v] = meses.sort((a, b) => b[1] - a[1])[0]
    if (v >= 0.5 * x.valor) {
      const [a, m] = mes.split('-')
      r.push({ peso: 10, nivel: 'atencao', nome: m === '12' ? 'Pago quase tudo em dezembro' : 'Pago quase tudo num mês só', texto: `${reais(v)} dos ${reais(x.valor)} pagos desde dez/2025 foram pagos em ${m}/${a}. Conferir o que foi entregue nesse mês.` })
    }
  }
  return r
}

/**
 * Vira os contratos e pagamentos do portal em "compras" no formato do pente-fino (analisar() de pente-fino.js
 * completa nota, necessidade, impacto e empresa punida). Os alertas próprios do portal vão em extra.
 */
function comprasDoPortal(portal, lugar, { eleicao = null, contratadosPncp = [] } = {}) {
  if (!portal || !portal.ok || !Array.isArray(portal.contratos)) return { compras: [], vencedores: {} }
  const compras = []
  const vencedores = {}
  const doCredor = new Map() // chave do credor → soma dos contratos
  const nomes = new Map()
  for (const c of portal.contratos) {
    if (FORA_DO_EXECUTIVO.test(sem(c.orgao))) continue
    const s = secretariaDe({ unidadeOrgao: { nomeUnidade: c.orgao }, orgaoEntidade: { razaoSocial: c.orgao } })
    const o = sem(c.objeto)
    const doc = documentoNoNome(c.credor)
    const k = chaveCredor(c.credor)
    if (k) doCredor.set(k, (doCredor.get(k) || 0) + c.valor)
    if (k) nomes.set(k, c.credor)
    const extra = []
    const perto = eleicao && c.assinado >= new Date(Date.parse(eleicao) - 92 * 864e5).toISOString().slice(0, 10) && c.assinado <= eleicao
    if ((!c.fiscal || c.fiscal.length < 4) && !c.fiscal_desconhecido) extra.push({ peso: 22, nivel: 'atencao', nome: 'Contrato sem fiscal informado', texto: 'O portal não mostra quem fiscaliza este contrato. Todo contrato precisa de fiscal designado (Lei 14.133, art. 117).' })
    if (PUBLI.test(o) && c.valor >= 1e6) {
      if (perto) extra.push({ peso: 40, nivel: 'grave', nome: 'Publicidade perto da eleição', texto: 'Contrato de publicidade assinado a menos de 3 meses da eleição (Lei 9.504/97, art. 73, VI, b).' })
      else extra.push({ peso: 20, nivel: 'atencao', nome: 'Publicidade', texto: `Contrato de divulgação de ${reais(c.valor)}. Pedir o plano de mídia, o que já foi pago e o resultado medido.` })
    }
    // 22/12 (1.559 alertas no Estado): show de R$ 30 mil da Secretaria de Cultura é o trabalho dela; festa só vira alerta
    // acima do limite de dispensa, quando o órgão não é de cultura, turismo ou esporte, ou quando não é apresentação
    // artística (buffet, coquetel e camarote continuam alerta em qualquer órgão)
    if (FESTA.test(o) && (c.valor >= DISPENSA_SERVICO || !ORGAO_DE_EVENTO.test(sem(c.orgao)) || !ARTISTICO.test(o))) extra.push({ peso: 20, nivel: 'atencao', nome: 'Festa, evento ou buffet', texto: 'Não é serviço que a população usa todo dia. Pedir a justificativa, o público e o que foi entregue.' })
    if (ALUGUEL.test(o) && doc && doc.tipo === 'cpf' && c.valor >= 1e6) extra.push({ peso: 18, nivel: 'atencao', nome: 'Aluguel alto de pessoa física', texto: `Aluguel de ${reais(c.valor)} pago a pessoa física. Conferir o laudo de avaliação do imóvel e o preço de mercado.` })
    const id = `portal-${c.cod}`
    compras.push({
      // extrato do Diário Oficial: etiqueta "Diário Oficial" e "Ver na fonte" abre a edição (dono 22/12)
      id, origem: c.fonte === 'diario' ? 'diario' : 'portal', sec: s.chave, sec_nome: s.nome, area: s.area,
      objeto: c.objeto, mod: 0, modalidade: `Contrato nº ${c.numero}${c.numero.includes('/') ? '' : '/' + c.ano}`, amparo: '',
      estimado: c.valor, homologado: c.valor, dia: c.assinado || c.ini, srp: false, link: c.link || portal.link,
      fornecedor: nomeCredor(c.credor), vigencia: [c.ini, c.fim], fiscal: c.fiscal ? curto(c.fiscal, 80) : '', extra,
    })
    if (doc && doc.tipo === 'cnpj' && doc.doc.length === 14) vencedores[id.replace(/[./#$[\]]/g, '_')] = { itens: [], res: [{ cnpj: doc.doc, nome: nomeCredor(c.credor), valor: c.valor }] }
  }
  // pagamentos dos 12 meses somados por credor e órgão
  const pagos = new Map()
  for (const [mes, m] of Object.entries(portal.pagos || {})) for (const l of m.linhas || []) {
    const k = chaveCredor(l.credor)
    if (!k) continue
    const x = pagos.get(k) || { credor: l.credor, valor: 0, n: 0, ugs: new Map(), meses: new Map() }
    x.valor += l.valor; x.n += l.n
    x.ugs.set(l.ug, (x.ugs.get(l.ug) || 0) + l.valor)
    x.meses.set(mes, (x.meses.get(mes) || 0) + l.valor)
    pagos.set(k, x)
  }
  // Estado sem a lista de contratos no portal: confere com quem ganhou compras no PNCP (12 meses), para não acusar à toa
  const semPortal = Boolean(portal.sem_contratos_no_portal)
  if (semPortal || portal.somar_pncp) for (const r of contratadosPncp || []) {
    const k = chaveCredor(r.nome)
    if (!k) continue
    doCredor.set(k, (doCredor.get(k) || 0) + (Number(r.valor) || 0))
    nomes.set(k, r.nome)
  }
  const onde = portal.fontes_contrato || (semPortal ? 'no PNCP' : 'no portal')
  for (const [k, x] of pagos) {
    const n = sem(x.credor)
    if (x.valor < 1e6 || NAO_COMPRA.test(n) || !EMPRESA.test(n)) continue
    let contratado = doCredor.get(k) || 0
    if (!contratado) for (const [ck, v] of doCredor) if (mesmoCredor(nomes.get(ck), x.credor)) contratado += v
    const temAntigo = !contratado && (portal.antigos || []).some((c) => mesmoCredor(c.credor, x.credor))
    if (temAntigo) continue
    const ug = [...x.ugs.entries()].sort((a, b) => b[1] - a[1])[0][0]
    if (FORA_DO_EXECUTIVO.test(sem(ug))) continue
    const s = secretariaDe({ unidadeOrgao: { nomeUnidade: ug }, orgaoEntidade: { razaoSocial: ug } })
    const extra = []
    if (!contratado) extra.push({ peso: 30, nivel: 'atencao', nome: `Pago sem contrato publicado ${onde.replace(/^no portal, no Diário Oficial nem no PNCP$/, 'em nenhuma fonte')}`, texto: `${reais(x.valor)} pagos desde dezembro de 2025 (${x.n} pagamentos) e nenhum contrato desta empresa aparece ${onde}${portal.conferido ? ` (${portal.conferido})` : portal.fontes_contrato ? ' (12 meses conferidos)' : semPortal ? ' (compras dos últimos 12 meses conferidas)' : ' (contratos de 7 anos conferidos)'}. Pedir o contrato, ata ou credenciamento e conferir se foi publicado (Lei 14.133, art. 94).` })
    else if (x.valor > 1.25 * contratado) extra.push({ peso: 30, nivel: 'grave', nome: 'Pago acima do contrato', texto: `${reais(x.valor)} pagos desde dezembro de 2025 contra ${reais(contratado)} nos contratos publicados ${onde} desta empresa. Conferir aditivos e contratos antigos.` })
    // regras novas das despesas (dono 22/12: "o que puder melhorar com a regra nas despesas, melhore"), só com o que o portal mostra
    extra.push(...regrasDespesa(x, contratado))
    if (!extra.length) continue
    const orgaos = [...x.ugs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, valor]) => ({ nome: curto(nome, 80), valor: Math.round(valor) }))
    compras.push({
      pagamentos: x.n, orgaos, n_orgaos: x.ugs.size, contratado: Math.round(contratado),
      // quanto foi pago em cada mês: o filtro de período da tela soma só os meses escolhidos (dono 22/12)
      meses: Object.fromEntries([...x.meses.entries()].map(([m, v]) => [m, Math.round(v)])),
      id: `pago-${k.replace(/\s+/g, '-')}`, origem: 'pagamentos', sec: s.chave, sec_nome: s.nome, area: s.area,
      objeto: `Pagamentos a ${curto(x.credor, 100)}`, mod: 0, modalidade: 'Pagamentos (desde dez/2025)', amparo: '',
      estimado: x.valor, homologado: x.valor, dia: new Date().toISOString().slice(0, 10), srp: false, link: portal.link,
      fornecedor: curto(x.credor, 120), extra,
    })
  }
  return { compras, vencedores }
}

/** O que a página mostra do vigia: por portal, se abriu, desde quando está fechado e o que foi lido. */
/**
 * Leitura em partes (dono 21/12: "a porcentagem que leu, tal dia que leu, em tantos dias termina toda a contagem").
 * Base: os 12 meses de pagamentos. Cada rodada das 6h lê os meses que cabem no tempo dela e guarda; a página mostra
 * quanto já foi lido, o que cada dia leu e, pelo ritmo das últimas rodadas, em quantos dias a leitura completa.
 */
function leituraEmPartes(portal, antes) {
  const total = mesesDoHistorico(new Date(portal.tentado_em || Date.now()))
  const lidos = Math.min(total, Object.keys(portal.pagos || {}).length)
  const rodadas = [...((antes && antes.leitura && antes.leitura.rodadas) || []), { dia: portal.tentado_em, meses: portal.lidos_agora || 0 }].slice(-15)
  const ritmo = rodadas.slice(-5).map((r) => r.meses).filter((n) => n > 0)
  const porDia = ritmo.length ? ritmo.reduce((a, b) => a + b, 0) / ritmo.length : 0
  const faltam = total - lidos
  return {
    total, lidos, pct: Math.round((lidos / total) * 100), pct_dia: Math.round((porDia / total) * 100), rodadas,
    dias_para_terminar: faltam <= 0 ? 0 : porDia > 0 ? Math.ceil(faltam / porDia) : null,
  }
}

function vigia(portal, antes) {
  if (!portal) return null
  const fechadoDesde = portal.ok ? null : (antes && antes.fechado_desde) || portal.tentado_em
  return {
    nome: portal.nome, link: portal.link, ok: portal.ok, tentado_em: portal.tentado_em,
    ...(portal.ok ? { lido_em: portal.tentado_em, contratos: (portal.contratos || []).length, meses_pagos: Object.keys(portal.pagos || {}).length, parcial: Boolean(portal.parcial), leitura: leituraEmPartes(portal, antes), ...(portal.pago_lido != null ? { pago_lido: portal.pago_lido } : {}), ...(portal.campos_mudaram ? { campos_mudaram: portal.campos_mudaram } : {}), ...(portal.por_computador_em ? { por_computador_em: portal.por_computador_em } : {}) } : { erro: portal.erro, motivo: portal.motivo || null, fechado_desde: fechadoDesde, lido_em: antes && antes.lido_em }),
    ...(portal.ok && portal.sem_contratos_no_portal ? { aviso: 'Pagamentos lidos do portal. A lista de contratos com fiscal não abriu; os pagamentos foram conferidos com as compras do PNCP.' } : {}),
  }
}

module.exports = { antigoAL, contratoAL, isoDe, motivo, abrirAL, INICIO_HISTORICO, mesesDoHistorico, regrasDespesa, leituraEmPartes, PORTAIS, portalDe, coletarPortal, comprasDoPortal, vigia, somarPagos, chaveCredor, nomeCredor, documentoNoNome }
