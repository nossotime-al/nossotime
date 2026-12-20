/*
 * IPS Brasil (Índice de Progresso Social, Imazon e parceiros), mapa da gestão, 20/12.
 * Dono 20/12 ("Claro que quero"): não há planilha aberta; o robô acha o relatório geral mais novo em
 * ipsbrasil.org.br/relatorios, baixa o PDF (robô de arquivos: baixa, lê e apaga) e lê três quadros:
 *  - Quadro 3: nota média do Brasil (coluna "Brasil") e de cada um dos 9 grupos;
 *  - Quadro 5: nota, posição e grupo das 27 capitais;
 *  - Quadro 11: nota e posição dos 27 estados.
 * A nota de cada cidade que não é capital não sai no relatório: o painel aponta para a ficha oficial da cidade.
 * O relatório avisa que 2024, 2025 e 2026 não são estritamente comparáveis (mudaram os indicadores): sem comparação de ano.
 */
const SITE = 'https://ipsbrasil.org.br'
const UF_NOME = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo',
  GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná',
  PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima',
  SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const REGIAO = { AC: 'Norte', AP: 'Norte', AM: 'Norte', PA: 'Norte', RO: 'Norte', RR: 'Norte', TO: 'Norte',
  AL: 'Nordeste', BA: 'Nordeste', CE: 'Nordeste', MA: 'Nordeste', PB: 'Nordeste', PE: 'Nordeste', PI: 'Nordeste', RN: 'Nordeste', SE: 'Nordeste',
  DF: 'Centro-Oeste', GO: 'Centro-Oeste', MT: 'Centro-Oeste', MS: 'Centro-Oeste', ES: 'Sudeste', MG: 'Sudeste', RJ: 'Sudeste', SP: 'Sudeste',
  PR: 'Sul', RS: 'Sul', SC: 'Sul' }
const semAcento = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const num = (s) => { const v = Number(String(s).replace(/\./g, '').replace(',', '.')); return Number.isFinite(v) ? v : null }

