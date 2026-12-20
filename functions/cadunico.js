/*
 * Robô do CadÚnico e do Bolsa Família (B1-12, Assistência Social). Uma vez por semana.
 *
 * Fonte 1: MI Social, a Matriz de Informação Social do MDS (SAGI), um Solr público:
 *   https://aplicacoes.mds.gov.br/sagi/servicos/misocial?q=*&wt=json&fq=codigo_ibge:{6 números}&fl=...&sort=anomes_s desc
 *   Campos (os mesmos que a própria SAGI usa nos links públicos dela):
 *     anomes_s (AAAAMM), codigo_ibge (6 números), cadunico_tot_fam_i (famílias no CadÚnico), cadunico_tot_pes_i,
 *     cadunico_tot_fam_pob_i (pobreza), cadunico_tot_fam_ext_pob_i (extrema pobreza),
 *     qtd_familias_beneficiarias_bolsa_familia_i, valor_repassado_bolsa_familia_f.
 *   Mês ainda não publicado vem com 0: o robô ignora.
 *   Em 06/12/2026 o MDS tirou o serviço do ar por segurança ("temporariamente indisponível"): por isso a fonte 2.
 * Fonte 2 (Bolsa Família, se o MI Social falhar): Portal da Transparência, /novo-bolsa-familia-por-municipio,
 *   com a mesma chave do segredo PORTAL_TRANSPARENCIA_CHAVE. Não traz pobreza: o quadro avisa.
 * Governo: soma todas as cidades do estado.
 */
const MISOCIAL = 'https://aplicacoes.mds.gov.br/sagi/servicos/misocial'
const PORTAL = 'https://api.portaldatransparencia.gov.br/api-de-dados'
const CAMPOS = ['anomes_s', 'codigo_ibge', 'cadunico_tot_fam_i', 'cadunico_tot_pes_i', 'cadunico_tot_fam_pob_i', 'cadunico_tot_fam_ext_pob_i',
  'qtd_familias_beneficiarias_bolsa_familia_i', 'valor_repassado_bolsa_familia_f',
  // 16/12: quando o MDS voltou ao ar (dez/2026), o total de famílias do CadÚnico sumiu do MI Social. Ficaram as contas do
  // perfil do Bolsa Família: famílias cadastradas em pobreza e PESSOAS em pobreza e em extrema pobreza.
  'cadun_qtd_familias_cadastradas_pobreza_pbf_i', 'cadunico_tot_pes_pob_pbf_i', 'cadunico_tot_pes_ext_pob_pbf_i', 'cadunico_tot_pes_pob_e_ext_pob_pbf_i',
  'qtd_pessoas_beneficiarias_bolsa_familia_i']
const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0)
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function miSocial(filtro, campos = CAMPOS) {
  const corpo = new URLSearchParams({ q: '*', wt: 'json', omitHeader: 'true', fq: filtro, fl: campos.join(','), rows: '100000', sort: 'anomes_s desc' })
  let erro
  for (let i = 0; i < 3; i++) {
    try {
      // POST: o filtro do estado inteiro passa do tamanho de endereço que o servidor aceita
      const r = await fetch(MISOCIAL, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: corpo, signal: AbortSignal.timeout(120000) })
      if (r.status >= 300 && r.status < 400) throw new Error('O MDS tirou o MI Social do ar (aviso de serviço indisponível)')
      if (!r.ok) throw new Error(`MI Social respondeu ${r.status}`)
      const j = await r.json()
      return (j.response && j.response.docs) || []
    } catch (x) { erro = x; await espera(3000 * (i + 1)) }
  }
  throw erro
}

