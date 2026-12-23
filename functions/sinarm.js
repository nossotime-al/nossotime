/*
 * Varredura 23/12: armas de fogo no SINARM, da Polícia Federal (servicos.pf.gov.br/dadosabertos/SINARM_CSV): registros novos,
 * portes e ocorrências (furto, roubo, extravio, apreensão), por cidade e mês. Um CSV por ano, atualizado toda semana.
 * Compara com os mesmos meses do ano anterior. Ocorrência sem tipo preenchido (carga antiga jogada de uma vez) fica fora.
 */
const { MESES, num, br, sem, contra, maiores, titulo, umaVez, pegar } = require('./painel-oficial')
const { chaveNome } = require('./sinesp')

const BASE = 'https://servicos.pf.gov.br/dadosabertos/SINARM_CSV/'
const PASTAS = { registros: ['REGISTROS', 'REGISTROS_com_categoria_'], portes: ['PORTES', 'PORTES_'], ocorrencias: ['OCORRENCIAS', 'OCORRENCIAS_'] }
let baixarTexto = async (url) => Buffer.from(await (await pegar(url)).arrayBuffer()).toString('latin1')
function _paraTeste({ texto } = {}) { if (texto) baixarTexto = texto }

function lerCsv(texto, uf) {
  const ls = texto.split(/\r?\n/)
  const cab = ls[0].split(';').map((x) => x.trim())
  const k = (re) => cab.findIndex((c) => re.test(c))
  const c = { mes: k(/^MES_/), uf: k(/^UF$/), cidade: k(/^MUNICIPIO$/), total: k(/^TOTAL$/), tipo: k(/^TIPO/), especie: k(/^ESPECIE_ARMA$/), categoria: k(/^CATEGORIA$/) }
  if (c.mes < 0 || c.uf < 0 || c.cidade < 0 || c.total < 0) throw new Error('A Polícia Federal mudou o formato do SINARM. O último dado bom continua.')
  const out = []
  for (const l of ls.slice(1)) {
    const x = l.split(';')
    if (x.length < cab.length || x[c.uf].trim() !== uf) continue
    const v = (i) => (i >= 0 ? x[i].trim() : '')
    out.push({ mes: Number(x[c.mes]), cidade: v(c.cidade), n: num(v(c.total)), tipo: v(c.tipo), especie: v(c.especie), categoria: v(c.categoria) })
  }
  return out
}
const ler = (qual, ano, uf) => umaVez(`sinarm ${qual} ${ano} ${uf}`, async () => lerCsv(await baixarTexto(`${BASE}${PASTAS[qual][0]}/${PASTAS[qual][1]}${ano}.csv`), uf))

function resumir({ ano, ate, agora, antes }, lugar) {
  const estado = lugar.tipo === 'estado', minha = chaveNome(lugar.nome)
  const meu = (l) => l.filter((x) => x.mes <= ate && (estado || chaveNome(x.cidade) === minha))
  const s = (l) => l.reduce((t, x) => t + x.n, 0)
  const oc = (l) => meu(l).filter((x) => x.tipo && !/apostilada|sub judice/i.test(sem(x.tipo)))
  const reg = meu(agora.registros), regA = meu(antes.registros), por = meu(agora.portes), porA = meu(antes.portes), o = oc(agora.ocorrencias), oA = oc(antes.ocorrencias)
  const tirar = (re) => [s(o.filter((x) => re.test(sem(x.tipo)))), s(oA.filter((x) => re.test(sem(x.tipo))))]
  const [levadas, levadasA] = tirar(/furto|roubo|extravio/)
  const era = (v) => ({ v, ref: `mesmo período de ${ano - 1}` }) // para a explicação do número (functions/leitura-outros.js)
  const blocos = [{
    kpis: [
      { v: br(s(reg)), r: `armas registradas${contra(s(reg), s(regA), ano - 1)}`, antes: era(s(regA)) },
      { v: br(s(por)), r: `portes emitidos${contra(s(por), s(porA), ano - 1)}`, antes: era(s(porA)) },
      { v: br(levadas), r: `armas furtadas, roubadas ou perdidas${contra(levadas, levadasA, ano - 1)}`, ruim: levadas > levadasA, antes: era(levadasA) },
    ],
  },
  { titulo: 'O QUE ACONTECEU COM AS ARMAS NO ANO', barras: maiores(o, (x) => x.tipo.replace(/ de Arma de Fogo/i, ''), (x) => x.n, 8) },
  { titulo: 'QUEM REGISTROU', barras: maiores(reg, (x) => x.categoria.replace(/\s*\(.*$/, ''), (x) => x.n, 6) },
  { titulo: 'TIPO DE ARMA REGISTRADA', barras: maiores(reg, (x) => x.especie, (x) => x.n, 8) },
  { titulo: 'TIPO DE PORTE', barras: maiores(por, (x) => x.tipo, (x) => x.n, 5) }]
  if (estado) blocos.push({ titulo: 'CIDADES COM MAIS ARMAS REGISTRADAS NO ANO', barras: maiores(reg, (x) => titulo(x.cidade), (x) => x.n, 12) })
  return {
    valor: s(reg), unidade: 'armas registradas no ano', ano, fonte: 'SINARM · Polícia Federal', link: 'https://servicos.pf.gov.br/dadosabertos/',
    periodo_rotulo: ate === 1 ? `janeiro de ${ano}` : `janeiro a ${MESES[ate - 1]} de ${ano}`, blocos: blocos.filter((b) => b.kpis || b.barras.length),
    aviso: 'Conta o que passou pela Polícia Federal (SINARM). Armas de militares e de atiradores e colecionadores ficam em outro sistema. A cidade é a que consta no registro.',
  }
}

async function coletarSinarm(lugar, { agora = new Date() } = {}) {
  let ano = agora.getFullYear()
  const tudo = async (a) => Object.fromEntries(await Promise.all(Object.keys(PASTAS).map(async (q) => [q, await ler(q, a, lugar.uf)])))
  let novo
  // em janeiro o arquivo do ano novo ainda não existe: fica o ano que fechou
  try { novo = await tudo(ano) } catch (x) { if (!/respondeu 404/.test(x.message)) throw x; ano--; novo = await tudo(ano) }
  // só meses fechados: o mês corrente pela metade contra o mês inteiro do ano anterior daria queda falsa
  const aberto = ano === agora.getFullYear() ? agora.getMonth() + 1 : 13
  let ate = Math.max(0, ...novo.registros.map((x) => x.mes).filter((m) => m < aberto))
  if (!ate) { ano--; novo = await tudo(ano); ate = Math.max(0, ...novo.registros.map((x) => x.mes)) }
  if (!ate) throw new Error(`O SINARM veio sem registros de ${lugar.uf} em ${ano}`)
  return resumir({ ano, ate, agora: novo, antes: await tudo(ano - 1) }, lugar)
}
module.exports = { coletarSinarm, resumir, lerCsv, _paraTeste }
