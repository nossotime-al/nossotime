/*
 * Robô do TABNET para o SISCAN, rastreamento de câncer (B1-17). Uma vez por semana. Mesmo robô do SIH (functions/sih.js).
 * Telas públicas do TABNET (o sistema do operador, com senha, NÃO se usa):
 *   mamografia por paciente:      http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/mamografia_pacbr.def
 *   citologia do colo do útero:   http://tabnet.datasus.gov.br/cgi/dhdat.exe?siscan/cito_colo_pacbr.def
 * O robô pede os exames por mês, filtrando pelo MUNICÍPIO DE RESIDÊNCIA da paciente (governo: UF de residência).
 * Grava a quantidade e o período. Comparação: últimos 12 meses × os 12 anteriores, e o último mês × o mesmo mês do ano anterior.
 * Caiu fora da média = últimos 3 meses 20% abaixo dos mesmos 3 meses do ano anterior (alerta em functions/alertas.js).
 * Se uma tela recusar, o exame fica com o último número. Se nunca veio nada, o quadro fica sem série, com o link.
 */
const { lerFormulario, lerTabela, mesDe, corpo, opcao, campo, pegar, TABNET, decod, sem, latin1, entidades } = require('./sih')

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const MES_NOME = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const UFS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const EXAMES = [
  { id: 'mamografia', nome: 'Mamografias', defs: ['siscan/mamografia_pacbr.def'], link: `${TABNET}/cgi/dhdat.exe?siscan/mamografia_pacbr.def` },
  { id: 'citologia', nome: 'Citologias do colo do útero', defs: ['siscan/cito_colo_pacbr.def', 'siscan/citologia_colo_pacbr.def'], link: `${TABNET}/cgi/dhdat.exe?siscan/cito_colo_pacbr.def` },
]
const sufixo = (v) => { const m = String(v).match(/(\d{4})\.dbf$/i); return m ? m[1] : '' }

async function abrir(def) {
  for (const tela of ['dhdat.exe', 'deftohtm.exe']) {
    try {
      const f = lerFormulario(await pegar(`${TABNET}/cgi/${tela}?${def}`))
      if (campo(f.campos, 'Linha') && campo(f.campos, 'Arquivos')) return f
    } catch { /* tenta a outra tela */ }
  }
  return null
}

/* 11/12: o SISCAN mudou para o tabulador novo do DATASUS (dhdat.exe). O formulário não tem "Arquivos": os anos vêm em
 * "PAno" (valor "2026|2026|4"), o pedido vai para webtabx.exe e a resposta é uma tabela HTML com ponto no milhar.
 * O robô faz o que a pessoa faz na tela: linha "Mes/Ano competenc", pacientes, anos mais novos, filtro da residência. */
