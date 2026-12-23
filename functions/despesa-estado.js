/*
 * Mapa da gestão, Contas (20/12): gasto do Governo de Alagoas por secretaria (órgão), por área (função de governo) e a
 * folha (grupo "Pessoal e encargos sociais") de cada órgão, pelo Portal da Transparência de Alagoas (CGE-AL, API
 * pública sem chave, transparencia.al.gov.br). Consulta avançada de despesas:
 *   GET /despesa/json-despesa-avancada-filtro/?data_registro_dti_=dd/mm/aaaa&data_registro_dtf_=dd/mm/aaaa
 *       &visualizar=<campo>&visualizar=<campo>...&valor=empenhado&valor=liquidado&valor=pago&limit=&offset=
 *   Resposta { rows: [...], total } com uma linha por combinação dos campos de "visualizar" e os valores somados.
 * Campos usados: orgao_descricao, descricao_natureza2 e descricao_natureza3 (um deles traz o grupo "PESSOAL E
 * ENCARGOS SOCIAIS": a folha), pt_funcao_id__descricao_funcao (área). Só totais: nenhum nome de servidor.
 * O portal só abre de dentro do Brasil: roda na coleta de São Paulo (SO_DO_BRASIL em coleta.js).
 * Prefeitura: esta página é do Estado (volta { so_estado: true }); o gasto da prefeitura por área está na página Contas (Siconfi).
 */
const BASE = 'http://transparencia.al.gov.br'
// 23/12: o portal abre de São Paulo, mas corta muitas conexões (ECONNRESET, tempo de conexão): o pente-fino lê o
// mesmo portal todo dia trocando https/http e esperando. Aqui igual: até 8 tentativas, alternando, com espera.
const BASES = [BASE, 'https://transparencia.al.gov.br']
const ESPERAS = [3e3, 10e3, 30e3, 60e3, 60e3, 90e3, 120e3]
let baseBoa = BASE
const CAMINHO = '/despesa/json-despesa-avancada-filtro/'
const LINK = 'https://transparencia.al.gov.br/despesa/despesas-por-orgao/'
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

