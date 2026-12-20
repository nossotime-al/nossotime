/*
 * Presídios: presos, vagas e superlotação (mapa da gestão, Segurança: "Presos, vagas e superlotação", Senappen/Sisdepen).
 * Não há API: a Senappen publica a base de cada ciclo (semestre) em planilha CSV em
 * https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados. O robô de arquivos baixa o CSV do ciclo mais novo
 * (~9 MB, Brasil inteiro), lê as unidades do estado e apaga o arquivo. Um download serve a todos os clientes.
 *
 * Conferido no 19º ciclo (2025/2): uma linha por unidade; colunas por nome ("UF", "Município", "Código IBGE",
 * "Tipo do Estabelecimento" = Cela física / Domiciliar com ou sem monitoramento, "1.3 Capacidade do estabelecimento |
 * Masculino | Total" e "| Feminino | Total", "4.1 População prisional | Total" e "| Presos provisórios (sem condenação) |
 * Total"). Superlotação só conta "Cela física" (domiciliar não ocupa vaga de cela).
 */
const { baixarLerApagar, baixar } = require('./robo-arquivos')

const PAGINA = 'https://www.gov.br/senappen/pt-br/servicos/sisdepen/bases-de-dados'
const BASE = 'https://www.gov.br'

/** Links dos CSV dos ciclos, o mais novo primeiro. */
function acharCiclos(html) {
  const l = [...new Set([...String(html).matchAll(/href=["']([^"']*bases-de-dados\/(\d{4})\/(\d{1,3})o-ciclo[^"']*\.csv[^"']*)["']/gi)].map((m) => m[1]))]
  return l.map((u) => {
    const m = u.match(/bases-de-dados\/(\d{4})\/(\d{1,3})o-ciclo/i)
    return { url: u.startsWith('http') ? u : BASE + u, ano: Number(m[1]), ciclo: Number(m[2]) }
  }).sort((a, b) => b.ciclo - a.ciclo)
}

/** CSV com ";" e aspas (campos podem ter quebra de linha dentro das aspas). */
function lerCsv(texto) {
  const linhas = []
  let campo = '', linha = [], aspas = false
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i]
    if (aspas) {
      if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++ } else aspas = false } else campo += c
    } else if (c === '"') aspas = true
    else if (c === ';') { linha.push(campo); campo = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && texto[i + 1] === '\n') i++
      linha.push(campo); campo = ''
      linhas.push(linha); linha = []
    } else campo += c
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha) }
  return linhas
}