function lerTabelaHtml(html) {
  const tabelas = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)].map((m) => m[0])
  const linhasDe = (t) => [...t.matchAll(/<tr[\s\S]*?<\/tr>/gi)].map((r) => [...r[0].matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi)].map((c) => entidades(c[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()))
  const melhor = tabelas.map(linhasDe).filter((l) => l.length > 1).sort((a, b) => b.length - a.length)[0]
  if (!melhor) {
    const aviso = (entidades(html.replace(/<[^>]*>/g, ' ')).match(/(nenhum registro[^.]*|erro[^.]*)/i) || [])[1]
    throw new Error(aviso ? `TABNET: ${aviso.trim()}` : 'TABNET não devolveu a tabela')
  }
  const num = (t) => { t = String(t).trim(); if (t === '-' || t === '') return 0; const n = Number(t.replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : t }
  return melhor.map((l, i) => l.map((c, j) => (i === 0 || j === 0 ? c : num(c))))
}

/** Campo da tela nova pelo começo do nome ("PAno competencia" → PAno). */
const chave = (c, ini) => Object.keys(c).find((k) => k === ini || k.startsWith(ini + ' '))
/** Tela nova (TabnetBD) devolve a tabela dentro de um gráfico do Google: ["MARÇO/2026", {v: 2015.0, f: '2.015'}], ... (11/12). */
function lerTabelaGoogle(html) {
  const linhas = [...html.matchAll(/\[\s*"([^"]+)"\s*,((?:\s*\{[^}]*\}\s*,?)+)\]/g)]
    .map((m) => [entidades(m[1]).trim(), ...[...m[2].matchAll(/\bv\s*:\s*(-?[\d.]+|null)/g)].map((v) => (v[1] === 'null' ? 0 : Number(v[1])))])
  if (!linhas.length) return null
  const cab = [...html.matchAll(/addColumn\(\s*'[^']*'\s*,\s*'([^']*)'/g)].map((m) => entidades(m[1]))
  return [cab.length ? cab : ['Linha', ...linhas[0].slice(1).map((_, i) => `Coluna ${i + 1}`)], ...linhas]
}
async function pedirNovo(def, form, lugar) {
  const c = form.campos
  const kAno = chave(c, 'PAno')
  const linha = (c.Linha || []).find((o) => /^mes\/ano/.test(sem(o.texto))) || (c.Linha || []).find((o) => /mes/.test(sem(o.texto)) && /ano/.test(sem(o.texto)))
    || (c.Linha || []).find((o) => /^(mes|competencia)/.test(sem(o.texto)))
    // citologia só tem o ano (DATASUS não publica por mês nesta tela): pede por ano (11/12)
    || (c.Linha || []).find((o) => /^ano/.test(sem(o.texto)))
  if (!linha) throw new Error(`a tela não tem a linha por mês (tem: ${(c.Linha || []).map((o) => o.texto).join(', ').slice(0, 200)})`)
  const coluna = (c.Coluna || []).find((o) => /nao.?ativa/.test(sem(o.valor))) || (c.Coluna || [])[0]
  const conteudo = (c.Incremento || [])[0]
  if (!conteudo) throw new Error('a tela não tem o conteúdo')
  const anos = (c[kAno] || []).filter((o) => /^\d{4}/.test(o.valor)).sort((a, b) => b.valor.localeCompare(a.valor)).slice(0, 3)
  if (!anos.length) throw new Error('a tela não tem os anos')
  const partes = [['Linha', linha.valor], ['Coluna', coluna ? coluna.valor : '--Não-Ativa--'], ['Incremento', conteudo.valor], ...anos.map((a) => [kAno, a.valor])]
  const cod6 = String(lugar.codigo).slice(0, 6)
  const nomeUf = UFS[String(lugar.uf).toUpperCase()] || lugar.nome
  let achouLugar = false
  for (const k of Object.keys(c)) {
    if (!/^[SX]/.test(k) || !c[k].length) continue
    let escolhido = null
    if (lugar.tipo === 'municipio' && /munic/.test(sem(k))) escolhido = c[k].find((o) => o.texto.startsWith(cod6))
    if (lugar.tipo !== 'municipio' && /^suf\b/.test(sem(k))) escolhido = c[k].find((o) => sem(o.texto) === sem(nomeUf))
    if (escolhido) achouLugar = true
    const todas = c[k].find((o) => /TODAS_AS_CATEGORIAS/i.test(o.valor)) || c[k][0]
    partes.push([k, (escolhido || todas).valor])
  }
  if (!achouLugar) throw new Error(lugar.tipo === 'municipio' ? `a cidade ${cod6} não está na lista de residência` : `o estado ${lugar.uf} não está na lista de residência`)
  partes.push(['nomedef', def], ['grafico', ''])
  const resp = await pegar(`${TABNET}/cgi/webtabx.exe?${def}`, partes.map(([k, v]) => latin1(`${k}=${v}`)).join('&'))
  if (/<pre/i.test(resp) && !/<table/i.test(resp)) return lerTabela(resp)
  return lerTabelaGoogle(resp) || lerTabelaHtml(resp)
}

async function umExame(ex, lugar) {
  // tabulador novo (dhdat.exe → webtabx.exe)
  for (const d of ex.defs) {
    let f = null
    try { f = lerFormulario(await pegar(`${TABNET}/cgi/dhdat.exe?${d}`)) } catch { f = null }
    if (f && f.campos.Linha && chave(f.campos, 'PAno')) {
      const t = await pedirNovo(d, f, lugar)
      return t.slice(1).some((l) => mesDe(l[0])) ? resumirExame(ex, t) : resumirAno(ex, t)
    }
  }
  let form = null, def = null
  for (const d of ex.defs) { form = await abrir(d); if (form) { def = d; break } }
  if (!form) throw new Error('a tela do TABNET não abriu')
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const kLinha = campo(c, 'Linha'), kInc = campo(c, 'Incremento'), kArq = campo(c, 'Arquivos')
  const linha = opcao(c[kLinha], 'Mês/Ano do resultado', 'Ano/Mês do resultado', 'Mês/Ano resultado', 'Competência', 'Mês/Ano')
    || (c[kLinha] || []).find((o) => /mes/.test(sem(o.texto)) && /ano/.test(sem(o.texto)))
  if (!linha) throw new Error('a tela não tem a linha por mês')
  const conteudo = (c[kInc] || [])[0]
  if (!conteudo) throw new Error('a tela não tem o conteúdo')
  const arquivos = (c[kArq] || []).filter((o) => sufixo(o.valor)).sort((a, b) => sufixo(b.valor).localeCompare(sufixo(a.valor))).slice(0, 25)
  const usar = arquivos.length ? arquivos : (c[kArq] || []).slice(0, 3)
  // filtro de residência: município (cidade) ou UF (governo)
  const filtros = {}
  const chaves = Object.keys(c).filter((k) => /^S/.test(k))
  if (lugar.tipo === 'municipio') {
    const k = chaves.find((x) => /municipio/.test(sem(decod(x))) && /resid/.test(sem(decod(x)))) || chaves.find((x) => /municipio/.test(sem(decod(x))))
    const cod6 = String(lugar.codigo).slice(0, 6)
    const o = k && c[k].find((x) => x.texto.startsWith(cod6) || sem(x.texto).includes(sem(lugar.nome || '-')))
    if (!o) throw new Error(`a cidade ${cod6} não está na lista de residência`)
    filtros[k] = o
  } else {
    const k = chaves.find((x) => /\buf\b|unidade da federacao/.test(sem(decod(x)).replace(/^s/, ' ')) && /resid/.test(sem(decod(x)))) || chaves.find((x) => /\buf\b|unidade da federacao/.test(sem(decod(x)).replace(/^s/, ' ')))
    const nomeUf = UFS[String(lugar.uf).toUpperCase()] || lugar.nome
    const o = k && c[k].find((x) => sem(x.texto).includes(sem(nomeUf)) || x.texto.startsWith(String(lugar.codigo).slice(0, 2) + ' '))
    if (!o) throw new Error(`o estado ${lugar.uf} não está na lista de residência`)
    filtros[k] = o
  }
  return resumirExame(ex, lerTabela(await pegar(acao, corpo(form, { linha, conteudos: [conteudo], arquivos: usar, filtros }))))
}

/** Exame que o DATASUS só publica por ano: guarda os totais por ano (o cartão continua com o link; a IA lê os números). */
function resumirAno(ex, t) {
  const por_ano = t.slice(1).map((l) => ({ ano: Number(String(l[0]).match(/(?:19|20)\d\d/)?.[0]), n: typeof l[1] === 'number' ? l[1] : 0 }))
    .filter((x) => x.ano).sort((a, b) => a.ano - b.ano)
  if (!por_ano.length) throw new Error('a tela não devolveu anos')
  return { id: ex.id, nome: ex.nome, link: ex.link, sem_serie: true, por_ano, ano: por_ano.at(-1).ano, ultimo_ano: por_ano.at(-1).n,
    aviso_serie: 'O DATASUS publica este exame só por ano; o ano mais recente pode estar incompleto.' }
}
function resumirExame(ex, t) {
  const serie = t.slice(1).map((l) => ({ mes: mesDe(l[0]), n: typeof l[1] === 'number' ? l[1] : 0 })).filter((x) => x.mes)
  const porMes = new Map()
  for (const x of serie) porMes.set(x.mes, (porMes.get(x.mes) || 0) + x.n)
  const lista = [...porMes.entries()].map(([mes, n]) => ({ mes, n })).sort((a, b) => a.mes.localeCompare(b.mes)).slice(-24)
  if (!lista.length) throw new Error('a tela não devolveu meses')
  const ult = lista[lista.length - 1]
  const n = (m) => (lista.find((x) => x.mes === m) || {}).n || 0
  const menosAno = (m) => `${Number(m.slice(0, 4)) - 1}-${m.slice(5)}`
  const ult12 = lista.slice(-12).reduce((s, x) => s + x.n, 0)
  const ant12 = lista.length >= 24 ? lista.slice(-24, -12).reduce((s, x) => s + x.n, 0) : null
  const tres = lista.slice(-3)
  const tresAgora = tres.reduce((s, x) => s + x.n, 0)
  const tresAntes = tres.reduce((s, x) => s + n(menosAno(x.mes)), 0)
  const caiu = tresAntes >= 50 && tresAgora <= tresAntes * 0.8
  return {
    id: ex.id, nome: ex.nome, link: ex.link, mes: ult.mes, mes_rotulo: `${MES_NOME[Number(ult.mes.slice(5)) - 1]} de ${ult.mes.slice(0, 4)}`,
    ultimo: ult.n, mesmo_mes_ano_passado: n(menosAno(ult.mes)) || null, ultimos12: ult12, anteriores12: ant12,
    tres_meses: tresAgora, tres_meses_ano_passado: tresAntes || null, caiu, serie: lista,
  }
}

async function coletarSiscan(lugar, { antigo } = {}) {
  const exames = {}, erros = []
  for (const ex of EXAMES) {
    try { exames[ex.id] = await umExame(ex, lugar); await espera(1500) } catch (x) {
      erros.push(`${ex.nome}: ${x.message}`)
      // fica o último número bom desse exame
      const velho = antigo && antigo.exames && antigo.exames[ex.id]
      exames[ex.id] = velho ? { ...velho, desatualizado: true } : { id: ex.id, nome: ex.nome, link: ex.link, sem_serie: true }
    }
  }
  if (Object.values(exames).every((e) => e.sem_serie && !e.por_ano)) throw new Error(`TABNET do SISCAN: ${erros.join('; ')}`)
  const caiu = Object.values(exames).filter((e) => e.caiu && !e.desatualizado).map((e) => e.nome)
  return {
    valor: Object.values(exames).reduce((s, e) => s + (e.ultimos12 || 0), 0), unidade: 'exames em 12 meses',
    fonte: 'DATASUS · TABNET (SISCAN, por residência da paciente)', local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    exames, caiu, ...(erros.length ? { aviso: `Não atualizou agora: ${erros.join('; ')}. Fica o último número.` } : {}),
  }
}

module.exports = { coletarSiscan, EXAMES, lerTabelaHtml, lerTabelaGoogle, resumirAno }