/** "1.234.567,89" ou 1234567.89 → 1234567.89 */
function num(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const t = String(v ?? '').replace(/[^\d,.-]/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : 0
}
const limpo = (t) => String(t ?? '').replace(/\s+/g, ' ').trim()
const sem = (t) => limpo(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
/** Tira o código da frente: "21000 - SECRETARIA DE ESTADO DA SAÚDE" → "SECRETARIA DE ESTADO DA SAÚDE". */
const semCodigo = (t) => limpo(t).replace(/^[\d.]+\s*[-–]\s*/, '')
const titulo = (t) => semCodigo(t).toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
  .replace(/\s(De|Da|Do|Das|Dos|E|Em|Para|A|O)\s/g, (m) => m.toLowerCase())
  .replace(/\b(Sesau|Seduc|Seplag|Sefaz|Seades|Seinfra|Ssp|Pm|Pc|Detran|Der|Casal|Uncisal|Uneal|Fapeal|Iteral|Ima|Adeal|Emater|Arsal)\b/g, (m) => m.toUpperCase())

/** Valor de um campo na linha, pelo nome exato ou por um nome parecido (o portal às vezes troca o prefixo). */
function campo(l, nome, parecido) {
  if (l[nome] != null) return l[nome]
  const k = Object.keys(l).find((x) => parecido.test(x))
  return k ? l[k] : undefined
}
const valores = (l) => ({ empenhado: num(campo(l, 'empenhado', /empenhad/i)), liquidado: num(campo(l, 'liquidado', /liquidad/i)), pago: num(campo(l, 'pago', /^(valor_)?pago/i)) })
const somar = (a, b) => { a.empenhado += b.empenhado; a.liquidado += b.liquidado; a.pago += b.pago; return a }
const zero = () => ({ empenhado: 0, liquidado: 0, pago: 0 })
const ehPessoal = (t) => /PESSOAL E ENCARGOS/.test(sem(t))

/**
 * Linhas por órgão e natureza → { orgaos: [{ nome, empenhado, liquidado, pago, pessoal: {..} }], total, pessoal }.
 * A folha é o grupo "Pessoal e encargos sociais", que pode vir em descricao_natureza2 ou descricao_natureza3.
 */
function lerOrgaos(rows) {
  const por = new Map()
  const total = zero(), pessoal = zero()
  for (const l of rows || []) {
    const nome = semCodigo(campo(l, 'orgao_descricao', /orgao/i))
    if (!nome) continue
    const v = valores(l)
    const o = por.get(sem(nome)) || { nome: titulo(nome), ...zero(), pessoal: zero() }
    somar(o, v); somar(total, v)
    if (ehPessoal(l.descricao_natureza2) || ehPessoal(l.descricao_natureza3)) { somar(o.pessoal, v); somar(pessoal, v) }
    por.set(sem(nome), o)
  }
  const orgaos = [...por.values()].filter((o) => o.empenhado || o.pago).sort((a, b) => b.pago - a.pago || b.empenhado - a.empenhado)
  return { orgaos, total, pessoal }
}
/** Linhas por função de governo → [{ nome, empenhado, liquidado, pago }]. */
function lerFuncoes(rows) {
  const por = new Map()
  for (const l of rows || []) {
    const nome = semCodigo(campo(l, 'pt_funcao_id__descricao_funcao', /funcao/i))
    if (!nome) continue
    const o = por.get(sem(nome)) || { nome: titulo(nome), ...zero() }
    somar(o, valores(l)); por.set(sem(nome), o)
  }
  return [...por.values()].filter((o) => o.empenhado || o.pago).sort((a, b) => b.pago - a.pago || b.empenhado - a.empenhado)
}

/** Monta a URL da consulta avançada (parâmetros repetidos para cada campo e valor). */
function urlConsulta(de, ate, campos, limit, offset, base = BASE) {
  const p = new URLSearchParams()
  p.set('data_registro_dti_', de); p.set('data_registro_dtf_', ate)
  for (const c of campos) p.append('visualizar', c)
  for (const v of ['empenhado', 'liquidado', 'pago']) p.append('valor', v)
  p.set('limit', String(limit)); p.set('offset', String(offset))
  return `${base}${CAMINHO}?${p}`
}
const motivo = (e) => { const c = e && e.cause; return (c && (c.code || c.name)) || (e && (e.code || e.name)) || String(e) }
/** Um pedido com até 8 tentativas, trocando http/https e esperando; o erro diz o motivo de cada tentativa. */
async function pedirJson(de, ate, campos, offset, buscar, esperas) {
  const tentativas = []
  for (let i = 0; i <= esperas.length; i++) {
    const base = i === 0 ? baseBoa : BASES[(BASES.indexOf(baseBoa) + i) % BASES.length]
    const t0 = Date.now()
    try {
      const r = await buscar(urlConsulta(de, ate, campos, 1000, offset, base), { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, signal: AbortSignal.timeout(150000) })
      if (r.ok) {
        const j = await r.json().catch(() => null)
        if (j) { baseBoa = base; return j }
        tentativas.push(`${base.split(':')[0]} resposta sem JSON`)
      } else tentativas.push(`${base.split(':')[0]} HTTP ${r.status}`)
    } catch (e) { tentativas.push(`${base.split(':')[0]} ${motivo(e)} (${Math.round((Date.now() - t0) / 1000)} s)`) }
    if (i < esperas.length) await espera(esperas[i])
  }
  throw new Error(`O Portal da Transparência de Alagoas não respondeu em ${tentativas.length} tentativas (${tentativas.slice(-3).join('; ')})`)
}
async function consultar(de, ate, campos, buscar, esperas = ESPERAS) {
  const rows = []
  for (let offset = 0; offset < 50000; offset += 1000) {
    const j = await pedirJson(de, ate, campos, offset, buscar, esperas)
    const lote = Array.isArray(j) ? j : j.rows || []
    rows.push(...lote)
    if (lote.length < 1000) break
  }
  return rows
}
/**
 * Dono 21/12 ("corrija todas as falhas com trava"): a consulta do ano inteiro passou de 80 s e o portal derrubou a
 * coleta das 6h. Agora pede um mês por vez (1.000 linhas por pedido) e soma: o portal aguenta pedidos pequenos.
 */
async function consultarPorMes(de, ate, campos, buscar, esperas) {
  const rows = []
  for (let m = new Date(de.getFullYear(), de.getMonth(), 1); m <= ate; m = new Date(m.getFullYear(), m.getMonth() + 1, 1)) {
    const fimMes = new Date(m.getFullYear(), m.getMonth() + 1, 0)
    rows.push(...await consultar(dd(m < de ? de : m), dd(fimMes > ate ? ate : fimMes), campos, buscar, esperas))
  }
  return rows
}
const dd = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 1000) / 10 : null)

/**
 * Dono 23/12: o portal de AL NÃO abre da coleta de São Paulo; quem lê é o robô do computador do dono
 * (robo-computador/robo-portal-al.ps1), que manda pela entrada protegida (pente-fino-entrada.js). Um dos envios é
 * "tipos": o pago de cada mês por órgão, elemento e subelemento (pentefino_cache/governo-de-alagoas/portal_tipos/{AAAA-MM}).
 * Com ele esta página mostra o pago por secretaria e a folha (elementos de pessoal). Empenhado e gasto por área o robô
 * do computador ainda não manda: ficam de fora (so_pago), sem inventar número.
 */
