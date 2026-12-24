/*
 * 24/12 (quinta leva): violações de direitos de crianças e adolescentes registradas pelos Conselhos Tutelares no SIPIA
 * (Ministério dos Direitos Humanos). Sai todo mês, só por estado, e cada mês é um arquivo solto com endereço próprio: por
 * isso os números ficam copiados em sipia-dados.js. Mês novo pede atualizar aquele arquivo.
 */
const { MESES, br, contra } = require('./painel-oficial')
const { categorias, meses, perfil } = require('./sipia-dados')

const LINK = 'https://dados.gov.br/dados/conjuntos-dados/sistema-de-informacao-para-a-infancia-e-adolescencia---modulo-conselho-tutelar---sipiact'
const NOMES = { Feminino: 'Meninas', Masculino: 'Meninos', 'Trans Masculino': 'Meninos trans', 'Trans Feminino': 'Meninas trans', Parda: 'Pardos', Branca: 'Brancos', Preta: 'Pretos', Amarela: 'Amarelos', Indígena: 'Indígenas', 'Não Informado': 'Não informado', Outro: 'Outro, sem detalhe' }
const soma = (l) => l.reduce((t, n) => t + n, 0)

async function coletarSipia(lugar) {
  const m = meses[lugar.uf]
  if (!m) return { valor: null, so_outro: true, aviso: 'Os números deste estado ainda não foram copiados do SIPIA.', fonte: 'Ministério dos Direitos Humanos' }
  const ult = Math.max(...Object.keys(m).map(Number)), ano = Math.floor(ult / 100), nm = ult % 100, antes = ano - 1
  const ate = (uf, y) => Array.from({ length: nm }, (_, i) => meses[uf][y * 100 + i + 1])
  const total = (uf, y) => soma(ate(uf, y).map(soma)), agora = total(lugar.uf, ano), era = total(lugar.uf, antes), mes = soma(m[ult]), mesAntes = soma(m[ult - 100])
  const pais = (y) => soma(Object.keys(meses).map((uf) => total(uf, y)))
  const lista = (k, quantas = 8) => Object.entries(perfil[lugar.uf][k] || {}).slice(0, quantas).map(([nome, n]) => ({ nome: NOMES[nome] || nome, n }))
  const porTipo = (y, i) => soma(ate(lugar.uf, y).map((v) => v[i]))
  return {
    valor: agora, unidade: 'violações registradas pelos Conselhos Tutelares', ano, fonte: 'SIPIA Conselho Tutelar · Ministério dos Direitos Humanos', link: LINK, periodo_rotulo: `janeiro a ${MESES[nm - 1]} de ${ano}, estado inteiro`,
    blocos: [
      { kpis: [
        { v: br(agora), r: `violações registradas no ano${contra(agora, era, antes)}`, ruim: agora > era, antes: { v: era, ref: `mesmo período de ${antes}` } },
        { v: br(mes), r: `violações em ${MESES[nm - 1]}${contra(mes, mesAntes, antes)}`, ruim: mes > mesAntes, antes: { v: mesAntes, ref: `${MESES[nm - 1]} de ${antes}` } },
        { v: br(pais(ano)), r: `no Brasil inteiro${contra(pais(ano), pais(antes), antes)}` }] },
      { titulo: 'DIREITO VIOLADO', barras: categorias.map((nome, i) => ({ nome, n: porTipo(ano, i), sub: `eram ${br(porTipo(antes, i))} no mesmo período de ${antes}` })).filter((x) => x.n && x.nome !== 'Não se aplica').sort((a, b) => b.n - a.n) },
      { titulo: 'QUEM VIOLOU', nota: `Soma desde abril de ${ano}. Um registro pode ter mais de uma pessoa.`, barras: lista('agente', 12) },
      { titulo: 'IDADE', barras: lista('idade') },
      { titulo: 'MENINAS E MENINOS', barras: lista('sexo') },
      { titulo: 'COR OU RAÇA', barras: lista('cor') },
      { titulo: 'MÊS A MÊS', barras: ate(lugar.uf, ano).map((v, i) => ({ nome: MESES[i].replace(/^./, (c) => c.toUpperCase()), n: soma(v), sub: `${br(soma(m[antes * 100 + i + 1]))} em ${antes}` })) },
    ].filter((b) => b.kpis || b.barras.length),
    aviso: 'O Ministério não separa por cidade. Conta só o que os Conselhos Tutelares lançaram no sistema: subida pode ser mais registro, e não só mais violação.',
  }
}
module.exports = { coletarSipia }