/** Soma por mês (cidade: um só código; estado: todas as cidades). */
function porMes(docs) {
  const m = new Map()
  for (const d of docs) {
    const k = String(d.anomes_s || '')
    if (!/^\d{6}$/.test(k)) continue
    const x = m.get(k) || { mes: k, familias: 0, pessoas: 0, pobreza: 0, extrema_pobreza: 0, bolsa_familias: 0, bolsa_valor: 0, bolsa_pessoas: 0 }
    if (n(d.cadunico_tot_fam_i) > 0) {
      // formato antigo: famílias no CadÚnico, em pobreza e em extrema pobreza
      x.medida = 'familias'
      x.familias += n(d.cadunico_tot_fam_i); x.pessoas += n(d.cadunico_tot_pes_i)
      x.pobreza += n(d.cadunico_tot_fam_pob_i); x.extrema_pobreza += n(d.cadunico_tot_fam_ext_pob_i)
    } else if (n(d.cadun_qtd_familias_cadastradas_pobreza_pbf_i) > 0 || n(d.cadunico_tot_pes_ext_pob_pbf_i) > 0) {
      // formato de dez/2026: famílias cadastradas em pobreza (perfil do Bolsa Família) e PESSOAS em pobreza e extrema pobreza
      x.medida = 'pessoas'
      x.familias += n(d.cadun_qtd_familias_cadastradas_pobreza_pbf_i); x.pessoas += n(d.cadunico_tot_pes_pob_e_ext_pob_pbf_i)
      x.pobreza += n(d.cadunico_tot_pes_pob_pbf_i); x.extrema_pobreza += n(d.cadunico_tot_pes_ext_pob_pbf_i)
    }
    x.bolsa_pessoas += n(d.qtd_pessoas_beneficiarias_bolsa_familia_i)
    x.bolsa_familias += n(d.qtd_familias_beneficiarias_bolsa_familia_i); x.bolsa_valor += n(d.valor_repassado_bolsa_familia_f)
    m.set(k, x)
  }
  return [...m.values()].filter((x) => x.familias > 0 || x.bolsa_familias > 0).sort((a, b) => a.mes.localeCompare(b.mes))
}