const INST_COMPUTADOR = 'governo-de-alagoas'
// elementos de despesa do grupo "Pessoal e encargos sociais" pelo nome (vencimentos, obrigações patronais, aposentadorias...)
const ELEMENTO_PESSOAL = /\bPESSOAL\b|OBRIGACOES PATRONAIS|APOSENTADORIA|PENSOES|PENSAO|TEMPO DETERMINADO|TRABALHISTAS/
const ehElementoPessoal = (t) => ELEMENTO_PESSOAL.test(sem(t))

/** Meses do computador ({ 'AAAA-MM': { em, linhas: [[órgão, elemento, subelemento, pago]] } }) → página. */
function doComputador(meses, lugar, hoje = new Date()) {
  const fim = new Date(hoje.getTime() - 86400000)
  const ano = fim.getFullYear(), mesFim = fim.getMonth() + 1
  const chaves = Object.keys(meses || {}).filter((k) => /^\d{4}-\d{2}$/.test(k) && meses[k] && Array.isArray(meses[k].linhas))
  const doAno = chaves.filter((k) => Number(k.slice(0, 4)) === ano && Number(k.slice(5)) <= mesFim).sort()
  if (!doAno.length) return null
  const somar = (ks) => {
    const por = new Map(); const total = zero(), pessoal = zero()
    for (const k of ks) for (const l of meses[k].linhas) {
      const nome = semCodigo(l[0]); const v = num(l[3])
      if (!nome || !v) continue
      const o = por.get(sem(nome)) || { nome: titulo(nome), ...zero(), pessoal: zero() }
      o.pago += v; total.pago += v
      if (ehElementoPessoal(l[1])) { o.pessoal.pago += v; pessoal.pago += v }
      por.set(sem(nome), o)
    }
    return { orgaos: [...por.values()].filter((o) => o.pago).sort((a, b) => b.pago - a.pago), total, pessoal }
  }
  const agora = somar(doAno)
  // comparação justa: só os meses fechados que existem nos dois anos
  const fechados = doAno.filter((k) => Number(k.slice(5)) < mesFim).map((k) => k.slice(5)).filter((m) => meses[`${ano - 1}-${m}`])
  const cmpAgora = fechados.length ? somar(fechados.map((m) => `${ano}-${m}`)) : null
  const cmpAntes = fechados.length ? somar(fechados.map((m) => `${ano - 1}-${m}`)) : null
  const doAntes = new Map(((cmpAntes && cmpAntes.orgaos) || []).map((o) => [sem(o.nome), o]))
  const doCmp = new Map(((cmpAgora && cmpAgora.orgaos) || []).map((o) => [sem(o.nome), o]))
  const ultimo = doAno[doAno.length - 1]
  const em = Math.max(...doAno.map((k) => Number(meses[k].em) || 0))
  const ateData = Number(ultimo.slice(5)) === mesFim ? fim : new Date(ano, Number(ultimo.slice(5)), 0)
  const ate = `${ateData.getDate()} de ${MESES[ateData.getMonth()]} de ${ano}`
  const nomesMes = fechados.length ? `${MESES[Number(fechados[0]) - 1]} a ${MESES[Number(fechados[fechados.length - 1]) - 1]}` : ''
  return {
    valor: agora.total.pago, unidade: 'reais pagos pelo Governo do Estado no ano', ano, fonte: 'Portal da Transparência de Alagoas (CGE-AL), lido pelo computador do dono', link: LINK, local: 'estado',
    so_pago: true, por_computador: true, lido_em: em || null,
    ate, total: agora.total, pessoal: agora.pessoal, pessoal_pct: agora.total.pago ? Math.round((agora.pessoal.pago / agora.total.pago) * 1000) / 10 : null,
    total_ano_anterior: cmpAntes ? cmpAntes.total : null, variacao_pago: cmpAntes && cmpAntes.total.pago ? pct(cmpAgora.total.pago, cmpAntes.total.pago) : null,
    comparacao_meses: nomesMes || null,
    orgaos: agora.orgaos.slice(0, 80).map((o) => { const a = doAntes.get(sem(o.nome)), c = doCmp.get(sem(o.nome)); return { ...o, pago_ano_anterior: a ? a.pago : null, variacao: a && a.pago && c ? pct(c.pago, a.pago) : null } }),
    funcoes: [],
    periodo_rotulo: `1º de janeiro a ${ate}${nomesMes ? ` (variação: ${nomesMes} contra os mesmos meses de ${ano - 1})` : ''} · ${lugar.nome}`,
    aviso: 'Valores pagos (o dinheiro que saiu), somados mês a mês. A folha soma os tipos de gasto de pessoal (vencimentos, obrigações patronais, aposentadorias e pensões), sem nome de servidor. O portal do Estado não abre para a coleta de São Paulo: quem lê é o robô do computador do dono, três vezes por dia. Empenhado e gasto por área ainda não são lidos por ele.',
  }
}

