/*
 * Mapa da gestão, Contas e controle (20/12): empresas e pessoas punidas e impedidas de contratar com o poder público,
 * pelos cadastros da CGU no Portal da Transparência: CEIS (inidôneas e suspensas) e CNEP (punidas pela Lei
 * Anticorrupção). O arquivo do dia (zip com CSV ";" latin-1) sai em portaldatransparencia.gov.br/download-de-dados/
 * {ceis|cnep}/{AAAAMMDD}; a data do arquivo mais novo está na própria página de download.
 * Só contagens: nenhum nome, CPF ou CNPJ de quem foi punido é guardado. O que se vê é quem PUNE: quantas sanções os
 * órgãos do estado e da cidade registraram, se o Executivo do cliente registra as suas, e a posição do estado no país.
 */
const AdmZip = require('adm-zip')
const { baixarLerApagar } = require('./robo-arquivos')

const SITE = 'https://portaldatransparencia.gov.br/download-de-dados'
const cab = { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
// Justiça, Ministério Público e tribunais de contas: punem, mas não são o Executivo do cliente
const JUSTICA = /TRIBUNAL|JUSTICA|VARA|JUIZO|GRAU|MINISTERIO PUBLICO|PROCURADORIA|DEFENSORIA|CONSELHO NACIONAL/

/** CSV inteiro em linhas de campos (aspas com ";" e quebras de linha dentro). */
function linhasCsv(txt) {
  const out = []
  let cur = '', q = false, linha = []
  for (let i = 0; i < txt.length; i++) {
    const ch = txt[i]
    if (q) {
      if (ch === '"') { if (txt[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += ch
    } else if (ch === '"') q = true
    else if (ch === ';') { linha.push(cur); cur = '' }
    else if (ch === '\n') { linha.push(cur.replace(/\r$/, '')); out.push(linha); linha = []; cur = '' }
    else cur += ch
  }
  if (cur || linha.length) { linha.push(cur.replace(/\r$/, '')); out.push(linha) }
  return out.filter((l) => l.length > 1)
}

/** Lê o zip e devolve só o que interessa de cada sanção (sem nome nem documento de quem foi punido). */
function sancoes(buf) {
  const zip = new AdmZip(buf)
  const e = zip.getEntries().find((x) => /\.csv$/i.test(x.entryName))
  if (!e) throw new Error('o arquivo da CGU veio sem o CSV')
  const linhas = linhasCsv(e.getData().toString('latin1'))
  const cabeca = (linhas.shift() || []).map(sem)
  const col = (re) => cabeca.findIndex((c) => re.test(c))
  const ix = { cad: col(/^CADASTRO$/), tipo: col(/^TIPO DE PESSOA/), cat: col(/^CATEGORIA DA SANCAO/), ini: col(/^DATA INICIO SANCAO/), fim: col(/^DATA FINAL SANCAO/),
    orgao: col(/^ORGAO SANCIONADOR/), uf: col(/^UF ORGAO SANCIONADOR/), esfera: col(/^ESFERA ORGAO SANCIONADOR/), multa: col(/^VALOR DA MULTA/) }
  if ([ix.cat, ix.ini, ix.orgao, ix.uf, ix.esfera].some((i) => i < 0)) throw new Error(`o arquivo da CGU mudou de formato (cabeçalho: ${cabeca.slice(0, 8).join(', ')})`)
  return linhas.map((l) => ({
    cadastro: String(l[ix.cad] || '').trim(), pessoa: String(l[ix.tipo] || '').trim() === 'F' ? 'pessoa' : 'empresa', categoria: String(l[ix.cat] || '').trim(),
    ini: String(l[ix.ini] || '').trim(), fim: String(l[ix.fim] || '').trim(), orgao: String(l[ix.orgao] || '').replace(/\s+/g, ' ').trim(),
    uf: String(l[ix.uf] || '').trim().toUpperCase(), esfera: String(l[ix.esfera] || '').trim().toUpperCase(),
    multa: ix.multa >= 0 ? Number(String(l[ix.multa] || '').replace(/\./g, '').replace(',', '.')) || 0 : 0,
  }))
}

const data = (s) => { const m = String(s).match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : null }
const ativa = (s, hoje) => { const f = data(s.fim); return !f || f >= hoje }
const conta = (lista, f) => { const o = {}; for (const x of lista) { const k = f(x) || 'Sem informação'; o[k] = (o[k] || 0) + 1 } return Object.entries(o).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n) }

/** Resumo do estado e da cidade. Função pura (testável). */
function resumir(lista, { uf, cidade = null, hoje = new Date() }) {
  const at = lista.filter((s) => ativa(s, hoje))
  const local = at.filter((s) => s.esfera === 'ESTADUAL' || s.esfera === 'MUNICIPAL')
  const porUf = {}
  for (const s of local) if (s.uf) porUf[s.uf] = (porUf[s.uf] || 0) + 1
  const ranking = Object.entries(porUf).sort((a, b) => b[1] - a[1])
  const doUf = at.filter((s) => s.uf === uf)
  const executivoEstado = doUf.filter((s) => s.esfera === 'ESTADUAL' && !JUSTICA.test(sem(s.orgao)))
  const prefeituras = doUf.filter((s) => s.esfera === 'MUNICIPAL' && !JUSTICA.test(sem(s.orgao)))
  const anoAtual = hoje.getUTCFullYear()
  const porAno = {}
  for (const s of lista.filter((x) => x.uf === uf)) { const d = data(s.ini); if (d && d.getUTCFullYear() >= anoAtual - 4) porAno[d.getUTCFullYear()] = (porAno[d.getUTCFullYear()] || 0) + 1 }
  const nomeCidade = cidade ? sem(cidade) : null
  const daPrefeitura = nomeCidade ? prefeituras.filter((s) => sem(s.orgao).includes(nomeCidade)) : null
  const naCidade = nomeCidade ? doUf.filter((s) => sem(s.orgao).includes(nomeCidade)) : null
  return {
    brasil: { ativas: at.length, ceis: at.filter((s) => s.cadastro === 'CEIS').length, cnep: at.filter((s) => s.cadastro === 'CNEP').length },
    estado: {
      ativas: doUf.length, ceis: doUf.filter((s) => s.cadastro === 'CEIS').length, cnep: doUf.filter((s) => s.cadastro === 'CNEP').length,
      empresas: doUf.filter((s) => s.pessoa === 'empresa').length,
      por_esfera: conta(doUf, (s) => ({ FEDERAL: 'Órgãos federais no estado', ESTADUAL: 'Órgãos estaduais', MUNICIPAL: 'Prefeituras e órgãos municipais' })[s.esfera]),
      categorias: conta(doUf, (s) => s.categoria),
      executivo_estadual: executivoEstado.length, prefeituras: prefeituras.length, cidades_que_registram: new Set(prefeituras.map((s) => s.orgao)).size,
      orgaos: conta(doUf, (s) => s.orgao).slice(0, 20),
      por_ano: Object.entries(porAno).map(([ano, n]) => ({ ano: Number(ano), n })).sort((a, b) => a.ano - b.ano),
      local: porUf[uf] || 0, posicao: (ranking.findIndex(([u]) => u === uf) + 1) || null, estados: ranking.length, maior: ranking[0] ? { uf: ranking[0][0], n: ranking[0][1] } : null,
    },
    cidade: nomeCidade ? { nome: cidade, prefeitura: daPrefeitura.length, orgaos_da_cidade: naCidade.length, orgaos: conta(naCidade, (s) => s.orgao).slice(0, 10) } : null,
  }
}

/** Data (AAAAMMDD) do arquivo mais novo na página de download. */
async function dataDoArquivo(tipo, buscar = fetch) {
  const r = await buscar(`${SITE}/${tipo}`, { signal: AbortSignal.timeout(60000), headers: cab })
  if (!r.ok) throw new Error(`a página de download da CGU respondeu ${r.status}`)
  const t = await r.text()
  const m = [...t.matchAll(/"ano"\s*:\s*"(\d{4})"\s*,\s*"mes"\s*:\s*"(\d{1,2})"\s*,\s*"dia"\s*:\s*"(\d{1,2})"/g)]
  if (!m.length) throw new Error('a página de download da CGU não trouxe a data do arquivo')
  const u = m[m.length - 1]
  return `${u[1]}${u[2].padStart(2, '0')}${u[3].padStart(2, '0')}`
}

async function coletarSancoes(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const lista = []
  const datas = {}
  for (const tipo of ['ceis', 'cnep']) {
    const d = await dataDoArquivo(tipo, buscar)
    datas[tipo] = d
    const l = await baixarLerApagar({ fonte: `cgu_${tipo}`, url: `${SITE}/${tipo}/${d}`, buscar, tentativas: 4, ler: (buf) => sancoes(buf), resumo: (x) => `${x.length} sanções no país` })
    lista.push(...l)
  }
  if (lista.length < 1000) throw new Error(`os cadastros da CGU vieram com só ${lista.length} sanções (o formato pode ter mudado)`)
  const r = resumir(lista, { uf: String(lugar.uf).toUpperCase(), cidade: lugar.tipo === 'municipio' ? lugar.nome : null })
  const d = datas.ceis
  return {
    ...r,
    valor: r.estado.ativas, unidade: 'sanções em vigor',
    periodo_rotulo: `sanções em vigor em ${d.slice(6, 8)}/${d.slice(4, 6)}/${d.slice(0, 4)}`,
    fonte: 'CGU, Portal da Transparência (CEIS e CNEP)',
    aviso: 'Conta as sanções registradas pelos órgãos do estado e da cidade (quem pune), sem nome de quem foi punido. A CGU não diz onde fica a empresa punida. Antes de contratar, o setor de compras deve consultar o CEIS e o CNEP pelo CNPJ.',
  }
}

module.exports = { coletarSancoes, sancoes, resumir, linhasCsv, dataDoArquivo }
