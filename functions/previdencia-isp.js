/*
 * Mapa da gestão, Contas e controle (20/12): previdência própria dos servidores (RPPS) pelo Índice de Situação
 * Previdenciária (ISP) do Ministério da Previdência. A planilha anual do ISP (www.gov.br/previdencia, .xlsx de ~3 MB) é
 * baixada pelo robô de arquivos, lida e apagada. Traz a nota final (A a D), as notas por grupo, os critérios do CRP
 * (regular, irregular, decisão judicial), dias de CRP válido, segurados, aposentados e pensionistas.
 * O CADPREV (extrato e CRP) bloqueia máquinas de nuvem; o ISP é a mesma base, publicada uma vez por ano.
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const PAGINA = 'https://www.gov.br/previdencia/pt-br/assuntos/rpps/indice-de-situacao-previdenciaria'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/\s+/g, ' ').trim()

/** Resultado final mais novo da página (ISP{ano}ResultadoFinal... ou resultado-final-isp-{ano}...). */
function acharPlanilha(html) {
  const links = [...String(html).matchAll(/href="([^"]+\.xlsx)"/gi)].map((m) => m[1]).filter((u) => /resultado.?final/i.test(u) && !/preliminar|valida/i.test(u))
  const ano = (u) => Number((u.match(/ISP[_-]?(\d{4})/i) || u.match(/isp-(\d{4})/i) || u.match(/(20\d{2})/) || [])[1] || 0)
  return links.map((url) => ({ url: url.startsWith('http') ? url : new URL(url, PAGINA).href, ano: ano(url) })).sort((a, b) => b.ano - a.ano)[0] || null
}

const NOTA = { A: 'A (melhor)', B: 'B', C: 'C', D: 'D (pior)' }
/** Lê a linha do lugar em cada aba usada. Linha de cabeçalho = a que tem "IBGE". */
function lerIsp(buf, lugar) {
  const estado = lugar.tipo === 'estado'
  const cod = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const aba = (re) => {
    const l = lerXlsx(buf, null, re)
    const i = l.findIndex((r) => (r || []).some((c) => sem(c) === 'IBGE'))
    if (i < 0) return null
    const cab = l[i].map(sem)
    const col = cab.indexOf('IBGE')
    const linha = l.slice(i + 1).find((r) => String(r?.[col] ?? '').trim() === cod)
    return linha ? { cab: l[i].map((c) => String(c || '').trim()), linha } : null
  }
  const res = aba(/^01\./)
  if (!res) throw new Error('O lugar não está na planilha do ISP (sem regime próprio de previdência?)')
  const v = (a, nome) => { const k = a.cab.findIndex((c) => sem(c) === sem(nome)); return k < 0 ? null : a.linha[k] }
  const grupos = aba(/^02\./)
  const crit = aba(/^03\./)
  const reg = aba(/^04\./)
  const n = (x) => { const y = Number(x); return Number.isFinite(y) ? y : null }
  const criterios = crit ? crit.cab.slice(5).map((nome, k) => ({ nome, situacao: String(crit.linha[k + 5] || '').trim() })).filter((c) => c.nome && c.situacao) : []
  return {
    ente: v(res, 'ENTE'), porte: v(res, 'GRUPO'), nota: v(res, 'INDICADOR SITUAÇÃO PREVIDENCIÁRIA'), perfil_atuarial: v(res, 'PERFIL ATUARIAL'),
    notas: [
      ['Gestão e transparência', v(res, 'CLASSIFICACAO GESTÃO E TRANSPARÊNCIA')],
      ['Finanças e liquidez', v(res, 'CLASSIFICACAO FINANÇAS E LIQUIDEZ')],
      ['Situação atuarial', v(res, 'CLASSIFICAÇÃO ATUÁRIA')],
      ['Regularidade (CRP)', v(res, 'INDICADOR REGULARIDADE')],
      ['Envio de informações', v(res, 'INDICADOR ENVIO INFORMAÇÃO')],
      ['Insuficiência financeira', v(res, 'INDICADOR INSUFICIÊNCIA FINANCEIRA')],
      ['Cobertura previdenciária', v(res, 'INDICADOR COBERTURA PREVIDENCIÁRIA')],
    ].filter(([, x]) => x).map(([nome, nota]) => ({ nome, nota })),
    ativos: grupos ? n(v(grupos, 'Nº DE SEGURADOS ATIVOS')) : null,
    aposentados: grupos ? n(v(grupos, 'Nº DE APOSENTADOS')) : null,
    pensionistas: grupos ? n(v(grupos, 'Nº DE PENSIONISTAS')) : null,
    dias_crp: reg ? n(v(reg, 'QTD DIAS CRP VALIDO')) : null,
    irregulares: criterios.filter((c) => /irregular|dec jud/i.test(c.situacao)).map((c) => ({ ...c, situacao: /dec jud/i.test(c.situacao) ? 'Irregular, com decisão judicial' : 'Irregular' })),
    criterios_total: criterios.length,
  }
}

async function coletarPrevidencia(lugar, { buscar = fetch } = {}) {
  const r = await buscar(PAGINA, { signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`A página do ISP respondeu ${r.status}`)
  const item = acharPlanilha(await r.text())
  if (!item) throw new Error('Não achei a planilha do resultado final do ISP na página da Previdência')
  const d = await baixarLerApagar({ fonte: 'previdencia_isp', url: item.url, buscar, tentativas: 4, ler: (buf) => lerIsp(buf, lugar), resumo: (x) => `nota ${x.nota}, ${x.irregulares.length} critérios irregulares` })
  return {
    valor: d.irregulares.length, unidade: 'critérios irregulares do CRP', ano: item.ano, ...d, nota_texto: NOTA[d.nota] || d.nota,
    razao_beneficiarios: d.ativos ? Math.round((((d.aposentados || 0) + (d.pensionistas || 0)) / d.ativos) * 100) / 100 : null,
    link: PAGINA, local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    fonte: 'Ministério da Previdência · Índice de Situação Previdenciária (ISP-RPPS)',
    periodo_rotulo: `ISP ${item.ano} (dados de ${item.ano - 1}) · ${lugar.nome}`,
    aviso: 'Nota do regime próprio de previdência dos servidores, de A (melhor) a D (pior). Critério irregular, mesmo com decisão judicial, pode travar convênio e transferência voluntária quando a liminar cair. Publicado uma vez por ano.',
  }
}

module.exports = { coletarPrevidencia, acharPlanilha, lerIsp }