async function coletarDespesaEstado(lugar, { buscar = fetch, hoje = new Date(), db = null } = {}) {
  // Prefeitura: não é falha (não pode virar aviso de fonte parada); a tela manda para a página Contas
  if (lugar.tipo !== 'estado') return { so_estado: true, valor: null, unidade: 'página do Governo do Estado', fonte: 'Portal da Transparência de Alagoas (CGE-AL)', local: 'cidade', periodo_rotulo: `não se aplica à prefeitura · ${lugar.nome}` }
  if (lugar.uf !== 'AL') throw new Error('Por enquanto só o Portal da Transparência de Alagoas está ligado.')
  // até ontem (o dia de hoje ainda está entrando); em 1º de janeiro, o ano anterior inteiro
  const fim = new Date(hoje.getTime() - 86400000)
  const ano = fim.getFullYear()
  const ini = new Date(ano, 0, 1)
  const fimAntes = new Date(ano - 1, fim.getMonth(), fim.getMonth() === 1 ? Math.min(fim.getDate(), 28) : fim.getDate())
  // Dono 23/12: "Gasto por secretaria, não bote mais na coleta" — o computador dele já lê o portal. Na coleta (com o banco)
  // NÃO vai ao portal: só monta a página com o que o robô do computador mandou (leitura no banco, segundos).
  if (db) {
    const meses = (await db.ref(`pentefino_cache/${INST_COMPUTADOR}/portal_tipos`).get()).val()
    const r = doComputador(meses, lugar, hoje)
    if (!r) throw new Error(`O robô do computador do dono ainda não mandou os pagamentos de ${ano} do portal de AL`)
    return r
  }
  const ro = await consultarPorMes(ini, fim, ['orgao_descricao', 'descricao_natureza2', 'descricao_natureza3'], buscar)
  const [rf, roAntes] = [
    await consultarPorMes(ini, fim, ['pt_funcao_id__descricao_funcao'], buscar),
    await consultarPorMes(new Date(ano - 1, 0, 1), fimAntes, ['orgao_descricao', 'descricao_natureza2', 'descricao_natureza3'], buscar).catch(() => []),
  ]
  const { orgaos, total, pessoal } = lerOrgaos(ro)
  if (!orgaos.length || !total.empenhado) throw new Error('O Portal de Alagoas não trouxe despesas deste ano')
  const antes = lerOrgaos(roAntes)
  const doAntes = new Map(antes.orgaos.map((o) => [sem(o.nome), o]))
  const ate = `${fim.getDate()} de ${MESES[fim.getMonth()]} de ${ano}`
  return {
    valor: total.pago, unidade: 'reais pagos pelo Governo do Estado no ano', ano, fonte: 'Portal da Transparência de Alagoas (CGE-AL)', link: LINK, local: 'estado',
    ate, total, pessoal, pessoal_pct: total.pago ? Math.round((pessoal.pago / total.pago) * 1000) / 10 : null,
    total_ano_anterior: antes.total.empenhado ? antes.total : null, variacao_pago: antes.total.pago ? pct(total.pago, antes.total.pago) : null,
    orgaos: orgaos.slice(0, 80).map((o) => { const a = doAntes.get(sem(o.nome)); return { ...o, pago_ano_anterior: a ? a.pago : null, variacao: a && a.pago ? pct(o.pago, a.pago) : null } }),
    funcoes: lerFuncoes(rf).slice(0, 30),
    periodo_rotulo: `1º de janeiro a ${ate} (comparado com o mesmo período de ${ano - 1}) · ${lugar.nome}`,
    aviso: 'Empenhado é o gasto comprometido; liquidado, o serviço ou a compra entregue; pago, o dinheiro que saiu. A folha é o grupo "Pessoal e encargos sociais" de cada órgão (salários, encargos e aposentadorias pagas pelo órgão), sem nome de servidor.',
  }
}

module.exports = { doComputador, ehElementoPessoal, consultarPorMes, coletarDespesaEstado, lerOrgaos, lerFuncoes, urlConsulta, semCodigo, titulo }
