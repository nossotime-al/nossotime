/*
 * Robô do TABNET para o SINASC, nascidos vivos (B1-16). Uma vez por semana. Mesmo robô do SIH (functions/sih.js):
 * formulário "Nascidos vivos" do estado (http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sinasc/cnv/nv{UF}.def),
 * por residência da mãe. Arquivos por ano (o Ministério fecha cada ano com 1 a 2 anos de atraso).
 * Pedidos (cada um × ano, últimos 6 anos): peso ao nascer, duração da gestação, consultas de pré-natal e tipo de parto.
 * O robô separa: baixo peso (< 2.500 g), prematuros (< 37 semanas), pré-natal com 7 ou mais consultas, partos normais e cesáreas.
 * Fora da média = último ano 10% pior que a média dos anos anteriores (alerta em functions/alertas.js).
 * Os nascidos vivos também viram a população-alvo da cobertura de vacina (B1-10, functions/pni.js), como o Ministério faz.
 */
const { lerFormulario, lerTabela, corpo, opcao, campo, pegar, TABNET } = require('./sih')
const { anoArquivo, anoDe } = require('./sim')

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const r1 = (v) => Math.round(v * 10) / 10

/** Tabela categoria × ano → { anos: [..], linhas: [{ nome, porAno: {ano: n} }], total: {ano: n} } */
function porAno(t) {
  const anos = t[0].map(anoDe)
  const linhas = [], total = {}
  for (const l of t.slice(1)) {
    const porAnoL = {}
    anos.forEach((a, j) => { if (a) porAnoL[a] = typeof l[j] === 'number' ? l[j] : 0 })
    if (/^total/i.test(l[0])) Object.assign(total, porAnoL)
    else linhas.push({ nome: String(l[0]).trim(), porAno: porAnoL })
  }
  if (!Object.keys(total).length) for (const l of linhas) for (const [a, n] of Object.entries(l.porAno)) total[a] = (total[a] || 0) + n
  return { anos: anos.filter(Boolean).sort(), linhas, total }
}
const soma = (tab, filtro) => { const out = {}; for (const l of tab.linhas.filter((x) => filtro(sem(x.nome)))) for (const [a, n] of Object.entries(l.porAno)) out[a] = (out[a] || 0) + n; return out }
// peso: "Menos de 500g", "500 a 999g", "1000 a 1499 g", "1500 a 2499 g" são baixo peso
const baixoPeso = (n) => /menos de 500|^500 a 999|^1\.?000 a 1\.?499|^1\.?500 a 2\.?499/.test(n)
// gestação: menos de 22, 22 a 27, 28 a 31, 32 a 36 semanas são prematuros
const prematuro = (n) => /menos de 22|22 a 27|28 a 31|32 a 36/.test(n) // "De 32 a 36 semanas" (sem âncora, 11/12)
const ignorado = (n) => /ignorad|nao informad/.test(n)

