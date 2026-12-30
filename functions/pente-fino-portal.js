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
const sinaisMod = require('./pente-fino-sinais')
const { pastaDoOrgao } = require('./pente-fino-pastas')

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
// guardadas por nome (22/12: o filtro forte compara milhares de empresas com milhares de contratos)
const palavrasJa = new Map()
const palavras = (t) => {
  const k = String(t || '')
  let p = palavrasJa.get(k)
  if (!p) { if (palavrasJa.size > 200000) palavrasJa.clear(); p = new Set(sem(nomeCredor(t)).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !PALAVRA_FRACA.has(w))); palavrasJa.set(k, p) }
  return p
}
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
// 23/12: a soma do mês passou a guardar o valor repetido no mesmo dia e os 10 últimos dias de dezembro; mês guardado antes disso é lido de novo
const VERSAO_PAGOS = 2
/**
 * Soma os pagamentos de um mês por credor e unidade gestora (o mês inteiro vira poucas linhas). rep: [dia, valor, vezes] do mesmo
 * valor pago em ordens de pagamento diferentes no mesmo dia; fim10: o que saiu de 22 a 31 de dezembro; jan15: o que saiu de 1º a 15
 * de janeiro (dono 27/12, "Fazer os dois": o gasto de dezembro pago em janeiro entra na corrida de fim de ano).
 */
function somarPagos(linhas) {
  const m = new Map(), ordens = new Map()
  for (const l of linhas || []) {
    const v = (Number(l.valorPago) || 0) - (Number(l.valorAnulado) || 0)
    if (!v) continue
    const k = `${l.nomeCredor}|${l.descricaoUnidadeGestora}`
    const x = m.get(k) || { credor: curto(l.nomeCredor, 140), ug: curto(l.descricaoUnidadeGestora, 120), valor: 0, n: 0 }
    x.valor += v; x.n++
    const dia = String(l.data || '').slice(0, 10)
    if (/-12-(2[2-9]|3[01])$/.test(dia)) x.fim10 = Math.round(((x.fim10 || 0) + v) * 100) / 100
    if (/-01-(0[1-9]|1[0-5])$/.test(dia)) x.jan15 = Math.round(((x.jan15 || 0) + v) * 100) / 100
    if (v >= sinaisMod.MIN_REPETIDO && dia && l.numeroPagamento) { const o = `${k}|${dia}|${v}`; const g = ordens.get(o) || { k, dia, v, nums: new Set() }; g.nums.add(l.numeroPagamento); ordens.set(o, g) }
    m.set(k, x)
  }
  for (const g of ordens.values()) if (g.nums.size > 1) (m.get(g.k).rep ||= []).push([g.dia, g.v, g.nums.size])
  return [...m.values()].map((x) => ({ ...x, valor: Math.round(x.valor * 100) / 100 }))
}

