/*
 * Mapa da gestão, Agricultura e pesca (20/12): pescadores e pescadoras profissionais do Registro Geral da Pesca (RGP),
 * pelo Boletim do RGP, Volume II, do Ministério da Pesca e Aquicultura. É um PDF anual (~550 páginas) com 3 tabelas
 * por estado, uma linha por cidade: dados pessoais (registros, mulheres, homens, idade média, alfabetizados,
 * capacitação), atividade (artesanal, industrial, embarcado, água doce/salgada, peixes, crustáceos, mariscos...) e
 * socioeconômica (celular, internet, faixa de renda, outras fontes, Bolsa Família).
 * O robô acha o PDF mais novo na pasta Central_Conteudos do site (API do gov.br), baixa pelo robô de arquivos
 * (baixa, lê e apaga) e guarda só as contagens da cidade e do estado. Nenhum dado de pessoa.
 */
const { baixarLerApagar, pedacosDoPdf } = require('./robo-arquivos')

const PASTA = 'https://www.gov.br/mpa/++api++/pt-br/Central_Conteudos?b_size=1000&metadata_fields=modified'
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const ESTADOS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão',
  MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const PELO_NOME = Object.fromEntries(Object.entries(ESTADOS).map(([s, n]) => [sem(n), s]))
const TABELAS = {
  pessoais: { cab: /numero de registros/, campos: ['registros', 'mulheres', 'homens', 'idade', 'alfabetizados', 'capacitacao'] },
  atividade: { cab: /artesanal/, campos: ['artesanal', 'industrial', 'embarcado', 'desembarcado', 'agua_doce', 'agua_salgada', 'peixes', 'crustaceos', 'moluscos', 'mariscos', 'algas', 'repteis', 'quelonios'] },
  socio: { cab: /possui celular/, campos: ['celular', 'internet', 'acesso_internet', 'renda_ate_1045', 'renda_1045_2000', 'renda_2000_3000', 'renda_acima_3000', 'outras_fontes', 'bolsa_familia'] },
}
const FIM_CABECALHO = /^(municipio|capacitacao|quelonios|bolsa familia|tabela \d+.*|dados pessoais|atividade pesqueira|socioeconomica)$/
const ehNumero = (s) => /^\d[\d.]*$/.test(s)

