/*
 * Mapa da gestão, Arrecadação (20/12): impostos próprios por habitante comparados com os vizinhos da mesma região.
 * Prefeitura: compara com as capitais da região (IPTU, ISS, ITBI). Governo: compara com os estados da região
 * (ICMS, IPVA, ITCD). Valores do balanço anual (DCA Anexo I-C, receita bruta) que cada ente manda ao Tesouro
 * (Siconfi, sem chave) e população estimada do IBGE (SIDRA 6579). Parametrizado pela região do lugar.
 */
const API = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca'
// Capitais por código IBGE (a 1ª cifra é a região: 1 Norte, 2 Nordeste, 3 Sudeste, 4 Sul, 5 Centro-Oeste)
const CAPITAIS = {
  1100205: 'Porto Velho', 1200401: 'Rio Branco', 1302603: 'Manaus', 1400100: 'Boa Vista', 1501402: 'Belém', 1600303: 'Macapá', 1721000: 'Palmas',
  2111300: 'São Luís', 2211001: 'Teresina', 2304400: 'Fortaleza', 2408102: 'Natal', 2507507: 'João Pessoa', 2611606: 'Recife', 2704302: 'Maceió', 2800308: 'Aracaju', 2927408: 'Salvador',
  3106200: 'Belo Horizonte', 3205309: 'Vitória', 3304557: 'Rio de Janeiro', 3550308: 'São Paulo',
  4106902: 'Curitiba', 4205407: 'Florianópolis', 4314902: 'Porto Alegre',
  5002704: 'Campo Grande', 5103403: 'Cuiabá', 5208707: 'Goiânia', 5300108: 'Brasília',
}
const ESTADOS = {
  11: 'Rondônia', 12: 'Acre', 13: 'Amazonas', 14: 'Roraima', 15: 'Pará', 16: 'Amapá', 17: 'Tocantins',
  21: 'Maranhão', 22: 'Piauí', 23: 'Ceará', 24: 'Rio Grande do Norte', 25: 'Paraíba', 26: 'Pernambuco', 27: 'Alagoas', 28: 'Sergipe', 29: 'Bahia',
  31: 'Minas Gerais', 32: 'Espírito Santo', 33: 'Rio de Janeiro', 35: 'São Paulo', 41: 'Paraná', 42: 'Santa Catarina', 43: 'Rio Grande do Sul',
  50: 'Mato Grosso do Sul', 51: 'Mato Grosso', 52: 'Goiás', 53: 'Distrito Federal',
}
const REGIAO = { 1: 'Norte', 2: 'Nordeste', 3: 'Sudeste', 4: 'Sul', 5: 'Centro-Oeste' }
const IMPOSTOS = {
  municipio: [['iptu', 'IPTU', 'RO1.1.1.2.50.0.0'], ['iss', 'ISS', 'RO1.1.1.4.51.0.0'], ['itbi', 'ITBI', 'RO1.1.1.2.53.0.0']],
  estado: [['icms', 'ICMS', 'RO1.1.1.4.50.0.0'], ['ipva', 'IPVA', 'RO1.1.1.2.51.0.0'], ['itcd', 'ITCD', 'RO1.1.1.2.52.0.0']],
}
const TOTAL = 'RO1.1.0.0.00.0.0' // Impostos, Taxas e Contribuições de Melhoria

async function receitas(ente, ano, buscar) {
  const q = new URLSearchParams({ an_exercicio: String(ano), no_anexo: 'DCA-Anexo I-C', id_ente: String(ente) })
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}?${q}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Siconfi respondeu ${r.status}`)
      const j = await r.json()
      return Array.isArray(j.items) ? j.items : []
    } catch { await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i)) }
  }
  return null
}

/** Itens do Anexo I-C → { total, iptu, iss, ... } (receita bruta realizada). */
function lerReceitas(itens, tipo) {
  const bruto = (cod) => { const x = itens.find((i) => i.cod_conta === cod && /Brutas/i.test(String(i.coluna || ''))); return x ? Number(x.valor) || 0 : null }
  const total = bruto(TOTAL)
  if (total == null) return null
  const saida = { total }
  for (const [k, , cod] of IMPOSTOS[tipo]) saida[k] = bruto(cod) ?? 0
  return saida
}

async function populacoes(tipo, codigos, buscar) {
  const nivel = tipo === 'estado' ? 'n3' : 'n6'
  try {
    const r = await buscar(`https://apisidra.ibge.gov.br/values/t/6579/${nivel}/${codigos.join(',')}/v/9324/p/last`, { signal: AbortSignal.timeout(30000) })
    if (!r.ok) return {}
    const linhas = (await r.json()).slice(1)
    const out = {}
    for (const l of linhas) if (l.D1C) out[String(l.D1C)] = Number(l.V) || null
    return out
  } catch { return {} }
}

