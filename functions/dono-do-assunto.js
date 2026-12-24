/*
 * De quem é o assunto (dono 24/12: "cada um vê o que é seu"). O dado de todo mundo continua na página dele; aviso, celular,
 * WhatsApp, "Precisa de você hoje" e cor de alarme só para o chefe a quem o assunto pertence:
 *  - Governador: o que é do Estado. Pendência, convênio ou alerta de uma prefeitura é do prefeito dela.
 *  - Prefeito: o que é da cidade. Número do Estado (presídio, Lei Seca, nota do Governo) é do Governador.
 *  - Secretário: o que é da pasta dele. O que é do governo inteiro vai para os chefes e para a pasta que cuida (Fazenda, Defesa Civil).
 * Contas puras; travas em functions/testar-dono-do-assunto.js. A tela usa a mesma regra em src/lib/donoDoAssunto.ts.
 */
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/* ------------------------------------------------------------------ avisos */
/** Aviso sem área ("todas"): além dos chefes, só a secretaria que cuida do assunto. */
const CUIDA = {
  chuva_defesa_civil: /defesa civil|infraestrutura|obras|urban|saneamento/,
  contas: /fazenda|sefaz|financ|planej|seplag|orcament|\beconomia\b/,
}
const pastaCuida = (fonte, nomeOrgao) => (CUIDA[fonte] || CUIDA.contas).test(sem(nomeOrgao))

/** Portaria de emergência que é do Estado: fala do Estado e não de um município só. */
const emergenciaDoEstado = (t) => /\bestado d[aeo]\b/.test(t) && !/\bmunicipio d[aeo]\b/.test(t)

/** O aviso é de outro governo? tipo = 'estado' ou 'municipio' (indicadores/lugar). Sem saber o tipo, não tira nada. */
function avisoDeFora(a, tipo) {
  if (!a || !tipo) return false
  const { doGoverno, ehDoMunicipio } = require('./federal')
  const estado = tipo === 'estado'
  if (a.tipo === 'convenio' || a.tipo === 'prazo_convenio') return !!a.convenente && (estado ? ehDoMunicipio(a.convenente) : doGoverno(a.convenente))
  if (a.tipo === 'emenda') return estado ? /\S\s*-\s*[A-Z]{2}$/.test(String(a.destino || '').trim()) : /\(UF\)$/i.test(String(a.destino || '').trim())
  // o CEMADEN avisa um município de cada vez; o INMET avisa regiões inteiras, e por isso continua com o Governador
  if (estado && a.tipo === 'chuva_alerta') return a.origem === 'CEMADEN' || / em 1 cidades\b/.test(a.texto || '')
  if (estado && a.tipo === 'emergencia_reconhecida') return !emergenciaDoEstado(sem(`${a.titulo} ${a.texto}`).replace(/estado de (calamidade|emergencia)/g, ''))
  return false
}

/* ------------------------------------------------------------------ números dos dados públicos */
/** Números que estão na página, mas são de outro governo: true = a página inteira; expressão = só esses números. */
const DE_FORA = {
  estado: {
    guarda: true, denguebairros: true, saudebairro: true, ifgf: /^media$/, transparencia: /^prefeitura$/, sancoes: /^prefeitura$/, empregospublicos: /^(cidade|municipal)$/,
    ivs: /_cidade$/, fome: /^cidade$/, internet: /^cidade$/, praias: /^cidade$/, ips: /^cidade$/, idsc: /^cidade$/, pesca: /^cidade$/, patrimonio: /^cidade$/, conselhotutelar: /no_brasil/,
  },
  municipio: {
    presidios: true, leiseca: true, anuario: true, despesaestado: true, seca: true, socioeducativo: true, ivs: /^(ivs|idhm|pobreza|vida|renda)$/, fome: /^(grave|inseguranca)$/,
    transparencia: /^governo$/, sancoes: /^(estado|executivo)$/, empregospublicos: /^estado$/, internet: /^estado$/, praias: /^estado$/, ips: /^estado$/, idsc: /^estado$/, pesca: /^estado$/,
    patrimonio: /^(estado|andamento)$/, conselhotutelar: /no_brasil/,
  },
}
function numeroDeFora(quadro, id, tipo) {
  const r = (DE_FORA[tipo] || {})[quadro]
  return r === true || Boolean(r && r.test(id))
}

/** Páginas que toda secretaria abre: o número do governo inteiro é dos chefes; o da pasta é da pasta (id → área). */
const DE_TODOS = {
  cauc: /^pendentes_(.+)$/, obras: /^paradas_(.+)$/, siconfi: /^(saude|educacao|fundeb)$/, transferencias: /^(saude|educacao|assistencia)_/,
  emendas: null, emendaspix: null, convenios: null, repasses: null, compras: null, beneficios: null,
}
const APELIDO = { fundeb: 'educacao', assistencia: 'assistencia-social' }
/** undefined = página que já é só da pasta; 'topo' = só os chefes; senão, a área da secretaria. */
function paraQuem(quadro, id) {
  if (!(quadro in DE_TODOS)) return undefined
  const m = DE_TODOS[quadro] && id.match(DE_TODOS[quadro])
  if (!m || m[1] === 'minhas') return 'topo'
  const a = m[1].replace(/_/g, '-')
  return APELIDO[a] || a
}

module.exports = { avisoDeFora, pastaCuida, numeroDeFora, paraQuem, CUIDA, DE_FORA, DE_TODOS }