async function coletarSinasc(lugar) {
  const uf = String(lugar.uf || '').toLowerCase()
  if (!uf) throw new Error('Sem estado para o TABNET')
  const def = `sinasc/cnv/nv${uf}.def`
  const form = lerFormulario(await pegar(`${TABNET}/cgi/deftohtm.exe?${def}`))
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kArq = campo(c, 'Arquivos'), kMun = campo(c, 'SMunicípio'), kLinha = campo(c, 'Linha'), kCol = campo(c, 'Coluna'), kInc = campo(c, 'Incremento')
  if (!kArq || !kLinha || !kInc || !kCol) throw new Error('O formulário do TABNET mudou (sem Linha, Coluna, Conteúdo ou Períodos)')
  const arquivos = c[kArq].filter((o) => anoArquivo(o.valor)).sort((a, b) => anoArquivo(b.valor) - anoArquivo(a.valor)).slice(0, 6)
  if (!arquivos.length) throw new Error('TABNET sem anos disponíveis')
  let filtroMunicipio = null
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    filtroMunicipio = (c[kMun] || []).find((o) => o.texto.startsWith(cod6))
    if (!filtroMunicipio) throw new Error(`Município ${cod6} não está na lista do TABNET`)
  }
  const nasc = opcao(c[kInc], 'Nascim p/resid.mãe', 'Nascim p/resid.mae', 'Nascimentos')
  const colAno = opcao(c[kCol], 'Ano do nascimento')
  if (!nasc || !colAno) throw new Error('TABNET sem "Nascimentos" ou "Ano do nascimento"')
  const pedir = async (...nomes) => {
    const linha = opcao(c[kLinha], ...nomes)
    if (!linha) return null
    await espera(1200)
    return porAno(lerTabela(await pegar(acao, corpo(form, { linha, coluna: colAno, conteudos: [nasc], arquivos, filtroMunicipio }))))
  }
  const peso = await pedir('Peso ao nascer')
  if (!peso) throw new Error('TABNET sem "Peso ao nascer"')
  const gest = await pedir('Duração gestação', 'Duracao gestacao').catch(() => null)
  const pre = await pedir('Consult pré-natal', 'Consult pre-natal', 'Consultas pré-natal').catch(() => null)
  const parto = await pedir('Tipo de parto').catch(() => null)

  const total = peso.total
  const anos = peso.anos
  const conhecidos = (tab, a) => (tab ? tab.linhas.filter((l) => !ignorado(sem(l.nome))).reduce((s, l) => s + (l.porAno[a] || 0), 0) : 0)
  const pctDe = (parte, tab, a) => { const base = conhecidos(tab, a) || total[a]; return base ? r1(((parte[a] || 0) / base) * 100) : null }
  const bp = soma(peso, baixoPeso)
  const pm = gest ? soma(gest, prematuro) : {}
  const p7 = pre ? soma(pre, (n) => /7 ou mais/.test(n)) : {}
  const ces = parto ? soma(parto, (n) => /cesar/.test(n)) : {}
  const vag = parto ? soma(parto, (n) => /vaginal|normal/.test(n)) : {}
  const serie = anos.map((a) => ({
    ano: a, nascidos: total[a] || 0,
    baixo_peso: bp[a] || 0, baixo_peso_pct: pctDe(bp, peso, a),
    prematuros: gest ? pm[a] || 0 : null, prematuros_pct: gest ? pctDe(pm, gest, a) : null,
    prenatal7: pre ? p7[a] || 0 : null, prenatal7_pct: pre ? pctDe(p7, pre, a) : null,
    cesareas: parto ? ces[a] || 0 : null, normais: parto ? vag[a] || 0 : null, cesarea_pct: parto ? pctDe(ces, parto, a) : null,
  }))
  const ult = serie[serie.length - 1]
  const antes = serie.slice(0, -1)
  const media = (k) => { const l = antes.map((x) => x[k]).filter((v) => v != null); return l.length ? r1(l.reduce((s, v) => s + v, 0) / l.length) : null }
  // pior = sobe (baixo peso, prematuros, cesárea) ou cai (pré-natal 7+)
  const INDICADORES = [['baixo_peso_pct', 'Baixo peso ao nascer', 1], ['prematuros_pct', 'Prematuros', 1], ['prenatal7_pct', 'Pré-natal com 7 ou mais consultas', -1], ['cesarea_pct', 'Cesáreas', 1]]
  const indicadores = INDICADORES.map(([k, nome, lado]) => {
    const m = media(k), v = ult[k]
    const fora = v != null && m && ult.nascidos >= 100 && (lado > 0 ? v >= m * 1.1 : v <= m * 0.9)
    return { id: k, nome, valor: v, media: m, pior_quando: lado > 0 ? 'sobe' : 'cai', fora: Boolean(fora) }
  })
  return {
    valor: ult.nascidos, unidade: 'nascidos vivos', fonte: 'DATASUS · TABNET (SINASC, nascidos vivos por residência da mãe)',
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    ano: ult.ano, ultimo: ult, ano_anterior: serie.length > 1 ? serie[serie.length - 2] : null,
    indicadores, fora_da_media: indicadores.filter((x) => x.fora).map((x) => x.nome),
    serie,
    aviso: `O Ministério da Saúde fecha os nascimentos de cada ano com 1 a 2 anos de atraso. O último ano disponível é ${ult.ano}${ult.ano >= new Date().getFullYear() - 1 ? ' (ainda preliminar)' : ''}.`,
  }
}

module.exports = { coletarSinasc, porAno, prematuro }