const num = (v) => { const n = Number(String(v || '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
const semAc = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()

/** Unidades da base: [{ nome, uf, cidade, codigo_ibge, tipo, vagas, presos, provisorios, referencia }] */
function lerBase(texto) {
  const l = lerCsv(texto.replace(/^\uFEFF/, ''))
  const h = l[0].map(semAc)
  const col = (re) => { const i = h.findIndex((x) => re.test(x)); if (i < 0) throw new Error(`A planilha da Senappen mudou: falta a coluna ${re}`); return i }
  const c = {
    ref: col(/^referencia$/), tipo: col(/^tipo do estabelecimento$/), nome: col(/^nome do estabelecimento$/), uf: col(/^uf$/), cid: col(/^municipio$/), ibge: col(/^codigo ibge$/),
    capM: col(/^1\.3 capacidade do estabelecimento \| masculino \| total$/), capF: col(/^1\.3 capacidade do estabelecimento \| feminino \| total$/),
    pop: col(/^4\.1 populacao prisional \| total$/), prov: col(/^4\.1 populacao prisional \| presos provisorios \(sem condenacao\) \| total$/),
  }
  return l.slice(1).filter((r) => r.length > c.pop && r[c.uf]).map((r) => ({
    nome: r[c.nome].trim(), uf: r[c.uf].trim(), cidade: r[c.cid].trim(), codigo_ibge: String(Math.round(num(r[c.ibge])) || ''),
    tipo: r[c.tipo].trim(), vagas: num(r[c.capM]) + num(r[c.capF]), presos: num(r[c.pop]), provisorios: num(r[c.prov]), referencia: r[c.ref].trim(),
  }))
}

/** Resumo do lugar: só celas físicas na superlotação; domiciliar à parte. */
function resumo(unidades, lugar) {
  const doLugar = unidades.filter((u) => u.uf === lugar.uf && (lugar.tipo === 'estado' || u.codigo_ibge === String(lugar.codigo)))
  const cela = doLugar.filter((u) => /cela/i.test(u.tipo))
  const dom = doLugar.filter((u) => !/cela/i.test(u.tipo))
  const soma = (l, k) => l.reduce((s, u) => s + u[k], 0)
  const vagas = soma(cela, 'vagas'), presos = soma(cela, 'presos'), prov = soma(cela, 'provisorios')
  const ocup = (u) => (u.vagas ? Math.round((u.presos / u.vagas) * 1000) / 10 : null)
  return {
    unidades_cela: cela.length, vagas, presos, provisorios: prov,
    ocupacao: vagas ? Math.round((presos / vagas) * 1000) / 10 : null,
    falta_vagas: Math.max(0, presos - vagas), pct_provisorios: presos ? Math.round((prov / presos) * 1000) / 10 : null,
    domiciliar: { unidades: dom.length, presos: soma(dom, 'presos'), monitorados: soma(dom.filter((u) => /com monit/i.test(u.tipo)), 'presos') },
    lista: cela.map((u) => ({ nome: u.nome, cidade: u.cidade, vagas: u.vagas, presos: u.presos, provisorios: u.provisorios, ocupacao: ocup(u) }))
      .sort((a, b) => (b.ocupacao ?? 0) - (a.ocupacao ?? 0)),
  }
}

let cache = null
async function basePresidios(antigo, buscar = fetch) {
  const html = (await baixar(PAGINA, { tentativas: 4, prazoMs: 60000, buscar })).toString('utf8')
  const ciclos = acharCiclos(html)
  if (!ciclos.length) throw new Error('Não achei a planilha da Senappen na página das bases de dados')
  const c = ciclos[0]
  // mesma planilha da última vez: não baixa de novo
  if (antigo && antigo.url === c.url && antigo.base) return { ...c, unidades: null, reaproveitar: true }
  const unidades = await baixarLerApagar({ fonte: 'presidios_senappen', url: c.url, buscar, ler: async (buf) => lerBase(buf.toString('utf8')),
    resumo: (u) => `${c.ciclo}º ciclo (${u[0] ? u[0].referencia : '?'}): ${u.length} unidades no Brasil` })
  return { ...c, unidades }
}

async function coletarPresidios(lugar, { antigo, buscar } = {}) {
  if (!cache || Date.now() - cache.em > 3600e3) cache = { em: Date.now(), p: basePresidios(antigo, buscar) }
  let b
  try { b = await cache.p } catch (x) { cache = null; throw x }
  if (b.reaproveitar) return { ...antigo }
  const r = resumo(b.unidades, lugar)
  const ref = (b.unidades.find((u) => u.uf === lugar.uf) || b.unidades[0] || {}).referencia || ''
  const m = ref.match(/^(\d{4})\/([12])$/)
  return {
    ...r, base: true, url: b.url, ciclo: b.ciclo, referencia: ref,
    periodo_rotulo: m ? `${m[2] === '1' ? '1º' : '2º'} semestre de ${m[1]} (${b.ciclo}º ciclo do Sisdepen)` : `${b.ciclo}º ciclo do Sisdepen`,
    valor: r.ocupacao, unidade: '% de ocupação das vagas',
    ...(lugar.tipo === 'municipio' && !r.unidades_cela ? { aviso: 'Não há presídio com cela nesta cidade na base da Senappen.' } : {}),
    fonte: 'Senappen · Sisdepen (planilha lida pelo robô)',
  }
}

module.exports = { coletarPresidios, acharCiclos, lerCsv, lerBase, resumo, _limparCache: () => { cache = null } }