/** Mês fechado lido há mais que isto é lido de novo (uma vez por dia). */
const RELER_HORAS = 20
async function coletarMaceio(p, { buscar, cachePagos = {}, cacheAntes = {}, agora = Date.now(), ate = Infinity }) {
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
      else antigos.push({ credor: curto(c.nomeCredor, 140), valor: Number(c.valorContrato) || 0, fim, orgao: (c.orgaoTransparenciaDTO && c.orgaoTransparenciaDTO.orgNome) || '' })
    }
  }
  const lerMes = async (ini, fim) => {
    const l = await pedir(`${p.base}/credores_pago/?anoSchema=${ini.getUTCFullYear()}&periodoInicial=${ymd(ini)}&periodoFinal=${ymd(fim)}`, { buscar, tempo: 170e3, tentativas: 2 })
    return { em: Date.now(), v: VERSAO_PAGOS, linhas: somarPagos(Array.isArray(l) ? l : l.content) }
  }
  // pagamentos desde dez/2025 (histórico): o mês atual e o anterior sempre de novo; os outros, uma vez por dia, como no Estado
  // (dono 23/12: "ele tem que passar pente fino toda vez que ligar, não é só uma vez e deixar pra lá")
  const pagos = { ...cachePagos }
  const validos = new Set()
  let parcial = false
  const reler = []
  let lidosAgora = 0 // dono 21/12: mesma leitura em partes de AL ("a mesma estratégia para Maceió")
  for (let m = 0, total = mesesDoHistorico(hoje); m < total; m++) {
    const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1))
    const fim = m === 0 ? hoje : new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 0))
    const mes = ymd(ini).slice(0, 7)
    validos.add(mes)
    if (m >= 2 && pagos[mes] && pagos[mes].v === VERSAO_PAGOS) { if (!(Number(pagos[mes].em) >= agora - RELER_HORAS * 3600e3)) reler.push([mes, ini, fim]); continue }
    if (Date.now() > ate) { parcial = true; continue }
    try {
      pagos[mes] = await lerMes(ini, fim)
      lidosAgora++
    } catch { parcial = true }
  }
  // a releitura do dia, 3 meses por vez; mês que não abrir ou voltar vazio fica com a leitura que já tinha
  while (reler.length && Date.now() < ate) {
    await Promise.all(reler.splice(0, 3).map(async ([mes, ini, fim]) => {
      try { const x = await lerMes(ini, fim); if (x.linhas.length) { pagos[mes] = x; lidosAgora++ } } catch { /* fica a leitura guardada */ }
    }))
  }
  for (const k of Object.keys(pagos)) if (!validos.has(k)) delete pagos[k]
  // 23/12: os 6 meses antes de dez/2025, uma vez só, para saber o normal de cada empresa e o que estava atrasado (não entram em nenhuma soma)
  const pagosAntes = { ...cacheAntes }
  for (let m = 5; m <= 10 && !parcial; m++) {
    const ini = new Date(Date.UTC(2025, m, 1)), mes = ymd(ini).slice(0, 7)
    if (pagosAntes[mes]) continue
    if (Date.now() > ate) break
    try { pagosAntes[mes] = await lerMes(ini, new Date(Date.UTC(2025, m + 1, 0))) } catch { break }
  }
  return {
    pagos_antes: pagosAntes,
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
    // número do processo (22/12: "contrato que cresceu no mesmo processo")
    processo: curto(c.numero_processo ?? campoDa(c, /^(numero_?)?processo/i) ?? '', 60),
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
      // 22/12: o maior dia e os dias perto do limite (leitura dia a dia do computador do dono) continuam na linha relida
      const doDia = new Map(((cachePagos[mes] && cachePagos[mes].linhas) || []).filter((l) => l.max != null && l.quase != null).map((l) => [`${l.credor}|${l.ug}`, l]))
      pagos[mes] = { em: Date.now(), linhas: [...soma.values()].map((x) => { const d = doDia.get(`${x.credor}|${x.ug}`); return { ...x, valor: Math.round(x.valor * 100) / 100, ...(d ? { max: d.max, quase: d.quase } : {}) } }) }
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
async function coletarPortal(lugar, { buscar = fetch, cachePagos, cacheAntes, credorGuardado = '', agora, ate, esperas, amostra } = {}) {
  const p = portalDe(lugar)
  if (!p) return null
  const base = { nome: p.nome, link: p.link, tentado_em: Date.now() }
  try {
    const r = p.tipo === 'maceio' ? await coletarMaceio(p, { buscar, cachePagos, cacheAntes, agora, ate }) : await coletarAlagoas(p, { buscar, cachePagos, credorGuardado, agora, ate, esperas, amostra })
    return { ...base, ok: true, ...r }
  } catch (e) {
    const msg = motivo(e)
    console.log(`[pente_fino] portal ${p.nome}: falhou (${curto(msg, 300)})`)
    const fechado = /HTTP 403|HTTP 503|ECONN|ETIMEDOUT|UND_ERR|fetch failed|aborted|timeout/i.test(msg)
    return { ...base, ok: false, motivo: curto(msg, 200), erro: fechado ? 'O portal não deixou o robô entrar hoje (fecha para acessos de fora).' : `O portal respondeu com erro (${curto(msg, 100)}).` }
  }
}

/**
 * Regras das despesas (dono 22/12), só com o que o portal mostra: total, número de pagamentos, órgãos, meses e, quando o
 * robô do computador do dono lê dia a dia, o maior dia e os dias perto do limite da dispensa.
 * Nenhuma acusa sozinha: são pontos para conferir. As de antes só entram em empresa com R$ 1 milhão ou mais no ano;
 * a compra picada entra em qualquer valor.
 *  - possível compra picada (com a leitura dia a dia): num órgão, 3 dias ou mais com pagamento entre a metade e o limite da
 *    dispensa, a soma passa do limite, nenhum dia passa dele e a empresa não tem contrato com esse órgão (Lei 14.133,
 *    art. 75, §1º). Sem a leitura dia a dia (Maceió), fica a regra de antes: muitos pagamentos pequenos sem contrato;
 *  - vários órgãos pagando a mesma empresa sem contrato publicado;
 *  - metade ou mais do ano pago num mês só (fim de ano ou um mês fora do ritmo)
 */
const ARTISTICO = /\bshows?\b|artist|\bbanda\b|apresentacao musical|festiv|festejo|carnaval|reveillon|cultural/
const ORGAO_DE_EVENTO = /cultura|turismo|teatro|zumbi dos palmares|esporte|juventude|fundacao municipal de acao cultural|fmac|museu|diretoria de teatros/
const DISPENSA_SERVICO = 65492.11 // limite de dispensa de 2026 para serviços (o mesmo de LIMITE_DISPENSA em pente-fino.js)
// limites da dispensa por valor (Lei 14.133, art. 75, I obras e engenharia, II o resto), atualizados todo ano por decreto
const LIMITES = { 2025: [125451.15, 62725.59], 2026: [130984.2, 65492.11] }
const limiteDe = (ano, objeto) => (LIMITES[ano] || LIMITES[2026])[/\bobras?\b|engenharia|reforma|manutencao de veiculo/.test(sem(objeto)) ? 0 : 1]
const COMPRA_PICADA = 'Possível compra picada'
// dono 23/12 ("pode apertar"): grave só com 3 contratos ou mais e o dobro do limite somado; o resto fica "de olho"
const PICADA_FORTE = { contratos: 3, vezes: 2 }
// clínica e laboratório credenciados recebem mesmo por atendimento, em valores pequenos: o sinal aparece, mas não soma para virar grave
const CREDENCIADO = /clinica|hospital|laborat|diagnost|ortoped|renais|patolog|medic[oa]s?\b|oftalmo|cardio|radiolog/
function regrasDespesa(x, contratado) {
  const r = []
  const media = x.n ? x.valor / x.n : 0
  if (x.temDia) {
    // leitura dia a dia do computador do dono (22/12): a regra olha os dias, órgão por órgão
    if ((x.picada || []).length) {
      const lista = x.picada.slice(0, 3).map((p) => `${p.ug}: ${p.quase} dias com pagamento entre ${reais(DISPENSA_SERVICO / 2)} e ${reais(DISPENSA_SERVICO)}, somando ${reais(p.valor)}, e o maior dia foi ${reais(p.max)}`).join('; ')
      const forte = !CREDENCIADO.test(sem(x.credor)) && x.picada.some((p) => p.valor >= PICADA_FORTE.vezes * DISPENSA_SERVICO)
      r.push({ ...(CREDENCIADO.test(sem(x.credor)) ? {} : { tipo: 'picado' }), peso: forte ? 30 : 15, nivel: forte ? 'grave' : 'atencao', nome: COMPRA_PICADA, texto: `${lista}. A empresa não tem contrato com ${x.picada.length > 1 ? 'esses órgãos' : 'esse órgão'} no portal. Pagar aos pedaços, cada dia abaixo do limite da dispensa (${reais(DISPENSA_SERVICO)}), pode ser compra dividida para fugir da licitação, o que é proibido (Lei 14.133, art. 75, §1º).` })
    }
  } else if (!contratado && x.n >= 10 && media < DISPENSA_SERVICO && x.valor >= 2 * DISPENSA_SERVICO)
    r.push({ ...(CREDENCIADO.test(sem(x.credor)) ? {} : { tipo: 'picado' }), peso: 18, nivel: 'atencao', nome: 'Muitos pagamentos pequenos', texto: `${x.n} pagamentos com média de ${reais(media)}, abaixo do limite de dispensa (${reais(DISPENSA_SERVICO)}), somando ${reais(x.valor)}. Conferir se a compra foi dividida para não fazer licitação.` })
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

/* ---------- mesmo órgão: o portal chama o órgão de um jeito no contrato (descricao_ug) e de outro no pagamento (orgao_descricao) ---------- */
const VAZIAS_ORGAO = /\b(secretaria|secretario|estado|estadual|municipal|municipio|fundo|de|da|do|das|dos|e|alagoas|maceio|al|executiva|especial)\b/g
const nucleoOrgao = (n) => sem(n).replace(/[^a-z0-9 ]/g, ' ').replace(VAZIAS_ORGAO, ' ').replace(/\s+/g, ' ').trim()
const secDe = new Map()
const secOrgao = (n) => { if (!secDe.has(n)) secDe.set(n, secretariaDe({ unidadeOrgao: { nomeUnidade: n }, orgaoEntidade: { razaoSocial: n } })); return secDe.get(n) }
const orgaoConhecido = (n) => Boolean(n) && !/^outros orgaos$/.test(sem(n))
/** Mesmo órgão: mesmo nome, mesma secretaria (pncp.js), mesma área (saúde, educação...) ou o mesmo núcleo do nome. Na dúvida, é o mesmo (não acusa à toa). */
function mesmoOrgao(a, b) {
  if (!a || !b) return false
  if (sem(a) === sem(b)) return true
  const x = secOrgao(a), y = secOrgao(b)
  if (x.chave === y.chave || (x.area && x.area === y.area)) return true
  // núcleo do nome sem "secretaria de estado de": igual, ou um contido no outro ("SECOM" e "SECRETARIA MUNICIPAL DE COMUNICACAO - SECOM")
  const na = new Set(nucleoOrgao(a).split(' ').filter(Boolean)), nb = new Set(nucleoOrgao(b).split(' ').filter(Boolean))
  if (!na.size || !nb.size) return false
  const [m, M] = na.size <= nb.size ? [na, nb] : [nb, na]
  return [...m].every((w) => M.has(w))
}
// palavras do objeto que não dizem o que é ("contratação de empresa especializada para...")
const VAZIAS_OBJETO = new Set(['contratacao', 'empresa', 'especializada', 'prestacao', 'servicos', 'servico', 'aquisicao', 'fornecimento', 'para', 'atender', 'atendimento', 'necessidades', 'necessidade', 'demanda', 'demandas', 'secretaria', 'estado', 'municipio', 'conforme', 'termo', 'referencia', 'objeto', 'presente', 'eventual', 'futura', 'registro', 'precos', 'preco', 'destinados', 'destinadas', 'diversos', 'diversas', 'com', 'das', 'dos', 'nas', 'nos', 'pela', 'pelo', 'sob', 'por', 'uma', 'tipo', 'visando', 'atraves', 'meio'])
const objetoChave = (t) => sem(t).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length >= 3 && !VAZIAS_OBJETO.has(w)).slice(0, 6).join(' ')
const anoDoContrato = (c) => String(c.assinado || c.ini || '').slice(0, 4) || String(c.ano || '').slice(0, 4)
const numeroOk = (v) => typeof v === 'number' && Number.isFinite(v)

/** Índice das palavras fortes do nome: acha os contratos da empresa sem comparar com todos (o mesmo que mesmoCredor faria). */
function indiceDeNomes(nomes) {
  const porPalavra = new Map()
  for (const [k, nome] of nomes) for (const w of palavras(nome)) { const s = porPalavra.get(w) || new Set(); s.add(k); porPalavra.set(w, s) }
  return (nome) => { const out = new Set(); for (const w of palavras(nome)) for (const k of porPalavra.get(w) || []) out.add(k); return [...out].filter((k) => mesmoCredor(nomes.get(k), nome)) }
}

/**
 * Sinais pelas datas dos contratos (dono 23/12), só quando todos os contratos achados têm data e nenhum veio só do PNCP:
 *  - vencido: recebeu R$ 100 mil ou mais depois de 90 dias do fim do último contrato (que valia em dez/2025 ou depois: contrato
 *    mais velho que isso, sozinho, não acusa, porque o portal não mostra os aditivos);
 *  - antes do contrato: recebeu R$ 100 mil ou mais antes do mês do primeiro contrato (e não há contrato mais velho);
 *  - pago antes da hora: 80% ou mais do único contrato pago com menos de 80% do prazo corrido.
 */
function sinaisDasDatas(x, lista, antigosDela, { agora, soDatas }) {
  const vale = lista.filter((c) => c.valor > 0 || c.fim)
  if (!soDatas || !vale.length || vale.some((c) => !c.ini || !c.fim) || antigosDela.some((c) => !c.fim)) return []
  const out = []
  const soma = (f) => [...x.meses.entries()].filter(([m]) => f(m)).reduce((t, [, v]) => t + v, 0)
  const fim = [...vale, ...antigosDela].map((c) => String(c.fim).slice(0, 10)).sort().pop()
  const limite = new Date(Date.parse(fim) + 90 * 864e5).toISOString().slice(0, 7)
  const depois = soma((m) => m > limite)
  if (depois >= 100e3) out.push({ tipo: 'contrato', peso: 30, nivel: 'atencao', nome: 'Contrato vencido e ainda recebendo', texto: `O último contrato achado acabou em ${fim.split('-').reverse().join('/')}, e a empresa recebeu ${reais(depois)} mais de 90 dias depois. Conferir se houve renovação que não foi publicada.` })
  if (antigosDela.length) return out
  const ini = vale.map((c) => [c.ini, c.assinado || c.ini].sort()[0].slice(0, 10)).sort()[0]
  const antes = soma((m) => m < ini.slice(0, 7))
  if (antes >= 100e3) out.push({ tipo: 'contrato', peso: 30, nivel: 'atencao', nome: 'Recebeu antes do contrato', texto: `O primeiro contrato achado começa em ${ini.split('-').reverse().join('/')}, mas a empresa já tinha recebido ${reais(antes)} antes desse mês. Pedir a base desses pagamentos.` })
  if (vale.length === 1 && ini >= INICIO_HISTORICO && vale[0].valor >= 200e3) {
    const c = vale[0], pago = soma((m) => m >= ini.slice(0, 7)) / c.valor, prazo = (agora - Date.parse(c.ini)) / (Date.parse(c.fim) - Date.parse(c.ini))
    if (pago >= 0.8 && prazo < 0.8) out.push({ tipo: 'contrato', peso: 22, nivel: 'atencao', nome: 'Contrato quase todo pago antes da hora', texto: `Já foram pagos ${Math.round(pago * 100)}% do contrato de ${reais(c.valor)}, com ${Math.max(0, Math.round(prazo * 100))}% do prazo corrido. Conferir se o serviço já foi entregue nessa proporção.` })
  }
  return out
}

/**
 * Contratado e pago separados para a capa (dono 23/12, modelo A): antes a capa somava contrato, compra e pagamento, o mesmo
 * dinheiro mais de uma vez. O total é do governo ou da prefeitura; areas traz a parte de cada pasta (recortar() entrega só a dela).
 * Contrato de R$ 1 bi ou mais é erro de cadastro (como no resumo) e fica fora da soma, contado em "fora".
 */
// prefeitura do interior que publica no Diário do Estado não é contrato do Governador (30/12: shows da Prefeitura de Murici)
const deCidade = (c, lugar) => Boolean(lugar && lugar.tipo === 'estado' && c.fonte === 'diario' && /^\W*(?:o |a )?(?:prefeitura|municipio|camara municipal|fundo municipal|secretaria municipal)\b/.test(sem(c.orgao).toLowerCase()))
function dinheiroDoPortal(pt, lugar) {
  const novo = () => ({ contratado: { n: 0, valor: 0, novos: 0, novos_valor: 0, fora: 0 }, pago: { n: 0, valor: 0, empresas: 0, orgaos: 0 } })
  const total = novo(), areas = {}
  const somar = (orgao, f) => { const p = pastaDoOrgao(orgao); f(total); f(areas[p.chave] ||= { ...novo(), nome: p.nome, area: p.area }) }
  for (const c of pt.contratos || []) {
    // ata de registro de preços é teto de compra futura, não é dinheiro contratado
    if (c.ata || deCidade(c, lugar) || FORA_DO_EXECUTIVO.test(sem(c.orgao))) continue
    const v = Number(c.valor) || 0, recente = String(c.assinado || c.ini || '') >= INICIO_HISTORICO
    somar(c.orgao, ({ contratado: x }) => { x.n++; if (v >= 1e9) { x.fora++; return } x.valor += v; if (recente) { x.novos++; x.novos_valor += v } })
  }
  for (const m of Object.values(pt.pagos || {})) for (const l of (m && m.linhas) || []) {
    if (FORA_DO_EXECUTIVO.test(sem(l.ug))) continue
    const v = Number(l.valor) || 0, orgao = sinaisMod.ORGAO_OU_FOLHA.test(sem(l.credor))
    somar(l.ug, ({ pago: x }) => { x.n += Number(l.n) || 0; x.valor += v; x[orgao ? 'orgaos' : 'empresas'] += v })
  }
  for (const t of [total, ...Object.values(areas)]) { for (const k of ['valor', 'novos_valor']) t.contratado[k] = Math.round(t.contratado[k]); for (const k of ['valor', 'empresas', 'orgaos']) t.pago[k] = Math.round(t.pago[k]) }
  return total.contratado.n || total.pago.n ? { ...total, areas } : null
}

const PISO_DESPESA = 200e3
const AJUDA_SOCIAL = /aluguel social|auxilio|bolsa|beneficiari/
/**
 * Dois casos que o filtro deixava passar calado (dono 23/12: "Estamos falhando"). São atenção, sem "tipo": nunca formam um grave,
 * porque o portal não mostra aditivo nem todo convênio.
 */
function contratoCalado(x, { contratado, compra, antigos, onde }) {
  if (contratado > 0) return null
  if (antigos.length) {
    if (antigos.some((c) => !c.fim)) return null
    const fim = antigos.map((c) => String(c.fim).slice(0, 10)).sort().pop()
    return { peso: 20, nivel: 'atencao', nome: 'Só tem contrato que já acabou', texto: `O último contrato achado acabou em ${fim.split('-').reverse().join('/')}, e foram pagos ${reais(x.valor)} desde dezembro de 2025. Pedir o aditivo ou o contrato novo.` }
  }
  if (compra) return null // empresa sem contrato já tem o alerta próprio
  return { peso: 20, nivel: 'atencao', nome: 'Recebe sem contrato publicado', texto: `${reais(x.valor)} pagos desde dezembro de 2025, e nenhum contrato aparece ${onde}. Pode ser convênio, credenciamento ou concessão: pedir o documento que autoriza o pagamento.` }
}

/**
 * Vira os contratos e pagamentos do portal em "compras" no formato do pente-fino (analisar() de pente-fino.js
 * completa nota, necessidade, impacto e empresa punida). Os alertas próprios do portal vão em extra.
 * filtroMesa: os casos que o robô de filtro mandou para a Mesa (dispensa repetida, ata de muitos órgãos e mesma empresa em
 * ramos sem relação); empresa que já tem item de pagamentos recebe o sinal no mesmo item (um caso só).
 */
function comprasDoPortal(portal, lugar, { eleicao = null, contratadosPncp = [], filtroMesa = [], sinais = null, agora = Date.now() } = {}) {
  if (!portal || !portal.ok || !Array.isArray(portal.contratos)) return { compras: [], vencedores: {} }
  const compras = []
  const vencedores = {}
  const doCredor = new Map() // chave do credor → soma dos contratos
  const nomes = new Map()
  const orgaosDe = new Map() // chave do credor → órgãos dos contratos dela (portal, Diário e antigos)
  const contratosK = new Map() // chave do credor → contratos do portal e do Diário (para as datas)
  const semOrgao = new Set() // chave do credor com contrato de órgão desconhecido (PNCP ou portal sem órgão): não dá para comparar órgão
  const notaOrgao = (k, org) => { if (!k) return; if (!orgaoConhecido(org)) { semOrgao.add(k); return } const s = orgaosDe.get(k) || new Set(); s.add(String(org)); orgaosDe.set(k, s) }
  const validos = portal.contratos.filter((c) => !FORA_DO_EXECUTIVO.test(sem(c.orgao)) && !deCidade(c, lugar))
  // contratos parecidos da mesma empresa com o mesmo órgão no mesmo ano, cada um abaixo do limite, somando acima: compra picada
  // (dono 23/12: o grupo inteiro vira UM caso, com a soma; antes cada contrato virava um alerta)
  const picados = new Map() // cod → grupo
  const gruposPicados = []
  const grupos = new Map()
  for (const c of validos) {
    const ano = anoDoContrato(c), ob = objetoChave(c.objeto), kc = chaveCredor(c.credor)
    // ata não é compra, e a merenda da agricultura familiar que cada conselho escolar compra sai por chamada pública (30/12)
    if (c.nao_picada || !ano || !ob || !kc || !(c.valor > 0) || c.valor >= limiteDe(Number(ano), c.objeto)) continue
    const k = `${nucleoOrgao(c.orgao) || sem(c.orgao)}|${kc}|${ob}|${ano}`
    const l = grupos.get(k) || []; l.push(c); grupos.set(k, l)
  }
  for (const l of grupos.values()) {
    const lim = limiteDe(Number(anoDoContrato(l[0])), l[0].objeto)
    const soma = l.reduce((t, c) => t + c.valor, 0)
    if (l.length < 2 || soma <= lim) continue
    const mesmoProcesso = Boolean(l[0].processo) && l.every((c) => c.processo === l[0].processo)
    const forte = l.length >= PICADA_FORTE.contratos && soma >= PICADA_FORTE.vezes * lim && !mesmoProcesso
    const texto = `${l.length} contratos parecidos da mesma empresa com ${curto(l[0].orgao, 80)} em ${anoDoContrato(l[0])}, cada um abaixo do limite da dispensa (${reais(lim)}), somam ${reais(soma)}${mesmoProcesso ? ` (processo ${l[0].processo})` : ''}. ${mesmoProcesso ? 'Saíram do mesmo processo: pode ser uma compra só. Conferir se teve licitação.' : 'Dividir a compra para fugir da licitação é proibido (Lei 14.133, art. 75, §1º).'} Contratos: ${l.slice(0, 8).map((c) => `${c.numero} (${reais(c.valor)})`).join(', ')}${l.length > 8 ? ` e mais ${l.length - 8}` : ''}.`
    const g = { cods: l.map((c) => String(c.cod)).sort(), soma, ano: anoDoContrato(l[0]), flag: { ...(forte ? { tipo: 'picado' } : {}), peso: forte ? 30 : 15, nivel: forte ? 'grave' : 'atencao', nome: COMPRA_PICADA, texto } }
    gruposPicados.push(g)
    for (const c of g.cods) picados.set(c, g)
  }
  // contratos do mesmo processo com a mesma empresa que, somados, passam de 1,25 vez o primeiro e de R$ 100 mil a mais
  // (o portal do Estado não mostra os aditivos: é o sinal mais perto disso). Grupo que já é compra picada fica só compra picada.
  const cresceu = new Map()
  const porProcesso = new Map()
  for (const c of validos) {
    const p = sem(c.processo), kc = chaveCredor(c.credor)
    if (!p || !kc) continue
    const l = porProcesso.get(`${p}|${kc}`) || []; l.push(c); porProcesso.set(`${p}|${kc}`, l)
  }
  for (const l of porProcesso.values()) {
    if (l.length < 2 || l.some((c) => picados.has(String(c.cod)))) continue
    l.sort((a, b) => String(a.assinado || a.ini || '9999').localeCompare(String(b.assinado || b.ini || '9999')) || String(a.cod).localeCompare(String(b.cod), 'pt-BR', { numeric: true }))
    const primeiro = l[0].valor, soma = l.reduce((t, c) => t + (c.valor || 0), 0)
    if (!(primeiro > 0) || soma < 1.25 * primeiro || soma - primeiro < 100e3) continue
    const texto = `${l.length} contratos da mesma empresa no processo ${l[0].processo} somam ${reais(soma)}, contra ${reais(primeiro)} do primeiro (${Math.round((soma / primeiro - 1) * 100)}% a mais). Conferir se houve aditivo ou contrato novo sem nova licitação.`
    for (const c of l) cresceu.set(String(c.cod), texto)
  }
  for (const c of validos) {
    const s = secretariaDe({ unidadeOrgao: { nomeUnidade: c.orgao }, orgaoEntidade: { razaoSocial: c.orgao } })
    const o = sem(c.objeto)
    const doc = documentoNoNome(c.credor)
    const k = chaveCredor(c.credor)
    if (k) doCredor.set(k, (doCredor.get(k) || 0) + c.valor)
    if (k) nomes.set(k, c.credor)
    if (k) contratosK.set(k, [...(contratosK.get(k) || []), c])
    notaOrgao(k, c.orgao)
    const extra = []
    const perto = eleicao && c.assinado >= new Date(Date.parse(eleicao) - 92 * 864e5).toISOString().slice(0, 10) && c.assinado <= eleicao
    if ((!c.fiscal || c.fiscal.length < 4) && !c.fiscal_desconhecido) extra.push({ peso: 22, nivel: 'atencao', nome: 'Contrato sem fiscal informado', texto: 'O portal não mostra quem fiscaliza este contrato. Todo contrato precisa de fiscal designado (Lei 14.133, art. 117).' })
    if (PUBLI.test(o) && c.valor >= 1e6) {
      if (perto) extra.push({ peso: 40, nivel: 'atencao', nome: 'Publicidade perto da eleição', texto: 'Contrato de publicidade assinado a menos de 3 meses da eleição (Lei 9.504/97, art. 73, VI, b).' })
      else extra.push({ peso: 20, nivel: 'atencao', nome: 'Publicidade', texto: `Contrato de divulgação de ${reais(c.valor)}. Pedir o plano de mídia, o que já foi pago e o resultado medido.` })
    }
    // 22/12 (1.559 alertas no Estado): show de R$ 30 mil da Secretaria de Cultura é o trabalho dela; festa só vira alerta
    // acima do limite de dispensa, quando o órgão não é de cultura, turismo ou esporte, ou quando não é apresentação
    // artística (buffet, coquetel e camarote continuam alerta em qualquer órgão)
    if (FESTA.test(o) && (c.valor >= DISPENSA_SERVICO || !ORGAO_DE_EVENTO.test(sem(c.orgao)) || !ARTISTICO.test(o))) extra.push({ peso: 20, nivel: 'atencao', nome: 'Festa, evento ou buffet', texto: 'Não é serviço que a população usa todo dia. Pedir a justificativa, o público e o que foi entregue.' })
    if (ALUGUEL.test(o) && doc && doc.tipo === 'cpf' && c.valor >= 1e6) extra.push({ peso: 18, nivel: 'atencao', nome: 'Aluguel alto de pessoa física', texto: `Aluguel de ${reais(c.valor)} pago a pessoa física. Conferir o laudo de avaliação do imóvel e o preço de mercado.` })
    if (picados.has(String(c.cod))) extra.push({ ...picados.get(String(c.cod)).flag })
    else if (cresceu.has(String(c.cod))) extra.push({ peso: 18, nivel: 'atencao', nome: 'Contrato que cresceu no mesmo processo', texto: cresceu.get(String(c.cod)) })
    const id = `portal-${c.cod}`
    compras.push({
      // extrato do Diário Oficial: etiqueta "Diário Oficial" e "Ver na fonte" abre a edição (dono 22/12)
      id, origem: c.fonte === 'diario' ? 'diario' : 'portal', sec: s.chave, sec_nome: s.nome, area: s.area,
      objeto: c.objeto, mod: 0, modalidade: `Contrato nº ${c.numero}${c.numero.includes('/') ? '' : '/' + c.ano}`, amparo: '',
      estimado: c.valor, homologado: c.valor, dia: c.assinado || c.ini, srp: false, link: c.link || portal.link,
      fornecedor: nomeCredor(c.credor), vigencia: [c.ini, c.fim], fiscal: c.fiscal ? curto(c.fiscal, 80) : '', extra,
      ...(c.processo ? { processo: c.processo } : {}),
    })
    if (doc && doc.tipo === 'cnpj' && doc.doc.length === 14) vencedores[id.replace(/[./#$[\]]/g, '_')] = { itens: [], res: [{ cnpj: doc.doc, nome: nomeCredor(c.credor), valor: c.valor }] }
  }
  // cada compra picada vira um caso só: o primeiro contrato leva a soma, o número de contratos e os alertas de todos
  if (gruposPicados.length) {
    const porCod = new Map(compras.filter((c) => /^portal-/.test(c.id)).map((c) => [c.id.slice(7), c]))
    const saem = new Set()
    for (const g of gruposPicados) {
      const l = g.cods.map((cod) => porCod.get(cod)).filter(Boolean)
      if (l.length < 2) continue
      const [caso, ...outros] = l
      caso.modalidade = `${l.length} contratos em ${g.ano}`
      caso.estimado = caso.homologado = g.soma
      caso.dia = l.map((c) => c.dia || '').sort().pop()
      caso.juntos = outros.map((c) => c.id.slice(7))
      for (const c of outros) {
        for (const f of c.extra) if (!caso.extra.some((x) => x.nome === f.nome)) caso.extra.push(f)
        saem.add(c); delete vencedores[c.id.replace(/[./#$[\]]/g, '_')]
      }
    }
    for (let i = compras.length - 1; i >= 0; i--) if (saem.has(compras[i])) compras.splice(i, 1)
  }
  // contratos antigos (acabaram antes de dez/2025) também dizem com que órgão a empresa já tem contrato
  const antigos = portal.antigos || []
  const nomesAntigos = new Map(antigos.map((c, i) => [i, c.credor]))
  const antigosDe = indiceDeNomes(nomesAntigos)
  // pagamentos desde dez/2025 somados por credor e órgão (e por dia, quando o computador do dono leu dia a dia)
  const pagos = new Map()
  for (const [mes, m] of Object.entries(portal.pagos || {})) for (const l of m.linhas || []) {
    const k = chaveCredor(l.credor)
    if (!k) continue
    const x = pagos.get(k) || { credor: l.credor, valor: 0, n: 0, ugs: new Map(), meses: new Map(), pares: new Map(), temDia: false }
    x.valor += l.valor; x.n += l.n
    x.ugs.set(l.ug, (x.ugs.get(l.ug) || 0) + l.valor)
    x.meses.set(mes, (x.meses.get(mes) || 0) + l.valor)
    const p = x.pares.get(l.ug) || { ug: l.ug, valor: 0, n: 0, quase: 0, max: 0, temDia: false }
    p.valor += l.valor; p.n += l.n || 0
    if (numeroOk(l.quase) && numeroOk(l.max)) { p.quase += l.quase; p.max = Math.max(p.max, l.max); p.temDia = true; x.temDia = true }
    x.pares.set(l.ug, p)
    pagos.set(k, x)
  }
  // Estado sem a lista de contratos no portal: confere com quem ganhou compras no PNCP (12 meses), para não acusar à toa
  const semPortal = Boolean(portal.sem_contratos_no_portal)
  if (semPortal || portal.somar_pncp) for (const r of contratadosPncp || []) {
    const k = chaveCredor(r.nome)
    if (!k) continue
    doCredor.set(k, (doCredor.get(k) || 0) + (Number(r.valor) || 0))
    nomes.set(k, r.nome)
    semOrgao.add(k) // o PNCP não diz o órgão do contrato aqui
  }
  const contratosDe = indiceDeNomes(nomes)
  const onde = portal.fontes_contrato || (semPortal ? 'no PNCP' : 'no portal')
  // mesma empresa em ramos sem relação (robô de filtro): vai no item de pagamentos da empresa
  const emTudo = new Map()
  for (const a of filtroMesa || []) if (a.regra === 'mesma_empresa' && a.credor) emTudo.set(chaveCredor(a.credor), a)
  for (const [k, x] of pagos) {
    const n = sem(x.credor)
    // instituto, fundação e associação só entram pelas datas do contrato (vencido, antes do contrato, pago antes da hora)
    const compra = !NAO_COMPRA.test(n) && EMPRESA.test(n)
    if (!compra && sinaisMod.ORGAO_OU_FOLHA.test(n)) continue
    // só procura os contratos da empresa quando alguma regra pode pegar (R$ 1 mi, um órgão com R$ 200 mil, dias perto do limite)
    if (x.valor < 100e3 && !emTudo.has(k) && ![...x.pares.values()].some((p) => p.valor >= 200e3 || (p.temDia && p.quase >= 3 && p.valor > DISPENSA_SERVICO && p.max < DISPENSA_SERVICO))) continue
    let contratado = doCredor.get(k) || 0
    // contratos da empresa (mesma chave ou mesmo nome) e os órgãos deles
    let chaves = null
    const chavesDe = () => (chaves ||= [...new Set([...(doCredor.has(k) ? [k] : []), ...contratosDe(x.credor)])])
    if (!contratado) for (const ck of chavesDe()) if (ck !== k) contratado += doCredor.get(ck) || 0
    const antigosDela = () => antigosDe(x.credor).map((i) => antigos[i])
    const temAntigo = !contratado && antigosDela().length > 0
    // órgãos com que a empresa tem contrato; null = algum contrato sem órgão conhecido (não dá para comparar: não acusa)
    let orgs
    const orgaosDela = () => {
      if (orgs !== undefined) return orgs
      const l = []
      for (const ck of chavesDe()) { if (semOrgao.has(ck)) return (orgs = null); l.push(...(orgaosDe.get(ck) || [])) }
      for (const c of antigosDela()) { if (!orgaoConhecido(c.orgao)) return (orgs = null); l.push(c.orgao) }
      return (orgs = l)
    }
    const comContrato = (ug) => { const o = orgaosDela(); return o === null || o.some((og) => mesmoOrgao(og, ug)) }
    // compra picada pelos dias (só onde o computador do dono leu dia a dia)
    x.picada = [...x.pares.values()].filter((p) => p.temDia && p.quase >= 3 && p.valor > DISPENSA_SERVICO && p.max < DISPENSA_SERVICO && !FORA_DO_EXECUTIVO.test(sem(p.ug)) && !comContrato(p.ug))
    // pago por órgão sem contrato com ele: a empresa tem contrato, mas não com o órgão que pagou R$ 200 mil ou mais
    const temContrato = contratado > 0 || temAntigo
    const semContratoNoOrgao = temContrato && orgaosDela() && orgaosDela().length ? [...x.pares.values()].filter((p) => p.valor >= 200e3 && !FORA_DO_EXECUTIVO.test(sem(p.ug)) && !comContrato(p.ug)) : []
    const ramos = emTudo.get(k)
    // dono 23/12 ("Estamos falhando"): o piso das despesas caiu de R$ 1 mi para R$ 200 mil; abaixo de R$ 1 mi entra como atenção e não soma para o grave
    const grande = x.valor >= PISO_DESPESA && !temAntigo
    const menor = x.valor < 1e6
    // antes ficavam calados: quem só tem contrato que já acabou, e instituto, associação ou consórcio sem nenhum contrato publicado
    const calado = x.valor >= 1e6 && !sinaisMod.ORGAO_OU_FOLHA.test(n) && !NAO_COMPRA.test(n) && !AJUDA_SOCIAL.test(n) ? contratoCalado(x, { contratado, compra, antigos: antigosDela(), onde }) : null
    const datas = sinaisDasDatas(x, chavesDe().flatMap((ck) => contratosK.get(ck) || []), antigosDela(), { agora, soDatas: !chavesDe().some((ck) => semOrgao.has(ck)) })
    if (!datas.length && !calado && (!compra || (!grande && !x.picada.length && !semContratoNoOrgao.length && !ramos))) continue
    const ug = [...x.ugs.entries()].sort((a, b) => b[1] - a[1])[0][0]
    if (FORA_DO_EXECUTIVO.test(sem(ug))) continue
    const s = secretariaDe({ unidadeOrgao: { nomeUnidade: ug }, orgaoEntidade: { razaoSocial: ug } })
    const extra = [...datas]
    if (calado && !datas.length) extra.push(calado)
    if (compra && grande) {
      if (!contratado) extra.push({ ...(menor ? {} : { tipo: 'contrato' }), peso: menor ? 15 : 30, nivel: 'atencao', nome: `Pago sem contrato publicado ${onde.replace(/^no portal, no Diário Oficial nem no PNCP$/, 'em nenhuma fonte')}`, texto: `${reais(x.valor)} pagos desde dezembro de 2025 (${x.n} pagamentos) e nenhum contrato desta empresa aparece ${onde}${portal.conferido ? ` (${portal.conferido})` : portal.fontes_contrato ? ' (12 meses conferidos)' : semPortal ? ' (compras dos últimos 12 meses conferidas)' : ' (contratos de 7 anos conferidos)'}. Pedir o contrato, ata ou credenciamento e conferir se foi publicado (Lei 14.133, art. 94).` })
      // dono 23/12: "fechou um contrato de 10 milhões e já recebeu 20 ... não bate": o dobro ou mais é grave; abaixo disso pode ser aditivo: com R$ 1 mi ou mais de sobra, soma com outro sinal para virar grave
      else if (x.valor > 1.25 * contratado) extra.push({ ...(x.valor >= 2 * contratado && x.valor - contratado >= 1e6 ? { tipo: 'contrato', dobro: true, peso: 40, nivel: 'grave' } : { ...(x.valor - contratado >= 1e6 ? { tipo: 'contrato' } : {}), peso: 12, nivel: 'atencao' }), nome: 'Pago acima do contrato', texto: `${reais(x.valor)} pagos desde dezembro de 2025 contra ${reais(contratado)} nos contratos publicados ${onde} desta empresa. Conferir aditivos e contratos antigos.` })
      // regras novas das despesas (dono 22/12: "o que puder melhorar com a regra nas despesas, melhore"), só com o que o portal mostra
      extra.push(...regrasDespesa(x, contratado).map((f) => { if (!menor || f.nivel === 'grave') return f; const { tipo: _t, ...resto } = f; return resto }))
    } else if (compra && x.picada.length) extra.push(...regrasDespesa(x, contratado).filter((f) => f.nome === COMPRA_PICADA)) // abaixo de R$ 1 mi só a compra picada
    if (compra && semContratoNoOrgao.length) {
      const lista = semContratoNoOrgao.sort((a, b) => b.valor - a.valor).slice(0, 3).map((p) => `${p.ug} pagou ${reais(p.valor)}`).join('; ')
      const com = [...new Set(orgaosDela())].slice(0, 2).join(' e ')
      extra.push({ tipo: 'contrato', peso: 18, nivel: 'atencao', nome: 'Pago por órgão sem contrato com ele', texto: `${lista} desde dezembro de 2025, mas nenhum contrato desta empresa no portal é com ${semContratoNoOrgao.length > 1 ? 'esses órgãos' : 'esse órgão'}${com ? ` (os contratos são com ${com})` : ''}. Conferir se o pagamento é por ata de registro de preço ou por contrato com outro nome.` })
    }
    if (ramos) { extra.push({ peso: 15, nivel: 'atencao', nome: 'Mesma empresa em ramos sem relação', texto: ramos.detalhe }); emTudo.delete(k) }
    if (!extra.length) continue
    // os sinais de pagamento da mesma empresa vão no mesmo caso; 2 tipos diferentes = grave (dono 23/12)
    const doPagamento = sinais && sinais.get(k)
    if (doPagamento) extra.push(...doPagamento.flags.map((f) => ({ ...f })))
    sinaisMod.marcarGrave(extra)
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
  // casos do robô de filtro que vão para a Mesa como item próprio (com código estável)
  const porOrgao = (org) => secretariaDe({ unidadeOrgao: { nomeUnidade: org }, orgaoEntidade: { razaoSocial: org } })
  for (const a of filtroMesa || []) {
    let item = null
    if (a.regra === 'mesma_empresa' && emTudo.has(chaveCredor(a.credor))) {
      const s = porOrgao(String(a.orgao || '').split(', ')[0])
      item = { id: `pago-${chaveCredor(a.credor).replace(/\s+/g, '-')}`, origem: 'pagamentos', objeto: `Pagamentos a ${curto(a.credor, 100)}`, modalidade: 'Pagamentos (desde dez/2025)', fornecedor: curto(a.credor, 120), valor: a.valor || 0, s,
        flag: { peso: 15, nivel: 'atencao', nome: 'Mesma empresa em ramos sem relação', texto: a.detalhe } }
    } else if (a.regra === 'dispensa_repetida') {
      item = { id: `filtro-${a.id}`, origem: 'portal', objeto: a.titulo, modalidade: `${a.vezes} dispensas em ${a.ano}${(a.numeros || []).length ? ` (${a.numeros.slice(0, 4).join(', ')})` : ''}`, fornecedor: '', valor: 0, s: porOrgao(a.orgao),
        flag: { peso: 25, nivel: 'atencao', nome: 'Dispensa repetida no mesmo órgão', texto: a.detalhe } }
    } else if (a.regra === 'ata_muitos') {
      item = { id: `filtro-${a.id}`, origem: 'portal', objeto: a.titulo, modalidade: `Ata do pregão ${a.processo || ''}`.trim(), fornecedor: '', valor: 0, s: porOrgao(String(a.orgao || '').split(', ')[0]),
        flag: { peso: 15, nivel: 'atencao', nome: 'Ata usada por muitos órgãos', texto: a.detalhe } }
    }
    if (!item) continue
    compras.push({ id: item.id, origem: item.origem, sec: item.s.chave, sec_nome: item.s.nome, area: item.s.area, objeto: item.objeto, mod: 0, modalidade: item.modalidade, amparo: '',
      estimado: item.valor, homologado: item.valor, dia: '', srp: false, link: portal.link, fornecedor: item.fornecedor, extra: [item.flag] })
  }
  return { compras, vencedores }
}

/** Empresas com caso: devolve uma função que diz se um nome é de uma delas (mesma chave ou mesmo nome, como mesmoCredor). */
function empresasComCaso(nomesLista) {
  const chaves = new Set(), nomes = new Map()
  for (const n of nomesLista) { const k = n && chaveCredor(n); if (k) { chaves.add(k); nomes.set(k, n) } }
  const parecidas = indiceDeNomes(nomes)
  return (nome) => Boolean(nome) && (chaves.has(chaveCredor(nome)) || parecidas(nome).length > 0)
}

/**
 * Lista do que nenhuma regra pegou (dono 22/12): por órgão, as 3 empresas que mais receberam e os 3 maiores contratos desde
 * dez/2025 entre os que não têm caso na Mesa, no Fora da curva nem nos Gastos absurdos, e todo contrato 5 vezes maior que o normal do órgão
 * (com pelo menos 5 contratos no órgão) sem caso. Até 300, do maior para o menor. Não é alerta: é o que ainda não foi olhado.
 */
function semRegra(portal, { itensMesa = [], curva = [], absurdos = [] } = {}) {
  const { idDe, codigosUnicos, mediana } = require('./pente-fino-filtro')
  const empresaComCaso = empresasComCaso([...itensMesa.filter((i) => (i.flags || []).length).map((i) => i.fornecedor), ...[...curva, ...absurdos].map((c) => c.credor)])
  const contratoComCaso = new Set()
  for (const i of itensMesa) if ((i.flags || []).length && /^portal-/.test(String(i.id))) for (const k of [String(i.id).slice(7), ...(i.juntos || [])]) contratoComCaso.add(String(k))
  for (const a of absurdos) if (a.contrato) contratoComCaso.add(String(a.contrato))
  const out = []
  // empresas: soma por órgão desde dez/2025
  const porUg = new Map()
  for (const m of Object.values((portal && portal.pagos) || {})) for (const l of (m && m.linhas) || []) {
    if (!l.ug || !l.credor || !(l.valor > 0) || FORA_DO_EXECUTIVO.test(sem(l.ug)) || NAO_COMPRA.test(sem(l.credor))) continue
    const u = porUg.get(l.ug) || new Map()
    const k = chaveCredor(l.credor)
    const x = u.get(k) || { credor: l.credor, valor: 0 }
    x.valor += l.valor; u.set(k, x); porUg.set(l.ug, u)
  }
  for (const [ug, u] of porUg) {
    const top = [...u.values()].sort((a, b) => b.valor - a.valor).filter((x) => !empresaComCaso(x.credor)).slice(0, 3)
    top.forEach((x, i) => { out.push({ id: idDe('sem-regra', 'pagamento', ug, x.credor), tipo: 'pagamento', orgao: ug, titulo: `Pagamentos a ${curto(x.credor, 100)}`, credor: curto(x.credor, 140), valor: Math.round(x.valor), motivo: i === 0 ? 'Maior pagamento do órgão sem alerta' : `${i + 1}º maior pagamento do órgão sem alerta` }) })
  }
  // contratos desde dez/2025
  const porOrg = new Map()
  for (const c of ((portal && portal.contratos) || [])) {
    if (!(c.valor > 0) || FORA_DO_EXECUTIVO.test(sem(c.orgao))) continue
    const d = c.assinado || c.ini
    if (d ? d < INICIO_HISTORICO : Number(c.ano) < 2025) continue
    const l = porOrg.get(c.orgao) || []; l.push(c); porOrg.set(c.orgao, l)
  }
  for (const [org, l] of porOrg) {
    l.sort((a, b) => b.valor - a.valor)
    const med = l.length >= 5 ? mediana(l.map((c) => c.valor)) : 0
    const ja = new Set()
    l.filter((c) => !contratoComCaso.has(String(c.cod))).forEach((c, i) => {
      const vezes = med > 0 ? c.valor / med : 0
      const motivo = vezes >= 5 ? `Contrato ${Math.round(vezes)} vezes maior que o normal do órgão` : i < 3 ? (i === 0 ? 'Maior contrato do órgão sem alerta' : `${i + 1}º maior contrato do órgão sem alerta`) : null
      if (!motivo || ja.has(c.cod)) return
      ja.add(c.cod)
      out.push({ id: idDe('sem-regra', 'contrato', org, c.cod || c.numero), tipo: 'contrato', orgao: org, titulo: curto(c.objeto || `Contrato ${c.numero}`, 160), credor: nomeCredor(c.credor), valor: Math.round(c.valor), motivo, contrato: String(c.cod || ''), ...(c.processo ? { processo: c.processo } : {}) })
    })
  }
  out.sort((a, b) => b.valor - a.valor)
  return { itens: codigosUnicos(out.slice(0, 300)), total: out.length }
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

module.exports = { dinheiroDoPortal, VERSAO_PAGOS, semRegra, empresasComCaso, mesmoOrgao, objetoChave, COMPRA_PICADA, PICADA_FORTE, antigoAL, contratoAL, isoDe, motivo, abrirAL, INICIO_HISTORICO, mesesDoHistorico, regrasDespesa, leituraEmPartes, PORTAIS, portalDe, coletarPortal, comprasDoPortal, vigia, somarPagos, chaveCredor, nomeCredor, documentoNoNome }
