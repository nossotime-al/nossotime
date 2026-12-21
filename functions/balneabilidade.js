/*
 * Mapa da gestão, Meio ambiente (20/12): balneabilidade das praias de Alagoas, pelo relatório semanal (REAB) do
 * laboratório do IMA-AL. A página do IMA lista os PDFs por uma chamada pública do próprio site (admin-ajax,
 * action=carregar_documentos, categoria balneabilidade-das-praias, com o nonce que vem na página). O robô lê os
 * relatórios mais novos (baixa, lê e apaga), tira de cada ponto a região (litoral sul, Maceió, litoral norte), o
 * local e se está própria ou imprópria para banho. Relatório já lido fica guardado na própria fonte.
 */
const { baixarLerApagar, pedacosDoPdf } = require('./robo-arquivos')

const PAGINA = 'https://www2.ima.al.gov.br/laboratorio/relatorios-de-balneabilidade/balneabilidade-de-praias/'
const AJAX = 'https://www2.ima.al.gov.br/wp-admin/admin-ajax.php'
const QUANTOS = 8 // semanas na série
const LEITURA = 1
const cab = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const espacos = (s) => s.split('').join('\\s*')
const CATEGORIA = new RegExp(`(${espacos('Imprópria')}|${espacos('Própria')})`, 'g')

/** Relatórios mais novos: [{ url, data, titulo }]. */
async function listar(buscar = fetch, quantos = QUANTOS) {
  const pg = await buscar(PAGINA, { signal: AbortSignal.timeout(60000), headers: cab })
  if (!pg.ok) throw new Error(`o site do IMA respondeu ${pg.status}`)
  const html = await pg.text()
  const nonce = (html.match(/documentos_vars\s*=\s*\{[^}]*"nonce":"([a-f0-9]+)"/) || [])[1]
  if (!nonce) throw new Error('a página do IMA mudou: sem a lista de documentos')
  const corpo = new URLSearchParams({ action: 'carregar_documentos', nonce, categoria: 'balneabilidade-das-praias', per_page: String(quantos), orderby: 'date', page: '1' })
  const r = await buscar(AJAX, { method: 'POST', body: corpo, signal: AbortSignal.timeout(60000), headers: { ...cab, 'Content-Type': 'application/x-www-form-urlencoded' } })
  if (!r.ok) throw new Error(`a lista do IMA respondeu ${r.status}`)
  const t = await r.text()
  const itens = [...t.matchAll(/<a href="([^"]+\.pdf)"[^>]*>([^<]+)<\/a>/gi)].map((m) => {
    const d = m[2].match(/(\d{2})\/(\d{2})\/(\d{4})/)
    return { url: m[1], titulo: m[2].trim(), data: d ? `${d[3]}-${d[2]}-${d[1]}` : null }
  }).filter((x) => new URL(x.url).hostname === 'www2.ima.al.gov.br')
  if (!itens.length) throw new Error('o IMA não listou relatórios de balneabilidade')
  return itens
}

function regiaoDe(texto) {
  const s = sem(texto)
  if (/praias de macei/.test(s)) return 'Maceió'
  if (/litoral sul/.test(s)) return 'Litoral sul'
  if (/litoral norte/.test(s)) return 'Litoral norte'
  return null
}

/** Pedaços do PDF → pontos. Função pura (testável). */
function lerPontos(pedacos) {
  const porPagina = new Map()
  for (const p of pedacos) { if (!porPagina.has(p.pagina)) porPagina.set(p.pagina, []); porPagina.get(p.pagina).push(p.s) }
  const pontos = []
  let numero = null, coleta = null
  for (const [, textos] of [...porPagina].sort((a, b) => a[0] - b[0])) {
    const tudo = textos.join(' ').replace(/\s+/g, ' ')
    const regiao = regiaoDe(tudo)
    if (!regiao) continue
    numero = numero || (tudo.match(/REAB N[ºo°]\/ANO:\s*(\d+\s*\/\s*\d{4})/) || [])[1] || null
    coleta = coleta || (tudo.match(/DATA DE COLETA\s*:?\s*(\d{2}\/\d{2}\/+\d{4})/) || [])[1] || null
    const corpo = tudo.replace(/^[\s\S]*?A\s*T\s*E\s*G\s*O\s*R\s*I\s*A/, '')
    let ini = 0
    for (const m of corpo.matchAll(CATEGORIA)) {
      const seg = corpo.slice(ini, m.index).trim()
      ini = m.index + m[0].length
      const p = seg.match(/^(\d{1,2}(?:\.\d{1,2})?)\s+([\s\S]+)$/)
      if (!p) continue
      const coord = p[2].search(/\d{1,2}\s*[°º]\s*\d/)
      const local = (coord > 0 ? p[2].slice(0, coord) : p[2]).replace(/[\s–-]+$/, '').replace(/\s+-\s*$/, '').replace(/\s+/g, ' ').trim()
      const chuva = /\bSim\b/.test(coord > 0 ? p[2].slice(coord) : '')
      pontos.push({ ponto: p[1], regiao, local, chuva, propria: !/^I/.test(m[0].replace(/\s/g, '')) })
    }
  }
  return { numero: numero ? numero.replace(/\s/g, '') : null, coleta: coleta ? coleta.replace(/\/+/g, '/') : null, pontos }
}

