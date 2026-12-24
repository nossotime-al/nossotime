/*
 * 24/12 (quarta leva): o que a população leva à ouvidoria, da base aberta do Fala.BR (Controladoria-Geral da União).
 * O zip nacional tem 200 MB: o robô lê o índice dele e baixa só o pedaço dos dois últimos anos, guardando as linhas do estado.
 * Conta pelo lugar do problema (município da manifestação). Só entra mês fechado, contra os mesmos meses do ano anterior.
 */
const readline = require('readline')
const zlib = require('zlib')
const { Readable } = require('stream')
const { MESES, CABECALHO, sem, br, titulo, contra, maiores, umaVez } = require('./painel-oficial')

const ZIP = 'https://dadosabertos-download.cgu.gov.br/e-Ouv/manifestacoes-ouvidoria.zip'
const LINK = 'https://www.gov.br/cgu/pt-br/acesso-a-informacao/dados-abertos/arquivos/ouvidoria'
const COLUNAS = { data: 'data registro', cidade: 'municipio manifestacao', uf: 'uf do municipio manifestacao', tipo: 'tipo manifestacao', orgao: 'nome orgao', cidadeOrgao: 'municipio do orgao', assunto: 'assunto', dias: 'dias para resolucao', atraso: 'dias de atraso', esfera: 'esfera' }

async function pedaco(ini, fim) {
  const r = await fetch(ZIP, { headers: { ...CABECALHO, Range: `bytes=${ini}-${fim}` }, signal: AbortSignal.timeout(10 * 60e3) })
  if (r.status !== 206) { if (r.body) await r.body.cancel(); throw new Error(`o arquivo da ouvidoria respondeu ${r.status}`) }
  return r
}
/** Índice do zip: { ano: { ini, tam, metodo } } e o mês em que o arquivo foi gerado. */
async function abrirIndice() {
  const h = await fetch(ZIP, { method: 'HEAD', headers: CABECALHO, signal: AbortSignal.timeout(60e3) })
  const total = Number(h.headers.get('content-length')), d = new Date(h.headers.get('last-modified') || '')
  if (!h.ok || !total || Number.isNaN(d.getTime())) throw new Error(`o arquivo da ouvidoria respondeu ${h.status} sem tamanho ou data`)
  const base = Math.max(0, total - 65557), b = Buffer.from(await (await pedaco(base, total - 1)).arrayBuffer())
  const e = b.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]))
  if (e < 0) throw new Error('o zip da ouvidoria veio sem índice')
  const anos = {}
  for (let i = b.readUInt32LE(e + 16) - base, n = b.readUInt16LE(e + 10); n > 0 && i >= 0; n--) {
    const nome = b.readUInt16LE(i + 28), a = b.toString('latin1', i + 46, i + 46 + nome).match(/Ouvidoria_(20\d{2})\.csv$/i)
    if (a) anos[a[1]] = { ini: b.readUInt32LE(i + 42), tam: b.readUInt32LE(i + 20), metodo: b.readUInt16LE(i + 10) }
    i += 46 + nome + b.readUInt16LE(i + 30) + b.readUInt16LE(i + 32)
  }
  return { anos, gerado: d.getUTCFullYear() * 100 + d.getUTCMonth() + 1 }
}
async function* linhasDoAno({ ini, tam, metodo }) {
  const c = Buffer.from(await (await pedaco(ini, ini + 29)).arrayBuffer()), de = ini + 30 + c.readUInt16LE(26) + c.readUInt16LE(28)
  const cru = Readable.fromWeb((await pedaco(de, de + tam - 1)).body), s = metodo === 8 ? cru.pipe(zlib.createInflateRaw()) : cru
  cru.on('error', (x) => s.destroy(x))
  yield* readline.createInterface({ input: s.setEncoding('latin1'), crlfDelay: Infinity })
}
let indice = abrirIndice, linhasDe = linhasDoAno
function _paraTeste({ abrir, linhas } = {}) { if (abrir) indice = abrir; if (linhas) linhasDe = linhas }