/** PDF mais novo do Volume II (com as tabelas por cidade). */
async function acharBoletim(buscar = fetch) {
  const r = await buscar(PASTA, { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' } })
  if (!r.ok) throw new Error(`o site do Ministério da Pesca respondeu ${r.status}`)
  const itens = ((await r.json()).items || []).filter((x) => x['@type'] === 'File' && /rgp/i.test(x['@id']) && /volume_?ii|vol_?ii|volume_?2/i.test(x['@id']))
  const ano = (x) => Number((String(x['@id']).match(/(20\d\d)/) || [])[1]) || 0
  itens.sort((a, b) => ano(b) - ano(a) || Number(/copy_of/.test(a['@id'])) - Number(/copy_of/.test(b['@id'])) || String(b.modified || '').localeCompare(String(a.modified || '')))
  const b = itens[0]
  if (!b) throw new Error('o site do Ministério da Pesca não mostrou o Boletim do RGP (Volume II)')
  return { url: `${b['@id']}/@@download/file`, ano: ano(b), atualizado: b.modified || null }
}

/** Pedaços do PDF → { UF: { cidade: { registros, mulheres, ..., artesanal, ..., celular, ... } } }. */
function lerTabelas(pedacos) {
  const porPagina = new Map()
  for (const p of pedacos) { if (!porPagina.has(p.pagina)) porPagina.set(p.pagina, []); porPagina.get(p.pagina).push(p.s) }
  const saida = {}
  let tabela = null, ufAtual = null
  for (const [, textos] of [...porPagina].sort((a, b) => a[0] - b[0])) {
    const titulo = textos.slice(0, 3).find((x) => !ehNumero(x)) || '' // o número da página vem antes ou depois do nome do estado
    // páginas que continuam a tabela às vezes não repetem o nome do estado: vale o da página anterior
    const novo = PELO_NOME[sem(titulo)]
    if (novo && novo !== ufAtual) { ufAtual = novo; tabela = null }
    const uf = ufAtual
    if (!uf) continue // capa, sumário, introdução
    const junto = sem(textos.join(' '))
    for (const [k, t] of Object.entries(TABELAS)) if (t.cab.test(junto)) tabela = k
    if (!tabela) continue
    const campos = TABELAS[tabela].campos
    // a linha é: nome da cidade (um ou mais pedaços de texto) seguido de N números
    let nome = []
    for (let i = 0; i < textos.length; i++) {
      const s = textos[i]
      if (!ehNumero(s)) {
        // fim do cabeçalho da tabela (ele se repete no alto de cada página): o nome da cidade começa depois
        if (FIM_CABECALHO.test(sem(s)) || (novo && sem(s) === sem(titulo))) nome = []
        else nome.push(s)
        continue
      }
      const nums = textos.slice(i, i + campos.length)
      if (nome.length && nums.length === campos.length && nums.every(ehNumero)) {
        const cidade = nome.join(' ').replace(/\s+/g, ' ').trim()
        if (!/^(total|municipio)/i.test(sem(cidade))) {
          const o = ((saida[uf] = saida[uf] || {})[cidade] = saida[uf][cidade] || {})
          campos.forEach((c, j) => { o[c] = Number(nums[j].replace(/\./g, '')) })
        }
        i += campos.length - 1
      }
      nome = []
    }
  }
  return saida
}

const soma = (linhas, campos) => Object.fromEntries(campos.map((c) => [c, linhas.reduce((t, l) => t + (Number(l[c]) || 0), 0)]))
const TODOS = [...TABELAS.pessoais.campos, ...TABELAS.atividade.campos, ...TABELAS.socio.campos].filter((c) => c !== 'idade')

/** Resumo. Função pura (testável). */
function resumir(tabelas, uf, cidade) {
  const doUf = tabelas[uf] || {}
  const linhas = Object.entries(doUf).map(([nome, o]) => ({ nome, ...o }))
  if (!linhas.length) throw new Error(`o Boletim do RGP não trouxe a tabela de ${ESTADOS[uf] || uf}`)
  const porUf = Object.entries(tabelas).map(([u, c]) => [u, Object.values(c).reduce((t, o) => t + (o.registros || 0), 0)]).sort((a, b) => b[1] - a[1])
  const estado = { ...soma(linhas, TODOS), cidades: linhas.filter((l) => l.registros > 0).length, posicao: porUf.findIndex(([u]) => u === uf) + 1, estados: porUf.length,
    maiores: linhas.filter((l) => l.registros > 0).sort((a, b) => b.registros - a.registros).slice(0, 15).map((l) => ({ nome: l.nome, registros: l.registros, mulheres: l.mulheres || 0, artesanal: l.artesanal || 0, bolsa_familia: l.bolsa_familia || 0 })) }
  const ordem = linhas.filter((l) => l.registros > 0).sort((a, b) => b.registros - a.registros)
  const daCidade = cidade ? linhas.find((l) => sem(l.nome) === sem(cidade)) : null
  return {
    brasil: porUf.reduce((t, [, n]) => t + n, 0),
    estado,
    cidade: cidade ? (daCidade ? { ...daCidade, posicao: ordem.findIndex((l) => l === daCidade) + 1, de: ordem.length } : { nome: cidade, registros: 0 }) : null,
  }
}

let cache = null
async function coletarRgp(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const b = await acharBoletim(buscar)
  if (!cache || cache.url !== b.url) {
    const tabelas = await baixarLerApagar({ fonte: 'boletim_rgp', url: b.url, buscar, tentativas: 4, ler: async (buf) => lerTabelas(await pedacosDoPdf(buf)), resumo: (t) => `${Object.keys(t).length} estados` })
    if (Object.keys(tabelas).length < 20) throw new Error(`o Boletim do RGP veio com só ${Object.keys(tabelas).length} estados (o formato pode ter mudado)`)
    cache = { url: b.url, tabelas }
  }
  const r = resumir(cache.tabelas, String(lugar.uf).toUpperCase(), lugar.tipo === 'municipio' ? lugar.nome : null)
  return {
    ...r, ano: b.ano,
    valor: r.cidade ? r.cidade.registros : r.estado.registros, unidade: 'pescadores registrados',
    periodo_rotulo: `registros ativos em ${b.ano} (boletim anual)`,
    fonte: `Ministério da Pesca e Aquicultura, Boletim do Registro Geral da Pesca ${b.ano}, Volume II`,
    aviso: 'Pescadores e pescadoras profissionais com registro ativo no RGP, pela cidade onde moram. Quem pesca sem registro não aparece.',
  }
}

module.exports = { coletarRgp, lerTabelas, resumir, acharBoletim }
