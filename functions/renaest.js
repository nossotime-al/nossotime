/*
 * Varredura 23/12: acidentes de trânsito em todas as vias (ruas, rodovias estaduais e federais), do RENAEST, a base nacional
 * de sinistros da Senatran, em dados.transportes.gov.br (catálogo CKAN). Um zip por mês, uns 540 MB, acumulado desde 2018.
 * O robô lê o índice no fim do zip, baixa só o arquivo "Acidentes" (uns 345 MB) em fluxo, fica só com as linhas do estado e
 * não guarda nada no disco. Se a conexão cair, retoma do ponto em que parou.
 * O Detran de cada estado é quem manda os registros: mês novo costuma chegar incompleto. Por isso a comparação é sempre com
 * o mesmo período do ano anterior, e o aviso diz isso.
 */
const zlib = require('zlib')
const { lerIndice, entradas } = require('./enem')
const { MESES, CABECALHO, sem, num, br, titulo, contra, maiores, umaVez, pegar } = require('./painel-oficial')

const CATALOGO = 'https://dados.transportes.gov.br/api/3/action/package_show?id=renaest'
const LINK = 'https://dados.transportes.gov.br/dataset/renaest'
const COLUNAS = ['data_acidente', 'uf_acidente', 'ano_acidente', 'mes_acidente', 'codigo_ibge', 'dia_semana', 'fase_dia', 'tp_acidente', 'bairro_acidente', 'qtde_acidente', 'qtde_feridosilesos', 'qtde_obitos']
const LEITOR = 2
const MINIMO = 0.6

/** O zip do mês mais novo no catálogo ("RENAEST - Mensal - 07-2026"). */
function maisNovo(pacote) {
  const l = ((pacote && pacote.result && pacote.result.resources) || []).map((r) => {
    const m = String(r.name || '').match(/mensal\D+(\d{2})-(\d{4})/i)
    return m && /\.zip($|\?)/i.test(r.url || '') ? { mes: `${m[2]}-${m[1]}`, url: r.url } : null
  }).filter(Boolean).sort((a, b) => b.mes.localeCompare(a.mes))
  if (!l.length) throw new Error('O catálogo do Ministério dos Transportes não trouxe o arquivo mensal de acidentes')
  return l[0]
}
async function faixa(url, ini, fim) {
  const r = await fetch(url, { headers: { ...CABECALHO, Range: `bytes=${ini}-${fim}` }, signal: AbortSignal.timeout(15 * 60e3) })
  if (r.status !== 206) throw new Error(`o arquivo de acidentes respondeu ${r.status}`)
  return r
}
async function* pedacos(url, ini, fim) {
  let feito = ini
  for (let t = 0; feito <= fim; t++) {
    if (t > 12) throw new Error('o download dos acidentes de trânsito caiu vezes demais')
    try { for await (const p of (await faixa(url, feito, fim)).body) { feito += p.length; yield Buffer.from(p) } } catch (x) { await new Promise((ok) => setTimeout(ok, 3000)) }
  }
}
/** Linhas do CSV "Acidentes" em fluxo, já filtradas pela UF (a primeira é o cabeçalho). */
async function* linhasReal(url, uf) {
  const um = await faixa(url, 0, 0)
  await um.arrayBuffer()
  const total = Number(String(um.headers.get('content-range') || '').split('/')[1])
  if (!total) throw new Error('o arquivo de acidentes veio sem tamanho')
  const ini = Math.max(0, total - 65536)
  let r = lerIndice(Buffer.from(await (await faixa(url, ini, total - 1)).arrayBuffer()), ini)
  if (r.precisa) r = { entradas: entradas(Buffer.from(await (await faixa(url, r.precisa.ini, r.precisa.ini + r.precisa.tam - 1)).arrayBuffer())) }
  const e = r.entradas.find((x) => /^acidentes.*\.csv$/i.test(x.nome.split('/').pop()))
  if (!e || e.metodo !== 8) throw new Error('o zip do RENAEST veio sem o arquivo de acidentes')
  const cab = Buffer.from(await (await faixa(url, e.off, e.off + 29)).arrayBuffer())
  const dados = e.off + 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28)
  const { Readable } = require('stream')
  const saida = Readable.from(pedacos(url, dados, dados + e.comp - 1)).on('error', (x) => abre.destroy(x))
  const abre = zlib.createInflateRaw()
  saida.pipe(abre)
  const marca = `;${uf};`
  let resto = '', primeira = true
  for await (const b of abre) {
    const t = resto + b.toString('latin1')
    const fim = t.lastIndexOf('\n')
    if (fim < 0) { resto = t; continue }
    resto = t.slice(fim + 1)
    if (primeira) { yield t.slice(0, t.indexOf('\n')).replace(/\r$/, ''); primeira = false }
    // só abre as linhas da UF: procura a marca e recorta a linha em volta dela
    for (let i = t.indexOf(marca); i >= 0 && i < fim;) {
      const a = t.lastIndexOf('\n', i) + 1, z = t.indexOf('\n', i)
      yield t.slice(a, z).replace(/\r$/, '')
      i = t.indexOf(marca, z)
    }
  }
}
let linhasDe = linhasReal
let acharArquivo = async () => maisNovo(await (await pegar(CATALOGO)).json())
let bairrosDe = (lugar) => require('./bairros-populacao').coletarBairrosPopulacao(lugar)
function _paraTeste({ linhas, arquivo, bairros } = {}) { if (bairros) bairrosDe = bairros; if (linhas) linhasDe = linhas; if (arquivo) acharArquivo = arquivo }

