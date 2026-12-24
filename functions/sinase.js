/*
 * 23/12 (terceira leva): adolescentes em internação e semiliberdade, do Levantamento Nacional do SINASE (Ministério dos
 * Direitos Humanos). Só sai em PDF, uma vez por ano, e só por estado. Os números abaixo são as tabelas 2, 4, 6, 27, 50 e 52
 * do relatório de 2025 (mês de referência: agosto de 2025), copiados do PDF. Relatório novo pede atualizar este arquivo.
 */
const { br } = require('./painel-oficial')

const LINK = 'https://www.gov.br/mdh/pt-br/navegue-por-temas/crianca-e-adolescente/levantamentos-nacionais-do-sinase/levantamento_nacional_sinase_2025_defeso_eleitoral_2026.pdf'
const UFS = {
  AL: { nome: 'Alagoas', ano: 2025, total: 126, internacao: 90, provisoria: 18, sancao: 0, semiliberdade: 18, meninos: 119, meninas: 7, preto: 31, pardo: 74, branco: 20, indigena: 1, frequencia: 96, irregular: 9, fora_escola: 21, unidades: 12, unidades_antes: 13, vagas: 401 },
}
async function coletarSinase(lugar) {
  const d = UFS[lugar.uf]
  if (!d) return { valor: null, so_outro: true, aviso: 'Os números deste estado ainda não foram copiados do relatório do SINASE.', fonte: 'Ministério dos Direitos Humanos' }
  const b = (nome, n) => ({ nome, n })
  return {
    valor: d.total, unidade: 'adolescentes em internação ou semiliberdade', ano: d.ano, fonte: 'Levantamento Nacional do SINASE · Ministério dos Direitos Humanos', link: LINK, periodo_rotulo: `agosto de ${d.ano}, estado inteiro`,
    blocos: [
      { kpis: [{ v: br(d.total), r: 'adolescentes em internação ou semiliberdade' }, { v: `${br((d.total / d.vagas) * 100, 1)}%`, r: `das ${br(d.vagas)} vagas ocupadas` }, { v: br(d.fora_escola), r: 'adolescentes fora da escola', ruim: d.fora_escola > 0 }, { v: br(d.unidades), r: `unidades (${br(d.unidades_antes)} em ${d.ano - 1})` }] },
      { titulo: 'TIPO DE MEDIDA', barras: [b('Internação', d.internacao), b('Internação provisória', d.provisoria), b('Semiliberdade', d.semiliberdade), b('Internação sanção', d.sancao)].filter((x) => x.n) },
      { titulo: 'ESCOLA', barras: [b('Frequência regular', d.frequencia), b('Não matriculados', d.fora_escola), b('Frequência irregular', d.irregular)] },
      { titulo: 'MENINOS E MENINAS', barras: [b('Meninos', d.meninos), b('Meninas', d.meninas)] },
      { titulo: 'COR OU RAÇA', barras: [b('Pardos', d.pardo), b('Pretos', d.preto), b('Brancos', d.branco), b('Indígenas', d.indigena)].filter((x) => x.n) },
    ],
    aviso: 'O relatório sai uma vez por ano e não separa por cidade. Não conta quem cumpre medida em liberdade, acompanhado pelo CREAS.',
  }
}
module.exports = { coletarSinase, UFS }
