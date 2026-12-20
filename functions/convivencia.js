/*
 * Mapa da gestão, Assistência (20/12): Serviço de Convivência e Fortalecimento de Vínculos (SCFV), o atendimento em
 * grupo dos CRAS, pelo SISC no MI Social do MDS (aplicacoes.mds.gov.br/sagi/servicos/misocial, sem chave).
 * O SISC fecha a cada 4 meses (abril, agosto, dezembro): vale o mês mais novo que tem usuários. Traz idade, sexo e
 * as situações prioritárias (trabalho infantil, violência, abuso sexual, isolamento, acolhimento, medida
 * socioeducativa, fora da escola, deficiência, rua). Prefeitura: a cidade. Governo: soma das cidades.
 */
const { miSocial } = require('./cadunico')

const P = 'sisc_qtd_'
const IDADES = [['0 a 6 anos', '0_6'], ['7 a 14 anos', '7_14'], ['15 a 17 anos', '15_17'], ['18 a 29 anos', '18_29'], ['30 a 59 anos', '30_59'], ['60 anos ou mais', '60_mais']]
const SITUACOES = [
  ['Trabalho infantil', 'usuarios_trabalho_infantil_i'],
  ['Violência ou negligência', 'usuarios_vivencia_violencia_negligencia_i'],
  ['Abuso ou exploração sexual', 'usuarios_situacao_abuso_exploracao_sexual_i'],
  ['Isolamento', 'usuarios_situacao_isolamento_i'],
  ['Em acolhimento', 'usuarios_situacao_acolhimento_i'],
  ['Medida socioeducativa em meio aberto', 'usuarios_medida_socioedutativa_meio_aberto_i'],
  ['Egressos de medida socioeducativa', 'usuarios_egressos_medida_socioedutativa_i'],
  ['Medida de proteção do ECA', 'usuarios_medidas_protecao_eca_i'],
  ['Fora da escola ou atrasados', 'usuarios_fora_escola_defasagem_escolar_i'],
  ['Pessoas com deficiência', 'usuarios_vulnerabilidades_pessoas_deficiencia_i'],
  ['Crianças e adolescentes em situação de rua', 'usuarios_criancas_adolescentes_situacao_rua_i'],
]
const CAMPOS = ['anomes_s', 'codigo_ibge', `${P}total_usuarios_i`, `${P}total_usuarios_sexo_feminino_i`, `${P}usuarios_situacao_prioritaria_i`,
  ...IDADES.map(([, k]) => `${P}total_usuarios_${k}_anos_i`), ...SITUACOES.map(([, k]) => P + k), 'cadsuas_qtd_cras_i']
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

/** Documentos → { mes, total, ... } do mês mais novo com usuários, e a série dos totais por mês. */
function resumir(docs) {
  const porMes = new Map()
  let cras = 0, crasMes = ''
  const crasPorCidade = {}
  for (const d of docs) {
    const mes = String(d.anomes_s || '')
    if (!/^\d{6}$/.test(mes)) continue
    if (d.cadsuas_qtd_cras_i != null) { const c = crasPorCidade[d.codigo_ibge]; if (!c || c.mes < mes) crasPorCidade[d.codigo_ibge] = { mes, v: n(d.cadsuas_qtd_cras_i) } }
    if (d[`${P}total_usuarios_i`] == null) continue
    const m = porMes.get(mes) || { mes, total: 0, mulheres: 0, prioritarios: 0, idades: Object.fromEntries(IDADES.map(([, k]) => [k, 0])), situacoes: Object.fromEntries(SITUACOES.map(([, k]) => [k, 0])) }
    m.total += n(d[`${P}total_usuarios_i`]); m.mulheres += n(d[`${P}total_usuarios_sexo_feminino_i`]); m.prioritarios += n(d[`${P}usuarios_situacao_prioritaria_i`])
    for (const [, k] of IDADES) m.idades[k] += n(d[`${P}total_usuarios_${k}_anos_i`])
    for (const [, k] of SITUACOES) m.situacoes[k] += n(d[P + k])
    porMes.set(mes, m)
  }
  for (const c of Object.values(crasPorCidade)) { cras += c.v; if (c.mes > crasMes) crasMes = c.mes }
  const serie = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes))
  return { serie, cras }
}

async function coletarConvivencia(lugar) {
  const estado = lugar.tipo === 'estado'
  const docs = await miSocial(estado ? `codigo_ibge:${String(lugar.codigo).slice(0, 2)}*` : `codigo_ibge:${String(lugar.codigo).slice(0, 6)}`, CAMPOS)
  const { serie, cras } = resumir(docs)
  if (!serie.length) throw new Error('O MI Social não trouxe o SISC (serviço de convivência) para este lugar')
  const u = serie[serie.length - 1]
  const alvo = String(Number(u.mes.slice(0, 4)) - 1) + u.mes.slice(4)
  const antes = serie.filter((m) => m.mes <= alvo).pop() || null
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  const rot = (m) => `${MES[Number(m.slice(4)) - 1]} de ${m.slice(0, 4)}`
  return {
    valor: u.total, unidade: 'pessoas no serviço de convivência (SCFV)', fonte: 'MI Social · MDS (SISC)', local: estado ? 'estado' : 'cidade',
    mes: u.mes, mes_rotulo: rot(u.mes), total: u.total, mulheres: u.mulheres, prioritarios: u.prioritarios, cras,
    por_cras: cras ? Math.round(u.total / cras) : null,
    total_ano_anterior: antes ? antes.total : null, mes_anterior: antes ? rot(antes.mes) : null, variacao: antes && antes.total ? Math.round(((u.total - antes.total) / antes.total) * 1000) / 10 : null,
    idades: IDADES.map(([nome, k]) => ({ nome, n: u.idades[k] })),
    situacoes: SITUACOES.map(([nome, k]) => ({ nome, n: u.situacoes[k] })).filter((s) => s.n > 0).sort((a, b) => b.n - a.n),
    serie: serie.slice(-9).map((m) => ({ mes: m.mes, total: m.total })),
    periodo_rotulo: `${rot(u.mes)} (o SISC fecha a cada 4 meses) · ${lugar.nome}`,
    aviso: 'O serviço de convivência é o atendimento em grupo dos CRAS para crianças, jovens, adultos e idosos. "Prioritários" são os que a lei manda atender primeiro (trabalho infantil, violência, abuso, isolamento, acolhimento, medida socioeducativa, fora da escola, deficiência, rua).',
  }
}

module.exports = { coletarConvivencia, resumir }