async function lerEstado(url, uf) {
  let k = null
  const out = []
  for await (const l of linhasDe(url, uf)) {
    const c = l.split(';')
    if (!k) {
      k = Object.fromEntries(COLUNAS.map((n) => [n, c.findIndex((x) => x.replace(/^\W+/, '').trim() === n)]))
      const falta = COLUNAS.find((n) => k[n] < 0)
      if (falta) throw new Error(`O RENAEST mudou o formato (sem a coluna ${falta}). O último dado bom continua.`)
      continue
    }
    if (c[k.uf_acidente] !== uf) continue
    out.push({ ano: Number(c[k.ano_acidente]), mes: Number(c[k.mes_acidente]), cod: c[k.codigo_ibge], dia: c[k.dia_semana], fase: c[k.fase_dia], tipo: c[k.tp_acidente], bairro: c[k.bairro_acidente],
      n: num(c[k.qtde_acidente]) || 1, feridos: num(c[k.qtde_feridosilesos]), mortes: num(c[k.qtde_obitos]) })
  }
  return out
}

/** "TABULEIRO DOS MARTINS" e "TABULEIRO DO MARTINS" são o mesmo bairro. */
const chaveBairro = (t) => sem(t).replace(/\bd([oa])s\b/g, 'd$1')
const semInfo = (t) => !t || /^(NAO INFORMADO|DESCONHECIDO|0+)$/i.test(String(t).trim())
const nome = (t) => (semInfo(t) ? null : titulo(t).replace(/ Com /g, ' com ').replace(/^Manha$/, 'Manhã').replace(/Colisao/, 'Colisão').replace(/^Sabado$/, 'Sábado').replace(/^Terca-Feira$/, 'Terça-Feira'))

