/*
 * Mapa da gestão, Agricultura (20/12): preços agrícolas e safra de cana pela Conab (Portal de Informações,
 * portaldeinformacoes.conab.gov.br/downloads/arquivos, arquivos .txt abertos, ";" e latin-1, atualizados pela Conab):
 *   - PrecosMensalMunicipio.txt (prefeitura) ou PrecosMensalUF.txt (governo): preço por produto, classificação e nível
 *     de comercialização (varejo, atacado, preço recebido pelo produtor), por mês;
 *   - SerieHistoricaCana.txt e LevantamentoCana.txt: área, cana moída, açúcar e etanol do estado por safra e a
 *     previsão do levantamento mais novo da safra em curso (só existe por estado; a prefeitura vê o do estado).
 * Robô de arquivos: baixa, lê e apaga (regra do dono).
 */
const { baixarLerApagar } = require('./robo-arquivos')

const BASE = 'https://portaldeinformacoes.conab.gov.br/downloads/arquivos/'
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
/** "2,41" ou "19675.8" ou "1.234,5" → número. */
function num(s) {
  const t = String(s ?? '').trim()
  if (!t) return null
  const v = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t)
  return Number.isFinite(v) ? v : null
}
const r2 = (v) => (v == null ? null : Math.round(v * 100) / 100)
const pct = (a, b) => (a == null || !b ? null : Math.round(((a - b) / b) * 1000) / 10)
const bonito = (s) => String(s || '').trim().toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase())
// "Preço pago pelo produtor" é insumo (adubo, defensivo): fica de fora; "recebido p/ produtor" é o que ele vende.
const NIVEL = (s) => { const t = String(s || '').toUpperCase(); return /VAREJO/.test(t) ? 'varejo' : /ATACADO/.test(t) ? 'atacado' : /PAGO PELO PRODUTOR/.test(t) ? 'insumo' : /PRODUTOR/.test(t) ? 'produtor' : 'outro' }
// Variação maior que 150% (ou queda maior que 70%) em poucos meses é troca de unidade na pesquisa, não preço: não mostra.
const plausivel = (v) => (v == null || v > 150 || v < -70 ? null : v)

/** Texto ";" com cabeçalho → objetos (campos sem os espaços de preenchimento). */
function lerTxt(texto) {
  const linhas = String(texto).split(/\r?\n/).filter((l) => l.trim())
  const cab = (linhas.shift() || '').split(';').map((c) => c.trim())
  return linhas.map((l) => { const c = l.split(';'); const o = {}; cab.forEach((k, i) => { o[k] = (c[i] ?? '').trim() }); return o })
}

/** Preços do lugar: por produto/classificação/nível, último mês, mês anterior e o mesmo mês do ano anterior (ou o mais antigo). */
function resumirPrecos(rows, lugar) {
  const estado = lugar.tipo === 'estado'
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const meus = rows.filter((r) => (estado ? r.uf === uf : String(r.cod_ibge).slice(0, 7) === String(lugar.codigo).slice(0, 7)))
  const series = {}
  for (const r of meus) {
    const v = num(r.valor_produto_kg), ano = Number(r.ano), mes = Number(r.mes)
    if (v == null || !ano || !mes) continue
    const nivel = NIVEL(r.dsc_nivel_comercializacao)
    if (nivel === 'insumo' || nivel === 'outro') continue
    const k = `${r.produto}|${r.classificao_produto}|${nivel}`
    const s = (series[k] = series[k] || { produto: bonito(r.produto), classificacao: /N.O INFORMADO/i.test(r.classificao_produto) ? '' : bonito(r.classificao_produto), nivel, meses: {} })
    s.meses[ano * 100 + mes] = v
  }
  let ultimo = 0
  for (const s of Object.values(series)) for (const m of Object.keys(s.meses)) ultimo = Math.max(ultimo, Number(m))
  const itens = []
  for (const s of Object.values(series)) {
    const ms = Object.keys(s.meses).map(Number).sort((a, b) => a - b)
    const fim = ms[ms.length - 1]
    if (!fim || fim < ultimo - 2) continue // produto que parou de ser pesquisado
    const antes = ms.filter((m) => m < fim)
    const mesAnt = antes[antes.length - 1] || null
    const anoAnt = s.meses[fim - 100] != null ? fim - 100 : antes[0] || null
    itens.push({
      produto: s.produto, classificacao: s.classificacao, nivel: s.nivel, mes: fim, valor: r2(s.meses[fim]),
      mes_anterior: mesAnt, var_mes: mesAnt ? plausivel(pct(s.meses[fim], s.meses[mesAnt])) : null,
      base: anoAnt, var_base: anoAnt ? plausivel(pct(s.meses[fim], s.meses[anoAnt])) : null, n: ms.length,
    })
  }
  // Um item por produto e nível: a classificação com mais meses pesquisados (carne bovina tem vários cortes).
  const porProduto = {}
  for (const i of itens) { const k = `${i.produto}|${i.nivel}`; if (!porProduto[k] || i.n > porProduto[k].n) porProduto[k] = i }
  const unicos = Object.values(porProduto).map(({ n, ...i }) => i)
  const ord = (l) => l.sort((a, b) => a.produto.localeCompare(b.produto, 'pt-BR'))
  return {
    ultimo_mes: ultimo || null,
    varejo: ord(unicos.filter((i) => i.nivel === 'varejo')),
    produtor: ord(unicos.filter((i) => i.nivel === 'produtor')),
    atacado: ord(unicos.filter((i) => i.nivel === 'atacado')),
  }
}

