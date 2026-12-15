/*
 * Sugestão 25 (dono escolheu a opção A, 15/12): gasto com educação e merenda escolar, só com os dados do próprio cliente.
 *
 *  - Educação: os dois mínimos da lei (25% da receita de impostos na educação, MDE; 70% do Fundeb nos salários) vêm do
 *    Anexo 14 do RREO no Siconfi. É o demonstrativo que o próprio SIOPE (FNDE) gera e manda ao Tesouro: o SIOPE não tem
 *    API aberta. Últimos 4 anos fechados (6º bimestre) e o ano em curso até o último bimestre publicado.
 *  - Gasto por aluno: o valor aplicado na educação no último ano fechado ÷ matrículas da rede (INEP, já coletado).
 *  - Merenda: dinheiro da União do PNAE mês a mês, que as transferências da União já leram (functions/federal.js).
 *  - Agricultura familiar: o FNDE não publica o percentual por cidade num formato que o robô leia sozinho; fica de fora.
 *
 * Travas (regra do Bloco 1: o último dado bom nunca é apagado): percentual fora de 0 a 100 = o Tesouro mudou o formato,
 * a fonte falha e o dado antigo fica; nada de educação nem de merenda = falha também.
 */
const re = {
  mde: /^MinimoAnualDasReceitasDeImpostosNaManutencaoEDesenvolvimentoDoEnsino/,
  fundeb: /^MinimoAnualDoFUNDEB/,
}
const PADRAO = { mde: 25, fundeb: 70 }
const DIAS_LETIVOS = 200

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
function acharRe(itens, cod, coluna) {
  const x = (itens || []).find((i) => cod.test(String(i.cod_conta || '')) && coluna.test(String(i.coluna || '')))
  return x ? num(x.valor) : null
}
/** Mínimo da lei de um demonstrativo: { aplicado, minimo, valor } em % e R$, ou null se o relatório não trouxe. */
function minimoDe(itens, k) {
  const aplicado = acharRe(itens, re[k], /% Aplicado/i)
  if (aplicado == null) return null
  if (aplicado < 0 || aplicado > 100) throw new Error('O Tesouro mudou o formato do mínimo da educação (percentual fora de 0 a 100). O último dado bom continua.')
  const minimo = acharRe(itens, re[k], /% M[íi]nimo/i)
  return { aplicado: Math.round(aplicado * 100) / 100, minimo: minimo != null && minimo > 0 && minimo <= 100 ? minimo : PADRAO[k], valor: acharRe(itens, re[k], /Valor Apurado/i) }
}
function linhaDe(itens, ano, periodo) {
  const mde = minimoDe(itens, 'mde'), fundeb = minimoDe(itens, 'fundeb')
  return mde || fundeb ? { ano, periodo, periodo_rotulo: periodo === 6 ? `${ano}, ano fechado` : `${ano} até o ${periodo}º bimestre`, mde, fundeb } : null
}
const anexo14 = (ano, periodo, esfera, ente) =>
  `rreo?an_exercicio=${ano}&nr_periodo=${periodo}&co_tipo_demonstrativo=RREO&no_anexo=${encodeURIComponent('RREO-Anexo 14')}&co_esfera=${esfera}&id_ente=${ente}`

/**
 * @param lugar { tipo, codigo, nome }
 * @param ctx { siconfi(caminho) → itens, ultimo: { ano, periodo, simplificado } | null (último RREO), inep (indicador educacao_inep), transf (indicador transferencias_federais) }
 */
async function coletarEducacaoGasto(lugar, { siconfi, ultimo, inep, transf }) {
  const esfera = lugar.tipo === 'estado' ? 'E' : 'M'
  const anos = []
  let atual = null
  if (ultimo) {
    const fechado = ultimo.periodo === 6 ? ultimo.ano : ultimo.ano - 1
    if (ultimo.periodo < 6) atual = linhaDe(ultimo.simplificado, ultimo.ano, ultimo.periodo)
    for (let a = fechado - 3; a <= fechado; a++) {
      const itens = a === ultimo.ano && ultimo.periodo === 6 ? ultimo.simplificado : await siconfi(anexo14(a, 6, esfera, lugar.codigo))
      const l = linhaDe(itens, a, 6)
      if (l) anos.push(l)
    }
  }
  // por aluno: último ano fechado ÷ matrículas da rede do Censo Escolar de até 2 anos de diferença
  const ult = anos[anos.length - 1]
  const mat = num(inep && inep.cidade && inep.cidade.matriculas)
  const anoMat = num(inep && inep.anos && inep.anos.matriculas)
  const porAluno = ult && ult.mde && ult.mde.valor > 0 && mat > 0 && anoMat && Math.abs(ult.ano - anoMat) <= 2
    ? { valor: Math.round(ult.mde.valor / mat), ano: ult.ano, gasto: ult.mde.valor, matriculas: mat, ano_matriculas: anoMat, rede: (inep && inep.rede) || (esfera === 'E' ? 'estadual' : 'municipal') }
    : null
  // merenda: o que as transferências da União já leram (a mesma régua do cliente: só o que foi para a prefeitura ou o governo)
  const m = transf && transf.merenda && Array.isArray(transf.merenda.serie) ? transf.merenda : null
  if (m && m.serie.some((x) => !(Number(x.valor) >= 0))) throw new Error('A merenda veio com valor negativo ou vazio. O último dado bom continua.')
  const merenda = m ? {
    serie: m.serie.slice(-12), total: m.total, meses: m.meses, ultimo: m.ultimo || null, fonte: m.fonte,
    por_aluno_dia: m.meses >= 12 && mat > 0 ? Math.round((m.total / mat / DIAS_LETIVOS) * 100) / 100 : null,
    matriculas: mat || null,
  } : null
  const ref = atual || ult
  if (!ref && !merenda) throw new Error('Nem o Tesouro (mínimo da educação) nem o Portal (merenda) trouxeram dado deste ente. Tento de novo na próxima rodada.')
  return {
    valor: ref && ref.mde ? ref.mde.aplicado : null, unidade: '%', rotulo: 'Gasto com educação e merenda',
    fonte: 'Tesouro Nacional · Siconfi (Anexo 14, gerado pelo SIOPE) e Portal da Transparência (PNAE)',
    educacao: ref ? { atual, anos, por_aluno: porAluno } : null,
    merenda,
  }
}

/** Situação curta: cumpriu ou não os mínimos do último relatório. */
function abaixoDoMinimo(d) {
  const e = d && d.educacao
  const ref = e && (e.atual || (e.anos || [])[e.anos.length - 1])
  if (!ref) return []
  return ['mde', 'fundeb'].filter((k) => ref[k] && ref[k].aplicado < ref[k].minimo)
}

module.exports = { coletarEducacaoGasto, linhaDe, minimoDe, abaixoDoMinimo, anexo14, DIAS_LETIVOS }
