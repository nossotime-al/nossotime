/*
 * 23/12 (terceira leva): Pix por cidade, do Banco Central (dados abertos, API Olinda). Mostra o dinheiro que gira na cidade
 * mês a mês: quanto as empresas receberam, quanto as pessoas pagaram e quantas usam. Só mês fechado: o mês em curso vem
 * pela metade e daria queda falsa. Estado = soma das cidades dele.
 */
const { MESES, br, contra, titulo, umaVez, pegar } = require('./painel-oficial')

const API = "https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/TransacoesPixPorMunicipio(DataBase=@DataBase)"
let baixarJson = async (url) => (await pegar(url)).json()
function _paraTeste({ json } = {}) { if (json) baixarJson = json }
const reais = (v) => (v >= 1e9 ? `R$ ${br(v / 1e9, 1)} bi` : `R$ ${br(v / 1e6, 1)} mi`)
const mesAno = (am, casa = 0) => { const d = new Date(Date.UTC(Math.floor(am / 100), (am % 100) - 1 + casa, 1)); return d.getUTCFullYear() * 100 + d.getUTCMonth() + 1 }
const nomeMes = (am) => `${MESES[(am % 100) - 1]} de ${Math.floor(am / 100)}`

async function coletarPixCidade(lugar, { agora = new Date() } = {}) {
  const uf = Number(String(lugar.codigo).slice(0, 2)), corrente = agora.getFullYear() * 100 + agora.getMonth() + 1, desde = mesAno(corrente, -13)
  const j = await umaVez(`pix ${uf} ${desde}`, () => baixarJson(`${API}?@DataBase='${desde}'&$filter=Estado_Ibge%20eq%20${uf}&$format=json`))
  const todos = (j.value || []).filter((x) => x.AnoMes < corrente && (lugar.tipo === 'estado' || String(x.Municipio_Ibge) === String(lugar.codigo)))
  if (!todos.length) throw new Error('O Banco Central não devolveu o Pix deste lugar. O último dado bom continua.')
  const m = new Map()
  for (const x of todos) { const s = m.get(x.AnoMes) || {}; for (const k of ['VL_PagadorPF', 'VL_RecebedorPJ', 'QT_PagadorPF', 'QT_PES_PagadorPF', 'QT_PES_RecebedorPJ']) s[k] = (s[k] || 0) + (Number(x[k]) || 0); m.set(x.AnoMes, s) }
  const meses = [...m.keys()].sort((a, b) => a - b), ult = meses.at(-1), u = m.get(ult), a = m.get(ult - 100)
  const ano = `${MESES[(ult % 100) - 1]} de ${Math.floor(ult / 100) - 1}`, serie = meses.slice(-13)
  const era = (k) => (a ? { antes: { v: a[k], ref: ano } } : {}) // para a explicação do número (functions/leitura-outros.js)
  const blocos = [
    { kpis: [
      { v: reais(u.VL_RecebedorPJ), r: `recebidos pelas empresas no mês${a ? contra(u.VL_RecebedorPJ, a.VL_RecebedorPJ, ano) : ''}`, ruim: !!a && u.VL_RecebedorPJ < a.VL_RecebedorPJ },
      { v: reais(u.VL_PagadorPF), r: `pagos pelas pessoas${a ? contra(u.VL_PagadorPF, a.VL_PagadorPF, ano) : ''}` },
      { v: br(u.QT_PES_PagadorPF), r: 'pessoas pagaram com Pix', ...era('QT_PES_PagadorPF') }, { v: br(u.QT_PES_RecebedorPJ), r: 'empresas receberam Pix', ...era('QT_PES_RecebedorPJ') }] },
    { titulo: 'RECEBIDO PELAS EMPRESAS, MÊS A MÊS', barras: serie.map((k) => ({ nome: nomeMes(k).replace(/^./, (c) => c.toUpperCase()), n: Math.round(m.get(k).VL_RecebedorPJ), txt: reais(m.get(k).VL_RecebedorPJ) })) },
  ]
  if (lugar.tipo === 'estado') blocos.push({ titulo: 'CIDADES ONDE AS EMPRESAS MAIS RECEBERAM', barras: todos.filter((x) => x.AnoMes === ult).sort((x, y) => y.VL_RecebedorPJ - x.VL_RecebedorPJ).slice(0, 12).map((x) => ({ nome: titulo(x.Municipio), n: Math.round(x.VL_RecebedorPJ), txt: reais(x.VL_RecebedorPJ) })) })
  return {
    valor: Math.round(u.VL_RecebedorPJ), unidade: 'reais recebidos pelas empresas por Pix no mês', fonte: 'Banco Central do Brasil', link: 'https://dadosabertos.bcb.gov.br/dataset/pix', periodo_rotulo: nomeMes(ult), blocos,
    aviso: 'Conta só Pix, não cartão nem dinheiro vivo. A cidade é a do cadastro de quem pagou ou recebeu. É sinal do movimento da economia, não é imposto arrecadado.',
  }
}
module.exports = { coletarPixCidade, _paraTeste }
