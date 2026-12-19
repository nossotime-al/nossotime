/*
 * Mapa da gestão (19/12), Educação: Censo 2022 do IBGE (SIDRA).
 *  - Frequência escolar por idade: tabela 10056, variável 3795 (taxa bruta). 0 a 3 = creche; 4 a 17 = idade da escola obrigatória.
 *    Fora da escola = 100 menos a taxa.
 *  - Alfabetização por idade: tabela 10091, variável 2513 (15 anos ou mais), por grupo de idade.
 * Cidade compara com o estado e o Brasil; estado compara com o Brasil. Conferido em 19/12 (Maceió: 23,6% de 0 a 3 na creche;
 * 83,98% de 15 a 17 na escola; alfabetização 91,58%, 78,11% entre 65+).
 */
const SIDRA = 'https://apisidra.ibge.gov.br/values'
async function sidra(caminho) {
  let erro
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(`${SIDRA}${caminho}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(30000) })
      if (!r.ok) throw new Error(`SIDRA respondeu ${r.status}`)
      const j = await r.json()
      if (!Array.isArray(j)) throw new Error('SIDRA mandou um formato inesperado')
      return j.slice(1)
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 2000 * (i + 1))) }
  }
  throw erro
}
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }
function lugares(lugar) {
  const l = lugar.tipo === 'estado' ? [{ chave: 'local', nivel: 'n3', codigo: String(lugar.codigo).slice(0, 2) }]
    : [{ chave: 'local', nivel: 'n6', codigo: String(lugar.codigo) }, { chave: 'estado', nivel: 'n3', codigo: String(lugar.codigo).slice(0, 2) }]
  return [...l, { chave: 'brasil', nivel: 'n1', codigo: '1' }]
}
const FAIXAS_ESCOLA = { 99749: 'de0a3', 47813: 'de4a5', 31615: 'de6a14', 2792: 'de15a17' }
const FAIXAS_ALFA = { 95253: 'total', 2792: '15 a 17', 92982: '18 e 19', 1144: '20 a 24', 11777: '25 a 34', 31657: '35 a 44', 31658: '45 a 54', 31659: '55 a 64', 6798: '65 ou mais' }

/** Linhas do SIDRA → { local: {...}, estado: {...}, brasil: {...} }. campoFaixa = D4C ou D5C (ordem das classificações no endereço). */
function porLugar(linhas, ls, faixas, campoFaixa) {
  const out = {}
  for (const r of linhas) {
    const l = ls.find((x) => String(x.codigo) === String(r.D1C)); const f = faixas[r[campoFaixa]]
    if (!l || !f || num(r.V) == null) continue
    ;(out[l.chave] ||= {})[f] = num(r.V)
  }
  return out
}

async function coletarCensoEducacao(lugar) {
  const ls = lugares(lugar)
  const t = ls.map((x) => `/${x.nivel}/${x.codigo}`).join('')
  const out = { ano: 2022, fonte: 'IBGE · Censo 2022 (SIDRA)' }
  try {
    const f = porLugar(await sidra(`/t/10056${t}/v/3795/p/2022/c58/${Object.keys(FAIXAS_ESCOLA).join(',')}/c2/6794/c86/95251`), ls, FAIXAS_ESCOLA, 'D4C')
    if (f.local) out.frequencia = f
  } catch (x) { out.erro_frequencia = String(x.message).slice(0, 140) }
  try {
    const a = porLugar(await sidra(`/t/10091${t}/v/2513/p/2022/c2/6794/c58/${Object.keys(FAIXAS_ALFA).join(',')}/c2661/32776/c1/6795`), ls, FAIXAS_ALFA, 'D5C')
    if (a.local) out.alfabetizacao = a
  } catch (x) { out.erro_alfabetizacao = String(x.message).slice(0, 140) }
  return out.frequencia || out.alfabetizacao ? out : null
}

/* Assistência social (mapa da gestão 19/12): pessoas com deficiência e idosos, Censo 2022, tabela 10125
 * (pessoas de 2 anos ou mais: 11852 total, 12785 com deficiência, 13403 %), por grupo de idade. 60 anos ou mais = idosos.
 * Conferido em 19/12: Maceió 87.305 pessoas com deficiência (9,4%), 129.111 com 60 anos ou mais, 25,3% delas com deficiência. */
const VAR_DEF = { 11852: 'pessoas', 12785: 'com_deficiencia', 13403: 'pct' }
const FAIXAS_DEF = { 95253: 'total', 73770: 'de2a14', 104578: 'de15a59', 3302: 'de60mais' }
function porLugarVar(linhas, ls) {
  const out = {}
  for (const r of linhas) {
    const l = ls.find((x) => String(x.codigo) === String(r.D1C)); const v = VAR_DEF[r.D2C]; const f = FAIXAS_DEF[r.D5C]
    if (!l || !v || !f || num(r.V) == null) continue
    ;((out[l.chave] ||= {})[f] ||= {})[v] = num(r.V)
  }
  return out
}
async function coletarCensoAssistencia(lugar) {
  const ls = lugares(lugar)
  const t = ls.map((x) => `/${x.nivel}/${x.codigo}`).join('')
  const d = porLugarVar(await sidra(`/t/10125${t}/v/${Object.keys(VAR_DEF).join(',')}/p/2022/c2/6794/c58/${Object.keys(FAIXAS_DEF).join(',')}`), ls)
  return d.local ? { ano: 2022, fonte: 'IBGE · Censo 2022 (SIDRA 10125)', deficiencia: d } : null
}

module.exports = { coletarCensoEducacao, coletarCensoAssistencia, porLugar, porLugarVar, FAIXAS_ESCOLA, FAIXAS_ALFA }
