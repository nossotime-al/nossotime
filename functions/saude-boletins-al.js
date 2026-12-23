/*
 * Varredura 23/12: SAMU e violência, dos documentos da Secretaria de Saúde de Alagoas (SESAU).
 *  1) Boletins epidemiológicos em www.saude.al.gov.br/boletins/ (PDF): o robô acha os de violência contra crianças e
 *     adolescentes ("Maio Laranja") e contra meninas e mulheres, lê "Maceió (1.744), Arapiraca (384)..." e apaga o arquivo.
 *  2) Relatório de produção do SAMU (PDF no Portal do Cidadão da SESAU). O portal não deixa listar os relatórios, então
 *     ficam aqui os números do último relatório oficial lido (SAMU, com o endereço e o período). Relatório novo entra em SAMU.
 */
const { MESES, br, sem, umaVez } = require('./painel-oficial')
const { baixarLerApagar, pedacosDoPdf, baixar } = require('./robo-arquivos')

const PAGINA = 'https://www.saude.al.gov.br/boletins/'
const SAMU = {
  url: 'https://cidadao.saude.al.gov.br/wp-content/uploads/2026/08/Relatorio-2026.pdf', ano: 2026,
  regioes: [
    { nome: 'Região de Maceió', cidade: 'maceio', meses: [2168, 1844, 2237, 2048, 2196, 2038, 2073] },
    { nome: 'Região de Arapiraca', cidade: 'arapiraca', meses: [864, 845, 1082, 944, 948, 999, 1030] },
  ],
}
const TEMAS = [
  { id: 'criancas', re: /maio-laranja/i, titulo: 'VIOLÊNCIA SEXUAL CONTRA CRIANÇAS E ADOLESCENTES', nota: 'Notificações por cidade onde a vítima mora' },
  { id: 'mulheres', re: /violencia-contra-meninas-e-mulheres/i, titulo: 'VIOLÊNCIA CONTRA MENINAS E MULHERES', nota: 'Notificações por cidade onde aconteceu, inclui violência contra si mesma' },
]

