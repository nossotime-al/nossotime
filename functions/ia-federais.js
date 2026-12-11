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
/*
 * Secretário (dono 11/12: "secretário da pasta vê os dados da pasta dele"): a IA recebe só a parte da pasta, igual à tela.
 * Transferências e convênios: só o ministério da área (área sem ministério próprio, como Agricultura, não recebe nenhum);
 * benefícios: só os programas da área. Prefeito, Governador, Gabinete e super secretaria (area null) recebem tudo.
 */
const PASTA = { saude: 'saude', educacao: 'educacao', 'assistencia-social': 'assistencia' }
const AREA_PROGRAMA = Object.fromEntries(Object.entries(ITENS.beneficios.itens).map(([k, [, a]]) => [k, a]))
const somar = (l) => l.reduce((t, c) => ({ valor: t.valor + (c.valor || 0), liberado: t.liberado + (c.liberado || 0), quantos: t.quantos + 1 }), { valor: 0, liberado: 0, quantos: 0 })
function recortar(fonte, v, area) {
  if (!area || !v || typeof v !== 'object') return v
  const pasta = PASTA[area] || null
  if (fonte === 'transferencias_federais') {
    const m = pasta && v.ministerios ? v.ministerios[pasta] : null
    const { cidades: _c, cidades_total: _t, ...resto } = v
    return { ...resto, ministerios: m ? { [pasta]: m } : {}, total: m ? m.total || 0 : 0, valor: m ? m.total || 0 : 0, recorte: `só a pasta (${area})` }
  }
  if (fonte === 'convenios_federais') {
    const daPasta = (l) => (Array.isArray(l) ? l.filter((c) => c && pasta && c.ministerio === pasta) : [])
    const lista = daPasta(v.lista)
    const vig = lista.filter((c) => !c.fim || c.fim >= (v.dia || ''))
    const pm = pasta && v.por_ministerio ? v.por_ministerio[pasta] : null
    const { cidades: _c, ...resto } = v
    return { ...resto, lista, terminando: daPasta(v.terminando), por_ministerio: pm ? { [pasta]: pm } : {},
      total: pm ? { valor: pm.valor, liberado: pm.liberado, quantos: pm.quantos } : somar([]), vigentes: somar(vig), valor: pm ? pm.valor : 0, recorte: `só a pasta (${area})` }
  }
  if (fonte === 'beneficios_federais') {
    const programas = Object.fromEntries(Object.entries(v.programas || {}).filter(([k]) => AREA_PROGRAMA[k] === area))
    const valor = Object.values(programas).reduce((t, p) => t + (p && !p.sem_dado ? p.valor || 0 : 0), 0)
    return { ...v, programas, valor, recorte: `só a pasta (${area})` }
  }
  return v
}
module.exports = { acrescentar, ITENS, recortar }
