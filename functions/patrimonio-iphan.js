/*
 * Mapa da gestão, Cultura (dono 20/12): patrimônio tombado pelo IPHAN. O IPHAN publica a "Lista dos Bens Tombados e
 * Processos em Andamento" (planilha xlsx, atualizada algumas vezes por ano) na pasta "Bens Tombados" do site gov.br.
 * O endereço muda a cada versão: o robô pergunta à API do próprio site (Plone, ++api++/@search) o link da lista mais
 * nova, baixa pelo robô de arquivos (baixa, lê e apaga) e conta os bens do estado e da cidade. Só bens (prédios,
 * conjuntos, sítios); nada de pessoa.
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerAba } = require('./educacao-aprendizagem')

const SITE = 'https://www.gov.br/iphan'
const PASTA = '/iphan/pt-br/patrimonio-cultural/patrimonio-material/bens-tombados'
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Link da lista mais nova: os itens "Link" da pasta cujo título fala da lista de bens tombados. */
async function acharLista(buscar = fetch) {
  // 20/12: o filtro por pasta (path.query) volta vazio na API do gov.br; a busca por texto acha o link
  const url = `${SITE}/++api++/@search?portal_type=Link&SearchableText=${encodeURIComponent('lista bens tombados processos andamento')}&b_size=30&sort_on=modified&sort_order=descending&metadata_fields=getRemoteUrl&metadata_fields=modified`
  const r = await buscar(url, { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' } })
  if (!r.ok) throw new Error(`o site do IPHAN respondeu ${r.status}`)
  const j = await r.json()
  const item = (j.items || []).find((x) => /lista.*bens tombados/.test(sem(x.title)) && String(x['@id']).includes(PASTA.replace(/^\/iphan/, '')))
  if (!item) throw new Error('o site do IPHAN não mostrou a lista dos bens tombados')
  let alvo = item.getRemoteUrl
  if (!alvo) {
    const d = await (await buscar(`${SITE}/++api++${new URL(item['@id']).pathname.replace(/^\/iphan/, '')}`, { signal: AbortSignal.timeout(60000), headers: { Accept: 'application/json' } })).json()
    alvo = d.remoteUrl
  }
  if (!alvo) throw new Error('a lista do IPHAN não tem o endereço do arquivo')
  alvo = alvo.replace('${portal_url}', 'https://www.gov.br/iphan')
  // arquivo do próprio site: o download é em /@@download/file
  const u = new URL(alvo)
  if (u.hostname === 'www.gov.br' && u.pathname.startsWith('/iphan/') && /\.xlsx?$/i.test(u.pathname)) alvo += '/@@download/file'
  return { url: alvo, titulo: item.title, atualizado: item.modified || null }
}

/** Linhas da planilha em objetos: o cabeçalho é a linha que tem "UF" e "Município" (há uma linha de grupos antes). */
function bens(linhas) {
  const i = linhas.findIndex((l) => (l || []).some((c) => sem(c) === 'uf') && (l || []).some((c) => sem(c) === 'municipio'))
  if (i < 0) throw new Error('a planilha do IPHAN mudou: não achei as colunas UF e Município')
  const cab = linhas[i].map((c) => sem(c))
  const col = (re) => cab.findIndex((c) => re.test(c))
  const ix = { uf: col(/^uf$/), mun: col(/^municipio$/), classe: col(/^classificacao/), nome: col(/^nome/), estagio: col(/^estagio/), abertura: col(/^ano de abertura/), ano: col(/^ano tombamento/) }
  if (ix.estagio < 0 || ix.nome < 0) throw new Error('a planilha do IPHAN mudou: sem estágio ou nome do bem')
  return linhas.slice(i + 1).filter((l) => l && l[ix.uf]).map((l) => ({
    uf: String(l[ix.uf]).trim().toUpperCase(), mun: String(l[ix.mun] || '').trim(), classe: String(l[ix.classe] || '').trim(), nome: String(l[ix.nome] || '').replace(/\s+/g, ' ').trim(),
    estagio: String(l[ix.estagio] || '').trim().toUpperCase(), abertura: Number(String(l[ix.abertura] || '').slice(0, 4)) || null, ano: Number(String(l[ix.ano] || '').slice(0, 4)) || null,
  }))
}

const tombado = (b) => /^TOMBADO/.test(b.estagio)
// estágios da lista em 05/2026: TOMBADO, INSTRUÇÃO, TOMBAMENTO APROVADO, HOMOLOGADO, TOMBAMENTO PROVISÓRIO/EMERGENCIAL (em andamento);
// INDEFERIDO, ANEXADO, RERRATIFICAÇÃO, TOMBAMENTO CANCELADO ficam fora das contas
const andamento = (b) => /INSTRU|APROVADO|HOMOLOG|PROVIS|EMERG|ABERTO|ANDAMENTO/.test(b.estagio) && !tombado(b) && !/CANCEL/.test(b.estagio)

function resumir(lista, uf, cidade) {
  const doUf = lista.filter((b) => b.uf === uf)
  const porUf = {}
  for (const b of lista.filter(tombado)) porUf[b.uf] = (porUf[b.uf] || 0) + 1
  const ranking = Object.entries(porUf).sort((a, b) => b[1] - a[1])
  const porCidade = {}
  for (const b of doUf.filter(tombado)) porCidade[b.mun] = (porCidade[b.mun] || 0) + 1
  const classes = {}
  for (const b of doUf.filter(tombado)) classes[b.classe || 'Outro'] = (classes[b.classe || 'Outro'] || 0) + 1
  const ficha = (b) => ({ nome: b.nome, cidade: b.mun, classe: b.classe, ano: b.ano || b.abertura, estagio: b.estagio })
  const daCidade = cidade ? doUf.filter((b) => sem(b.mun) === sem(cidade)) : null
  return {
    brasil_tombados: lista.filter(tombado).length,
    estado: { tombados: doUf.filter(tombado).length, em_andamento: doUf.filter(andamento).length, posicao: ranking.findIndex(([u]) => u === uf) + 1 || null, estados: ranking.length,
      cidades: Object.entries(porCidade).map(([nome, n]) => ({ nome, tombados: n })).sort((a, b) => b.tombados - a.tombados),
      classes: Object.entries(classes).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
      bens: doUf.filter(tombado).sort((a, b) => (a.ano || 9999) - (b.ano || 9999)).map(ficha), processos: doUf.filter(andamento).map(ficha) },
    cidade: daCidade ? { nome: cidade, tombados: daCidade.filter(tombado).length, em_andamento: daCidade.filter(andamento).length, bens: daCidade.filter(tombado).map(ficha), processos: daCidade.filter(andamento).map(ficha),
      outros: daCidade.filter((b) => !tombado(b) && !andamento(b)).map(ficha) } : null,
  }
}

let cache = null
async function coletarPatrimonio(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const lista = await acharLista(buscar)
  if (!cache || cache.url !== lista.url || Date.now() - cache.em > 3600e3) {
    const linhas = await baixarLerApagar({ fonte: 'iphan_bens_tombados', url: lista.url, buscar, tentativas: 4, ler: (buf) => bens(lerAba(buf)), resumo: (l) => `${l.length} bens e processos no país` })
    cache = { url: lista.url, linhas, em: Date.now() }
  }
  const r = resumir(cache.linhas, String(lugar.uf).toUpperCase(), lugar.tipo === 'municipio' ? lugar.nome : null)
  const quando = lista.atualizado ? new Date(lista.atualizado).toLocaleDateString('pt-BR', { timeZone: 'America/Maceio' }) : null
  return {
    ...r, lista: lista.titulo, atualizado_em: lista.atualizado,
    periodo_rotulo: `lista do IPHAN${quando ? ` publicada em ${quando}` : ''}`, fonte: 'IPHAN, Lista dos Bens Tombados e Processos em Andamento',
    aviso: 'Só o tombamento federal (IPHAN). Bens tombados pelo estado ou pela prefeitura não entram nesta lista.',
  }
}

module.exports = { coletarPatrimonio, bens, resumir, acharLista }
