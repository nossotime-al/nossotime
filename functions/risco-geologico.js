/*
 * Mapa da gestão, Defesa civil (20/12): setores de risco ALTO e MUITO ALTO de deslizamento, inundação, enxurrada e
 * erosão, mapeados pelo Serviço Geológico do Brasil (SGB/CPRM, "Setorização de Risco Geológico"). Serviço público
 * de mapa (ArcGIS FeatureServer, sem chave): geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/risco/FeatureServer/0.
 * Cada setor: local (bairro/grota), tipo do processo, grau de risco, casas, moradias e pessoas, e a data do mapeamento.
 * Prefeitura: os setores da cidade (campo municipio = "MACEIÓ (AL)"). Governo: o resumo por cidade do estado.
 */
const URL = 'https://geoportal.sgb.gov.br/server/rest/services/gestaoterritorial/risco/FeatureServer/0/query'
const LINK = 'https://geoportal.sgb.gov.br/'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const PESO = { 'muito alto': 2, alto: 1 }

async function consulta(params, buscar) {
  const q = new URLSearchParams({ returnGeometry: 'false', f: 'json', ...params })
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${URL}?${q}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Serviço Geológico respondeu ${r.status}`)
      const j = await r.json()
      if (j.error) throw new Error(`Serviço Geológico: ${j.error.message || 'erro'}`)
      if (!Array.isArray(j.features)) throw new Error('O mapa de risco do Serviço Geológico mudou (sem "features")')
      return j.features.map((f) => f.attributes || {})
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** Nome da cidade como o SGB grava: "MACEIÓ (AL)". */
const nomeSgb = (nome, uf) => `${String(nome).toUpperCase()} (${String(uf).toUpperCase()})`
const bonito = (t) => String(t || '').replace(/\s*\([A-Z]{2}\)\s*$/, '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (x) => x.toLowerCase())
const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0)

function setor(a) {
  const tipos = [1, 2, 3, 4, 5].map((i) => a[`tipolo_g${i}`]).filter((t) => t && t.trim()).map((t) => t.trim())
  return { id: a.num_setor, local: String(a.local || '').trim() || 'sem nome', tipos: [...new Set(tipos)], grau: a.grau_risco || '', peso: PESO[sem(a.grau_risco)] || 0,
    casas: n(a.num_edif), moradias: n(a.num_domi), pessoas: n(a.num_pess), data: a.data_setor || null }
}
function somar(ls) {
  const por = {}
  for (const s of ls) for (const t of s.tipos.length ? s.tipos : ['Não informado']) por[t] = (por[t] || 0) + 1
  return { setores: ls.length, muito_alto: ls.filter((s) => s.peso === 2).length, pessoas: ls.reduce((x, s) => x + s.pessoas, 0), moradias: ls.reduce((x, s) => x + s.moradias, 0),
    por_tipo: Object.entries(por).map(([tipo, q]) => ({ tipo, setores: q })).sort((a, b) => b.setores - a.setores) }
}
const datas = (ls) => ls.map((s) => s.data).filter(Boolean).sort()

async function coletarRiscoGeologico(lugar, { buscar = fetch } = {}) {
  const uf = String(lugar.uf || '').toUpperCase()
  if (!uf) throw new Error('Sem estado para o mapa de risco')
  const campos = 'num_setor,data_setor,local,tipolo_g1,tipolo_g2,tipolo_g3,tipolo_g4,tipolo_g5,grau_risco,num_edif,num_domi,num_pess,municipio'
  const base = { fonte: 'Serviço Geológico do Brasil · Setorização de Risco Geológico', link: LINK,
    aviso: 'Setores onde o Serviço Geológico do Brasil viu risco alto ou muito alto de deslizamento, inundação, enxurrada ou erosão. Pessoas e moradias são as contadas no dia do mapeamento.' }
  if (lugar.tipo !== 'estado') {
    const ls = (await consulta({ where: `municipio='${nomeSgb(lugar.nome, uf).replace(/'/g, "''")}'`, outFields: campos }, buscar)).map(setor)
      .sort((a, b) => b.peso - a.peso || b.pessoas - a.pessoas)
    const d = datas(ls)
    return { ...base, valor: ls.length, unidade: 'setores de risco alto ou muito alto', local: 'cidade', ...somar(ls), lista: ls.slice(0, 120),
      mapeado_de: d[0] || null, mapeado_ate: d[d.length - 1] || null,
      periodo_rotulo: ls.length ? `mapeamento de ${String(d[0]).slice(0, 4)}${d[d.length - 1] && d[d.length - 1].slice(0, 4) !== String(d[0]).slice(0, 4) ? ` a ${d[d.length - 1].slice(0, 4)}` : ''} · ${lugar.nome}` : `sem setor mapeado · ${lugar.nome}` }
  }
  const todos = (await consulta({ where: `uf='${uf}'`, outFields: campos, resultRecordCount: '4000' }, buscar)).map((a) => ({ ...setor(a), cidade: bonito(a.municipio) }))
  if (!todos.length) throw new Error(`O Serviço Geológico não trouxe setores de ${uf}`)
  const porCidade = {}
  for (const s of todos) (porCidade[s.cidade] = porCidade[s.cidade] || []).push(s)
  const cidades = Object.entries(porCidade).map(([nome, ls]) => { const t = somar(ls); return { nome, setores: t.setores, muito_alto: t.muito_alto, pessoas: t.pessoas, moradias: t.moradias } })
    .sort((a, b) => b.pessoas - a.pessoas)
  const d = datas(todos)
  return { ...base, valor: todos.length, unidade: 'setores de risco alto ou muito alto', local: 'estado', ...somar(todos), cidades_com_risco: cidades.length, cidades,
    mapeado_de: d[0] || null, mapeado_ate: d[d.length - 1] || null,
    periodo_rotulo: `mapeamentos de ${String(d[0]).slice(0, 4)} a ${String(d[d.length - 1]).slice(0, 4)} · ${lugar.nome}` }
}

module.exports = { coletarRiscoGeologico, setor, somar, nomeSgb, bonito }
