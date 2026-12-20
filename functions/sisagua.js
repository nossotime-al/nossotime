/*
 * Qualidade da água de beber (mapa da gestão, Saneamento, 20/12): SISAGUA do Ministério da Saúde, conjunto
 * "Controle mensal - parâmetros básicos" (análises que a companhia de água informa todo mês: turbidez, cloro residual,
 * coliformes totais e E. coli). Os arquivos ficam no portal de dados abertos da Saúde (API CKAN), que recusa máquina
 * fora do Brasil: o robô roda só em São Paulo e acha o arquivo do ano pelo próprio portal (não guarda endereço fixo).
 * As colunas são achadas pelo nome. Se o formato não for reconhecido, a falha registra o cabeçalho lido, para conferir.
 * Só contagens (amostras analisadas e fora do padrão); nada de pessoa.
 */
const readline = require('readline')
const BUSCA = 'https://dadosabertos.saude.gov.br/api/3/action/package_search?rows=50&q='
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Padrão da Portaria GM/MS 888/2021 (água na rede de distribuição). */
const PARAMETROS = [
  { id: 'coliformes', nome: 'Coliformes totais', busca: /coliformes? totais/, fora: (v) => /presen/.test(v) },
  { id: 'ecoli', nome: 'Escherichia coli', busca: /escherichia|e\.? ?coli/, fora: (v) => /presen/.test(v) },
  { id: 'turbidez', nome: 'Turbidez', busca: /turbidez/, fora: (v, n) => n != null && n > 5 },
  { id: 'cloro', nome: 'Cloro residual livre', busca: /cloro residual livre|cloro livre/, fora: (v, n) => n != null && (n < 0.2 || n > 5) },
]

async function json(url) {
  const r = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`o portal da Saúde respondeu ${r.status}`)
  return r.json()
}

/** Arquivos do controle mensal (parâmetros básicos), do ano mais novo para o mais velho. */
async function arquivos() {
  // 20/12: de São Paulo a API do portal respondeu 404 (como no PNI em 11/12): aí lê as páginas do site
  const j = await json(`${BUSCA}${encodeURIComponent('sisagua controle mensal')}`).catch((e) => { if (/404/.test(e.message)) return null; throw e })
  if (!j) return arquivosPelasPaginas()
  const pacotes = ((j && j.result && j.result.results) || []).filter((p) => /controle/.test(sem(p.title || p.name)) && /mensal/.test(sem(p.title || p.name)) && /basic/.test(sem(p.title || p.name)))
  const out = []
  for (const p of pacotes) for (const r of p.resources || []) {
    const ano = Number((String(r.name || r.url).match(/(20\d{2})/) || [])[1])
    if (ano && /\.(csv|zip)(\?|$)/i.test(r.url || '')) out.push({ ano, url: r.url, nome: r.name, alterado: r.last_modified || r.metadata_modified || '' })
  }
  if (!out.length) throw new Error(`o portal da Saúde não listou o controle mensal do SISAGUA (pacotes achados: ${((j && j.result && j.result.results) || []).map((p) => p.name).slice(0, 8).join(', ') || 'nenhum'})`)
  return out.sort((a, b) => b.ano - a.ano)
}

