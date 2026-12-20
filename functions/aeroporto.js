/*
 * Mapa da gestão, Economia e Turismo (20/12): passageiros, voos e carga dos aeroportos do estado, pelos Dados
 * Estatísticos do Transporte Aéreo da ANAC (sistemas.anac.gov.br/dadosabertos, sem chave): um CSV só (~360 MB, desde
 * 2000, atualizado todo mês), uma linha por empresa, mês, origem e destino. Lido em fluxo, sem gravar em disco.
 * Passageiros do aeroporto = embarcados (linhas em que ele é a origem) + desembarcados (destino), pagos + grátis.
 * Voos = decolagens (só como origem). Carga = paga + grátis + correio, nos dois sentidos.
 * O aeroporto que serve a capital pode ficar em outra cidade (o de Maceió fica em Rio Largo): Prefeitura e Governo
 * veem os aeroportos do estado, com o principal em destaque.
 */
const { StringDecoder } = require('string_decoder')

const URL_CSV = 'https://sistemas.anac.gov.br/dadosabertos/Voos%20e%20opera%C3%A7%C3%B5es%20a%C3%A9reas/Dados%20Estat%C3%ADsticos%20do%20Transporte%20A%C3%A9reo/Dados_Estatisticos.csv'
const LINK = 'https://www.gov.br/anac/pt-br/assuntos/dados-e-estatisticas/dados-estatisticos'
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const ANO_INICIAL = 2015
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|[\s(/-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())
const int = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }

/** Divide uma linha ";" com aspas. */
function partir(l) {
  const out = []; let cur = '', q = false
  for (const ch of l) {
    if (ch === '"') q = !q
    else if (ch === ';' && !q) { out.push(cur); cur = '' } else cur += ch
  }
  out.push(cur)
  return out
}

/** Acumulador: aeroporto → { nome, meses: { AAAAMM: { pax, dom, int, voos, carga } }, destinos12: {}, empresas12: {} }. */
function novoAcumulador(uf) { return { uf, aeroportos: {}, ultimo: '' } }
function somarLinha(acc, c, ix, desde12) {
  const ano = c[ix.ANO], mes = String(c[ix.MES] || '').padStart(2, '0')
  if (!ano || Number(ano) < ANO_INICIAL) return
  const am = ano + mes
  const pax = int(c[ix.PASSAGEIROS_PAGOS]) + int(c[ix.PASSAGEIROS_GRATIS])
  const carga = int(c[ix.CARGA_PAGA_KG]) + int(c[ix.CARGA_GRATIS_KG]) + int(c[ix.CORREIO_KG])
  const intl = /INTERNACIONAL/i.test(c[ix.NATUREZA] || '')
  for (const lado of ['ORIGEM', 'DESTINO']) {
    if (c[ix[`AEROPORTO_DE_${lado}_UF`]] !== acc.uf) continue
    const sig = c[ix[`AEROPORTO_DE_${lado}_SIGLA`]]
    if (!sig) continue
    const a = (acc.aeroportos[sig] ||= { sigla: sig, nome: c[ix[`AEROPORTO_DE_${lado}_NOME`]], meses: {}, destinos12: {}, empresas12: {} })
    const m = (a.meses[am] ||= { pax: 0, dom: 0, int: 0, voos: 0, carga: 0 })
    m.pax += pax; m[intl ? 'int' : 'dom'] += pax; m.carga += carga
    if (lado === 'ORIGEM') m.voos += int(c[ix.DECOLAGENS])
    if (am > acc.ultimo && pax > 0) acc.ultimo = am
    if (am >= desde12 && pax > 0) {
      if (lado === 'ORIGEM') { const d = titulo(c[ix.AEROPORTO_DE_DESTINO_NOME]) + (c[ix.AEROPORTO_DE_DESTINO_UF] ? ` (${c[ix.AEROPORTO_DE_DESTINO_UF]})` : ''); a.destinos12[d] = (a.destinos12[d] || 0) + pax }
      const e = titulo(c[ix.EMPRESA_NOME]); a.empresas12[e] = (a.empresas12[e] || 0) + pax
    }
  }
}