/** Relatório geral em português mais novo da página de relatórios (nunca o metodológico nem o em inglês). */
function acharRelatorio(html) {
  const achados = []
  for (const m of String(html).matchAll(/\/relatorios\/download\/([^"'<>\s]+?\.pdf)/gi)) {
    const nome = decodeURIComponent(m[1])
    const ano = Number((nome.match(/IPS[ _-]?Brasil[ _-]?(\d{4})/i) || [])[1])
    if (!ano || !/geral/i.test(nome) || /metodol|_EN|english|ingles/i.test(nome)) continue
    achados.push({ ano, nome, url: `${SITE}/relatorios/download/${m[1].replace(/ /g, '%20')}` })
  }
  achados.sort((a, b) => b.ano - a.ano)
  return achados[0] || null
}

/** Linhas de cada página: pedaços na mesma altura (3 pontos de folga), da esquerda para a direita, separados por " | ". */
function linhasPorPagina(pedacos) {
  const pags = new Map()
  for (const p of pedacos) {
    if (!pags.has(p.pagina)) pags.set(p.pagina, new Map())
    const porY = pags.get(p.pagina)
    const y = Math.round(p.y / 3) * 3
    if (!porY.has(y)) porY.set(y, [])
    porY.get(y).push(p)
  }
  return [...pags.entries()].sort((a, b) => a[0] - b[0]).map(([pagina, porY]) => ({
    pagina,
    linhas: [...porY.keys()].sort((a, b) => b - a).map((y) => porY.get(y).sort((a, b) => a.x - b.x).map((i) => i.s).join(' | ')),
  }))
}

/** Lê os quadros 3, 5 e 11. Devolve { brasil, grupos, capitais, estados }; erro claro se o formato mudou. */
function lerRelatorio(pedacos) {
  const pags = linhasPorPagina(pedacos)
  const pagDo = (re) => pags.filter((p) => p.linhas.some((l) => re.test(l)))
  const capitais = []
  for (const p of pagDo(/Quadro 5\b/)) {
    for (const l of p.linhas) {
      const m = l.match(/^(\d{1,2}) \| (.+?) \| ([A-Z]{2}) \| (\d{2},\d{2}) \| (\d)$/)
      if (m && UF_NOME[m[3]] && !capitais.some((c) => c.uf === m[3])) capitais.push({ posicao: Number(m[1]), nome: m[2], uf: m[3], ips: num(m[4]), grupo: Number(m[5]) })
    }
  }
  const nomes = new Map(Object.entries(UF_NOME).map(([uf, n]) => [semAcento(n), uf]))
  const estados = []
  for (const p of pagDo(/Quadro 11\b/)) {
    for (const l of p.linhas) {
      const m = l.match(/^(\d{1,2}) \| (.+?) \| (\d{2},\d{2})$/)
      const uf = m && nomes.get(semAcento(m[2]))
      if (uf && !estados.some((e) => e.uf === uf)) estados.push({ posicao: Number(m[1]), nome: UF_NOME[uf], uf, ips: num(m[3]) })
    }
  }
  // Quadro 3: "IPS BRASIL 2026 | 68,37 | ... | 46,50 | 63,40" (9 grupos e o Brasil)
  let grupos = null, brasil = null
  for (const p of pagDo(/Quadro 3\b/)) {
    for (const l of p.linhas) {
      if (!/^IPS BRASIL/i.test(l)) continue
      const ns = (l.match(/\d{2},\d{2}/g) || []).map(num)
      if (ns.length >= 10) { grupos = ns.slice(0, 9); brasil = ns[9] }
    }
  }
  if (brasil == null) {
    const tudo = pags.flatMap((p) => p.linhas).join(' ').replace(/ \| /g, ' ')
    const m = tudo.match(/atingiu uma pontua[çc][ãa]o m[ée]dia\s*(?:de\s*)?\(?(\d{2},\d{2})/i)
    if (m) brasil = num(m[1])
  }
  if (capitais.length < 20 || estados.length < 20) throw new Error(`relatório do IPS Brasil mudou de formato (capitais ${capitais.length}, estados ${estados.length})`)
  capitais.sort((a, b) => a.posicao - b.posicao)
  estados.sort((a, b) => a.posicao - b.posicao)
  return { brasil, grupos, capitais, estados }
}

/** O que vai para o painel do cliente (cidade ou estado). */
function resumir(lido, lugar, rel) {
  const uf = lugar.uf
  const estado = lido.estados.find((e) => e.uf === uf) || null
  const capital = lido.capitais.find((c) => c.uf === uf) || null
  const eCapital = lugar.tipo === 'municipio' && capital && semAcento(capital.nome) === semAcento(lugar.nome)
  const regiao = REGIAO[uf]
  const doGrupo = (g) => (lido.grupos && g ? lido.grupos[g - 1] ?? null : null)
  return {
    ano: rel.ano,
    edicao: `IPS Brasil ${rel.ano}`,
    escala: '0 a 100 (quanto maior, melhor)',
    brasil: lido.brasil,
    cidade: lugar.tipo === 'municipio'
      ? (eCapital ? { nome: capital.nome, uf, ips: capital.ips, posicao_capitais: capital.posicao, capitais: lido.capitais.length, grupo: capital.grupo, media_grupo: doGrupo(capital.grupo) } : null)
      : null,
    estado: estado ? { ...estado, de: lido.estados.length } : null,
    capital_do_estado: capital,
    regiao,
    capitais_regiao: lido.capitais.filter((c) => REGIAO[c.uf] === regiao),
    estados_regiao: lido.estados.filter((e) => REGIAO[e.uf] === regiao),
    capitais: lido.capitais,
    estados: lido.estados,
    ficha_cidade: lugar.tipo === 'municipio' && lugar.codigo ? `${SITE}/explore/scorecard/${lugar.codigo}` : null,
    aviso: lugar.tipo === 'municipio' && !eCapital
      ? 'O relatório traz a nota só das capitais e dos estados; a nota desta cidade está na ficha oficial do IPS Brasil.'
      : 'O IPS Brasil avisa que as edições 2024, 2025 e 2026 não são estritamente comparáveis (mudaram indicadores e cálculos).',
    relatorio: rel.nome,
    relatorio_url: rel.url,
    periodo_rotulo: `IPS Brasil ${rel.ano} (relatório geral)`,
    fonte: 'IPS Brasil (Imazon e parceiros), relatório geral',
  }
}

let cache = null // { url, lido }: as duas instituições leem o mesmo PDF uma vez só
async function coletarIps(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const r = await buscar(`${SITE}/relatorios`, { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } })
  if (!r.ok) throw new Error(`página de relatórios do IPS Brasil respondeu ${r.status}`)
  const rel = acharRelatorio(await r.text())
  if (!rel) throw new Error('não achei o relatório geral na página do IPS Brasil')
  if (!cache || cache.url !== rel.url) {
    const { baixarLerApagar, pedacosDoPdf } = require('./robo-arquivos')
    const lido = await baixarLerApagar({
      fonte: 'ips_brasil', url: rel.url, buscar,
      ler: async (buf) => lerRelatorio(await pedacosDoPdf(buf)),
      resumo: (x) => `IPS Brasil ${rel.ano}: ${x.capitais.length} capitais, ${x.estados.length} estados, Brasil ${x.brasil}`,
    })
    cache = { url: rel.url, lido }
  }
  return resumir(cache.lido, lugar, rel)
}

module.exports = { coletarIps, acharRelatorio, lerRelatorio, linhasPorPagina, resumir, UF_NOME, REGIAO, _limparCache: () => { cache = null } }
