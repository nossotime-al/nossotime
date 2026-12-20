/*
 * Vulnerabilidade social (IVS) e IDHM (mapa da gestão, Assistência e Economia, 20/12). Plataforma do IPEA
 * ivs.ipea.gov.br (mesma base do Atlas Brasil para os estados). API aberta usada pela própria página:
 *  - POST /api/api/getAnos {fk_fonte:null} → anos (Censo 1991/2000/2010 e PNAD 2011 em diante);
 *  - POST /api/api/dadosMapa {id_ano, cod_indicadores, tabela: 'estado'|'municipio'|'pais', ...} → um valor por território
 *    (vem com o desenho do mapa; o robô fica só com nome, código IBGE e valor).
 * Conferido 20/12: PNAD até 2024 por estado (e algumas regiões metropolitanas; a de Maceió não tem PNAD); por cidade só o
 * Censo 2010 (o Censo 2022 ainda não saiu nessa base). A cidade de 2010 não muda: fica guardada na própria fonte.
 * IVS: quanto MENOR, melhor (0 a 1). IDHM: quanto MAIOR, melhor (0 a 1).
 */
const API = 'https://ivs.ipea.gov.br/api/api/'
// códigos das variáveis na base (conferidos 20/12 em /indicesv2)
const PNAD = {
  ivs: 86, ivs_infra: 87, ivs_capital: 88, ivs_renda: 89,
  idhm: 106, idhm_longevidade: 107, idhm_educacao: 108, idhm_renda: 109,
  esperanca_vida: 110, renda_per_capita: 118, vulneraveis_pobreza: 101, prosperidade: 119,
}
const CENSO = { ivs: 1, ivs_infra: 2, ivs_capital: 3, ivs_renda: 4, idhm: 21, idhm_longevidade: 22, idhm_educacao: 23, idhm_renda: 24 }
const CAPITAIS = new Set(['1100205', '1200401', '1302603', '1400100', '1501402', '1600303', '1721000', '2111300', '2211001', '2304400', '2408102', '2507507', '2611606', '2704302', '2800308', '2927408', '3106200', '3205309', '3304557', '3550308', '4106902', '4205407', '4314902', '5002704', '5103403', '5208707', '5300108'])

function faixaIvs(v) { return v == null ? null : v <= 0.2 ? 'Muito baixa' : v <= 0.3 ? 'Baixa' : v <= 0.4 ? 'Média' : v <= 0.5 ? 'Alta' : 'Muito alta' }
function faixaIdhm(v) { return v == null ? null : v < 0.5 ? 'Muito baixo' : v < 0.6 ? 'Baixo' : v < 0.7 ? 'Médio' : v < 0.8 ? 'Alto' : 'Muito alto' }

async function postar(caminho, corpo, { buscar = fetch, tentativas = 3 } = {}) {
  for (let t = 1; ; t++) {
    try {
      const r = await buscar(API + caminho, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(120000) })
      if (!r.ok) throw new Error(`o IPEA respondeu ${r.status}`)
      return await r.json()
    } catch (x) { if (t >= tentativas) throw x; await new Promise((ok) => setTimeout(ok, 3000 * t)) }
  }
}

/** Valores de um indicador num ano e camada: Map(codigo_ibge → { nome, sigla, valor }). Valor -1 = sem dado. */
async function camada(id_ano, cod, tabela, opc) {
  const d = await postar('dadosMapa', { id_ano, cod_indicadores: cod, tabela, tabela_camada: tabela, id_camada: 1, desagregador: null, id_territorialidade: null, pesq_id: false }, opc)
  const f = (((d && d.shapesCamadaFeatures) || [])[0] || {}).features
  if (!Array.isArray(f)) throw new Error('o IPEA mudou o formato do mapa de dados')
  const m = new Map()
  for (const x of f) {
    const p = x.properties || {}
    const v = Number(p.valor)
    if (p.codigo_ibge && Number.isFinite(v) && v >= 0) m.set(String(p.codigo_ibge), { nome: p.nome, sigla: p.sigla, valor: v })
  }
  return m
}

/** Anos da PNAD do mais novo para o mais velho, e o do Censo 2010. */
async function anos(opc) {
  const l = await postar('getAnos', { fk_fonte: null }, opc)
  const vistos = new Map()
  for (const a of l || []) vistos.set(a.id_ano, { id: a.id_ano, ano: Number(a.label_ano), fonte: a.sigla })
  const pnad = [...vistos.values()].filter((a) => a.fonte === 'pnad').sort((a, b) => b.ano - a.ano)
  const censo = [...vistos.values()].filter((a) => a.fonte === 'censo').sort((a, b) => b.ano - a.ano)
  if (!pnad.length || !censo.length) throw new Error('o IPEA não listou os anos da base')
  return { pnad, censo }
}

const r3 = (v) => (v == null ? null : Math.round(v * 1000) / 1000)
function posicao(m, cod, menorMelhor) {
  const l = [...m.entries()].sort((a, b) => (menorMelhor ? a[1].valor - b[1].valor : b[1].valor - a[1].valor))
  const i = l.findIndex(([c]) => c === cod)
  return i < 0 ? null : i + 1
}

