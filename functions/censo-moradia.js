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

module.exports = { coletarFavelas, coletarSaneamentoCenso, lerPercentuais, nomeCidade, ITENS }