const SITE = 'https://dadosabertos.saude.gov.br'
async function pagina(u) {
  const r = await fetch(u.startsWith('http') ? u : SITE + u, { signal: AbortSignal.timeout(60000) }).catch(() => null)
  return r && r.ok ? r.text() : null
}
/** Sem a API: procura o conjunto na busca do site, abre a página dele e acha o arquivo de cada ano. */
async function arquivosPelasPaginas() {
  const busca = await pagina(`/dataset/?q=${encodeURIComponent('sisagua controle mensal')}`)
  if (!busca) throw new Error('o portal da Saúde respondeu 404 na API e a busca do site não abriu')
  const conjuntos = [...new Set([...busca.matchAll(/href="(\/dataset\/[a-z0-9-]+)"/gi)].map((m) => m[1]))]
    .filter((c) => /controle/.test(c) && /mensal/.test(c) && /basic/.test(c))
  if (!conjuntos.length) throw new Error(`o portal da Saúde não mostrou o controle mensal do SISAGUA (conjuntos achados: ${[...new Set([...busca.matchAll(/href="\/dataset\/([a-z0-9-]+)"/gi)].map((m) => m[1]))].slice(0, 8).join(', ') || 'nenhum'})`)
  const { arquivoDaPagina } = require('./pni')
  const out = []
  for (const c of conjuntos) {
    const html = await pagina(c)
    if (!html) continue
    const recursos = [...new Set([...html.matchAll(/href="(\/dataset\/[^"]+\/resource\/[a-z0-9-]+)"/gi)].map((m) => m[1]))]
    for (const rp of recursos) {
      const i = html.indexOf(rp)
      const trecho = html.slice(i, i + 600)
      const ano = Number((trecho.match(/(20\d{2})/) || rp.match(/(20\d{2})/) || [])[1])
      if (!ano) continue
      const url = arquivoDaPagina(await pagina(rp))
      if (url) out.push({ ano, url, nome: `SISAGUA ${ano}`, alterado: '' })
    }
  }
  if (!out.length) throw new Error(`a página do SISAGUA no portal da Saúde não mostrou arquivo por ano (${conjuntos.join(', ')})`)
  return out.sort((a, b) => b.ano - a.ano)
}

/** No arquivo resumido: o campo é o total de amostras analisadas ou o de amostras fora do padrão? Outro campo: ignora.
 * 20/12, nomes reais: "numero de amostras analisadas"; coliformes/E. coli "n de amostras com presenca ..."; turbidez e cloro
 * vêm em faixas ("numero de dados > 5,0 ut", "numero de dados < 0,2 mg/l", "numero de dados > 5,0 mg/l"). */
function tipoCampo(campo, par) {
  const c = String(campo).replace(/\s+/g, '')
  if (/amostrasanalisadas/.test(c)) return 'total'
  if (par === 'coliformes' || par === 'ecoli') return /presen/.test(c) ? 'fora' : null
  if (par === 'turbidez') return /dados>5,0ut$/.test(c) ? 'fora' : null
  if (par === 'cloro') return /dados<0,2mg\/l$|dados>5,0mg\/l$/.test(c) ? 'fora' : null
  return null
}

const num = (v) => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }

/** Lê o CSV (em fluxo) e conta amostras e fora do padrão por cidade do estado, parâmetro e mês. */
async function contar(linhas, uf) {
  let cab = null, idx = null, sep = ';'
  const campos = new Map()
  const cidades = {}, meses = {}
  let lidas = 0
  for await (const l of linhas) {
    if (!cab) {
      sep = (l.match(/;/g) || []).length >= (l.match(/,/g) || []).length ? ';' : ','
      cab = l.replace(/^\uFEFF/, '').split(sep).map((c) => sem(c.replace(/^"|"$/g, '')))
      const acha = (...re) => { for (const r of re) { const i = cab.findIndex((c) => r.test(c)); if (i >= 0) return i } return -1 }
      idx = {
        uf: acha(/^uf$/, /^sg_uf$/, /sigla.*uf/, /^estado$/), ibge: acha(/codigo.*ibge/, /^cod.*ibge/, /^co_?municipio/, /^ibge/), mun: acha(/^municipio$/, /^no_municipio$/, /nome.*municipio/), campo: acha(/^campo$/),
        parametro: acha(/^parametro$/, /^no_parametro$/, /parametro/), resultado: acha(/^resultado$/, /^(ds|vl|de)_resultado$/, /resultado/, /^valor$/), mes: acha(/mes de referencia/, /^mes/, /(^|_)mes(_|$)/, /mes_referencia/), ano: acha(/ano de referencia/, /^ano$/, /(^|_)ano(_|$)/, /ano_referencia/),
      }
      console.log(`SISAGUA cabeçalho: ${cab.join(' | ').slice(0, 2500)} · usadas ${JSON.stringify(idx)}`)
      if (idx.uf < 0 || idx.parametro < 0 || idx.resultado < 0) throw new Error(`as colunas do SISAGUA não foram reconhecidas; cabeçalho: ${cab.join(' | ').slice(0, 2500)}`)
      continue
    }
    const c = l.split(sep).map((x) => x.replace(/^"|"$/g, '').trim())
    if (c[idx.uf] !== uf) continue
    const par = PARAMETROS.find((p) => p.busca.test(sem(c[idx.parametro])))
    if (!par) continue
    // 20/12: o arquivo real vem RESUMIDO: cada linha é um "campo" (ex.: amostras analisadas, amostras fora do padrão) e
    // o "valor" é a quantidade. Sem a coluna campo, cada linha é uma análise (formato antigo).
    let soma = 1, fora
    if (idx.campo >= 0) {
      const campo = sem(c[idx.campo])
      if (campos.size < 80) campos.set(`${par.id}: ${campo}`, (campos.get(`${par.id}: ${campo}`) || 0) + 1)
      const tipo = tipoCampo(campo, par.id)
      if (!tipo) continue
      const n = num(c[idx.resultado])
      if (n == null || n < 0) continue
      soma = n; fora = tipo === 'fora'
    } else {
      const v = sem(c[idx.resultado]), n = num(c[idx.resultado])
      fora = par.fora(v, n)
    }
    lidas++
    const cod = String(c[idx.ibge] || '').slice(0, 6)
    const cid = (cidades[cod] ||= { nome: idx.mun >= 0 ? c[idx.mun] : cod, total: 0, fora: 0, par: {} })
    const mes = idx.mes >= 0 ? String(c[idx.mes]).padStart(2, '0') : ''
    const p = (cid.par[par.id] ||= { total: 0, fora: 0 })
    for (const alvo of [cid, (meses[`${cod}|${mes}`] ||= { total: 0, fora: 0 }), p]) {
      if (idx.campo >= 0) { if (fora) alvo.fora += soma; else alvo.total += soma } else { alvo.total++; if (fora) alvo.fora++ }
    }
  }
  if (campos.size) console.log(`SISAGUA campos (${uf}): ${[...campos].map(([k, n]) => `${k} (${n})`).join(' · ').slice(0, 3000)}`)
  if (!cab) throw new Error('o arquivo do SISAGUA veio vazio')
  return { cidades, meses, lidas }
}

const pct = (f, t) => (t ? Math.round((f / t) * 1000) / 10 : null)
function resumir({ cidades, meses }, lugar, { ano, arquivo }) {
  const cod = String(lugar.codigo || '').slice(0, 6)
  const somar = (lista) => {
    const out = { total: 0, fora: 0, par: {} }
    for (const c of lista) {
      out.total += c.total; out.fora += c.fora
      for (const [k, p] of Object.entries(c.par)) { const o = (out.par[k] ||= { total: 0, fora: 0 }); o.total += p.total; o.fora += p.fora }
    }
    return out
  }
  const alvo = lugar.tipo === 'municipio' ? cidades[cod] || null : somar(Object.values(cidades))
  if (!alvo || !alvo.total) throw new Error(lugar.tipo === 'municipio' ? `o SISAGUA ${ano} não trouxe análises desta cidade` : `o SISAGUA ${ano} não trouxe análises do estado`)
  const parametros = PARAMETROS.map((p) => ({ id: p.id, nome: p.nome, amostras: (alvo.par[p.id] || {}).total || 0, fora: (alvo.par[p.id] || {}).fora || 0, fora_pct: pct((alvo.par[p.id] || {}).fora || 0, (alvo.par[p.id] || {}).total || 0) }))
  const ranking = Object.entries(cidades).map(([c, x]) => ({ codigo: c, nome: x.nome, amostras: x.total, fora_pct: pct(x.fora, x.total) })).filter((x) => x.amostras >= 30).sort((a, b) => b.fora_pct - a.fora_pct)
  const serie = Object.entries(meses).filter(([k]) => lugar.tipo !== 'municipio' || k.startsWith(`${cod}|`))
    .reduce((acc, [k, m]) => { const mes = k.split('|')[1]; const a = (acc[mes] ||= { mes, total: 0, fora: 0 }); a.total += m.total; a.fora += m.fora; return acc }, {})
  return {
    ano, amostras: alvo.total, fora: alvo.fora, fora_pct: pct(alvo.fora, alvo.total), parametros,
    meses: Object.values(serie).filter((m) => m.mes).sort((a, b) => a.mes.localeCompare(b.mes)).map((m) => ({ ...m, fora_pct: pct(m.fora, m.total) })),
    cidades_com_mais_problema: ranking.slice(0, 15), cidades_com_dado: Object.keys(cidades).length,
    posicao: lugar.tipo === 'municipio' ? ranking.findIndex((x) => x.codigo === cod) + 1 || null : null,
    arquivo, periodo_rotulo: `${ano} (análises informadas pela companhia de água)`, fonte: 'Ministério da Saúde, SISAGUA (controle mensal)',
  }
}

let linhasDe = async function* (url) { const s = await require('./pni').fluxoCsv({ url }); yield* readline.createInterface({ input: s.setEncoding('latin1'), crlfDelay: Infinity }) }
let arquivosDe = arquivos
function _paraTeste({ linhas, lista } = {}) { if (linhas) linhasDe = linhas; if (lista) arquivosDe = lista }

const LEITURA = 3 // sobe quando muda a forma de contar: o arquivo já lido é lido de novo (20/12: arquivo resumido)
const lidos = new Map()
async function coletarSisagua(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const lista = await arquivosDe()
  let erro = null
  for (const a of lista.slice(0, 2)) { // ano corrente pode estar vazio no começo do ano
    const chave = `${a.url}|${a.alterado}`
    if (antigo && antigo.arquivo === chave && antigo.ano === a.ano && antigo.leitura === LEITURA) return { ...antigo }
    try {
      const k = `${chave}|${lugar.uf}`
      if (!lidos.has(k)) { lidos.set(k, contar(linhasDe(a.url), lugar.uf)); setTimeout(() => lidos.delete(k), 30 * 60e3).unref() }
      const t = await lidos.get(k).catch((x) => { lidos.delete(k); throw x })
      if (!t.lidas) { erro = new Error(`o SISAGUA ${a.ano} não tem análises deste estado ainda`); continue }
      const r = { ...resumir(t, lugar, { ano: a.ano, arquivo: chave }), leitura: LEITURA }
      console.log(`SISAGUA ${lugar.nome} ${a.ano}: ${r.amostras} análises, ${r.fora} fora (${r.fora_pct}%) · ${r.parametros.map((p) => `${p.id} ${p.fora}/${p.amostras}`).join(', ')} · posição ${r.posicao || '-'} de ${r.cidades_com_dado}`)
      return r
    } catch (x) { erro = x; if (/colunas do SISAGUA/.test(x.message)) throw x }
  }
  throw erro || new Error('nenhum arquivo do SISAGUA lido')
}

module.exports = { coletarSisagua, contar, resumir, arquivos, tipoCampo, PARAMETROS, _paraTeste }
