/*
 * Mapa da gestão, Educação (20/12): VAAR do Fundeb, a parte da complementação da União que vai só para as redes que
 * cumprem as 5 condições da Lei 14.113/2020 (art. 14, § 1º) e melhoram os indicadores de atendimento e de aprendizagem.
 * Fonte: página do Fundeb do ano no site do FNDE (www.gov.br/fnde/.../financiamento/fundeb/{ano}), planilhas abertas:
 *   - "Lista de entes beneficiários e não beneficiários da complementação VAAR": cada rede, as condições I a V
 *     (Sim/Não), se está habilitada, se evoluiu nos dois indicadores, se recebe e a pendência;
 *   - "Indicadores de atendimento e aprendizagem VAAR": os dois indicadores de cada rede;
 *   - "Redes beneficiadas, coeficientes de distribuição e complementação VAAR prevista": o valor do ano. Sai uma nova a
 *     cada portaria (dezembro, abril, agosto): o robô lê todas e fica com a da portaria mais nova.
 * O nome dos arquivos muda a cada ano: são achados na página. Robô de arquivos: baixa, lê e apaga (regra do dono).
 * Prefeitura: a rede municipal. Governo: a rede estadual. Os dois veem as cidades do estado lado a lado.
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const BASE = 'https://www.gov.br'
const PAGINA = (ano) => `${BASE}/fnde/pt-br/acesso-a-informacao/acoes-e-programas/financiamento/fundeb/${ano}`
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
// Lei 14.113/2020, art. 14, § 1º, em palavras simples.
const CONDICOES = [
  { n: 'I', nome: 'Diretor de escola escolhido por mérito e desempenho (ou eleito entre candidatos aprovados nessa avaliação)' },
  { n: 'II', nome: 'Pelo menos 80% dos alunos fazendo as provas nacionais (SAEB)' },
  { n: 'III', nome: 'Redução das diferenças de aprendizagem entre alunos ricos e pobres, brancos e negros (SAEB)' },
  { n: 'IV', nome: 'Regime de colaboração com o estado em lei e em execução (ICMS ligado à aprendizagem)' },
  { n: 'V', nome: 'Currículo alinhado à Base Nacional Comum Curricular (BNCC)' },
]
const MESES = { janeiro: 1, fevereiro: 2, marco: 3, abril: 4, maio: 5, junho: 6, julho: 7, agosto: 8, setembro: 9, outubro: 10, novembro: 11, dezembro: 12 }
const sem = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const sim = (s) => /^SIM/.test(sem(s)) || /^HABILITADO|^BENEFICIARIO/.test(sem(s))
/** Número do CSV ("59.427.771,4") ou da planilha (59427771.4). */
function num(s) {
  const t = String(s ?? '').replace(/["R$\s]/g, '')
  if (!t || t === '-') return 0
  const v = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : Number(t)
  return Number.isFinite(v) ? v : 0
}
const r2 = (v) => Math.round(v * 100) / 100
const titulo = (s) => String(s || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())

/** Linhas (arrays) de um CSV ";" em latin-1, aspas opcionais. Cabeçalho quebrado em várias linhas não atrapalha. */
function linhasCsv(texto) {
  return String(texto).split(/\r?\n/).map((l) => {
    const out = []; let cur = '', q = false
    for (const ch of l) {
      if (ch === '"') q = !q
      else if (ch === ';' && !q) { out.push(cur.trim()); cur = '' } else cur += ch
    }
    out.push(cur.trim())
    return out
  })
}
const linhasDe = (buf, url) => (/\.xlsx/i.test(url) ? lerXlsx(buf).map((l) => Array.from(l, (x) => String(x ?? '').trim())) : linhasCsv(buf.toString('latin1')))
const ehRede = (l) => /^[A-Z]{2}$/.test(l[0] || '')

/** Lista de beneficiários: UF; Código IBGE; Entidade; Cond. I..V; Habilitados?; Evoluiu atendimento?; Evoluiu aprendizagem?; Beneficiário?; Pendência */
function lerLista(linhas) {
  const out = []
  for (const l of linhas) {
    if (!ehRede(l) || !/^\d{2}(\d{5})?$/.test(String(l[1]).replace(/\D/g, '')) || l.length < 12) continue
    out.push({
      uf: l[0], codigo: String(l[1]).replace(/\D/g, ''), nome: l[2],
      condicoes: [3, 4, 5, 6, 7].map((i) => sim(l[i])),
      habilitado: sim(l[8]) && !/NAO/.test(sem(l[8])),
      evoluiu_atendimento: sim(l[9]), evoluiu_aprendizagem: sim(l[10]),
      beneficiario: sim(l[11]) && !/NAO/.test(sem(l[11])),
      pendencia: String(l[12] || '').trim(),
    })
  }
  return out
}

/** Indicadores: UF; Ente; Código IBGE; Evoluiu atendimento; Indicador atendimento; Evoluiu aprendizagem; Indicador aprendizagem */
function lerIndicadores(linhas) {
  const out = {}
  for (const l of linhas) {
    if (!ehRede(l)) continue
    const cod = String(l[2]).replace(/\D/g, '')
    if (!/^\d{2}(\d{5})?$/.test(cod)) continue
    out[cod] = { atendimento: num(l[4]) || null, aprendizagem: num(l[6]) || null }
  }
  return out
}

/** Data da portaria escrita no alto da planilha ("Portaria ... de 28 de Agosto de 2026") → AAAAMMDD. */
function dataDaPortaria(linhas) {
  for (const l of linhas.slice(0, 8)) {
    const t = sem(l.join(' ')).toLowerCase()
    const m = t.match(/portaria[^]*?de (\d{1,2}) de ([a-z]+) de (\d{4})/)
    if (m && MESES[m[2]]) return { chave: Number(m[3]) * 10000 + MESES[m[2]] * 100 + Number(m[1]), rotulo: l.join(' ').replace(/;+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140) }
  }
  return { chave: 0, rotulo: '' }
}

/** Redes beneficiadas: UF; Ente; Código IBGE; Coeficiente; Valor previsto (R$) */
function lerRedes(linhas) {
  const out = {}
  for (const l of linhas) {
    if (!ehRede(l)) continue
    const cod = String(l[2]).replace(/\D/g, '')
    if (!/^\d{2}(\d{5})?$/.test(cod)) continue
    out[cod] = { coef: num(l[3]), valor: r2(num(l[4])) }
  }
  return out
}

/** Links das planilhas na página do ano. Prefere CSV; xlsx só quando não há CSV daquele arquivo. */
function acharLinks(html) {
  const todos = [...new Set([...String(html).matchAll(/href="([^"]+\.(?:csv|xlsx)\/@@download\/file)"/gi)].map((m) => (m[1].startsWith('http') ? m[1] : BASE + m[1])))]
  const pegar = (re) => {
    const l = todos.filter((u) => re.test(decodeURIComponent(u.split('/@@')[0].split('/').pop())))
    const csv = l.filter((u) => /\.csv\//i.test(u))
    return csv.length ? csv : l
  }
  return {
    lista: pegar(/lista.*benefici.*vaar/i)[0] || null,
    indicadores: pegar(/indicadores.*vaar/i)[0] || null,
    redes: pegar(/redes.*benefici.*vaar/i).slice(0, 8),
  }
}

async function abrirPagina(ano, buscar) {
  for (let i = 0; i < 4; i++) {
    const r = await buscar(PAGINA(ano), { signal: AbortSignal.timeout(60000), headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } }).catch(() => null)
    if (r && r.ok) return r.text()
    if (r && r.status === 404) return ''
    await new Promise((ok) => setTimeout(ok, 1500))
  }
  return ''
}

/** A publicação de valores mais nova entre as planilhas "redes beneficiadas" (uma por portaria). */
async function redesMaisNovas(urls, fonte, buscar) {
  let melhor = null
  for (const url of urls) {
    try {
      const r = await baixarLerApagar({ fonte, url, buscar, tentativas: 4, ler: (buf) => { const l = linhasDe(buf, url); return { ...dataDaPortaria(l), redes: lerRedes(l) } }, resumo: (x) => `${Object.keys(x.redes).length} redes · ${x.rotulo}` })
      if (Object.keys(r.redes).length && (!melhor || r.chave > melhor.chave)) melhor = r
    } catch { /* tenta a próxima publicação */ }
  }
  return melhor
}

/** Junta tudo para o lugar. Função pura (testável). */
function resumir({ lugar, ano, lista, indicadores, redes, redesAnterior, anoAnterior, nomes = {} }) {
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)]
  const cod = lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo).slice(0, 7)
  const eu = lista.find((x) => x.codigo === cod)
  if (!eu) throw new Error(`A lista do VAAR ${ano} não trouxe ${lugar.nome || cod}`)
  const val = (c, rs) => (rs && rs[c] ? rs[c].valor : 0)
  const doEstado = lista.filter((x) => x.uf === uf)
  const cidades = doEstado.filter((x) => x.codigo.length === 7).map((x) => ({
    nome: nomes[x.codigo] || titulo(x.nome), codigo: x.codigo, beneficiario: x.beneficiario, valor: val(x.codigo, redes?.redes),
    falhou: CONDICOES.filter((c, i) => !x.condicoes[i]).map((c) => c.n),
    sem_evolucao: [!x.evoluiu_atendimento && 'atendimento', !x.evoluiu_aprendizagem && 'aprendizagem'].filter(Boolean),
  }))
  const falhasUf = {}
  for (const c of CONDICOES) falhasUf[c.n] = 0
  for (const x of doEstado) x.condicoes.forEach((ok, i) => { if (!ok) falhasUf[CONDICOES[i].n]++ })
  const brasil = { redes: lista.length, beneficiarias: lista.filter((x) => x.beneficiario).length }
  const valorEu = val(cod, redes?.redes)
  return {
    ano,
    rede: lugar.tipo === 'estado' ? 'Rede estadual' : 'Rede municipal',
    habilitado: eu.habilitado,
    beneficiario: eu.beneficiario,
    condicoes: CONDICOES.map((c, i) => ({ ...c, ok: eu.condicoes[i] })),
    evoluiu_atendimento: eu.evoluiu_atendimento,
    evoluiu_aprendizagem: eu.evoluiu_aprendizagem,
    indicador_atendimento: indicadores?.[cod]?.atendimento ?? null,
    indicador_aprendizagem: indicadores?.[cod]?.aprendizagem ?? null,
    pendencia: eu.pendencia || null,
    valor_previsto: valorEu,
    coeficiente: redes?.redes?.[cod]?.coef ?? null,
    publicacao: redes?.rotulo || null,
    ano_anterior: redesAnterior ? anoAnterior : null,
    valor_anterior: redesAnterior ? val(cod, redesAnterior.redes) : null,
    estado: {
      uf,
      redes: doEstado.length,
      beneficiarias: doEstado.filter((x) => x.beneficiario).length,
      valor_total: r2(doEstado.reduce((s, x) => s + val(x.codigo, redes?.redes), 0)),
      falhas_por_condicao: falhasUf,
      rede_estadual_recebe: !!doEstado.find((x) => x.codigo.length === 2)?.beneficiario,
    },
    brasil,
    cidades_que_recebem: cidades.filter((c) => c.beneficiario).sort((a, b) => b.valor - a.valor).slice(0, 15),
    cidades_que_nao_recebem: cidades.filter((c) => !c.beneficiario).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
  }
}

async function coletarVaar(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const fonte = 'vaar'
  const atual = hoje.getFullYear()
  let ano = null, links = null
  for (const a of [atual + 1, atual, atual - 1]) {
    const html = await abrirPagina(a, buscar)
    const l = html ? acharLinks(html) : null
    if (l && l.lista) { ano = a; links = l; break }
  }
  if (!links) throw new Error('A página do Fundeb no FNDE não trouxe a lista do VAAR')
  const lista = await baixarLerApagar({ fonte, url: links.lista, buscar, ler: (buf) => lerLista(linhasDe(buf, links.lista)), resumo: (x) => `${x.length} redes na lista do VAAR ${ano}` })
  if (lista.length < 1000) throw new Error(`A lista do VAAR ${ano} veio com só ${lista.length} redes`)
  const indicadores = links.indicadores ? await baixarLerApagar({ fonte, url: links.indicadores, buscar, ler: (buf) => lerIndicadores(linhasDe(buf, links.indicadores)), resumo: (x) => `${Object.keys(x).length} redes com indicadores` }).catch(() => null) : null
  const redes = await redesMaisNovas(links.redes, fonte, buscar)
  // Ano anterior: só o valor recebido, para comparar.
  let redesAnterior = null
  const htmlAnt = await abrirPagina(ano - 1, buscar)
  if (htmlAnt) redesAnterior = await redesMaisNovas(acharLinks(htmlAnt).redes, fonte, buscar).catch(() => null)
  const nomes = {}
  try { for (const c of await require('./federal').cidadesDaUf(UF_SIGLA[String(lugar.codigo).slice(0, 2)])) nomes[String(c.codigo || c.id || '').slice(0, 7)] = c.nome } catch { /* fica o nome da planilha */ }
  const r = resumir({ lugar, ano, lista, indicadores, redes, redesAnterior, anoAnterior: ano - 1, nomes })
  return {
    ...r,
    valor: r.valor_previsto,
    unidade: 'R$',
    fonte: 'FNDE, complementação VAAR do Fundeb',
    periodo_rotulo: `Fundeb ${ano}`,
    aviso: redes ? null : 'O valor previsto não pôde ser lido desta vez; a situação das condições está atualizada.',
  }
}

module.exports = { coletarVaar, lerLista, lerIndicadores, lerRedes, dataDaPortaria, acharLinks, resumir, linhasCsv, num, CONDICOES }