async function lerAno(ent, uf) {
  let k = null; const out = []
  for await (const l of linhasDe(ent)) {
    if (!k) {
      const cab = l.split(';').map(sem); k = Object.fromEntries(Object.entries(COLUNAS).map(([c, n]) => [c, cab.indexOf(n)]))
      const falta = Object.entries(k).filter(([, i]) => i < 0).map(([c]) => c)
      if (falta.length) throw new Error(`o arquivo da ouvidoria mudou (sem ${falta.join(', ')}). O último dado bom continua.`)
      continue
    }
    const c = l.split(';')
    if (c[k.uf] !== uf) continue
    const o = Object.fromEntries(Object.entries(k).map(([n, i]) => [n, (c[i] || '').trim()])), d = o.data.match(/^\d{2}\/(\d{2})\/(20\d{2})/)
    if (d) out.push({ ...o, am: Number(d[2]) * 100 + Number(d[1]) })
  }
  return out
}
async function lerEstado(uf, agora) {
  const { anos, gerado } = await indice(), corte = Math.min(gerado, agora.getFullYear() * 100 + agora.getMonth() + 1)
  const ult = corte % 100 === 1 ? corte - 89 : corte - 1, ano = Math.floor(ult / 100)
  if (!anos[ano]) throw new Error(`o arquivo da ouvidoria veio sem o ano de ${ano}. O último dado bom continua.`)
  const fechado = (l) => l.filter((x) => x.am % 100 <= ult % 100)
  return { ult, ano, agora: fechado(await lerAno(anos[ano], uf)), antes: anos[ano - 1] ? fechado(await lerAno(anos[ano - 1], uf)) : null }
}
const QUEIXA = /^(reclamacao|denuncia|comunicacao)$/
const mediana = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null }

async function coletarOuvidoria(lugar, { agora = new Date() } = {}) {
  const d = await umaVez(`ouvidoria ${lugar.uf}`, () => lerEstado(lugar.uf, agora)), estado = lugar.tipo === 'estado', aqui = sem(lugar.nome)
  const meu = (l) => (estado ? l : l.filter((x) => sem(x.cidade) === aqui))
  const l = meu(d.agora), a = d.antes && meu(d.antes), queixas = l.filter((x) => QUEIXA.test(sem(x.tipo))), queixasAntes = a && a.filter((x) => QUEIXA.test(sem(x.tipo)))
  if (!l.length) throw new Error('A base da ouvidoria veio sem manifestação deste lugar. O último dado bom continua.')
  const daCasa = l.filter((x) => (estado ? sem(x.esfera) === 'estadual' : sem(x.esfera) === 'municipal' && sem(x.cidadeOrgao) === aqui))
  const dias = mediana(l.filter((x) => /^\d+$/.test(x.dias)).map((x) => Number(x.dias))), nm = d.ult % 100
  const per = nm === 1 ? `janeiro de ${d.ano}` : `janeiro a ${MESES[nm - 1]} de ${d.ano}`, antes = d.ano - 1, um = () => 1
  const era = (x) => (x ? { antes: { v: x.length, ref: `mesmo período de ${antes}` } } : {}), org = (x) => (x.orgao === 'Prefeitura Municipal' ? `Prefeitura de ${titulo(x.cidadeOrgao)}` : x.orgao)
  const blocos = [
    { kpis: [
      { v: br(l.length), r: `manifestações no ano${a ? contra(l.length, a.length, antes) : ''}`, ...era(a) },
      { v: br(queixas.length), r: `reclamações e denúncias${queixasAntes ? contra(queixas.length, queixasAntes.length, antes) : ''}`, ruim: !!queixasAntes && queixas.length > queixasAntes.length, ...era(queixasAntes) },
      { v: br(daCasa.length), r: estado ? 'foram para órgãos do Estado' : 'foram para a Prefeitura' },
      ...(dias != null ? [{ v: br(dias), r: 'dias para responder, na metade dos casos' }] : [])] },
    { titulo: 'O QUE MAIS RECLAMAM', nota: 'Só reclamações e denúncias.', barras: maiores(queixas, (x) => x.assunto, um, 12) },
    { titulo: 'ÓRGÃOS MAIS PROCURADOS', barras: maiores(l, org, um, 12) },
    { titulo: estado ? 'O QUE CHEGA AOS ÓRGÃOS DO ESTADO' : 'O QUE CHEGA À PREFEITURA', barras: maiores(daCasa, (x) => x.assunto, um, 10) },
    ...(estado ? [{ titulo: 'CIDADES COM MAIS MANIFESTAÇÕES', barras: maiores(l.filter((x) => sem(x.cidade) !== 'nao informado'), (x) => titulo(x.cidade), um, 12) }] : []),
    { titulo: 'TIPO', barras: maiores(l, (x) => (sem(x.tipo) === 'comunicacao' ? 'Denúncia anônima' : x.tipo), um, 8) },
    { titulo: 'MÊS A MÊS', barras: MESES.slice(0, nm).map((m, i) => ({ nome: m.replace(/^./, (c) => c.toUpperCase()), n: l.filter((x) => x.am % 100 === i + 1).length })) },
  ].filter((b) => b.kpis || b.barras.length)
  return {
    valor: l.length, unidade: 'manifestações na ouvidoria', ano: d.ano, fonte: 'Fala.BR · Controladoria-Geral da União', link: LINK, periodo_rotulo: per, blocos,
    aviso: 'Conta o que foi registrado no Fala.BR sobre este lugar. A maior parte é sobre órgão federal, como INSS e Hospital Universitário. Ouvidoria que usa outro sistema não aparece aqui.',
  }
}
module.exports = { coletarOuvidoria, _paraTeste }
