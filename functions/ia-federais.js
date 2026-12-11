/*
 * Recursos federais na análise da IA (pedido do dono 11/12): cada cartão das páginas de Transferências, Convênios e
 * Benefícios tem a própria análise e reunião, como os da Saúde. Acrescenta os quadros em QUADROS, NOMES_QUADRO e AREA_QUADRO do ia.js.
 */
const ITENS = {
  transferencias: { fonte: 'transferencias_federais', nome: 'Transferências da União',
    itens: { saude: ['Saúde', 'saude'], educacao: ['Educação', 'educacao'], assistencia: ['Assistência Social', 'assistencia-social'], outras: ['Outros repasses', null] } },
  convenios: { fonte: 'convenios_federais', nome: 'Convênios federais',
    itens: { vigentes: ['Em vigor'], prazo: ['Prazo e prestação de contas'], ministerios: ['Por ministério'], cidades: ['Cidades do estado'] } },
  beneficios: { fonte: 'beneficios_federais', nome: 'Benefícios federais',
    itens: { bolsa_familia: ['Bolsa Família', 'assistencia-social'], bpc: ['BPC', 'assistencia-social'], pe_de_meia: ['Pé-de-Meia', 'educacao'], gas_do_povo: ['Gás do Povo', 'assistencia-social'], garantia_safra: ['Garantia-Safra', 'agricultura'], seguro_defeso: ['Seguro-Defeso', 'agricultura'] } },
}
function acrescentar(QUADROS, NOMES_QUADRO, AREA_QUADRO) {
  for (const [q, x] of Object.entries(ITENS)) {
    QUADROS[q] = [x.fonte]
    NOMES_QUADRO[q] = x.nome
    for (const [k, [nome, area]] of Object.entries(x.itens)) {
      QUADROS[`${q}_${k}`] = [x.fonte]
      NOMES_QUADRO[`${q}_${k}`] = `${x.nome}: ${nome}`
      if (area) AREA_QUADRO[`${q}_${k}`] = area
    }
  }
  // Emendas: no governo a análise leva também as que foram para as cidades (o dado é o mesmo nó)
  NOMES_QUADRO.emendas = 'Emendas parlamentares (deputados federais, senadores e bancada)'
}
module.exports = { acrescentar, ITENS }