async function coletarImpostosComparados(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const tipo = lugar.tipo === 'estado' ? 'estado' : 'municipio'
  const eu = tipo === 'estado' ? Number(String(lugar.codigo).slice(0, 2)) : Number(lugar.codigo)
  const regiao = Number(String(eu)[0])
  const vizinhos = Object.entries(tipo === 'estado' ? ESTADOS : CAPITAIS).filter(([c]) => c[0] === String(regiao)).map(([c, n]) => [Number(c), n])
  if (!vizinhos.some(([c]) => c === eu)) vizinhos.push([eu, lugar.nome]) // cidade que não é capital entra na comparação
  // Ano mais novo em que o próprio ente já mandou o balanço
  let ano = null, meu = null
  for (let a = hoje.getFullYear(); a >= hoje.getFullYear() - 3 && !meu; a--) { const it = await receitas(eu, a, buscar); if (it && it.length) { ano = a; meu = lerReceitas(it, tipo) } }
  if (!meu) throw new Error('O Siconfi ainda não tem o balanço anual (DCA) deste ente')
  const pop = await populacoes(tipo, vizinhos.map(([c]) => c), buscar)
  const lista = []
  for (const [cod, nome] of vizinhos) {
    const rec = cod === eu ? meu : await receitas(cod, ano, buscar).then((it) => (it && it.length ? lerReceitas(it, tipo) : null))
    const p = pop[String(cod)] || null
    const porHab = (x) => (rec && p && x != null ? Math.round((x / p) * 100) / 100 : null)
    const linha = { codigo: cod, nome, eu: cod === eu, populacao: p, enviou: !!rec, total: rec ? rec.total : null, total_hab: porHab(rec && rec.total) }
    for (const [k] of IMPOSTOS[tipo]) { linha[k] = rec ? rec[k] : null; linha[`${k}_hab`] = porHab(rec && rec[k]) }
    lista.push(linha)
  }
  const comDado = lista.filter((l) => l.total_hab != null).sort((a, b) => b.total_hab - a.total_hab)
  const minha = lista.find((l) => l.eu)
  const posicao = comDado.findIndex((l) => l.eu) + 1 || null
  const media = comDado.length ? Math.round((comDado.reduce((s, l) => s + l.total_hab, 0) / comDado.length) * 100) / 100 : null
  return {
    valor: minha.total_hab, unidade: 'reais por habitante em impostos e taxas próprios', fonte: 'Siconfi (Tesouro Nacional) · DCA Anexo I-C · IBGE população', local: tipo === 'estado' ? 'estado' : 'cidade',
    ano, tipo, regiao: REGIAO[regiao] || '', impostos: IMPOSTOS[tipo].map(([k, n]) => ({ id: k, nome: n })),
    meu: minha, posicao, de: comDado.length, media_regiao: media, lista: comDado.concat(lista.filter((l) => l.total_hab == null)),
    periodo_rotulo: `ano de ${ano} (balanço anual) · ${lugar.nome} e ${tipo === 'estado' ? 'estados' : 'capitais'} do ${REGIAO[regiao] || ''}`,
    aviso: `Receita bruta de impostos, taxas e contribuições de melhoria no ano, dividida pela população estimada pelo IBGE. ${tipo === 'estado' ? 'Estados' : 'Capitais'} que ainda não mandaram o balanço de ${ano} ao Tesouro aparecem sem número.`,
  }
}

module.exports = { coletarImpostosComparados, lerReceitas, CAPITAIS, ESTADOS }
