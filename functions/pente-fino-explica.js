/*
 * "Mais explicação do Nosso Time" pelas regras, sem IA (dono 23/12: "desligue a ia, não usaremos mais pra o pente fino").
 * Monta o texto com o que o caso já traz: alertas, valores e contratos. Mostra, nunca acusa.
 */
const reais = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 })
const dia = (t) => (/^\d{4}-\d{2}-\d{2}/.test(String(t || '')) ? String(t).slice(0, 10).split('-').reverse().join('/') : '')

/** Alerta → o que pedir à secretaria. Vale o primeiro que casar com o nome do alerta. */
const PEDIDOS = [
  [/anos anteriores/i, 'O processo de reconhecimento da dívida e o motivo de a despesa não ter sido empenhada no ano certo.'],
  [/indeniza/i, 'O processo da indenização e quem autorizou o serviço sem contrato.'],
  [/antes do contrato/i, 'O documento que cobria o serviço antes de o contrato começar.'],
  [/já acabou|vencido/i, 'O aditivo de prazo ou o contrato novo.'],
  [/órgão sem contrato/i, 'A ata de registro de preço ou o contrato usado por cada órgão que pagou.'],
  [/sem contrato/i, 'O contrato, convênio ou credenciamento que autoriza os pagamentos.'],
  [/acima d|antes da hora/i, 'Os aditivos e a medição de cada pagamento.'],
  [/ritmo/i, 'As notas fiscais e o que foi entregue no mês do pagamento maior.'],
  [/picada|pequenos/i, 'O motivo de a compra não ter sido feita de uma vez, com licitação.'],
  [/mesmo valor/i, 'As notas fiscais dos pagamentos iguais, para afastar pagamento em dobro.'],
  [/empresa nova|empresa pequena|pequena demais/i, 'A prova de que a empresa tem estrutura e experiência para o serviço.'],
  [/mesmo dono/i, 'As propostas das empresas ligadas, para ver se disputaram entre si.'],
  [/domina/i, 'A lista de quem disputou a contratação.'],
  [/cnpj fechado|impedida|punid|proibid/i, 'A situação da empresa e a base legal para continuar pagando.'],
  [/fiscal/i, 'O nome do fiscal do contrato e os relatórios dele.'],
]

/** @returns {{ explicacao: object, link: string } | null} null quando o item não está no pente-fino de hoje */
function explicarPelasRegras(v, k) {
  const it = (v.itens || []).find((i) => i.id === k)
  if (it) {
    const flags = it.flags || [], pago = it.origem === 'pagamentos', quem = it.fornecedor || (it.fornecedores || []).map((f) => f.nome).slice(0, 3).join(', ')
    const graves = flags.filter((f) => f.nivel === 'grave').length, orgaos = it.orgaos || []
    const pedir = [...new Set(flags.map((f) => (PEDIDOS.find(([re]) => re.test(f.nome)) || [])[1]).filter(Boolean))].slice(0, 5)
    if (!pedir.length) pedir.push('O processo completo e as notas fiscais.')
    const falta = []
    if (!it.fiscal && !pago) falta.push('quem é o fiscal do contrato')
    if (pago) falta.push('o que foi entregue em cada pagamento', 'os aditivos que o portal não publica')
    else if (!it.vigencia || !it.vigencia[1]) falta.push('até quando o contrato vale')
    const vale = it.vigencia && dia(it.vigencia[0]) && dia(it.vigencia[1]) ? `, com validade de ${dia(it.vigencia[0])} a ${dia(it.vigencia[1])}` : ''
    return { link: it.link || '', explicacao: {
      resumo: `${pago ? `${quem || 'A empresa'} recebeu ${reais(it.valor)} desde dezembro de 2025` : `Contrato ou compra de ${reais(it.valor)}${quem ? ` com ${quem}` : ''}`}. ${flags.length ? `${flags.length === 1 ? 'Um ponto chamou' : `${flags.length} pontos chamaram`} atenção${graves ? ', e o caso está como grave' : ''}.` : 'Nenhuma regra deu alerta.'}`,
      o_que_e: `${it.objeto}${vale}.`.replace(/\.\.$/, '.'),
      quem_recebe: quem ? `${quem}${pago && orgaos.length ? `, de ${it.n_orgaos || orgaos.length} ${(it.n_orgaos || orgaos.length) === 1 ? 'órgão' : 'órgãos'}: ${orgaos.slice(0, 3).map((o) => `${o.nome} (${reais(o.valor)})`).join(', ')}` : ''}.` : '',
      por_que_atencao: flags.map((f) => `${f.nome}: ${f.texto}`),
      comparacao: pago ? (it.contratado ? `Os contratos publicados somam ${reais(it.contratado)}; foi pago ${Math.round((100 * it.valor) / it.contratado)}% disso.` : 'Nenhum contrato vigente desta empresa foi somado nas fontes lidas.') : '',
      o_que_pedir: pedir,
      o_que_fazer: flags.length ? [{ quem: it.sec_nome || 'A secretaria', oque: `Responder com os documentos: ${pedir[0].charAt(0).toLowerCase()}${pedir[0].slice(1).replace(/\.$/, '')}`, ate: graves ? '5 dias úteis' : '15 dias' }] : [],
      falta_saber: falta,
    } }
  }
  const g = String(k).startsWith('g:') && v.gastos ? (v.gastos.itens || []).find((x) => 'g:' + x.elemento === k) : null
  if (!g) return null
  return { link: '', explicacao: {
    resumo: `${g.nome}: ${reais(g.valor)} em ${v.gastos.ano}.`, o_que_e: g.explica || g.nome_oficial || g.nome, por_que_atencao: (g.sinais || []).map(String),
    comparacao: g.por_habitante != null && g.mediana != null ? `São ${reais(g.por_habitante)} por habitante; o comum entre ${v.gastos.grupo || 'os parecidos'} é ${reais(g.mediana)}.` : '',
    o_que_pedir: ['Os maiores contratos e pagamentos deste tipo de gasto.', 'O que mudou em relação ao ano anterior.'], o_que_fazer: [], falta_saber: ['quanto cada secretaria gastou neste tipo'],
  } }
}

module.exports = { explicarPelasRegras, PEDIDOS }
