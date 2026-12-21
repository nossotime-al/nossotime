/*
 * Mapa da gestão, Segurança (20/12): Anuário Brasileiro de Segurança Pública, do Fórum Brasileiro de Segurança Pública
 * (FBSP). Sai uma vez por ano (julho), com a planilha de todas as tabelas por estado. O robô acha o anuário mais novo
 * no repositório do FBSP (DSpace, publicacoes.forumseguranca.org.br/server/api), baixa a planilha pelo robô de
 * arquivos (baixa, lê e apaga) e guarda, para as tabelas escolhidas, os números do estado do cliente, do Brasil e a
 * posição do estado entre os 27. Só existe por estado: a cidade vê o seu estado.
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerAba } = require('./educacao-aprendizagem')

const API = 'https://publicacoes.forumseguranca.org.br/server/api'
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const ESTADOS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const PELO_NOME = Object.fromEntries(Object.entries(ESTADOS).map(([s, n]) => [sem(n), s]))
// Tabelas que entram (o número da tabela muda de um ano para outro: acha pelo título, na aba Índice)
const ESCOLHIDAS = [
  { id: 'mvi', titulo: /^mortes violentas intencionais$/, principal: /^mortes violentas intencionais - mvi/ },
  { id: 'letalidade', titulo: /^mortes decorrentes de intervencoes policiais, segundo/ },
  { id: 'desaparecidos', titulo: /^pessoas desaparecidas e pessoas localizadas/ },
  { id: 'celulares', titulo: /^roubo e furto de celulares/, principal: /^roubo e furto/ },
  { id: 'roubos', titulo: /^roubo a instituicao financeira, de carga e roubos total/, principal: /total/ },
  { id: 'estelionato', titulo: /^estelionato e estelionato por meio eletronico/ },
  { id: 'feminicidio', titulo: /^homicidios de mulheres e feminicidios/, principal: /^feminicidios/ },
  { id: 'feminicidio_mpu', titulo: /^numero de vitimas de feminicidio com medida protetiva/ },
  { id: 'descumprimento_mpu', titulo: /^numero de registros de descumprimento de medida protetiva/ },
  { id: 'estupro', titulo: /^estupro e estupro de vulneravel$/, principal: /total/ },
  { id: 'mvi_criancas', titulo: /^mortes violentas intencionais de criancas e adolescentes/, principal: /total/ },
  { id: 'armas_apreendidas', titulo: /^numero de armas de fogo apreendidas, segundo instituicoes estaduais/ },
]

/** Item mais novo do anuário e o endereço da planilha. */
async function acharPlanilha(buscar = fetch) {
  const j = async (u) => { const r = await buscar(u, { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error(`o repositório do FBSP respondeu ${r.status}`); return r.json() }
  const busca = await j(`${API}/discover/search/objects?query=${encodeURIComponent('Anuário Brasileiro de Segurança Pública')}&dsoType=ITEM&size=40`)
  const itens = ((((busca._embedded || {}).searchResult || {})._embedded || {}).objects || []).map((o) => o._embedded.indexableObject)
    .filter((i) => /^\d+\s*º?\s*anuario brasileiro de seguranca publica/.test(sem(i.name)))
  const ed = (i) => Number((sem(i.name).match(/^(\d+)/) || [])[1]) || 0
  itens.sort((a, b) => ed(b) - ed(a))
  if (!itens.length) throw new Error('o repositório do FBSP não mostrou o Anuário')
  const item = itens[0]
  const bundles = await j(`${API}/core/items/${item.uuid}/bundles`)
  const original = ((bundles._embedded || {}).bundles || []).find((b) => b.name === 'ORIGINAL')
  if (!original) throw new Error('o Anuário não tem arquivos no repositório')
  const bits = await j(original._links.bitstreams.href)
  const planilha = ((bits._embedded || {}).bitstreams || []).find((b) => /\.xlsx$/i.test(b.name))
  if (!planilha) throw new Error('o Anuário mais novo ainda não tem a planilha')
  const ano = Number((String(item.name).match(/(20\d\d)/) || [])[1]) || null
  return { url: planilha._links.content.href, nome: item.name, ano, edicao: ed(item) }
}

const numero = (v) => { const s = String(v ?? '').trim(); if (!s || /^[-.…]+$/.test(s)) return null; const n = Number(s.replace(',', '.')); return Number.isFinite(n) ? n : null }
const limpa = (s) => String(s ?? '').replace(/\(\d+\)/g, '').replace(/\s+/g, ' ').trim()

/** Uma aba → { titulo, colunas: [rotulo], linhas: { 'Brasil' | UF: [valores] } }. Função pura (testável). */
function lerTabela(linhas) {
  const titulo = limpa((linhas[1] || [])[0])
  const iCab = linhas.findIndex((l) => /unidades da federa/.test(sem((l || [])[0])))
  const iBr = linhas.findIndex((l) => sem((l || [])[0]) === 'brasil')
  if (iCab < 0 || iBr < 0) return null
  const cab = linhas.slice(iCab, iBr)
  const largura = Math.max(...linhas.slice(iBr, iBr + 30).map((l) => (l || []).length))
  // células mescladas: o texto fica só na 1ª coluna; preenche para a direita (menos na linha dos anos)
  // (só dentro do mesmo título da linha de cima: um subtítulo não invade a coluna do título vizinho)
  const cheias = []
  cab.forEach((l, k) => {
    const o = []
    let ult = '', origem = 0
    for (let j = 1; j < largura; j++) {
      const v = limpa((l || [])[j])
      if (v) { ult = v; origem = j }
      const mesmoPai = k === 0 || (cheias[k - 1][j] || '') === (cheias[k - 1][origem] || '')
      o[j] = v || (ult && mesmoPai && !/^\d{4}$/.test(ult) ? ult : '')
    }
    cheias.push(o)
  })
  const colunas = []
  for (let j = 1; j < largura; j++) colunas[j] = [...new Set(cheias.map((o) => o[j]).filter(Boolean))].join(' · ')
  const dados = {}
  for (const l of linhas.slice(iBr)) {
    const nome = sem((l || [])[0])
    const chave = nome === 'brasil' ? 'BR' : PELO_NOME[nome]
    if (!chave || dados[chave]) continue
    dados[chave] = Array.from({ length: largura }, (_, j) => (j === 0 ? null : numero(l[j])))
  }
  return { titulo, colunas, dados }
}

/** Coluna principal: a taxa do ano mais novo (senão o número do ano mais novo). */
function principal(colunas, prefere) {
  const ano = (c) => Number((String(c).match(/(20\d\d)\D*$/) || [])[1]) || 0
  const comAno = colunas.map((c, j) => ({ c: c || '', j, ano: ano(c || '') })).filter((x) => x.j > 0 && x.ano)
  const max = Math.max(0, ...comAno.map((x) => x.ano))
  const doAno = comAno.filter((x) => x.ano === max)
  const taxa = doAno.filter((x) => /taxa/i.test(x.c))
  const lista = taxa.length ? taxa : doAno
  return (prefere && lista.find((x) => prefere.test(sem(x.c)))) || lista[0] || null
}

/** Resumo do estado. Função pura (testável). */
function resumir(tabelas, uf) {
  const saida = []
  for (const t of tabelas) {
    if (!t || !t.dados[uf]) continue
    const e = ESCOLHIDAS.find((x) => x.id === t.id)
    const p = principal(t.colunas, e && e.principal)
    const ranking = p ? Object.entries(t.dados).filter(([k, v]) => k !== 'BR' && v[p.j] != null).sort((a, b) => b[1][p.j] - a[1][p.j]) : []
    saida.push({
      id: t.id, titulo: t.titulo,
      colunas: t.colunas.map((c, j) => ({ rotulo: c, uf: t.dados[uf][j], brasil: t.dados.BR ? t.dados.BR[j] : null })).filter((x, j) => j > 0 && x.rotulo && (x.uf != null || x.brasil != null)),
      principal: p ? { rotulo: p.c, uf: t.dados[uf][p.j], brasil: t.dados.BR ? t.dados.BR[p.j] : null, posicao: ranking.findIndex(([k]) => k === uf) + 1 || null, estados: ranking.length } : null,
    })
  }
  return saida
}

let cache = null
async function coletarFbsp(lugar, { buscar = fetch } = {}) {
  const uf = String((lugar && lugar.uf) || '').toUpperCase()
  if (!ESTADOS[uf]) throw new Error('lugar sem estado')
  const p = await acharPlanilha(buscar)
  if (!cache || cache.url !== p.url) {
    const tabelas = await baixarLerApagar({
      fonte: 'anuario_fbsp', url: p.url, buscar, tentativas: 4,
      ler: (buf) => {
        const indice = lerAba(buf, /^indice$/)
        const out = []
        for (const e of ESCOLHIDAS) {
          const linha = indice.find((l) => l && /^tabela \d+/.test(sem(l[0])) && e.titulo.test(sem(limpa(l[1]))))
          if (!linha) continue
          const aba = `t${String(sem(linha[0]).match(/\d+/)[0]).padStart(2, '0')}`
          const t = lerTabela(lerAba(buf, new RegExp(`^${aba}$`)))
          if (t) out.push({ id: e.id, ...t })
        }
        return out
      },
      resumo: (t) => `${t.length} tabelas lidas`,
    })
    if (tabelas.length < 6) throw new Error(`a planilha do Anuário veio com só ${tabelas.length} das tabelas esperadas (o formato pode ter mudado)`)
    cache = { url: p.url, tabelas }
  }
  const tabelas = resumir(cache.tabelas, uf)
  const mvi = tabelas.find((t) => t.id === 'mvi')
  return {
    estado: ESTADOS[uf], ano_dados: p.ano ? p.ano - 1 : null, edicao: p.edicao, tabelas,
    valor: mvi && mvi.principal ? mvi.principal.uf : null, unidade: 'mortes violentas por 100 mil habitantes',
    periodo_rotulo: p.ano ? `${p.ano - 2} e ${p.ano - 1} (${p.edicao}º Anuário, ${p.ano})` : p.nome,
    fonte: `Fórum Brasileiro de Segurança Pública, ${p.nome}`,
    aviso: 'O Anuário só tem números por estado. A posição é entre os 27 estados, do maior para o menor valor.',
  }
}

module.exports = { coletarFbsp, lerTabela, principal, resumir, acharPlanilha }