/** Bolsa Família pelo Portal da Transparência (fonte 2), últimos 6 meses. */
async function bolsaPortal(codigos) {
  const chave = process.env.PORTAL_TRANSPARENCIA_CHAVE
  if (!chave) throw new Error('Falta a chave do Portal da Transparência (segredo PORTAL_TRANSPARENCIA_CHAVE).')
  const meses = []
  const hoje = new Date()
  for (let i = 1; i <= 6; i++) { const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1); meses.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`) }
  const out = []
  for (const mes of meses) {
    let fam = 0, valor = 0, achou = false
    for (const cod of codigos) {
      await espera(700) // o Portal aceita 90 consultas por minuto
      const r = await fetch(`${PORTAL}/novo-bolsa-familia-por-municipio?mesAno=${mes}&codigoIbge=${cod}&pagina=1`, { headers: { Accept: 'application/json', 'chave-api-dados': chave }, signal: AbortSignal.timeout(30000) }).catch(() => null)
      if (!r || !r.ok) continue
      const l = await r.json().catch(() => [])
      for (const x of Array.isArray(l) ? l : []) { achou = true; fam += n(x.quantidadeBeneficiados); valor += n(x.valor) }
    }
    if (achou) out.push({ mes, familias: 0, pessoas: 0, pobreza: 0, extrema_pobreza: 0, bolsa_familias: fam, bolsa_valor: valor })
  }
  return out.sort((a, b) => a.mes.localeCompare(b.mes))
}

/* Mapa da gestão (19/12), Assistência social: rede e equipe do SUAS (CadSUAS), BPC de idosos e pessoas com deficiência,
 * IGD-M (índice de gestão que define quanto a cidade recebe), atualização do cadastro, repasses do Fundo Nacional de Assistência Social por bloco (12 meses) e o saldo parado na conta.
 * Tudo do mesmo MI Social. Conferido em 19/12 (Maceió: 19 CRAS, 5 CREAS, 3 Centros POP, 29 unidades de acolhimento;
 * IGD-M 0,79; saldo parado de R$ 17,4 milhões em jun/2026). Cidade: o número mais novo de cada campo; estado: soma das cidades. */
const SUAS_REDE = { cras: 'cadsuas_qtd_cras_i', creas: 'cadsuas_qtd_creas_i', centro_pop: 'cadsuas_qtd_centro_pop_i', acolhimento: 'cadsuas_qtd_unidade_acolhimento_i',
  convivencia: 'cadsuas_qtd_centro_convivencia_i', centro_dia: 'cadsuas_qtd_centro_dia_similares_i' }
const SUAS_EQUIPE = { cras: 'cadsuas_qtd_profissionais_cras_i', creas: 'cadsuas_qtd_profissionais_creas_i', centro_pop: 'cadsuas_qtd_profissionais_centro_pop_i',
  acolhimento: 'cadsuas_qtd_profissionais_unidade_acolhimento_i', convivencia: 'cadsuas_qtd_profissionais_centro_convivencia_i', secretaria: 'cadsuas_qtd_profissionais_secretaria_mun_i' }
const SUAS_BPC = { idosos: 'bpc_idoso_ben_i', idosos_valor: 'bpc_idoso_val_f', pcd: 'bpc_pcd_ben_i', pcd_valor: 'bpc_pcd_val_f', judicial: 'bpc_ben_concessao_judicial_i' }
const SUAS_REPASSE = { psb: 'suas_repasse_mun_vl_psb_f', pse: 'suas_repasse_mun_vl_pse_f', pcf: 'suas_repasse_mun_vl_pcf_f', gestao_pbf: 'suas_repasse_mun_vl_gestao_pbf_cadun_f',
  programas: 'suas_repasse_mun_vl_grupo_programas_f', outros: 'suas_repasse_mun_vl_sem_classificacao_f' }
const SUAS_SALDO = { total: 'suas_saldo_cc_mun_vl_total_geral_f', psb: 'suas_saldo_cc_mun_vl_bloco_psb_f', pse: 'suas_saldo_cc_mun_vl_bloco_pse_media_complexidade_f',
  gestao_pbf: 'suas_saldo_cc_mun_vl_bloco_gestao_pbf_cadun_f', gestao_suas: 'suas_saldo_cc_mun_vl_bloco_gestao_suas_f', programas: 'suas_saldo_cc_mun_vl_grupo_programas_f' }
const SUAS_SOLTOS = { igd: 'igdm_f', atualizacao: 'cadun_taxa_atualizacao_cadastral_d' }
// situação de rua (pbf_qtd_familias_sit_rua_benef_i) ficou de fora: em 19/12 vinha 8 em Maceió e 1.810 em Penedo, número que não fecha
const CAMPOS_SUAS = ['anomes_s', 'codigo_ibge', 'municipio', ...new Set([SUAS_REDE, SUAS_EQUIPE, SUAS_BPC, SUAS_REPASSE, SUAS_SALDO, SUAS_SOLTOS].flatMap((o) => Object.values(o)))]
const r2 = (v) => Math.round(v * 100) / 100

function resumoSuas(docs, { hoje = new Date() } = {}) {
  const cidades = new Map()
  for (const d of docs) {
    if (!/^\d{6}$/.test(String(d.anomes_s || ''))) continue
    const k = String(d.codigo_ibge); if (!cidades.has(k)) cidades.set(k, []); cidades.get(k).push(d)
  }
  if (!cidades.size) return null
  for (const l of cidades.values()) l.sort((a, b) => String(b.anomes_s).localeCompare(String(a.anomes_s)))
  /** Número mais novo (não zero) de um campo na cidade: { v, mes }. */
  const ultimoDe = (l, campo) => { const d = l.find((x) => n(x[campo]) > 0); return d ? { v: n(d[campo]), mes: String(d.anomes_s) } : null }
  const meses = []
  const somar = (mapa) => {
    const out = {}
    for (const [k, campo] of Object.entries(mapa)) {
      let t = 0, achou = false
      for (const l of cidades.values()) { const u = ultimoDe(l, campo); if (u) { t += u.v; achou = true; meses.push(u.mes) } }
      if (achou) out[k] = r2(t)
    }
    return Object.keys(out).length ? out : null
  }
  const mesMaisNovo = (mapa) => { const ms = []; for (const l of cidades.values()) for (const c of Object.values(mapa)) { const u = ultimoDe(l, c); if (u) ms.push(u.mes) } return ms.sort().pop() || null }
  const um = cidades.size === 1 ? [...cidades.values()][0] : null
  // 12 meses de repasse do Fundo Nacional de Assistência Social, por bloco
  const ate = `${hoje.getFullYear()}${String(hoje.getMonth() + 1).padStart(2, '0')}`
  const d12 = new Date(hoje.getFullYear(), hoje.getMonth() - 11, 1)
  const desde = `${d12.getFullYear()}${String(d12.getMonth() + 1).padStart(2, '0')}`
  const repasses = {}
  for (const l of cidades.values()) for (const d of l) {
    const m = String(d.anomes_s); if (m < desde || m > ate) continue
    for (const [k, c] of Object.entries(SUAS_REPASSE)) if (n(d[c]) > 0) repasses[k] = r2((repasses[k] || 0) + n(d[c]))
  }
  const totalRep = r2(Object.values(repasses).reduce((a, b) => a + b, 0))
  // IGD-M: cidade = o seu; estado = média das cidades e as 5 piores
  const igds = [...cidades.values()].map((l) => ({ nome: String(l[0].municipio || l[0].codigo_ibge), u: ultimoDe(l, SUAS_SOLTOS.igd) })).filter((x) => x.u)
  const igd = igds.length ? { valor: r2(um ? igds[0].u.v : igds.reduce((t, x) => t + x.u.v, 0) / igds.length), mes: igds.map((x) => x.u.mes).sort().pop(),
    ...(um ? {} : { piores: igds.sort((a, b) => a.u.v - b.u.v).slice(0, 5).map((x) => ({ nome: x.nome, valor: x.u.v })) }) } : null
  const atu = [...cidades.values()].map((l) => ultimoDe(l, SUAS_SOLTOS.atualizacao)).filter(Boolean)
  const out = {
    rede: somar(SUAS_REDE), equipe: somar(SUAS_EQUIPE), rede_mes: mesMaisNovo(SUAS_REDE),
    bpc: somar(SUAS_BPC), bpc_mes: mesMaisNovo(SUAS_BPC),
    saldo: somar(SUAS_SALDO), saldo_mes: mesMaisNovo(SUAS_SALDO),
    ...(totalRep > 0 ? { repasses: { ...repasses, total: totalRep, de: desde, ate } } : {}),
    ...(igd ? { igd } : {}),
    ...(atu.length ? { atualizacao_cadastral: r2(atu.reduce((t, x) => t + x.v, 0) / atu.length) } : {}),
    cidades: cidades.size,
  }
  for (const k of Object.keys(out)) if (out[k] == null) delete out[k]
  return Object.keys(out).length > 1 ? out : null
}
async function coletarSuas(lugar) {
  const estado = lugar.tipo === 'estado'
  return resumoSuas(await miSocial(estado ? `codigo_ibge:${String(lugar.codigo).slice(0, 2)}*` : `codigo_ibge:${String(lugar.codigo).slice(0, 6)}`, CAMPOS_SUAS))
}

async function coletarCadunico(lugar, { antigo, cidades = [] } = {}) {
  const estado = lugar.tipo === 'estado'
  const cod6 = String(lugar.codigo).slice(0, 6)
  let meses = null, fonte = 'MI Social · MDS (CadÚnico e Bolsa Família)', aviso
  try {
    meses = porMes(await miSocial(estado ? `codigo_ibge:${String(lugar.codigo).slice(0, 2)}*` : `codigo_ibge:${cod6}`))
    if (!meses.length) throw new Error('MI Social sem dados para este lugar')
  } catch (x) {
    try {
      const codigos = estado ? cidades.map((c) => c.codigo) : [String(lugar.codigo)]
      meses = await bolsaPortal(codigos)
      if (!meses.length) throw new Error('Portal sem Bolsa Família para este lugar')
      fonte = 'Portal da Transparência (Bolsa Família)'
      aviso = `Não deu para ler o MDS (${x.message}). Mostrando só o Bolsa Família; famílias no CadÚnico e pobreza voltam quando o MDS voltar.`
      // o que veio do MDS antes continua valendo para a parte do CadÚnico
      if (antigo && antigo.ultimo && antigo.ultimo.familias) aviso += ` Último dado do CadÚnico: ${antigo.ultimo.mes_rotulo}.`
    } catch (y) { throw new Error(`${x.message}; ${y.message}`) }
  }
  let suas = null
  try { suas = await coletarSuas(lugar) } catch { /* sem a rede do SUAS: segue com o CadÚnico */ }
  let censo = null
  try { censo = await require('./censo-educacao').coletarCensoAssistencia(lugar) } catch { /* sem o Censo: segue */ }
  const ult = meses[meses.length - 1]
  const ant = meses.length > 1 ? meses[meses.length - 2] : null
  const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
  const rotulo = (m) => `${MES[Number(m.slice(4)) - 1]} de ${m.slice(0, 4)}`
  // 16/12: o MDS publica o Bolsa Família antes das contas do CadÚnico. O mês mais novo vinha com famílias, pobreza e
  // extrema pobreza em ZERO e a tela mostrava zero. Agora a parte do CadÚnico vem do mês mais novo que tem esses números.
  const comCad = meses.filter((m) => m.familias > 0 && m.extrema_pobreza > 0) // mês só com parte das contas não serve
  const cad = comCad.length ? comCad[comCad.length - 1] : null
  const cadAnt = comCad.length > 1 && comCad[comCad.length - 2].medida === comCad[comCad.length - 1].medida ? comCad[comCad.length - 2] : null
  const doCad = cad
    ? { familias: cad.familias, pessoas: cad.pessoas, pobreza: cad.pobreza, extrema_pobreza: cad.extrema_pobreza, medida: cad.medida || 'familias', cad_mes: cad.mes, ...(cad.mes !== ult.mes ? { cad_mes_rotulo: rotulo(cad.mes) } : {}) }
    : antigo && antigo.ultimo && antigo.ultimo.familias
      ? { familias: antigo.ultimo.familias, pessoas: antigo.ultimo.pessoas, pobreza: antigo.ultimo.pobreza, extrema_pobreza: antigo.ultimo.extrema_pobreza, cad_mes: antigo.ultimo.cad_mes || antigo.ultimo.mes, cad_mes_rotulo: antigo.ultimo.cad_mes_rotulo || antigo.ultimo.mes_rotulo }
      : {}
  const variacao = cad && cadAnt && cadAnt.extrema_pobreza ? Math.round(((cad.extrema_pobreza - cadAnt.extrema_pobreza) / cadAnt.extrema_pobreza) * 1000) / 10 : null
  if (!aviso && !doCad.familias) aviso = 'O MDS ainda não publicou as famílias do CadÚnico deste lugar; aparecem quando sair.'
  return {
    valor: doCad.familias || ult.bolsa_familias, unidade: 'famílias', fonte,
    ultimo: { ...ult, ...doCad, mes_rotulo: rotulo(ult.mes) },
    anterior: ant ? { ...ant, ...(cadAnt ? { familias: cadAnt.familias, pessoas: cadAnt.pessoas, pobreza: cadAnt.pobreza, extrema_pobreza: cadAnt.extrema_pobreza, cad_mes_rotulo: rotulo(cadAnt.mes) } : {}), mes_rotulo: rotulo(ant.mes) } : null,
    variacao_extrema: variacao,
    serie: meses.slice(-24),
    ...(suas ? { suas } : {}),
    ...(censo ? { censo } : {}),
    // 16/12: veio só da reserva (Bolsa Família): a coleta tenta o MDS de novo amanhã, não daqui a 7 dias
    ...(aviso ? { aviso } : {}),
    ...(fonte.startsWith('Portal') || !doCad.familias ? { tentar_amanha: true } : {}),
  }
}

module.exports = { coletarCadunico, porMes, coletarSuas, resumoSuas, CAMPOS_SUAS, miSocial }
