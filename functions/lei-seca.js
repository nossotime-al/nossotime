/*
 * 23/12 (segunda leva): Operação Lei Seca em Alagoas, da planilha aberta do Detran/AL: ações, veículos abordados, testes e
 * motoristas flagrados, mês a mês. Só existe para o estado inteiro. O robô procura sozinho a aba do ano ("2024") mais nova
 * que tenha número (as "MENSAL {ano}" são o detalhe por ação): aba do ano novo criada vazia, ou copiada do ano anterior, não vale.
 */
const { MESES, sem, br, umaVez, pegar } = require('./painel-oficial')

const PLANILHAS = { AL: { base: 'https://docs.google.com/spreadsheets/d/1MspoPLWZxVVQfCYzxohoWuWSafcMzzAnB2_j-IvgHXg', orgao: 'Detran Alagoas' } }
let baixarTexto = async (url) => (await pegar(url)).text()
function _paraTeste({ texto } = {}) { if (texto) baixarTexto = texto }

const COLUNAS = { acoes: /^acoes lei seca/, veiculos: /^veiculos abordados/, testes: /^testes de alcoolemia/, recusas: /^recusas/, multas: /^adm/, prisoes: /^pris/, removidos: /^veiculos removidos/, infracoes: /^infracoes/ }

const acharAbas = (html) => [...html.matchAll(/name: "(20\d\d)"[^}]*?gid: "(\d+)"/gi)].map((m) => ({ ano: Number(m[1]), gid: m[2] })).sort((a, b) => b.ano - a.ano)

/** CSV da aba mensal → [{ ano, mes, acoes, veiculos, ... }], só mês com ação registrada. A linha "Total" fica fora. */
function lerCsv(texto) {
  // o nome de uma coluna tem quebra de linha dentro das aspas
  const linhas = texto.replace(/"((?:[^"]|"")*)"/g, (t) => t.replace(/\s*\r?\n\s*/g, ' ')).split(/\r?\n/).filter(Boolean).map((l) => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].trim()))
  const cab = (linhas[0] || []).map(sem), k = Object.fromEntries(Object.entries(COLUNAS).map(([c, re]) => [c, cab.findIndex((x) => re.test(x))]))
  if (Object.values(k).some((i) => i < 0)) throw new Error('A planilha da Lei Seca mudou de formato. O último dado bom continua.')
  const n = (v) => Number(String(v || '').replace(/\D/g, '')) || 0
  return linhas.slice(1).map((l) => ({ ano: n(l[0]), mes: MESES.findIndex((m) => l[1] && sem(m).startsWith(sem(l[1]).slice(0, 3))) + 1, ...Object.fromEntries(Object.entries(k).map(([c, i]) => [c, n(l[i])])) }))
    .filter((x) => x.ano > 2000 && x.mes && x.acoes > 0)
}

async function lerPlanilha({ base }) {
  const abas = acharAbas(await baixarTexto(`${base}/htmlview`))
  if (!abas.length) throw new Error('A planilha da Lei Seca não tem mais a aba do ano. O último dado bom continua.')
  const meses = new Map()
  // da aba mais velha para a mais nova; a cópia pela metade não apaga o mês já lido
  for (const a of abas.reverse()) for (const x of lerCsv(await baixarTexto(`${base}/gviz/tq?tqx=out:csv&gid=${a.gid}`))) if (!meses.has(`${x.ano}-${x.mes}`)) meses.set(`${x.ano}-${x.mes}`, x)
  if (!meses.size) throw new Error('A planilha da Lei Seca veio vazia. O último dado bom continua.')
  return [...meses.values()]
}

function resumir(todos, orgao, link) {
  const ano = Math.max(...todos.map((x) => x.ano)), l = todos.filter((x) => x.ano === ano).sort((a, b) => a.mes - b.mes)
  const s = (k) => l.reduce((t, x) => t + x[k], 0), pegos = (x) => x.recusas + x.multas + x.prisoes, flagrados = l.reduce((t, x) => t + pegos(x), 0)
  const cada = s('testes') / flagrados, mesDe = (x) => MESES[x.mes - 1].replace(/^./, (c) => c.toUpperCase())
  return {
    valor: flagrados, unidade: 'motoristas flagrados no ano', ano, fonte: `Operação Lei Seca · ${orgao}`, link,
    periodo_rotulo: l.length === 1 ? `${MESES[l[0].mes - 1]} de ${ano}` : `${MESES[l[0].mes - 1]} a ${MESES[l.at(-1).mes - 1]} de ${ano}, estado inteiro`,
    blocos: [
      { kpis: [{ v: br(s('testes')), r: `testes de bafômetro em ${br(s('acoes'))} ações` }, { v: br(flagrados), r: `motoristas flagrados${flagrados ? `, 1 a cada ${br(cada)} testes` : ''}`, ruim: true }, { v: br(s('prisoes')), r: 'presos em flagrante' }] },
      { titulo: 'COMO FORAM FLAGRADOS', barras: [{ nome: 'Recusou o teste', n: s('recusas') }, { nome: 'Multa por álcool', n: s('multas') }, { nome: 'Preso em flagrante', n: s('prisoes') }] },
      { titulo: 'MOTORISTAS FLAGRADOS, MÊS A MÊS', barras: l.map((x) => ({ nome: mesDe(x), n: pegos(x), sub: `${br(x.testes)} testes` })) },
      { titulo: 'O QUE MAIS SAIU DAS AÇÕES', barras: [{ nome: 'Veículos abordados', n: s('veiculos') }, { nome: 'Outras infrações', n: s('infracoes') }, { nome: 'Veículos levados ao pátio', n: s('removidos') }] },
    ],
    aviso: `São os números de ${ano}, os últimos que o ${orgao} deixou abertos na planilha. Não há separação por cidade. Flagrado é a soma de recusa, multa e prisão. O robô procura mês novo toda semana.`,
  }
}

async function coletarLeiSeca(lugar) {
  const p = PLANILHAS[lugar.uf]
  if (!p) return { valor: null, so_outro: true, aviso: 'O Detran deste estado ainda não tem planilha aberta da Lei Seca que o robô saiba ler.', fonte: 'Detran' }
  return resumir(await umaVez(`lei seca ${lugar.uf}`, () => lerPlanilha(p)), p.orgao, `${p.base}/htmlview`)
}
module.exports = { coletarLeiSeca, lerCsv, acharAbas, _paraTeste }