/** Lê o CSV em pedaços (fluxo) e acumula os aeroportos da UF. */
async function lerFluxo(pedacos, uf, desde12) {
  const acc = novoAcumulador(uf)
  const dec = new StringDecoder('utf8')
  let resto = '', ix = null
  const linha = (l) => {
    const s = l.replace(/\r$/, '').replace(/^\uFEFF/, '')
    if (!s) return
    if (!ix) { if (!/"ANO"/.test(s)) return; ix = Object.fromEntries(partir(s).map((k, i) => [k.trim(), i])); return }
    if (!s.includes(`"${uf}"`)) return
    somarLinha(acc, partir(s), ix, desde12)
  }
  for await (const p of pedacos) {
    resto += dec.write(p)
    let i
    while ((i = resto.indexOf('\n')) >= 0) { linha(resto.slice(0, i)); resto = resto.slice(i + 1) }
  }
  linha(resto + dec.end())
  if (!ix) throw new Error('O arquivo da ANAC veio sem cabeçalho (o formato pode ter mudado)')
  return acc
}

const top = (o, k = 8) => Object.entries(o).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n).slice(0, k)
/** Resumo de um aeroporto até o mês `ultimo` (AAAAMM). */
function resumir(a, ultimo) {
  const ano = Number(ultimo.slice(0, 4)), mes = Number(ultimo.slice(4))
  const soma = (filtro) => Object.entries(a.meses).filter(([k]) => filtro(k)).reduce((t, [, m]) => ({ pax: t.pax + m.pax, dom: t.dom + m.dom, int: t.int + m.int, voos: t.voos + m.voos, carga: t.carga + m.carga }), { pax: 0, dom: 0, int: 0, voos: 0, carga: 0 })
  const noAno = soma((k) => Number(k.slice(0, 4)) === ano && Number(k.slice(4)) <= mes)
  const antes = soma((k) => Number(k.slice(0, 4)) === ano - 1 && Number(k.slice(4)) <= mes)
  const anos = {}
  for (const [k, m] of Object.entries(a.meses)) { const y = Number(k.slice(0, 4)); if (y < ano) anos[y] = (anos[y] || 0) + m.pax }
  return {
    sigla: a.sigla, nome: titulo(a.nome), no_ano: noAno, mesmo_periodo_anterior: antes,
    variacao: antes.pax ? Math.round(((noAno.pax - antes.pax) / antes.pax) * 1000) / 10 : null,
    por_mes: Array.from({ length: mes }, (_, i) => { const m = a.meses[`${ano}${String(i + 1).padStart(2, '0')}`] || { pax: 0 }; const p = a.meses[`${ano - 1}${String(i + 1).padStart(2, '0')}`] || { pax: 0 }; return { mes: MESES[i], pax: m.pax, ano_anterior: p.pax } }),
    serie: Object.entries(anos).map(([y, pax]) => ({ ano: Number(y), pax })).sort((x, y) => x.ano - y.ano),
    destinos: top(a.destinos12), empresas: top(a.empresas12, 6),
  }
}

async function coletarAeroporto(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const uf = lugar.uf || UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - 13, 1)
  const desde12 = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`
  let acc = null, erro = null
  for (let i = 0; i < 3 && !acc; i++) {
    try {
      const r = await buscar(URL_CSV, { signal: AbortSignal.timeout(1500000) })
      if (!r.ok) throw new Error(`ANAC respondeu ${r.status}`)
      acc = await lerFluxo(r.body, uf, desde12)
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 10000 * (i + 1))) }
  }
  if (!acc) throw erro
  const lista = Object.values(acc.aeroportos).map((a) => resumir(a, acc.ultimo)).filter((a) => a.no_ano.pax > 0 || a.serie.some((s) => s.pax > 0)).sort((x, y) => y.no_ano.pax - x.no_ano.pax)
  if (!lista.length) throw new Error('A ANAC não trouxe voos comerciais para os aeroportos deste estado')
  const p = lista[0]
  const ano = Number(acc.ultimo.slice(0, 4)), mes = Number(acc.ultimo.slice(4))
  const ate = `janeiro a ${MESES[mes - 1]} de ${ano}`
  return {
    valor: p.no_ano.pax, unidade: `passageiros no aeroporto ${p.sigla} no ano`, ano, ate_mes: mes, ate_rotulo: ate, fonte: 'ANAC · Dados Estatísticos do Transporte Aéreo', link: LINK,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade', principal: p, outros: lista.slice(1, 6).map((a) => ({ sigla: a.sigla, nome: a.nome, pax: a.no_ano.pax, variacao: a.variacao })),
    periodo_rotulo: `${ate} (comparado com os mesmos meses de ${ano - 1}) · aeroportos de ${uf}`,
    aviso: 'Passageiros somam quem embarcou e quem desembarcou no aeroporto, em voos regulares e não regulares. Os destinos e as empresas são dos últimos 12 meses. A ANAC publica com cerca de um mês de atraso.',
  }
}

module.exports = { coletarAeroporto, lerFluxo, resumir, partir }
