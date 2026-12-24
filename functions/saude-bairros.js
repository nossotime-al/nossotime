/*
 * 24/12 (quarta leva): saúde por bairro de Maceió, do relatório anual "Análise da situação de saúde de Maceió" (Secretaria
 * Municipal de Saúde). Só sai em PDF, uma vez por ano. Os números são as tabelas 15 (hanseníase), 25 e 26 (mortes por
 * distrito) e 30 (mortes de bebês) da edição de 2024, copiados do PDF e conferidos com os totais dos distritos. Edição nova
 * pede atualizar este arquivo.
 */
const { br } = require('./painel-oficial')

const CIDADES = {
  2704302: {
    nome: 'Maceió', de: 2020, ate: 2024, link: 'https://maceio.al.gov.br/p/sms/analise-de-situacao-de-saude',
    // [bairro, distrito, mortes de menores de 1 ano, casos de hanseníase, curados], somando 2020 a 2024
    bairros: [
  ['Jaraguá', 1, 2, 0, 0], ['Jatiúca', 1, 11, 5, 4], ['Mangabeiras', 1, 2, 0, 0], ['Pajuçara', 1, 0, 2, 2],
  ['Poço', 1, 12, 7, 6], ['Ponta da Terra', 1, 3, 1, 1], ['Ponta Verde', 1, 14, 2, 2], ['Centro', 2, 3, 0, 0],
  ['Levada', 2, 6, 5, 3], ['Ponta Grossa', 2, 10, 7, 6], ['Pontal da Barra', 2, 2, 0, 0], ['Prado', 2, 5, 4, 4],
  ['Trapiche da Barra', 2, 4, 15, 10], ['Vergel do Lago', 2, 20, 18, 15], ['Canaã', 3, 2, 3, 3], ['Farol', 3, 3, 6, 5],
  ['Gruta de Lourdes', 3, 1, 0, 0], ['Jardim Petrópolis', 3, 5, 0, 0], ['Ouro Preto', 3, 8, 0, 0], ['Pinheiro', 3, 2, 0, 0],
  ['Pitanguinha', 3, 2, 0, 0], ['Santo Amaro', 3, 1, 1, 1], ['Bebedouro', 4, 4, 2, 2], ['Bom Parto', 4, 5, 12, 12],
  ['Chã da Jaqueira', 4, 10, 7, 5], ['Chã de Bebedouro', 4, 0, 2, 2], ['Fernão Velho', 4, 3, 4, 4], ['Mutange', 4, 0, 0, 0],
  ['Petrópolis', 4, 5, 4, 3], ['Rio Novo', 4, 7, 6, 5], ['Santa Amélia', 4, 4, 1, 1], ['Barro Duro', 5, 6, 0, 0],
  ['Feitosa', 5, 10, 6, 6], ['Jacintinho', 5, 48, 24, 22], ['São Jorge', 5, 4, 6, 6], ['Serraria', 5, 15, 5, 5],
  ['Antares', 6, 9, 1, 1], ['Benedito Bentes', 6, 110, 51, 38], ['Cidade Universitária', 7, 78, 39, 28], ['Clima Bom', 7, 41, 10, 10],
  ['Santa Lúcia', 7, 17, 7, 6], ['Santos Dumont', 7, 12, 6, 6], ['Tabuleiro do Martins', 7, 51, 12, 9], ['Cruz das Almas', 8, 6, 0, 0],
  ['Garça Torta', 8, 1, 1, 1], ['Guaxuma', 8, 2, 0, 0], ['Ipioca', 8, 2, 4, 2], ['Jacarecica', 8, 3, 2, 1],
  ['Pescaria', 8, 0, 0, 0], ['Riacho Doce', 8, 1, 1, 1],
    ],
    bebes: { total: 806, sem_bairro: 234 }, hanseniase: { casos: 339, cura: 284, sem_bairro: 50 },
    // [mortes em 2023, mortes em 2024, mortes por mil moradores em 2024], do 1º ao 8º distrito
    distritos: [[744, 763, 8.0], [803, 781, 6.7], [412, 403, 5.2], [473, 442, 6.5], [892, 998, 5.7], [791, 780, 6.4], [1667, 1755, 6.0], [274, 265, 7.1]],
  },
}
const doLugar = (lugar) => CIDADES[lugar.codigo] || (lugar.tipo === 'estado' ? Object.entries(CIDADES).filter(([c]) => c.startsWith(String(lugar.codigo).slice(0, 2))).map(([, v]) => v)[0] : null) || null

async function coletarSaudeBairros(lugar) {
  const c = doLugar(lugar)
  if (!c) return { valor: null, so_outro: true, aviso: 'Esta cidade ainda não tem relatório de saúde por bairro copiado para cá.', fonte: 'Secretaria Municipal de Saúde' }
  const barras = (k, n = 15) => c.bairros.filter((b) => b[k] > 0).sort((a, b) => b[k] - a[k]).slice(0, n)
  const cura = (c.hanseniase.cura / c.hanseniase.casos) * 100
  return {
    valor: c.bebes.total, unidade: `mortes de bebês com menos de 1 ano, de ${c.de} a ${c.ate}`, ano: c.ate, fonte: `Análise da situação de saúde · Secretaria de Saúde de ${c.nome}`, link: c.link, periodo_rotulo: `${c.de} a ${c.ate}${lugar.tipo === 'estado' ? `, só ${c.nome}` : ''}`,
    blocos: [
      { kpis: [{ v: br(c.bebes.total), r: 'mortes de bebês com menos de 1 ano, em 5 anos' }, { v: br(c.hanseniase.casos), r: 'casos de hanseníase, em 5 anos' }, { v: `${br(cura, 1)}%`, r: 'dos casos de hanseníase curados' }] },
      { titulo: 'MORTES DE BEBÊS POR BAIRRO', nota: `Soma de ${c.de} a ${c.ate}. Em ${br(c.bebes.sem_bairro)} casos o bairro não foi informado. Bairro maior tende a ter mais casos.`, barras: barras(2).map((b) => ({ nome: b[0], n: b[2] })) },
      { titulo: 'HANSENÍASE POR BAIRRO', nota: `Soma de ${c.de} a ${c.ate}.`, barras: barras(3).map((b) => ({ nome: b[0], n: b[3], sub: `${br(b[4])} ${b[4] === 1 ? 'curado' : 'curados'}` })) },
      { titulo: `MORTES POR DISTRITO SANITÁRIO EM ${c.ate}`, nota: 'Todas as causas e idades.', barras: c.distritos.map(([antes, n, taxa], i) => ({ nome: `${i + 1}º distrito`, n, sub: `${br(taxa, 1)} por mil moradores, eram ${br(antes)} em ${c.ate - 1}` })) },
    ],
    aviso: 'O relatório sai uma vez por ano, em PDF, e traz estes números por bairro só na soma dos cinco anos. A Secretaria avisa que os dados podem mudar.',
  }
}
module.exports = { coletarSaudeBairros, CIDADES }
