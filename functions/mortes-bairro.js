/*
 * Item 4 da varredura de dados públicos (dono aprovou em 16/12): mortes violentas (CVLI: homicídio, feminicídio,
 * latrocínio, lesão corporal seguida de morte) por bairro, do Núcleo de Estatística e Análise Criminal da SSP-AL.
 * O Sinesp (página Segurança pública) só dá o total da cidade; a SSP-AL publica no portal de dados abertos de Alagoas
 * (dados.al.gov.br, catálogo CKAN, sem chave):
 *   - boletins mensais em PDF (conjunto "boletins-mensais-de-estatisticas-criminais-{ano}"), com o total do estado,
 *     a tabela de cada cidade ("CIDADE  ABRIL  JAN - ABR") e as tabelas por bairro de Maceió e de Arapiraca
 *     ("BAIRRO  ABRIL  JAN - ABR", agrupadas por AISP). Conferido no boletim de abril/2026 (65 CVLI no estado).
 *   - base de microdados 2012 a ago/2024 (planilha com cidade, bairro, data, hora, idade, sexo, arma). Parada em 2024;
 *     se o portal servir a planilha pela API de dados (datastore), o robô monta a série por bairro de cada ano.
 * O robô lê o boletim mais novo e o do mesmo mês do ano anterior (para comparar) e separa por bairro.
 * Prefeitura: a cidade e os bairros dela (quando o boletim traz bairros dessa cidade). Governo: o estado e as cidades.
 * Travas: portal fora do ar, nenhum boletim, PDF sem a tabela das cidades ou cliente fora do boletim = erro claro
 * (o último dado bom fica).
 */
const CKAN = 'https://dados.al.gov.br/catalogo/api/3/action'
const LINK = 'https://dados.al.gov.br/catalogo/dataset/?q=cvli'
const MICRODADOS = 'ef9ae791-c614-4148-9b81-2dcf54571fe2' // CVLI AL 01/2012 a 08/2024
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const MESES_BR = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

let buscar = (url, op) => fetch(url, op)
let hoje = () => new Date()
let lerPdf = lerPdfReal
/** Só para os testes: troca a internet, o relógio e o leitor de PDF por versões falsas. */
function _paraTeste({ fetch: f, agora, pdf } = {}) { if (f) buscar = f; if (agora) hoje = () => new Date(agora); if (pdf) lerPdf = pdf }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim()

