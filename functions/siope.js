/*
 * Varredura 23/12: gasto por aluno e aplicação do Fundeb pelo SIOPE, do FNDE, na API aberta (olinda-ide). Traz o que a rede
 * declarou: 6º bimestre = ano fechado; os outros são o acumulado até ali. Indicador zerado é campo que a rede não preencheu:
 * não aparece (zero não quer dizer que gastou zero).
 */
const { num, br, umaVez, pegar } = require('./painel-oficial')

const API = 'https://www.fnde.gov.br/olinda-ide/servico/DADOS_ABERTOS_SIOPE/versao/v1/odata/Indicadores_Siope(Ano_Consulta=@A,Num_Peri=@P,Sig_UF=@U)'
const POR_ALUNO = [['4.8', 'Educação básica (média)'], ['4.14', 'Creche'], ['4.15', 'Pré-escola'], ['4.1', 'Educação infantil'], ['4.2', 'Ensino fundamental'], ['4.3', 'Ensino médio'], ['4.5', 'Jovens e adultos (EJA)'], ['4.6', 'Educação especial'], ['4.7', 'Educação profissional']]

let buscar = async (ano, peri, uf, filtro) => {
  const q = `@A=${ano}&@P=${peri}&@U='${uf}'&$filter=${encodeURIComponent(filtro)}&$format=json`
  const j = await (await pegar(`${API}?${q}`)).json()
  if (!Array.isArray(j.value)) throw new Error('O SIOPE mudou o formato da resposta')
  return j.value
}
function _paraTeste({ buscar: b } = {}) { if (b) buscar = b }
/** Linhas → { '1.1': 25.21, ... } */
const mapa = (l) => Object.fromEntries(l.map((x) => [String(x.COD_EXIB), Number(x.VAL_INDI)]).filter(([, v]) => Number.isFinite(v)))
const reais = (v) => `R$ ${br(v)}`
const pct = (v) => `${br(v, 1)}%`

async function coletarSiope(lugar, { agora = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const filtro = estado ? "TIPO eq 'Estadual'" : `COD_MUNI eq ${String(lugar.codigo).slice(0, 6)}`
  // ano fechado mais novo (6º bimestre) e o ano em curso, se a rede já declarou algum bimestre
  let ano = agora.getFullYear() - 1, fechado = {}
  for (let k = 0; k < 3; k++, ano--) { fechado = mapa(await buscar(ano, 6, lugar.uf, filtro)); if (fechado['1.1'] > 0) break }
  if (!(fechado['1.1'] > 0)) throw new Error(`O SIOPE não trouxe a declaração de ${lugar.nome}`)
  const antes = mapa(await buscar(ano - 1, 6, lugar.uf, filtro).catch(() => []))
  let curso = null
  for (let p = Math.min(6, Math.floor(agora.getMonth() / 2)); p >= 1 && !curso; p--) {
    const m = mapa(await buscar(ano + 1, p, lugar.uf, filtro).catch(() => []))
    if (m['1.1'] > 0) curso = { ano: ano + 1, bimestre: p, m }
  }
  // comparação: as redes municipais do estado no mesmo ano (gasto por aluno da educação básica)
  const redes = await umaVez(`siope ${ano} ${lugar.uf}`, () => buscar(ano, 6, lugar.uf, "TIPO eq 'Municipal' and COD_EXIB eq '4.8'")).catch(() => [])
  const lista = redes.map((x) => ({ nome: String(x.NOM_MUNI || '').trim(), cod: String(x.COD_MUNI), n: Math.round(num(x.VAL_INDI)) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
  const pos = lista.findIndex((x) => x.cod === String(lugar.codigo).slice(0, 6)) + 1
  const f = fechado, blocos = []
  const kpis = (m) => [
    { v: pct(m['1.1']), r: 'dos impostos aplicados no ensino (a lei manda 25%)', ruim: m['1.1'] < 25 },
    ...(m['1.2'] > 0 ? [{ v: pct(m['1.2']), r: 'do Fundeb pago a profissionais da educação (mínimo 70%)', ruim: m['1.2'] < 70 }] : []),
    ...(m['1.4'] > 0 ? [{ v: pct(m['1.4']), r: 'do Fundeb sem gastar no ano (máximo 10%)', ruim: m['1.4'] > 10 }] : []),
  ]
  blocos.push({ titulo: `ANO FECHADO DE ${ano}`, kpis: kpis(f) })
  if (curso) blocos.push({ titulo: `${curso.ano}, ATÉ O ${curso.bimestre}º BIMESTRE`, nota: 'O ano ainda não fechou: abaixo do mínimo agora não quer dizer que vai descumprir.', kpis: kpis(curso.m).map((k) => ({ ...k, ruim: false })) })
  blocos.push({ titulo: `GASTO POR ALUNO EM ${ano}`, barras: POR_ALUNO.filter(([c]) => f[c] > 0).map(([c, nome]) => ({ nome, n: Math.round(f[c]), txt: reais(f[c]), ...(antes[c] > 0 ? { sub: `${reais(antes[c])} em ${ano - 1}` } : {}) })) })
  blocos.push({ titulo: 'PARA ONDE FOI O DINHEIRO DA EDUCAÇÃO', barras: [['2.4', 'Educação infantil'], ['2.5', 'Ensino fundamental'], ['2.6', 'Ensino médio'], ['2.9', 'Alimentação escolar']].filter(([c]) => f[c] > 0).map(([c, nome]) => ({ nome, n: f[c], txt: pct(f[c]) })) })
  if (lista.length) blocos.push({ titulo: 'GASTO POR ALUNO NAS CIDADES DO ESTADO', ...(pos ? { nota: `${lugar.nome} é a ${pos}ª de ${lista.length} cidades que declararam.` } : {}), barras: lista.slice(0, estado ? 15 : 10).map((x) => ({ nome: x.nome, n: x.n, txt: reais(x.n) })) })
  return {
    valor: Math.round(f['4.8'] || 0) || null, unidade: 'reais por aluno no ano', ano, fonte: 'SIOPE · FNDE', link: 'https://www.gov.br/fnde/pt-br/assuntos/sistemas/siope',
    periodo_rotulo: `ano de ${ano}${curso ? ` e ${curso.ano} até o ${curso.bimestre}º bimestre` : ''}`, blocos: blocos.filter((b) => b.kpis || b.barras.length),
    aviso: 'É o que a própria rede declarou ao FNDE. Campo zerado na declaração não aparece aqui. O gasto por aluno divide o que foi declarado pelas matrículas do Censo Escolar.',
  }
}
module.exports = { coletarSiope, _paraTeste }
