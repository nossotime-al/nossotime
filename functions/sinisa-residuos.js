/*
 * Mapa da gestão, Saneamento (20/12): lixo e limpeza urbana pelo SINISA (Ministério das Cidades). A planilha anual de
 * indicadores de resíduos sólidos (www.gov.br/cidades, resultados-sinisa/{ano}, zip de ~19 MB) é baixada pelo robô
 * de arquivos, lida e apagada. Prefeitura: os indicadores da cidade. Governo: média das cidades do estado (pesada
 * pela população) e as cidades que ainda mandam lixo para destino inadequado (lixão ou aterro controlado).
 */
const AdmZip = require('adm-zip')
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const BASE = 'https://www.gov.br/cidades/pt-br/acesso-a-informacao/acoes-e-programas/saneamento/sinisa/resultados-sinisa'
// Indicadores pelo código do SINISA: [chave, código, nome, unidade]
const INDICADORES = [
  ['coleta_total', 'IRS0001', 'População com coleta de lixo', '%'],
  ['coleta_urbana', 'IRS0002', 'População urbana com coleta', '%'],
  ['coleta_rural', 'IRS0003', 'População rural com coleta', '%'],
  ['coleta_seletiva', 'IRS0005', 'População com coleta seletiva', '%'],
  ['lixo_por_pessoa', 'IRS1004', 'Lixo coletado por pessoa', 'kg por dia'],
  ['seletiva_por_pessoa', 'IRS1007', 'Coleta seletiva por pessoa', 'kg por ano'],
  ['destino_inadequado', 'IRS3002', 'Lixo com destino inadequado (lixão ou aterro controlado)', '%'],
  ['reciclado', 'IRS3010', 'Lixo recuperado (reciclado ou compostado)', '%'],
  ['despesa_por_pessoa', 'IFR2002', 'Gasto com coleta e destino do lixo por pessoa', 'R$ por ano'],
  ['limpeza_por_pessoa', 'IFR2003', 'Gasto com limpeza urbana por pessoa', 'R$ por ano'],
  ['receita_por_pessoa', 'IFR1002', 'Taxa ou tarifa do lixo arrecadada por pessoa', 'R$ por ano'],
  ['suficiencia_caixa', 'IFR1006', 'Quanto a taxa cobre do gasto com o lixo', '%'],
  ['catadores', 'IFR0005', 'Catadores organizados por mil habitantes', 'por mil'],
]

const num = (v) => { if (v == null || v === '' || v === 'null') return null; const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : null }

/** Link do zip de planilhas de resíduos na página do ano (o nome muda pouco: "...residuos...planilhas...zip"). */
function acharZip(html, pagina) {
  const m = [...String(html).matchAll(/href="([^"]+\.zip)"/gi)].map((x) => x[1]).find((u) => /residuos/i.test(u) && /planilha/i.test(u))
  return m ? new URL(m, pagina + '/').href : null
}

/** Linhas da planilha de indicadores → { cabeçalho: código→coluna, linhas por código IBGE }. */
function lerIndicadores(linhas) {
  const i = linhas.findIndex((r) => (r || []).some((c) => /^IRS0001$/.test(String(c || '').trim())))
  if (i < 0) throw new Error('A planilha de indicadores do SINISA mudou (sem o código IRS0001)')
  const cab = linhas[i].map((c) => String(c || '').trim())
  const col = { ibge: cab.findIndex((c) => /C[ÓO]DIGO DO IBGE/i.test(c)), nome: cab.findIndex((c) => /^MUNIC[ÍI]PIO$/i.test(c)), uf: cab.indexOf('UF'), pop: cab.findIndex((c) => /^POPULA[ÇC][ÃA]O TOTAL$/i.test(c)), respondeu: 0 }
  if (col.ibge < 0) throw new Error('A planilha de indicadores do SINISA mudou (sem o código do IBGE)')
  const cods = Object.fromEntries(INDICADORES.map(([k, c]) => [k, cab.indexOf(c)]))
  const porCidade = {}
  for (const r of linhas.slice(i + 1)) {
    const cod = String(r?.[col.ibge] ?? '').trim()
    if (!/^\d{7}$/.test(cod)) continue
    const o = { codigo: cod, nome: String(r[col.nome] || '').trim(), uf: String(r[col.uf] || '').trim(), populacao: num(r[col.pop]), respondeu: /^sim$/i.test(String(r[col.respondeu] || '').trim()) }
    for (const [k] of INDICADORES) o[k] = cods[k] >= 0 ? num(r[cods[k]]) : null
    porCidade[cod] = o
  }
  return porCidade
}