/** Linhas do lugar → blocos da página. */
function resumir(todas, lugar, { arquivoMes, cidades = {}, bairros = {} } = {}) {
  const doBairro = (t) => (semInfo(t) ? null : bairros[chaveBairro(t)] || nome(t))
  const estado = lugar.tipo === 'estado'
  const l = estado ? todas : todas.filter((x) => String(x.cod) === String(lugar.codigo))
  if (!l.length) throw new Error(`O RENAEST não trouxe acidentes de ${lugar.nome}`)
  // 23/12: em 2025 Alagoas só tinha mandado 40% dos registros (Maceió 14%): "86% a menos acidentes" seria mentira. Ano com menos
  // de 60% dos registros do mesmo período do ano anterior ainda não chegou inteiro: a página usa o último ano completo.
  const mesDe = (a) => l.reduce((m, x) => (x.ano === a ? Math.max(m, x.mes) : m), 0)
  const quantos = (a, m) => l.reduce((t, x) => t + (x.ano === a && x.mes <= m ? x.n : 0), 0)
  const novo = l.reduce((m, x) => Math.max(m, x.ano), 0)
  let ano = novo
  while (quantos(ano - 1, 12) && quantos(ano, mesDe(ano)) < quantos(ano - 1, mesDe(ano)) * MINIMO) ano--
  const ate = mesDe(ano)
  const doAno = l.filter((x) => x.ano === ano), antes = l.filter((x) => x.ano === ano - 1 && x.mes <= ate)
  const s = (a, f) => a.reduce((t, x) => t + x[f], 0)
  const de = (chave, q) => maiores(doAno, chave, (x) => x.n, q)
  const per = ate === 1 ? `janeiro de ${ano}` : `janeiro a ${MESES[ate - 1]} de ${ano}`
  const comBairro = doAno.filter((x) => !semInfo(x.bairro))
  const pctBairro = Math.round((s(comBairro, 'n') / s(doAno, 'n')) * 100)
  const anos = [...new Set(l.map((x) => x.ano))].sort()
  const era = (v) => ({ v, ref: `mesmo período de ${ano - 1}` }) // para a explicação do número (functions/leitura-outros.js)
  const blocos = [{
    kpis: [
      { v: br(s(doAno, 'n')), r: `acidentes${contra(s(doAno, 'n'), s(antes, 'n'), ano - 1)}`, ruim: s(doAno, 'n') > s(antes, 'n'), antes: era(s(antes, 'n')) },
      { v: br(s(doAno, 'mortes')), r: `mortes${contra(s(doAno, 'mortes'), s(antes, 'mortes'), ano - 1)}`, ruim: s(doAno, 'mortes') > s(antes, 'mortes'), antes: era(s(antes, 'mortes')) },
    ],
  }]
  if (estado) {
    blocos.push({ titulo: 'CIDADES COM MAIS ACIDENTES NO ANO', barras: maiores(doAno, (x) => cidades[x.cod], (x) => x.n, 15) })
    blocos.push({ titulo: 'CIDADES COM MAIS MORTES NO TRÂNSITO NO ANO', barras: maiores(doAno, (x) => cidades[x.cod], (x) => x.mortes, 15) })
  } else if (comBairro.length) {
    blocos.push({ titulo: 'BAIRROS COM MAIS ACIDENTES NO ANO', nota: `${pctBairro}% dos acidentes vieram com o bairro preenchido.`, barras: maiores(doAno, (x) => doBairro(x.bairro), (x) => x.n, 15) })
    blocos.push({ titulo: 'BAIRROS COM MAIS MORTES NO TRÂNSITO NO ANO', barras: maiores(doAno, (x) => doBairro(x.bairro), (x) => x.mortes, 10) })
  }
  blocos.push({ titulo: 'PARTE DO DIA', barras: de((x) => nome(x.fase), 6) }, { titulo: 'DIA DA SEMANA', barras: de((x) => nome(x.dia), 7) }, { titulo: 'TIPO DE ACIDENTE', barras: de((x) => nome(x.tipo), 8) })
  blocos.push({ titulo: 'ANO A ANO', barras: anos.map((a) => { const y = l.filter((x) => x.ano === a); return { nome: a > ano ? `${a} (incompleto)` : a === ano && ate < 12 ? `${a} (até ${MESES[ate - 1]})` : String(a), n: s(y, 'n'), sub: `${br(s(y, 'mortes'))} mortes` } }) })
  return {
    valor: s(doAno, 'n'), unidade: 'acidentes no ano', ano, ate_mes_num: ate, mortes: s(doAno, 'mortes'), acidentes_antes: s(antes, 'n'), mortes_antes: s(antes, 'mortes'),
    fonte: 'RENAEST · Senatran, Ministério dos Transportes', link: LINK, periodo_rotulo: per, arquivo_mes: arquivoMes, blocos: blocos.filter((b) => b.kpis || (b.barras || []).length),
    aviso: (novo > ano ? `Os registros de ${novo} ainda não chegaram inteiros à base nacional; por isso a página mostra ${ano}, o último ano completo. ` : '') + 'São os acidentes que o Detran de cada estado registrou, em todas as vias. Os meses mais novos podem estar incompletos, porque o registro chega depois; número menor nem sempre quer dizer menos acidente.',
  }
}

async function coletarRenaest(lugar, { antigo } = {}) {
  const arq = await acharArquivo()
  // mesmo arquivo da última coleta: não baixa 345 MB de novo
  if (antigo && antigo.arquivo_mes === arq.mes && antigo.leitor === LEITOR && Array.isArray(antigo.blocos)) {
    const { coletado_em, tentativa_em, erro, falhas_seguidas, falhou_desde, ...resto } = antigo
    return resto
  }
  const l = await umaVez(`renaest ${arq.url} ${lugar.uf}`, () => lerEstado(arq.url, lugar.uf))
  const cidades = lugar.tipo === 'estado' ? await nomesDasCidades(lugar) : {}
  // o RENAEST vem sem acento: o nome certo do bairro sai da planilha da Prefeitura, quando houver
  const oficiais = lugar.tipo === 'estado' ? null : await bairrosDe(lugar).catch(() => null)
  const bairros = Object.fromEntries(((oficiais && oficiais.bairros) || []).map((b) => [chaveBairro(b.nome), b.nome]))
  return { ...resumir(l, lugar, { arquivoMes: arq.mes, cidades, bairros }), leitor: LEITOR }
}
/** Código do IBGE → nome da cidade. */
async function nomesDasCidades(lugar) {
  const j = await (await pegar(`https://servicodados.ibge.gov.br/api/v1/localidades/estados/${String(lugar.codigo).slice(0, 2)}/municipios`)).json()
  return Object.fromEntries(j.map((c) => [String(c.id), c.nome]))
}

module.exports = { coletarRenaest, linhasReal, resumir, maisNovo, nomesDasCidades, _paraTeste, LINK }