function contar(pontos, regiao) {
  const l = regiao ? pontos.filter((p) => p.regiao === regiao) : pontos
  return { pontos: l.length, improprios: l.filter((p) => !p.propria).length }
}

/** Resumo. Função pura (testável). */
function resumir(relatorios, cidade) {
  const [atual, ...antes] = relatorios
  const regiao = cidade && sem(cidade) === 'maceio' ? 'Maceió' : null
  const lista = regiao ? atual.pontos.filter((p) => p.regiao === regiao) : atual.pontos
  // há quantas semanas seguidas cada ponto está impróprio
  const seguidas = (p) => { let n = 0; for (const r of relatorios) { const x = r.pontos.find((y) => y.ponto === p.ponto); if (x && !x.propria) n++; else break } return n }
  return {
    numero: atual.numero, coleta: atual.coleta, data: atual.data,
    cidade: regiao ? contar(atual.pontos, regiao) : null,
    estado: contar(atual.pontos),
    regioes: ['Litoral sul', 'Maceió', 'Litoral norte'].map((r) => ({ nome: r, ...contar(atual.pontos, r) })),
    pontos: lista.map((p) => ({ ...p, semanas_impropria: p.propria ? 0 : seguidas(p) })),
    serie: relatorios.map((r) => ({ data: r.data, numero: r.numero, ...(regiao ? contar(r.pontos, regiao) : contar(r.pontos)) })).reverse(),
    so_maceio: !regiao && !!cidade,
    anteriores: antes.length,
  }
}

async function coletarBalneabilidade(lugar, { buscar = fetch, antigo } = {}) {
  if (!lugar || String(lugar.uf || '').toUpperCase() !== 'AL') throw new Error('o relatório do IMA só cobre as praias de Alagoas')
  const itens = await listar(buscar)
  const cache = (antigo && antigo.leitura === LEITURA && antigo.cache) || {}
  const novoCache = {}
  const relatorios = []
  for (const it of itens) {
    const chave = it.url.replace(/[.#$/[\]]/g, '_')
    let r = cache[chave]
    if (!r) {
      try {
        r = await baixarLerApagar({ fonte: 'reab_ima', url: it.url, buscar, tentativas: 4, ler: async (buf) => lerPontos(await pedacosDoPdf(buf)), resumo: (x) => `${x.pontos.length} pontos` })
      } catch (x) { if (!relatorios.length) throw x; continue } // relatório antigo que falha não derruba o atual
      if (r.pontos.length < 20) { if (!relatorios.length) throw new Error(`o relatório ${it.titulo} veio com só ${r.pontos.length} pontos (o formato pode ter mudado)`); continue }
      r = { ...r, data: it.data }
    }
    novoCache[chave] = r
    relatorios.push(r)
  }
  const res = resumir(relatorios, lugar.tipo === 'municipio' ? lugar.nome : null)
  const alvo = res.cidade || res.estado
  return {
    ...res,
    valor: alvo.improprios, unidade: 'pontos impróprios para banho',
    leitura: LEITURA, cache: novoCache,
    periodo_rotulo: `coleta de ${res.coleta || res.data} (REAB ${res.numero || ''})`,
    fonte: 'IMA-AL, laboratório, Relatório de Balneabilidade das Praias (REAB)',
    aviso: 'O IMA coleta a água toda semana. Imprópria quer dizer que a água passou do limite de bactérias da resolução Conama 274: não é indicado tomar banho naquele trecho.',
  }
}

module.exports = { coletarBalneabilidade, lerPontos, resumir, listar }
