/*
 * 23/12 (terceira leva): carga de trabalho dos professores (Esforço Docente, IED) e quanto eles ficam na mesma escola
 * (Regularidade do Docente, IRD), dos indicadores educacionais do INEP. Mesma pasta e mesmo leitor de functions/inep.js.
 * Prefeitura vê a rede municipal; Governo, a rede estadual. O ano anterior entra quando o arquivo existe.
 */
const inep = require('./inep')
const { br, umaVez } = require('./painel-oficial')

const D = `${inep.INEP}/informacoes_estatisticas/indicadores_educacionais`
let baixar = inep.baixar
function _paraTeste({ arquivo } = {}) { if (arquivo) baixar = arquivo }
let abrir = (buf, chave, manter) => inep.tabela(inep.linhasDoZip(buf, /\.(xlsx|csv)$/i, manter), chave)
const n1 = (v) => (v == null ? null : Math.round(v * 10) / 10)

/** Linha da rede (localização Total) de um indicador num ano, ou null quando o arquivo do ano não existe. */
async function linha(tipo, ano, lugar) {
  const uf = lugar.tipo === 'estado'
  const urls = uf ? [`${D}/${ano}/${tipo}_${ano}_BRASIL_REGIOES_UFS.zip`, `${D}/${ano}/${tipo}_${ano}_BRASIL_REGIOES_UF.zip`] : [`${D}/${ano}/${tipo}_${ano}_MUNICIPIOS.zip`]
  const linhas = await umaVez(`docente ${tipo} ${ano} ${uf ? 'uf' : lugar.codigo}`, async () => {
    for (const u of urls) { const b = await baixar(u); if (b) return abrir(b, uf ? /^UNIDGEO$/i : /^CO_MUNICIPIO$/i, uf ? undefined : inep.linhasDe([String(lugar.codigo)])) }
    return []
  })
  return linhas.length ? inep.linhaTurma({ linhas }, lugar, uf ? 'Estadual' : 'Municipal') : null
}
const soma = (o, campos) => { const v = campos.map((c) => inep.num(o && o[c])); return v.every((x) => x == null) ? null : n1(v.reduce((t, x) => t + (x || 0), 0)) }
const pesado = (o, etapa) => soma(o, [`${etapa}_CAT_5`, `${etapa}_CAT_6`])
const fixos = (o) => soma(o, ['EDU_BAS_CAT_3', 'EDU_BAS_CAT_4'])
const pontos = (a, b, ano) => { if (a == null || b == null) return ''; const d = n1(a - b); return d === 0 ? `, igual a ${ano}` : `, ${br(Math.abs(d), 1)} ponto${Math.abs(d) >= 2 ? 's' : ''} ${d > 0 ? 'a mais' : 'a menos'} que em ${ano}` }
const era = (v, ano) => (v == null ? {} : { antes: { v, ref: String(ano) } }) // para a explicação do número (functions/leitura-outros.js)
const pct = (v) => `${br(v, 1)}%`

async function coletarTrabalhoDocente(lugar, { agora = new Date() } = {}) {
  let ano = agora.getFullYear(), esf = null
  for (let i = 0; i < 4 && !esf; i++) { esf = await linha('IED', ano, lugar); if (!esf) ano-- }
  if (!esf) throw new Error('O INEP não abriu o indicador de esforço docente. O último dado bom continua.')
  const [reg, esfA, regA] = await Promise.all([linha('IRD', ano, lugar), linha('IED', ano - 1, lugar), linha('IRD', ano - 1, lugar)])
  const rede = lugar.tipo === 'estado' ? 'estadual' : 'municipal', p = pesado(esf, 'FUN'), pA = pesado(esfA, 'FUN'), f = fixos(reg), fA = fixos(regA)
  const barra = (nome, v) => (v == null ? null : { nome, n: v, txt: pct(v) })
  const blocos = [
    { kpis: [p != null && { v: pct(p), r: `dos professores do fundamental com carga muito pesada${pontos(p, pA, ano - 1)}`, ruim: pA != null && p > pA, ...era(pA, ano - 1) }, f != null && { v: pct(f), r: `das escolas têm professores que costumam ficar${pontos(f, fA, ano - 1)}`, ruim: fA != null && f < fA, ...era(fA, ano - 1) }].filter(Boolean) },
    { titulo: 'PROFESSORES COM CARGA MUITO PESADA, POR ETAPA', nota: 'Dão aula para muitos alunos, em vários turnos, escolas ou etapas.', barras: [barra('Anos iniciais (1º ao 5º)', pesado(esf, 'FUN_AI')), barra('Anos finais (6º ao 9º)', pesado(esf, 'FUN_AF')), barra('Ensino médio', pesado(esf, 'MED'))].filter(Boolean) },
    { titulo: 'CARGA DE TRABALHO NO FUNDAMENTAL', nota: 'Do nível 1, mais leve, ao 6, mais pesado.', barras: [1, 2, 3, 4, 5, 6].map((k) => barra(`Nível ${k}`, n1(inep.num(esf[`FUN_CAT_${k}`])))).filter(Boolean) },
    { titulo: 'O PROFESSOR FICA NA ESCOLA?', nota: 'Parte das escolas em cada faixa, olhando os últimos 5 anos.', barras: reg ? [['Troca muito', 1], ['Troca um pouco', 2], ['Fica bastante', 3], ['Quase não troca', 4]].map(([t, k]) => barra(t, n1(inep.num(reg[`EDU_BAS_CAT_${k}`])))).filter(Boolean) : [] },
  ].filter((b) => (b.kpis ? b.kpis.length : b.barras.length))
  return {
    valor: p, unidade: '% dos professores com carga muito pesada', ano, fonte: 'INEP · Censo Escolar', link: 'https://www.gov.br/inep/pt-br/acesso-a-informacao/dados-abertos/indicadores-educacionais',
    periodo_rotulo: `ano de ${ano}, rede ${rede}`, blocos,
    aviso: 'Carga muito pesada são os níveis 5 e 6 do indicador do INEP. O dado sai uma vez por ano.',
  }
}
module.exports = { coletarTrabalhoDocente, _paraTeste, _abrir: (f) => { abrir = f } }