async function ckan(acao, params) {
  const r = await buscar(`${CKAN}/${acao}?${new URLSearchParams(params)}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`Portal de dados de Alagoas respondeu ${r.status}`)
  const j = await r.json()
  if (!j || j.success !== true) return null
  return j.result
}

/** Mês do boletim pelo nome ou endereço ("BOLETIM MENSAL CVLI – ABRIL 2026", ".../boletim-mensal-cvli-setemrbo-2025.pdf"). */
function mesDoBoletim(r, anoConjunto) {
  const t = sem(`${r.name || ''} ${r.url || ''}`).replace(/SETEMRBO/g, 'SETEMBRO').replace(/MARCO/g, 'MARCO')
  if (!/CVLI/.test(t) || /ANUAL/.test(t)) return null
  const i = MESES.findIndex((m) => t.includes(m.toUpperCase()))
  if (i < 0) return null
  const ano = Number((t.match(/\b(20\d{2})\b/) || [])[1]) || anoConjunto
  return { ano, mes: i + 1, url: r.url, nome: r.name || '' }
}
/** Boletins de um ano (conjunto do CKAN), do mais novo para o mais velho. */
async function boletinsDoAno(ano) {
  const p = await ckan('package_show', { id: `boletins-mensais-de-estatisticas-criminais-${ano}` })
  if (!p || !Array.isArray(p.resources)) return []
  return p.resources.map((r) => mesDoBoletim(r, ano)).filter((b) => b && b.ano === ano && /^https:\/\/dados\.al\.gov\.br\//.test(b.url)).sort((a, b) => b.mes - a.mes)
}

/** Linhas de texto do PDF (itens agrupados pela altura na página). */
async function lerPdfReal(buf) {
  const { getDocumentProxy } = await import('unpdf')
  const doc = await getDocumentProxy(new Uint8Array(buf))
  const linhas = []
  for (let n = 1; n <= doc.numPages; n++) {
    const pg = await doc.getPage(n)
    const c = await pg.getTextContent()
    const porY = new Map()
    for (const it of c.items) {
      if (!it.str || !it.str.trim()) continue
      const y = Math.round(it.transform[5])
      const k = [...porY.keys()].find((v) => Math.abs(v - y) <= 2) ?? y
      ;(porY.get(k) || porY.set(k, []).get(k)).push({ x: it.transform[4], s: it.str })
    }
    for (const y of [...porY.keys()].sort((a, b) => b - a)) linhas.push(porY.get(y).sort((a, b) => a.x - b.x).map((i) => i.s.trim()).join(' ').replace(/\s+/g, ' '))
  }
  return linhas
}

/**
 * Lê as linhas do boletim: total do estado, tabela das cidades e tabelas de bairro (com a cidade e a AISP de cada uma).
 * Linha de tabela = "NOME  número  número" (mês e acumulado do ano).
 */
function lerBoletim(linhas) {
  const out = { estado: null, variacao: null, cidades: {}, bairros: {} }
  let tabela = null, cidade = null, aisp = null
  for (const bruta of linhas) {
    const l = String(bruta).replace(/\s+/g, ' ').trim()
    const L = sem(l)
    let m
    if (out.estado == null && (m = L.match(/TOTAL DE CVLI:?\s*(\d{1,4})/))) { out.estado = Number(m[1]); const v = l.match(/([-+]?\d+(?:,\d+)?)\s*%/); if (v) out.variacao = Number(v[1].replace(',', '.')) }
    if ((m = L.match(/^([A-Z ]+?) DETEM CERCA DE/))) { cidade = m[1].trim(); aisp = null }
    if ((m = L.match(/^(\d{1,2})\s*[ªAO°]\s*AISP\b/))) aisp = Number(m[1])
    if (/^BAIRRO\b.*\bJAN\s*-\s*[A-Z]{3}/.test(L)) { tabela = 'bairro'; continue }
    if (/^(CIDADE|MUNICIPIO)\b.*\bJAN\s*-\s*[A-Z]{3}/.test(L)) { tabela = 'cidade'; continue }
    if (/^(DOS |CVLI POR|ASPECTOS|MORTES EM|TOTAL GERAL)/.test(L)) { if (!/^TOTAL GERAL/.test(L)) tabela = null; continue }
    if (!tabela) continue
    // uma linha pode trazer duas tabelas lado a lado ("CRUZ DAS ALMAS 0 2 JACINTINHO 3 10"): lê cada par de números
    const U = l.toUpperCase()
    const pedacos = [...U.matchAll(/(\p{Lu}[\p{Lu} .'\-/()]*?[\p{Lu})])\s+(\d{1,4})\s+(\d{1,5})(?=\s|$)/gu)]
    if (!pedacos.length || pedacos.map((x) => x[0]).join(' ').replace(/\s+/g, ' ') !== U) continue
    for (const p of pedacos) {
      const nome = sem(p[1]), mostra = p[1].trim(), mes = Number(p[2]), ano = Number(p[3])
      if (/^TOTAL\b/.test(nome) || ano < mes) continue
      if (tabela === 'cidade') out.cidades[nome] = { nome: mostra, mes, ano: Math.max(ano, (out.cidades[nome] || {}).ano || 0) }
      else if (cidade) {
        const b = (out.bairros[cidade] ||= {})
        b[nome] = { nome: mostra, mes, ano, ...(aisp ? { aisp } : {}) }
      }
    }
  }
  return out
}

async function baixarBoletim(b) {
  const r = await buscar(b.url, { signal: AbortSignal.timeout(90000) })
  if (!r.ok) throw new Error(`Boletim de ${MESES_BR[b.mes - 1]}/${b.ano} respondeu ${r.status}`)
  const buf = Buffer.from(await r.arrayBuffer())
  if (buf.slice(0, 5).toString() !== '%PDF-') throw new Error(`O boletim de ${MESES_BR[b.mes - 1]}/${b.ano} não veio em PDF`)
  const lido = lerBoletim(await lerPdf(buf))
  if (!Object.keys(lido.cidades).length) throw new Error(`O boletim de ${MESES_BR[b.mes - 1]}/${b.ano} veio sem a tabela das cidades (o formato do PDF mudou)`)
  return lido
}

/** Série por bairro e ano da base de microdados (2012 a ago/2024), se o portal servir a planilha pela API de dados. */
async function historico(cidade) {
  try {
    const r = await ckan('datastore_search', { resource_id: MICRODADOS, filters: JSON.stringify({ 'CIDADE DO FATO': cidade }), fields: 'DATA DO FATO,BAIRRO DO FATO', limit: '32000' })
    if (!r || !Array.isArray(r.records) || !r.records.length) return null
    const anos = {}
    for (const x of r.records) {
      const ano = Number(String(x['DATA DO FATO'] || '').slice(0, 4))
      const bairro = sem(x['BAIRRO DO FATO'])
      if (!ano || !bairro) continue
      ;((anos[bairro] ||= {})[ano] = ((anos[bairro] || {})[ano] || 0) + 1)
    }
    return anos
  } catch { return null }
}

/**
 * lugar = { tipo: 'municipio' | 'estado', codigo, nome, uf }. Só Alagoas (a fonte é da SSP-AL).
 */
async function coletarMortesBairro(lugar) {
  if (String(lugar.uf || '').toUpperCase() !== 'AL') throw new Error('Mortes violentas por bairro: a fonte é da SSP de Alagoas, só vale para clientes de AL')
  const ano = hoje().getUTCFullYear()
  let lista = await boletinsDoAno(ano)
  if (!lista.length) lista = await boletinsDoAno(ano - 1)
  if (!lista.length) throw new Error('Não achei nenhum boletim mensal de CVLI no portal de dados de Alagoas')
  const atual = lista[0]
  const anterior = (await boletinsDoAno(atual.ano - 1)).find((b) => b.mes === atual.mes) || null
  const novo = await baixarBoletim(atual)
  const velho = anterior ? await baixarBoletim(anterior).catch(() => null) : null
  const rotulo = `${MESES_BR[atual.mes - 1]} de ${atual.ano}`
  const out = {
    ano: atual.ano, mes: atual.mes, mes_rotulo: rotulo, periodo_rotulo: `${rotulo} (e janeiro a ${MESES_BR[atual.mes - 1]})`,
    comparado_com: velho ? `${MESES_BR[atual.mes - 1]} de ${atual.ano - 1}` : null,
    estado: { mes: novo.estado, variacao: novo.variacao, mes_ano_passado: velho ? velho.estado : null },
    fonte: 'SSP-AL, Núcleo de Estatística e Análise Criminal (boletim mensal de CVLI)', link: LINK, boletim: atual.url,
    aviso: 'CVLI = mortes violentas intencionais (homicídio, feminicídio, latrocínio e lesão corporal seguida de morte), contadas pelas vítimas. Números do boletim mensal da SSP-AL; o mês pode ser revisto no boletim seguinte.',
  }
  const cidades = Object.entries(novo.cidades).map(([nome, v]) => {
    const a = velho && velho.cidades[nome]
    return { chave: nome, nome: v.nome || nome, mes: v.mes, ano: v.ano, mes_ano_passado: a ? a.mes : null, ano_ano_passado: a ? a.ano : null }
  }).sort((a, b) => b.ano - a.ano || b.mes - a.mes)
  if (lugar.tipo === 'estado') {
    out.cidades = cidades
    out.valor = novo.estado ?? cidades.reduce((t, c) => t + c.mes, 0)
  } else {
    const alvo = sem(lugar.nome)
    const c = cidades.find((x) => x.chave === alvo)
    if (!c) throw new Error(`${lugar.nome} não aparece no boletim de CVLI de ${rotulo}`)
    out.cidade = c
    out.valor = c.mes
  }
  // bairros: da cidade do cliente (prefeitura) ou de todas as cidades com bairro no boletim (governo)
  const cidadesComBairro = lugar.tipo === 'estado' ? Object.keys(novo.bairros) : Object.keys(novo.bairros).filter((k) => k === sem(lugar.nome))
  out.bairros = {}
  for (const cid of cidadesComBairro) {
    const velhos = (velho && velho.bairros[cid]) || {}
    out.bairros[cid] = Object.entries(novo.bairros[cid]).map(([nome, v]) => ({ nome: v.nome || nome, mes: v.mes, ano: v.ano, aisp: v.aisp || null,
      mes_ano_passado: velhos[nome] ? velhos[nome].mes : null, ano_ano_passado: velhos[nome] ? velhos[nome].ano : null }))
      .sort((a, b) => b.ano - a.ano || b.mes - a.mes)
  }
  if (lugar.tipo !== 'estado' && !Object.keys(out.bairros).length) out.sem_bairro = `O boletim da SSP-AL não separa ${lugar.nome} por bairro (só Maceió e Arapiraca).`
  const h = lugar.tipo === 'estado' ? null : await historico(sem(lugar.nome))
  if (h) out.historico = { ate: 'agosto de 2024', bairros: h }
  return out
}

module.exports = { coletarMortesBairro, lerBoletim, lerPdfReal, mesDoBoletim, LINK, MESES_BR, _paraTeste }
