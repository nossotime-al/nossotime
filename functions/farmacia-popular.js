/*
 * Mapa da gestão, Saúde (21/12): Farmácia Popular do Brasil, pelo boletim mensal em PDF do Ministério da Saúde
 * (www.gov.br/saude/.../farmacia-popular/publicacoes). O boletim só abre por estado: pessoas atendidas por ano no
 * programa e, no Dignidade Menstrual, pessoas, absorventes e repasse. O robô de arquivos baixa o PDF, lê as tabelas pela
 * posição do texto e apaga. Boletim só com imagem (sem texto, como o de nov/2026): usa o anterior que tem texto.
 * Pessoas atendidas por mil habitantes com a população do IBGE (SIDRA 6579), para comparar os estados.
 */
const PUBLICACOES = 'https://www.gov.br/saude/pt-br/composicao/sectics/farmacia-popular/publicacoes'
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const UFS = ['AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE', 'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO']
const COD_UF = { RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17, MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29, MG: 31, ES: 32, RJ: 33, SP: 35, PR: 41, SC: 42, RS: 43, MS: 50, MT: 51, GO: 52, DF: 53 }
const LEITURA = 1
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const num = (t) => { const n = Number(String(t || '').replace(/[R$\s.]/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }

/** Boletins da página de publicações, do mais novo para o mais velho: [{ url, ano, mes }]. */
function listarBoletins(html) {
  const vistos = new Map()
  for (const m of String(html).matchAll(/href="([^"]*\/publicacoes\/(boletim[^"/]*?\.pdf))(?:\/view)?"/gi)) {
    const nome = sem(m[2]).replace(/-/g, ' ')
    const ano = Number((nome.match(/(20\d{2})/) || [])[1])
    const mes = MESES.findIndex((x) => nome.includes(x)) + 1
    if (!ano || !mes) continue
    const url = m[1].replace(/\/view$/, '')
    vistos.set(url, { url, ano, mes })
  }
  return [...vistos.values()].sort((a, b) => b.ano - a.ano || b.mes - a.mes)
}

/** Linhas de uma página: pedaços agrupados pela altura, da esquerda para a direita. */
function linhasDaPagina(pedacos) {
  const g = new Map()
  for (const p of pedacos) { const y = Math.round(p.y / 3) * 3; if (!g.has(y)) g.set(y, []); g.get(y).push(p) }
  return [...g.entries()].sort((a, b) => b[0] - a[0]).map(([y, ps]) => ({ y, ps: ps.sort((a, b) => a.x - b.x) }))
}

/** Tabela "estado × ano" da página: { anos, porUf: { AL: { 2026: n, ... } } }. */
function tabelaPorEstado(pedacos) {
  const linhas = linhasDaPagina(pedacos)
  const cab = linhas.find((l) => l.ps.filter((p) => /^20\d{2}$/.test(p.s.trim())).length >= 3)
  if (!cab) return null
  const anos = cab.ps.filter((p) => /^20\d{2}$/.test(p.s.trim())).map((p) => ({ ano: Number(p.s), x: p.x }))
  const porUf = {}
  for (const l of linhas) {
    const uf = l.ps[0] && l.ps[0].s.trim()
    if (!UFS.includes(uf)) continue
    const vals = l.ps.slice(1).map((p) => ({ v: num(p.s), x: p.x })).filter((p) => p.v != null)
    if (!vals.length) continue
    const linha = {}
    for (const v of vals) {
      // valor vai para o ano de coluna mais próxima (números alinhados à direita do ano)
      const a = anos.reduce((m, c) => (Math.abs(c.x - v.x) < Math.abs(m.x - v.x) ? c : m), anos[0])
      linha[a.ano] = v.v
    }
    porUf[uf] = linha
  }
  return Object.keys(porUf).length >= 20 ? { anos: anos.map((a) => a.ano), porUf } : null
}

/** Lê o boletim: acha cada tabela pelo título da página. */
function lerBoletim(pedacos) {
  const paginas = new Map()
  for (const p of pedacos) { if (!paginas.has(p.pagina)) paginas.set(p.pagina, []); paginas.get(p.pagina).push(p) }
  const out = { programa: null, dignidade: {} }
  let resumo = ''
  for (const [n, ps] of [...paginas.entries()].sort((a, b) => a[0] - b[0])) {
    const texto = sem(ps.map((p) => p.s).join(' '))
    if (n === 1) resumo = ps.map((p) => p.s).join(' ')
    const dign = /dignidade menstrual/.test(texto)
    let chave = null
    if (/pessoas atendidas (por )?regiao e estado/.test(texto)) chave = dign ? 'pessoas' : 'programa'
    else if (dign && /itens disponibilizados por regiao e estado/.test(texto)) chave = 'itens'
    else if (dign && /valor de repasse por regiao e estado/.test(texto)) chave = 'repasse'
    if (!chave) continue
    const t = tabelaPorEstado(ps)
    if (!t) continue
    if (chave === 'programa') { if (!out.programa) out.programa = t } else if (!out.dignidade[chave]) out.dignidade[chave] = t
  }
  const r = resumo.replace(/\s+/g, ' ')
  const pega = (re) => { const m = r.match(re); return m ? num(m[1]) : null }
  out.brasil = {
    farmacias: pega(/rede de\s*([\d.]+)\s*farm/i), pessoas_mes: pega(/atendeu\s*([\d.]+)\s*pessoas/i),
    repasse_mes: pega(/repasse alcan[cç]ou\s*(R\$\s*[\d.,]+)/i), municipios: pega(/atingiu\s*([\d.]+)\s*munic/i),
  }
  const ref = r.match(/(janeiro|fevereiro|mar[cç]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)\s*(?:\/|de)\s*(20\d{2})/i)
  out.referencia = ref ? `${ref[1].toLowerCase()} de ${ref[2]}` : null
  return out
}

async function populacaoUfs() {
  const r = await fetch('https://servicodados.ibge.gov.br/api/v3/agregados/6579/periodos/-1/variaveis/9324?localidades=N3[all]', { signal: AbortSignal.timeout(60000) })
  if (!r.ok) return {}
  const j = await r.json()
  const out = {}
  for (const s of (((j[0] || {}).resultados || [])[0] || {}).series || []) {
    const v = Object.values(s.serie || {})[0]
    const uf = Object.keys(COD_UF).find((k) => String(COD_UF[k]) === String(s.localidade.id))
    if (uf && Number(v) > 0) out[uf] = Number(v)
  }
  return out
}

function resumir(lido, uf, pop) {
  const p = lido.programa
  const anoAtual = Math.max(...p.anos)
  const eu = p.porUf[uf] || {}
  const porMil = Object.entries(p.porUf).filter(([u, l]) => l[anoAtual] != null && pop[u]).map(([u, l]) => ({ uf: u, v: Math.round((10000 * l[anoAtual]) / pop[u]) / 10 }))
  porMil.sort((a, b) => b.v - a.v)
  const regiao = String(COD_UF[uf] || '').slice(0, 1)
  const vizinhos = porMil.filter((x) => String(COD_UF[x.uf]).slice(0, 1) === regiao)
  const d = lido.dignidade
  return {
    ano: anoAtual,
    pessoas: eu[anoAtual] ?? null,
    serie: p.anos.slice().sort().map((a) => ({ ano: a, pessoas: eu[a] ?? null })),
    por_mil: (porMil.find((x) => x.uf === uf) || {}).v ?? null,
    posicao: porMil.findIndex((x) => x.uf === uf) + 1 || null, de: porMil.length,
    regiao: vizinhos,
    dignidade: d.pessoas ? {
      ano: Math.max(...d.pessoas.anos),
      pessoas: (d.pessoas.porUf[uf] || {})[Math.max(...d.pessoas.anos)] ?? null,
      absorventes: d.itens ? (d.itens.porUf[uf] || {})[Math.max(...d.itens.anos)] ?? null : null,
      repasse: d.repasse ? (d.repasse.porUf[uf] || {})[Math.max(...d.repasse.anos)] ?? null : null,
      antes: (d.pessoas.porUf[uf] || {})[Math.max(...d.pessoas.anos) - 1] ?? null,
    } : null,
  }
}

async function coletarFarmaciaPopular(lugar, { antigo } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const r = await fetch(PUBLICACOES, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`a página do Farmácia Popular respondeu ${r.status}`)
  const lista = listarBoletins(await r.text())
  if (!lista.length) throw new Error('não achei boletim na página do Farmácia Popular')
  const { baixarLerApagar, pedacosDoPdf } = require('./robo-arquivos')
  let lido = null, usado = null, pulados = []
  for (const b of lista.slice(0, 4)) {
    if (antigo && antigo.boletim === b.url && antigo.leitura === LEITURA && antigo.local) return { ...antigo }
    const x = await baixarLerApagar({ fonte: 'farmacia_popular', url: b.url, ler: async (buf) => lerBoletim(await pedacosDoPdf(buf)) }).catch(() => null)
    if (x && x.programa) { lido = x; usado = b; break }
    pulados.push(`${MESES[b.mes - 1]}/${b.ano}`)
  }
  if (!lido) throw new Error(`os últimos boletins do Farmácia Popular não têm a tabela por estado em texto (${pulados.join(', ')})`)
  const pop = await populacaoUfs().catch(() => ({}))
  const local = resumir(lido, lugar.uf, pop)
  if (local.pessoas == null) throw new Error(`o boletim não trouxe ${lugar.uf}`)
  return {
    valor: local.pessoas, unidade: 'pessoas', ano: local.ano, boletim: usado.url, leitura: LEITURA, uf: lugar.uf, local, brasil: lido.brasil,
    fonte: 'Ministério da Saúde, boletim do Farmácia Popular', periodo_rotulo: `${local.ano} até ${lido.referencia || `${MESES[usado.mes - 1]} de ${usado.ano}`}`,
    rotulo: `Farmácia Popular em ${lugar.uf}`,
    ...(lugar.tipo === 'municipio' ? { aviso: 'O boletim do Ministério só traz os números por estado; não há por cidade.' } : {}),
    ...(pulados.length ? { aviso_boletim: `O boletim de ${pulados.join(', ')} saiu só como imagem; os números são do anterior.` } : {}),
  }
}

module.exports = { coletarFarmaciaPopular, listarBoletins, tabelaPorEstado, lerBoletim, resumir }