/** Boletim mais novo de cada tema: pela pasta do endereço (/2026/05/). */
function acharBoletins(html) {
  const links = [...new Set([...String(html).matchAll(/href="([^"]+\.pdf)"/gi)].map((m) => m[1]))]
  const data = (u) => (u.match(/\/uploads\/(\d{4}\/\d{2})\//) || [])[1] || ''
  return TEMAS.map((t) => ({ ...t, url: links.filter((u) => t.re.test(u)).sort((a, b) => data(b).localeCompare(data(a)))[0] })).filter((t) => t.url)
}
/** "... 2021 a 2025 ... em ordem decrescente: Maceió (1.744), Arapiraca (384) ... e Teotônio Vilela (138)" → { de, ate, cidades } */
function lerCidades(texto) {
  const t = String(texto).replace(/\s*-\s+(?=[a-zà-ú])/g, '').replace(/\s+/g, ' ')
  const m = t.match(/munic[ií]pios com os maiores n[uú]meros[^:]{0,80}ordem decrescente: ((?:[^()]{2,40}\([\d.]+\)[, ]*)+)/i)
  if (!m) throw new Error('O boletim de violência da SESAU mudou de formato. O último dado bom continua.')
  const per = [...t.slice(Math.max(0, m.index - 500), m.index).matchAll(/(20\d{2}) a (20\d{2})/g)].pop()
  const cidades = [...m[1].matchAll(/([A-ZÀ-Ú][\p{L}' ]+?) \(([\d.]+)\)/gu)].map((x) => ({ nome: x[1].trim(), n: Number(x[2].replace(/\./g, '')) }))
  if (!per || cidades.length < 3 || cidades.some((c, i) => i && c.n > cidades[i - 1].n)) throw new Error('O boletim de violência da SESAU veio com números fora de ordem. O último dado bom continua.')
  return { de: Number(per[1]), ate: Number(per[2]), cidades }
}

let paginaHtml = async () => (await baixar(PAGINA, { tentativas: 8, prazoMs: 40000 })).toString('utf8')
let lerPdf = (url) => baixarLerApagar({ fonte: 'sesau_samu_violencia', url, ler: async (buf) => lerCidades((await pedacosDoPdf(buf)).map((p) => p.s).join(' ')), resumo: (d) => `${d.cidades.length} cidades, ${d.de} a ${d.ate}` })
function _paraTeste({ pagina, pdf } = {}) { if (pagina) paginaHtml = pagina; if (pdf) lerPdf = pdf }

function blocosSamu(lugar) {
  const estado = lugar.tipo === 'estado', n = SAMU.regioes[0].meses.length
  const rs = SAMU.regioes.filter((r) => estado || r.cidade === sem(lugar.nome))
  const soma = (r) => r.meses.reduce((a, b) => a + b, 0)
  return rs.length ? [
    { titulo: `SAMU, JANEIRO A ${MESES[n - 1].toUpperCase()} DE ${SAMU.ano}`, nota: 'Atendimentos por central. A de Maceió também atende as cidades vizinhas.', kpis: rs.map((r) => ({ v: br(soma(r)), r: `atendimentos na ${r.nome.toLowerCase().replace('maceió', 'Maceió').replace('arapiraca', 'Arapiraca')} (média de ${br(soma(r) / n)} por mês)` })) },
    ...rs.map((r) => ({ titulo: `MÊS A MÊS: ${r.nome.toUpperCase()}`, barras: r.meses.map((v, i) => ({ nome: MESES[i][0].toUpperCase() + MESES[i].slice(1), n: v })) })),
  ] : []
}

async function coletarSaudeBoletinsAl(lugar) {
  if (lugar.uf !== 'AL') return { valor: null, so_outro: true, aviso: 'Estes boletins são da Secretaria de Saúde de Alagoas; não há um igual para este estado.', fonte: 'SESAU-AL' }
  const blocos = blocosSamu(lugar), minha = sem(lugar.nome), anos = []
  const temas = await umaVez('sesau violencia', async () => {
    const out = []
    for (const t of acharBoletins(await paginaHtml())) out.push({ ...t, d: await lerPdf(t.url) })
    return out
  })
  if (!temas.length) throw new Error('Não achei os boletins de violência na página da SESAU')
  for (const { titulo, nota, d } of temas) {
    const c = d.cidades.find((x) => sem(x.nome) === minha)
    anos.push(`violência ${d.de} a ${d.ate}`)
    blocos.push({ titulo: `${titulo}, ${d.de} A ${d.ate}`, nota: `${nota}. O boletim só traz as cidades com mais casos.`, ...(c ? { kpis: [{ v: br(c.n), r: `notificações em ${c.nome} em ${d.ate - d.de + 1} anos`, ruim: true }] } : {}), barras: d.cidades })
  }
  return {
    valor: SAMU.regioes.filter((r) => lugar.tipo === 'estado' || r.cidade === minha).reduce((t, r) => t + r.meses.reduce((a, b) => a + b, 0), 0) || null, unidade: 'atendimentos do SAMU no ano',
    fonte: 'Secretaria de Estado da Saúde de Alagoas (boletins e relatório do SAMU)', link: PAGINA, samu_url: SAMU.url, boletins: temas.map((t) => t.url),
    periodo_rotulo: `${blocosSamu(lugar).length ? `SAMU até ${MESES[SAMU.regioes[0].meses.length - 1]} de ${SAMU.ano}; ` : ''}${[...new Set(anos)].join(' e ')}`, blocos,
    aviso: 'Notificação é o caso que chegou a um serviço de saúde e foi registrado; o número real é maior. O SAMU vem do último relatório que a Secretaria publicou.',
  }
}
module.exports = { coletarSaudeBoletinsAl, acharBoletins, lerCidades, blocosSamu, SAMU, _paraTeste }
