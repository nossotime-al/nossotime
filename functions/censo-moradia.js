/*
 * Mapa da gestão, Habitação e Saneamento (20/12): Censo 2022 do IBGE pela API do SIDRA (apisidra.ibge.gov.br, sem chave).
 *  - Favelas e comunidades urbanas: 9883 (quantas) e 9884 (quantas pessoas moram nelas).
 *  - Água: 6803 (ligação à rede geral e uso como principal forma). Esgoto: 6805 (tipo de esgotamento).
 *    Lixo: 6892 (destino do lixo). Todas em % dos domicílios (variável 1000381).
 * Prefeitura: a cidade. Governo: o estado e a lista das cidades (pior primeiro).
 */
const SIDRA = 'https://apisidra.ibge.gov.br/values'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }

async function sidra(caminho, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${SIDRA}${caminho}/f/a`, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`IBGE respondeu ${r.status}`)
      const j = await r.json()
      if (!Array.isArray(j)) throw new Error('IBGE devolveu formato estranho')
      return j.slice(1)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}
const onde = (lugar) => (lugar.tipo === 'estado' ? `/n3/${String(lugar.codigo).slice(0, 2)}` : `/n6/${lugar.codigo}`)
const cidadesDe = (lugar) => `/n6/in%20n3%20${String(lugar.codigo).slice(0, 2)}`
const nomeCidade = (t) => String(t || '').replace(/\s*[-(]\s*[A-Z]{2}\)?\s*$/, '').trim()

/* ------------------------------------------------------------------ favelas */
async function coletarFavelas(lugar, { buscar = fetch } = {}) {
  const pop = await sidra(`/t/9884${onde(lugar)}/v/9612/p/2022/c86/95251/c2/6794/c58/95253`, buscar)
  const qtd = await sidra(`/t/9883${onde(lugar)}/v/9910/p/2022`, buscar)
  const tot = await sidra(`/t/9514${onde(lugar)}/v/93/p/2022/c2/6794/c287/100362/c286/113635`, buscar).catch(() => [])
  const pessoas = num(pop[0]?.V) || 0
  const total = num(tot[0]?.V)
  const base = { fonte: 'IBGE · Censo 2022 (favelas e comunidades urbanas)', periodo_rotulo: `Censo 2022 · ${lugar.nome}`, unidade: 'pessoas em favelas e comunidades urbanas',
    aviso: 'Favela e comunidade urbana é o nome que o IBGE usa desde 2024 para os antigos "aglomerados subnormais": áreas com casas em terreno sem título, sem serviço público completo ou em área de risco.' }
  const comum = { valor: pessoas, pessoas, favelas: num(qtd[0]?.V) || 0, populacao: total, pct: total ? Math.round((pessoas / total) * 1000) / 10 : null }
  if (lugar.tipo !== 'estado') return { ...base, local: 'cidade', ...comum }
  const porCidade = await sidra(`/t/9884${cidadesDe(lugar)}/v/9612/p/2022/c86/95251/c2/6794/c58/95253`, buscar)
  const qtdCidade = await sidra(`/t/9883${cidadesDe(lugar)}/v/9910/p/2022`, buscar).catch(() => [])
  const q = Object.fromEntries(qtdCidade.map((x) => [x.D1C, num(x.V)]))
  const cidades = porCidade.filter((x) => num(x.V) > 0).map((x) => ({ codigo: x.D1C, nome: nomeCidade(x.D1N), pessoas: num(x.V), favelas: q[x.D1C] || null })).sort((a, b) => b.pessoas - a.pessoas)
  return { ...base, local: 'estado', ...comum, cidades_com_favela: cidades.length, cidades }
}

/* ------------------------------------------------------------------ água, esgoto e lixo */
// Categorias pelo nome (o código pode mudar): [chave, tabela, classificação, nomes que entram]
const ITENS = {
  agua_rede: ['6803', '1821', (n) => n.startsWith('possui ligacao a rede geral e a utiliza')],
  esgoto_rede: ['6805', '11558', (n) => n.startsWith('rede geral, rede pluvial ou fossa ligada')],
  esgoto_fossa_septica: ['6805', '11558', (n) => n.startsWith('fossa septica ou fossa filtro nao ligada')],
  esgoto_ruim: ['6805', '11558', (n) => /^(fossa rudimentar|vala|rio, lago|outra forma)/.test(n)],
  sem_banheiro: ['6805', '11558', (n) => n.startsWith('nao tinham banheiro')],
  lixo_coletado: ['6892', '67', (n) => n === 'coletado'],
  lixo_queimado: ['6892', '67', (n) => n.startsWith('queimado')],
  lixo_jogado: ['6892', '67', (n) => n.startsWith('jogado')],
}
const TABELAS = { 6803: '1821', 6805: '11558', 6892: '67' }

/** Linhas do SIDRA → { chave: % } para cada lugar (D1C). A coluna da categoria é a última "D?N". */
function lerPercentuais(linhasPorTabela) {
  const porLugar = {}
  for (const [tab, linhas] of Object.entries(linhasPorTabela)) {
    for (const x of linhas) {
      const cat = sem(x.D4N)
      const lugarC = x.D1C
      const o = (porLugar[lugarC] = porLugar[lugarC] || { nome: nomeCidade(x.D1N) })
      for (const [k, [t, , testa]] of Object.entries(ITENS)) if (t === tab && testa(cat)) o[k] = Math.round(((o[k] || 0) + (num(x.V) || 0)) * 100) / 100
    }
  }
  return porLugar
}
async function percentuais(nivel, buscar) {
  const linhas = {}
  for (const [t, c] of Object.entries(TABELAS)) linhas[t] = await sidra(`/t/${t}${nivel}/v/1000381/p/2022/c${c}/all`, buscar)
  return lerPercentuais(linhas)
}

async function coletarSaneamentoCenso(lugar, { buscar = fetch } = {}) {
  const meu = Object.values(await percentuais(onde(lugar), buscar))[0]
  if (!meu || meu.esgoto_rede == null) throw new Error('O IBGE não trouxe esgoto do Censo 2022 para o lugar')
  const base = { fonte: 'IBGE · Censo 2022 (características dos domicílios)', periodo_rotulo: `Censo 2022 · ${lugar.nome}`, unidade: '% dos domicílios com esgoto na rede',
    aviso: 'Em % das casas ocupadas no Censo 2022. Esgoto "ruim" = fossa rudimentar ou buraco, vala, rio, lago ou mar, e outras formas.' }
  const { nome, ...v } = meu
  if (lugar.tipo !== 'estado') return { ...base, local: 'cidade', valor: v.esgoto_rede, ...v }
  const cidades = Object.entries(await percentuais(cidadesDe(lugar), buscar)).map(([codigo, x]) => ({ codigo, ...x })).filter((x) => x.esgoto_rede != null)
    .sort((a, b) => a.esgoto_rede - b.esgoto_rede)
  return { ...base, local: 'estado', valor: v.esgoto_rede, ...v, cidades }
}

/* ------------------------------------------------------------------ moradia precária (20/12) */
// 9928: paredes e tipo do domicílio; 9933: moradores por dormitório; 9867: moradores em domicílio improvisado (só estado)
const PAREDE_RUIM = ['73074', '73076', '2876', '13226'] // taipa sem revestimento, madeira aproveitada, outro material, sem parede
const TIPO_RUIM = ['71975', '71977'] // casa de cômodos ou cortiço, estrutura residencial degradada

/** Linhas do SIDRA por lugar (D1C) e categoria (D4C) → { lugar: { categoria: valor } }. */
function porLugarCategoria(linhas, col = 'D4C') {
  const o = {}
  for (const x of linhas) { const l = (o[x.D1C] = o[x.D1C] || { nome: nomeCidade(x.D1N) }); l[x[col]] = num(x.V) || 0 }
  return o
}
/** Junta as três tabelas num resumo por lugar. */
function lerPrecarios(paredes, tipos, dorm, ocup) {
  const P = porLugarCategoria(paredes), T = porLugarCategoria(tipos), D = porLugarCategoria(dorm), O = porLugarCategoria(ocup)
  const saida = {}
  for (const [cod, p] of Object.entries(P)) {
    const total = p['13233'] || 0
    if (!total) continue
    const pct = (v) => Math.round((v / total) * 1000) / 10
    const t = T[cod] || {}, d = D[cod] || {}, o = O[cod] || {}
    const paredes_ruins = PAREDE_RUIM.reduce((s, c) => s + (p[c] || 0), 0)
    const cortico = TIPO_RUIM.reduce((s, c) => s + (t[c] || 0), 0)
    saida[cod] = {
      nome: p.nome, domicilios: total,
      paredes_ruins, paredes_ruins_pct: pct(paredes_ruins),
      cortico_degradado: cortico, cortico_degradado_pct: pct(cortico),
      adensado: d['73090'] || 0, adensado_pct: pct(d['73090'] || 0),
      alugados: o['1055'] || 0, alugados_pct: pct(o['1055'] || 0),
      cedidos: o['73553'] || 0, cedidos_pct: pct(o['73553'] || 0),
    }
  }
  return saida
}
async function precarios(nivel, buscar) {
  const base = `/v/381/p/2022`
  const paredes = await sidra(`/t/9928${nivel}${base}/c137/all/c63/95826/c125/2932`, buscar)
  const tipos = await sidra(`/t/9928${nivel}${base}/c137/13233/c63/95826/c125/all`, buscar)
  const dorm = await sidra(`/t/9933${nivel}${base}/c1975/all/c63/95826/c125/2932`, buscar)
  const ocup = await sidra(`/t/9928${nivel}${base}/c137/13233/c63/all/c125/2932`, buscar)
  // A coluna da categoria que varia é a D4 nas paredes, D6 nos tipos, D4 no dormitório e D5 na ocupação
  const fix = (linhas, col) => linhas.map((x) => ({ ...x, D4C: x[col] }))
  return lerPrecarios(fix(paredes, 'D4C'), fix(tipos, 'D6C'), fix(dorm, 'D4C'), fix(ocup, 'D5C'))
}

async function coletarPrecarios(lugar, { buscar = fetch } = {}) {
  const meu = Object.values(await precarios(onde(lugar), buscar))[0]
  if (!meu) throw new Error('O IBGE não trouxe os domicílios do Censo 2022 para o lugar')
  const base = { fonte: 'IBGE · Censo 2022 (características dos domicílios)', periodo_rotulo: `Censo 2022 · ${lugar.nome}`, unidade: 'domicílios com mais de 3 moradores por dormitório',
    aviso: 'Em casas ocupadas no Censo 2022. Paredes precárias = taipa sem reboco, madeira aproveitada, outro material ou sem parede. Muita gente por quarto = mais de 3 moradores por dormitório (o IBGE e a Fundação João Pinheiro usam essa medida no déficit habitacional).' }
  const { nome, ...v } = meu
  if (lugar.tipo !== 'estado') return { ...base, local: 'cidade', valor: v.adensado, ...v }
  let improvisados = null
  try {
    const im = await sidra(`/t/9867${onde(lugar)}/v/13064/p/2022/c125/2932/c58/95253/c2/6794`, buscar)
    improvisados = num(im[0]?.V)
  } catch { improvisados = null }
  const cidades = Object.entries(await precarios(cidadesDe(lugar), buscar)).map(([codigo, x]) => ({ codigo, ...x })).sort((a, b) => b.adensado_pct - a.adensado_pct)
  return { ...base, local: 'estado', valor: v.adensado, ...v, moradores_improvisados: improvisados, cidades }
}

module.exports = { coletarFavelas, coletarSaneamentoCenso, coletarPrecarios, lerPrecarios, lerPercentuais, nomeCidade, ITENS }
