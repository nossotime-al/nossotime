/*
 * Robô do TABNET para o SIM, mortalidade (B1-15). Uma vez por semana. Mesmo robô do SIH (functions/sih.js):
 * formulário "Óbitos por residência, CID-10" do estado (http://tabnet.datasus.gov.br/cgi/deftohtm.exe?sim/cnv/obt10{UF}.def).
 * Os arquivos do SIM são por ANO e o Ministério fecha cada ano com 1 a 2 anos de atraso (o último ano pode ser preliminar).
 * Pedidos: (a) óbitos por mês × ano (últimos 3 anos); (b) óbitos por capítulo da CID-10 (a causa) × ano (últimos 6 anos).
 * Causa fora da média = último ano 15% acima da média dos anos anteriores (com 20+ óbitos). Alerta em functions/alertas.js.
 * Cidade = filtro Município (6 números), por residência; governo = estado inteiro.
 */
const { lerFormulario, lerTabela, corpo, opcao, campo, pegar, TABNET } = require('./sih')

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const anoDe = (t) => { const m = String(t).match(/(?:^|\D)((?:19|20)\d\d)(?:\D|$)/); return m ? Number(m[1]) : null }
/** Ano do arquivo: obtAL22.dbf → 2022, obtAL2022.dbf → 2022. */
/* "nval24.dbf" = 2024, mas "nval99.dbf" = 1999 (antes virava 2099 e o robô pedia os anos de 1994 a 1999, 11/12). */
const anoArquivo = (v) => { const m = String(v).match(/(\d{2,4})\.dbf/i); if (!m) return null; const n = Number(m[1]); if (n >= 100) return n; return n <= (new Date().getFullYear() % 100) + 1 ? 2000 + n : 1900 + n }

async function coletarSim(lugar) {
  const uf = String(lugar.uf || '').toLowerCase()
  if (!uf) throw new Error('Sem estado para o TABNET')
  const def = `sim/cnv/obt10${uf}.def`
  const form = lerFormulario(await pegar(`${TABNET}/cgi/deftohtm.exe?${def}`))
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kArq = campo(c, 'Arquivos'), kMun = campo(c, 'SMunicípio'), kLinha = campo(c, 'Linha'), kCol = campo(c, 'Coluna'), kInc = campo(c, 'Incremento')
  if (!kArq || !kLinha || !kInc || !kCol) throw new Error('O formulário do TABNET mudou (sem Linha, Coluna, Conteúdo ou Períodos)')
  const arquivos = c[kArq].filter((o) => anoArquivo(o.valor)).sort((a, b) => anoArquivo(b.valor) - anoArquivo(a.valor))
  if (!arquivos.length) throw new Error('TABNET sem anos disponíveis')
  let filtroMunicipio = null
  if (lugar.tipo === 'municipio') {
    const cod6 = String(lugar.codigo).slice(0, 6)
    filtroMunicipio = (c[kMun] || []).find((o) => o.texto.startsWith(cod6))
    if (!filtroMunicipio) throw new Error(`Município ${cod6} não está na lista do TABNET`)
  }
  const obitos = opcao(c[kInc], 'Óbitos p/Residênc', 'Obitos p/Residenc', 'Óbitos')
  const colAno = opcao(c[kCol], 'Ano do Óbito', 'Ano do Obito')
  const linhaMes = opcao(c[kLinha], 'Mês do Óbito', 'Mes do Obito')
  const linhaCap = opcao(c[kLinha], 'Capítulo CID-10', 'Capitulo CID-10')
  if (!obitos || !colAno || !linhaCap) throw new Error('TABNET sem "Óbitos", "Ano do Óbito" ou "Capítulo CID-10"')

  // (b) causas × ano, últimos 6 anos
  const t = lerTabela(await pegar(acao, corpo(form, { linha: linhaCap, coluna: colAno, conteudos: [obitos], arquivos: arquivos.slice(0, 6), filtroMunicipio })))
  const anos = t[0].map(anoDe)
  const ultimoAno = Math.max(...anos.filter(Boolean))
  const totais = {}
  const causas = t.slice(1).filter((l) => !/^total/i.test(l[0])).map((l) => {
    const serie = anos.map((a, j) => (a ? { ano: a, n: typeof l[j] === 'number' ? l[j] : 0 } : null)).filter(Boolean).sort((x, y) => x.ano - y.ano)
    for (const x of serie) totais[x.ano] = (totais[x.ano] || 0) + x.n
    const ult = (serie.find((x) => x.ano === ultimoAno) || {}).n || 0
    const ant = serie.find((x) => x.ano === ultimoAno - 1)
    const antes = serie.filter((x) => x.ano < ultimoAno)
    const media = antes.length ? Math.round(antes.reduce((s, x) => s + x.n, 0) / antes.length) : null
    const nome = String(l[0]).replace(/^[IVXL]+\.?\s*/, '').trim()
    return { nome: nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase(), ultimo: ult, ano_anterior: ant ? ant.n : null, media, serie,
      acima: Boolean(media && ult >= 20 && ult >= media * 1.15) }
  }).filter((x) => x.serie.length).sort((a, b) => b.ultimo - a.ultimo)
  if (!causas.length) throw new Error('TABNET devolveu a tabela sem causas')

  // (a) mês × ano, últimos 3 anos
  let meses = []
  if (linhaMes) {
    try {
      await espera(1500)
      const tm = lerTabela(await pegar(acao, corpo(form, { linha: linhaMes, coluna: colAno, conteudos: [obitos], arquivos: arquivos.slice(0, 3), filtroMunicipio })))
      const anosM = tm[0].map(anoDe)
      for (const l of tm.slice(1)) {
        const mi = MESES.findIndex((m) => sem(l[0]).startsWith(m.slice(0, 3)))
        if (mi < 0) continue
        anosM.forEach((a, j) => { if (a && typeof l[j] === 'number') meses.push({ mes: `${a}-${String(mi + 1).padStart(2, '0')}`, n: l[j] }) })
      }
      meses.sort((a, b) => a.mes.localeCompare(b.mes))
    } catch { meses = [] }
  }
  const total = totais[ultimoAno] || 0
  const totalAnt = totais[ultimoAno - 1] || null
  return {
    valor: total, unidade: 'óbitos', fonte: 'DATASUS · TABNET (SIM, óbitos por residência)',
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    ano: ultimoAno, total, total_ano_anterior: totalAnt,
    causas: causas.slice(0, 12),
    causas_acima: causas.filter((x) => x.acima).map((x) => x.nome),
    meses: meses.slice(-36),
    totais: Object.entries(totais).map(([ano, n]) => ({ ano: Number(ano), n })).sort((a, b) => a.ano - b.ano),
    aviso: `O Ministério da Saúde fecha os óbitos de cada ano com 1 a 2 anos de atraso. O último ano disponível é ${ultimoAno}${ultimoAno >= new Date().getFullYear() - 1 ? ' (ainda preliminar)' : ''}.`,
  }
}

module.exports = { coletarSim, anoArquivo, anoDe }