/** Resumo do estado: média pesada pela população das cidades que responderam. */
function resumoEstado(cidades) {
  const resp = cidades.filter((c) => c.respondeu && c.populacao)
  const media = (k) => {
    const com = resp.filter((c) => c[k] != null)
    const p = com.reduce((s, c) => s + c.populacao, 0)
    return p ? Math.round((com.reduce((s, c) => s + c[k] * c.populacao, 0) / p) * 100) / 100 : null
  }
  const saida = { cidades_total: cidades.length, responderam: resp.length }
  for (const [k] of INDICADORES) saida[k] = media(k)
  saida.cidades_destino_inadequado = resp.filter((c) => (c.destino_inadequado ?? 0) > 0).sort((a, b) => b.destino_inadequado - a.destino_inadequado)
    .map((c) => ({ codigo: c.codigo, nome: c.nome, destino_inadequado: c.destino_inadequado, coleta_total: c.coleta_total }))
  saida.nao_responderam = cidades.filter((c) => !c.respondeu).map((c) => c.nome)
  return saida
}

async function coletarResiduos(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const uf = String(lugar.codigo).slice(0, 2)
  let achado = null
  for (const ano of [hoje.getFullYear() + 1, hoje.getFullYear(), hoje.getFullYear() - 1]) {
    const pagina = `${BASE}/${ano}`
    try {
      const r = await buscar(pagina, { signal: AbortSignal.timeout(60000) })
      if (!r.ok) continue
      const url = acharZip(await r.text(), pagina)
      if (url) { achado = { url, ano }; break }
    } catch { /* tenta o ano anterior */ }
  }
  if (!achado) throw new Error('Não achei as planilhas de resíduos do SINISA no site do Ministério das Cidades')
  const anoRef = Number((achado.url.match(/(20\d{2})\.zip$/i) || [])[1]) || achado.ano - 1
  const ler = (buf) => {
    const z = new AdmZip(buf)
    const e = z.getEntries().find((x) => /indicadores.*\.xlsx$/i.test(x.entryName))
    if (!e) throw new Error('O zip do SINISA não tem a planilha de indicadores')
    const linhas = lerXlsx(e.getData(), (r) => (r || []).some((c) => String(c || '').startsWith(uf)))
    return Object.values(lerIndicadores(linhas)).filter((c) => c.codigo.startsWith(uf))
  }
  const cidades = await baixarLerApagar({ fonte: 'sinisa_residuos', url: achado.url, buscar, tentativas: 4, ler, resumo: (x) => `${x.length} cidades do estado` })
  const base = {
    fonte: 'Ministério das Cidades · SINISA, resíduos sólidos', ano: anoRef, indicadores: INDICADORES.map(([k, , nome, un]) => ({ id: k, nome, unidade: un })),
    periodo_rotulo: `ano de ${anoRef} (SINISA ${achado.ano}) · ${lugar.nome}`, local: estado ? 'estado' : 'cidade',
    aviso: 'Números que a própria prefeitura informa ao Ministério das Cidades uma vez por ano. Destino inadequado = lixão ou aterro controlado (a lei pede aterro sanitário). Cidade que não respondeu fica sem número.',
  }
  if (!estado) {
    const c = cidades.find((x) => x.codigo === String(lugar.codigo))
    if (!c) throw new Error('A cidade não está na planilha do SINISA')
    return { ...base, valor: c.coleta_total, unidade: '% da população com coleta de lixo', ...c }
  }
  const r = resumoEstado(cidades)
  return { ...base, valor: r.coleta_total, unidade: '% da população com coleta de lixo (média do estado)', respondeu: true, ...r }
}

module.exports = { coletarResiduos, lerIndicadores, resumoEstado, acharZip, INDICADORES }