/** Parte da cidade (Censo 2010), guardada na fonte depois da primeira vez. */
async function cidade2010(lugar, idCenso, opc) {
  const cod = String(lugar.codigo || '')
  const uf = cod.slice(0, 2)
  const out = { ano: 2010 }
  for (const [k, id] of Object.entries(CENSO)) {
    const m = await camada(idCenso, id, 'municipio', opc)
    const v = m.get(cod)
    out[k] = v ? r3(v.valor) : null
    if (k === 'ivs' || k === 'idhm') {
      const menor = k === 'ivs'
      const doEstado = new Map([...m].filter(([c]) => c.startsWith(uf)))
      const capitais = new Map([...m].filter(([c]) => CAPITAIS.has(c)))
      out[`${k}_posicao_estado`] = posicao(doEstado, cod, menor)
      out[`${k}_cidades_estado`] = doEstado.size
      out[`${k}_posicao_capitais`] = CAPITAIS.has(cod) ? posicao(capitais, cod, menor) : null
      out[`${k}_posicao_brasil`] = posicao(m, cod, menor)
      if (k === 'ivs') {
        const l = [...doEstado.entries()].sort((a, b) => a[1].valor - b[1].valor)
        out.cidades_estado_ivs = l.map(([c, x]) => ({ codigo: c, nome: x.nome, valor: r3(x.valor) }))
      }
    }
  }
  if (out.ivs == null && out.idhm == null) throw new Error('a cidade não aparece na base do IPEA (Censo 2010)')
  return out
}

async function coletarIvs(lugar, { antigo, buscar } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const opc = buscar ? { buscar } : {}
  const uf = String(lugar.codigo || '').slice(0, 2)
  const { pnad, censo } = await anos(opc)
  // ano mais novo com dado de estado
  let atual = null, idx = -1
  for (let i = 0; i < Math.min(4, pnad.length) && !atual; i++) {
    const m = await camada(pnad[i].id, PNAD.ivs, 'estado', opc)
    if (m.size >= 20) { atual = { ...pnad[i], ivs: m }; idx = i }
  }
  if (!atual) throw new Error('o IPEA não tem IVS por estado nos anos mais recentes')
  const anterior = pnad[idx + 1] || null
  const estado = { uf: lugar.uf, ano: atual.ano, ano_anterior: anterior ? anterior.ano : null }
  const brasil = {}
  for (const [k, id] of Object.entries(PNAD)) {
    const m = k === 'ivs' ? atual.ivs : await camada(atual.id, id, 'estado', opc)
    const v = m.get(uf)
    estado[k] = v ? r3(v.valor) : null
    if (k === 'ivs' || k === 'idhm' || k === 'renda_per_capita' || k === 'esperanca_vida') {
      estado[`${k}_posicao`] = posicao(m, uf, k === 'ivs')
      if (k === 'ivs' || k === 'idhm') estado[`${k}_ranking`] = [...m.entries()].sort((a, b) => (k === 'ivs' ? a[1].valor - b[1].valor : b[1].valor - a[1].valor)).map(([c, x]) => ({ codigo: c, sigla: x.sigla, valor: r3(x.valor) }))
    }
    if (anterior && (k === 'ivs' || k === 'idhm' || k.startsWith('ivs_') || k.startsWith('idhm_'))) {
      const a = (await camada(anterior.id, id, 'estado', opc)).get(uf)
      estado[`${k}_anterior`] = a ? r3(a.valor) : null
    }
    const b = (await camada(atual.id, id, 'pais', opc).catch(() => new Map())).get('76')
    brasil[k] = b ? r3(b.valor) : null
  }
  estado.estados = atual.ivs.size
  estado.ivs_faixa = faixaIvs(estado.ivs)
  estado.idhm_faixa = faixaIdhm(estado.idhm)
  // série do estado: IVS e IDHM em todos os anos da PNAD
  const serie = []
  for (const a of pnad.slice(idx).reverse()) {
    const [i, h] = await Promise.all([camada(a.id, PNAD.ivs, 'estado', opc), camada(a.id, PNAD.idhm, 'estado', opc)])
    if (i.get(uf) || h.get(uf)) serie.push({ ano: a.ano, ivs: i.get(uf) ? r3(i.get(uf).valor) : null, idhm: h.get(uf) ? r3(h.get(uf).valor) : null })
  }
  // cidade: Censo 2010 (não muda; guarda na fonte)
  let cidade = null
  if (lugar.tipo === 'municipio') {
    const c2010 = censo.find((a) => a.ano === 2010) || censo[0]
    cidade = antigo && antigo.cidade && antigo.cidade.codigo === String(lugar.codigo) && antigo.cidade.ano === c2010.ano
      ? antigo.cidade
      : { codigo: String(lugar.codigo), ...(await cidade2010(lugar, c2010.id, opc)) }
    cidade.ivs_faixa = faixaIvs(cidade.ivs)
    cidade.idhm_faixa = faixaIdhm(cidade.idhm)
  }
  return {
    estado, brasil, cidade, serie,
    aviso: lugar.tipo === 'municipio' ? `Por cidade, o IPEA só tem o Censo 2010 (o do Censo 2022 ainda não saiu). O número do estado é da PNAD de ${atual.ano}.` : null,
    periodo_rotulo: `${atual.ano} (PNAD) no estado${lugar.tipo === 'municipio' ? '; 2010 (Censo) na cidade' : ''}`,
    fonte: 'IPEA, Atlas da Vulnerabilidade Social (IVS e IDHM)',
  }
}

module.exports = { coletarIvs, camada, anos, faixaIvs, faixaIdhm, posicao, PNAD, CENSO }