/** Cana do estado: últimas safras (série histórica) e o levantamento mais novo. */
function resumirCana(serie, levantamentos, uf) {
  const s = serie.filter((r) => r.uf === uf).map((r) => ({
    safra: r.ano_agricola, area_mil_ha: num(r.area_plantada_mil_ha), cana_mil_t: num(r.producao_mil_t), acucar_mil_t: num(r.producao_acucar_mil_t),
    etanol_mil_l: num(r.producao_etanol_total_mil_l), atr_kg_t: num(r.produtcao_atr_kg_t),
  })).sort((a, b) => a.safra.localeCompare(b.safra)).slice(-10)
  const lev = levantamentos.filter((r) => r.uf === uf).sort((a, b) => a.ano_agricola.localeCompare(b.ano_agricola) || Number(a.id_levantamento) - Number(b.id_levantamento))
  const ult = lev[lev.length - 1]
  return {
    serie: s,
    levantamento: ult ? { safra: ult.ano_agricola, numero: Number(ult.id_levantamento), cana_mil_t: num(ult.producao_mil_t), acucar_mil_t: num(ult.producao_acucar_mil_t), etanol_mil_l: num(ult.producao_etanol_total_mil_l), area_mil_ha: num(ult.area_plantada_mil_ha) } : null,
  }
}

const baixarTxt = (nome, ler, buscar) => baixarLerApagar({ fonte: 'conab_agro', url: BASE + nome, buscar, tentativas: 5, ler: (buf) => ler(lerTxt(buf.toString('latin1'))), resumo: () => nome })

async function coletarConab(lugar, { buscar = fetch } = {}) {
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)] || lugar.uf
  const estado = lugar.tipo === 'estado'
  const precos = await baixarTxt(estado ? 'PrecosMensalUF.txt' : 'PrecosMensalMunicipio.txt', (rows) => resumirPrecos(rows, lugar), buscar)
  const serie = await baixarTxt('SerieHistoricaCana.txt', (rows) => rows, buscar).catch(() => [])
  const levs = await baixarTxt('LevantamentoCana.txt', (rows) => rows, buscar).catch(() => [])
  const cana = resumirCana(serie, levs, uf)
  if (!precos.ultimo_mes && !cana.serie.length) throw new Error('A Conab não trouxe preços nem safra para o lugar')
  const ano = precos.ultimo_mes ? Math.floor(precos.ultimo_mes / 100) : null
  const mes = precos.ultimo_mes ? precos.ultimo_mes % 100 : null
  return {
    precos,
    cana,
    uf,
    valor: precos.varejo.length + precos.produtor.length + precos.atacado.length,
    unidade: 'produtos com preço',
    ano,
    fonte: 'Conab, Portal de Informações',
    periodo_rotulo: mes ? `preços de ${String(mes).padStart(2, '0')}/${ano} · cana safra ${cana.levantamento?.safra || cana.serie[cana.serie.length - 1]?.safra || ''}` : `cana safra ${cana.levantamento?.safra || ''}`,
    aviso: estado ? null : 'A safra de cana a Conab só publica por estado: o quadro mostra a de ' + uf + '.',
  }
}

module.exports = { coletarConab, lerTxt, resumirPrecos, resumirCana, num }
