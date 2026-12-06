/*
 * Robô do SINAN (B1-09, Saúde): doenças de notificação.
 *
 * Dengue, chikungunya e zika: todo dia, pela API do InfoDengue (Fiocruz/FGV), que lê o SINAN semana a semana.
 *   https://info.dengue.mat.br/api/alertcity?geocode={IBGE 7}&disease={dengue|chikungunya|zika}&format=json
 *     &ew_start=1&ew_end=53&ey_start={ano-1}&ey_end={ano}   (documentação: info.dengue.mat.br/services/api/doc)
 *   Campos usados: SE (AAAASS), casos (notificados), casos_est (estimado, corrige o atraso das notificações), nivel (1 a 4),
 *   notif_accum_year. A semana mais nova quase sempre vem com "casos" baixo porque as fichas chegam atrasadas;
 *   por isso o alerta compara o ESTIMADO da última semana (casos_est) com a média semanal de casos do ano anterior.
 *   Só para cidade: no governo (estado) a API não tem total do estado, então fica o link.
 *
 * Outras doenças (tuberculose, hanseníase, sífilis...): o Ministério só publica no OpenDataSUS em CSV as arboviroses;
 * as demais estão em arquivos .dbc do FTP do DATASUS ou no TABNET. Sem arquivo aberto, ficam sem série, só com o link.
 */

const DOENCAS = [
  { id: 'dengue', nome: 'Dengue' },
  { id: 'chikungunya', nome: 'Chikungunya' },
  { id: 'zika', nome: 'Zika' },
]
const TABNET = 'https://datasus.saude.gov.br/acesso-a-informacao/doencas-e-agravos-de-notificacao-de-2007-em-diante-sinan/'
const OUTRAS = [
  ['tuberculose', 'Tuberculose', 'https://datasus.saude.gov.br/acesso-a-informacao/casos-de-tuberculose-desde-2001-sinan/'],
  ['hanseniase', 'Hanseníase', TABNET], ['sifilis', 'Sífilis (adquirida, gestante e congênita)', TABNET], ['hiv', 'HIV/aids', TABNET],
  ['hepatites', 'Hepatites virais', TABNET], ['leptospirose', 'Leptospirose', TABNET], ['meningite', 'Meningite', TABNET],
  ['violencia', 'Violência interpessoal e autoprovocada', TABNET], ['esquistossomose', 'Esquistossomose', TABNET],
  ['leishmaniose', 'Leishmaniose', TABNET], ['coqueluche', 'Coqueluche', TABNET], ['peconhentos', 'Acidentes por animais peçonhentos', TABNET],
].map(([id, nome, link]) => ({ id, nome, link, serie: false }))

async function infoDengue(geocode, doenca, ano) {
  const url = `https://info.dengue.mat.br/api/alertcity?geocode=${geocode}&disease=${doenca}&format=json&ew_start=1&ew_end=53&ey_start=${ano - 1}&ey_end=${ano}`
  let erro
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`InfoDengue respondeu ${r.status}`)
      const j = await r.json()
      if (!Array.isArray(j)) throw new Error('InfoDengue mandou um formato inesperado')
      return j
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 2000 * (i + 1))) }
  }
  throw erro
}

const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)

/** Resume uma doença: semanas, última semana, média do ano anterior e se passou da média. */
function resumir(lista, ano) {
  const semanas = lista.map((r) => ({ se: String(r.SE), casos: n(r.casos), est: Math.round(n(r.casos_est)), nivel: n(r.nivel) || 1 }))
    .filter((s) => /^\d{6}$/.test(s.se)).sort((a, b) => a.se.localeCompare(b.se))
  if (!semanas.length) return null
  const anterior = semanas.filter((s) => s.se.startsWith(String(ano - 1)))
  const deste = semanas.filter((s) => s.se.startsWith(String(ano)))
  const media = anterior.length ? anterior.reduce((t, s) => t + s.casos, 0) / anterior.length : null
  const u = semanas[semanas.length - 1]
  const ultimaValor = Math.max(u.casos, u.est)
  const maisNovo = lista.find((r) => String(r.SE) === u.se) || {}
  return {
    ultima: { se: u.se, semana: Number(u.se.slice(4)), ano: Number(u.se.slice(0, 4)), casos: u.casos, estimado: u.est, nivel: u.nivel, valor: ultimaValor },
    media_ano_anterior: media == null ? null : Math.round(media * 10) / 10,
    acima: media != null && ultimaValor > media,
    total_ano: deste.reduce((t, s) => t + s.casos, 0),
    notificacoes_ano: n(maisNovo.notif_accum_year) || null,
    semanas: semanas.slice(-52),
  }
}

async function coletarSinan(lugar, antigo) {
  const ano = new Date().getFullYear()
  const doencas = {}
  const falhas = []
  if (lugar.tipo === 'municipio') {
    for (const d of DOENCAS) {
      try {
        const r = resumir(await infoDengue(lugar.codigo, d.id, ano), ano)
        doencas[d.id] = r ? { nome: d.nome, serie: true, ...r } : { nome: d.nome, serie: false, link: 'https://info.dengue.mat.br/' }
      } catch (x) {
        falhas.push(`${d.nome}: ${x.message}`)
        // falhou só esta doença: fica o último número bom dela
        const velho = antigo && antigo.doencas && antigo.doencas[d.id]
        if (velho) doencas[d.id] = { ...velho, desatualizado: true }
      }
    }
    // todas falharam: o motor mantém o último dado bom (não grava por cima)
    if (falhas.length === DOENCAS.length) throw new Error(`InfoDengue fora do ar (${falhas.join('; ')})`)
  } else {
    for (const d of DOENCAS) doencas[d.id] = { nome: d.nome, serie: false, link: 'https://info.dengue.mat.br/' }
  }
  for (const o of OUTRAS) doencas[o.id] = { nome: o.nome, serie: false, link: o.link }
  const acima = DOENCAS.filter((d) => doencas[d.id] && doencas[d.id].acima).map((d) => d.nome)
  return {
    valor: acima.length, unidade: 'doenças acima da média', fonte: 'SINAN via InfoDengue (Fiocruz)', ano,
    acima, doencas, ...(falhas.length ? { aviso: `Não deu para atualizar: ${falhas.join('; ')}` } : {}),
  }
}

module.exports = { coletarSinan, resumir, DOENCAS }
