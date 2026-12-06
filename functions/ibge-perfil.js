/*
 * B1-11: mais dados do IBGE (SIDRA), comparados com o estado e o Brasil. Roda uma vez por semana.
 *  - População estimada: tabela 6579, variável 9324, último ano.
 *  - PIB a preços correntes (mil R$): tabela 5938, variável 37, último ano (o IBGE solta com 2 anos de atraso).
 *    PIB por pessoa = PIB ÷ população estimada do MESMO ano.
 *  - Renda média: Censo 2022, tabela 10295, variável 13431 (rendimento nominal médio mensal domiciliar per capita).
 *  - Escolaridade: Censo 2022, tabela 10061, variável 2667 (pessoas de 25 anos ou mais por nível de instrução).
 * Conferido em 06/12/2026 (Maceió): renda R$ 1.605,60 (AL 1.034,94, Brasil 1.638,06); superior completo entre 25+.
 * Governo (estado): compara o estado com o Brasil.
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

/** Quem entra na comparação: [{ chave, nivel, codigo }]. */
function lugares(lugar) {
  const l = lugar.tipo === 'estado'
    ? [{ chave: 'local', nivel: 'n3', codigo: lugar.codigo }]
    : [{ chave: 'local', nivel: 'n6', codigo: lugar.codigo }, { chave: 'estado', nivel: 'n3', codigo: lugar.uf_codigo || String(lugar.codigo).slice(0, 2) }]
  return [...l, { chave: 'brasil', nivel: 'n1', codigo: '1' }]
}
const territorio = (ls) => ls.map((x) => `/${x.nivel}/${x.codigo}`).join('')
const chaveDe = (ls, d1c) => (ls.find((x) => String(x.codigo) === String(d1c)) || {}).chave
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : null }

async function coletarPerfil(lugar, antigo) {
  const ls = lugares(lugar)
  const t = territorio(ls)
  const out = Object.fromEntries(ls.map((x) => [x.chave, {}]))
  const falhas = []

  // PIB primeiro: o ano do PIB decide o ano da população usada no PIB por pessoa
  let anoPib = null
  try {
    for (const r of await sidra(`/t/5938${t}/v/37/p/last`)) {
      const k = chaveDe(ls, r.D1C); if (!k) continue
      out[k].pib = num(r.V) == null ? null : num(r.V) * 1000
      anoPib = Number(r.D3C) || anoPib
    }
  } catch (x) { falhas.push(`PIB: ${x.message}`) }

  try {
    for (const r of await sidra(`/t/6579${t}/v/9324/p/last`)) {
      const k = chaveDe(ls, r.D1C); if (!k) continue
      out[k].populacao = num(r.V); out[k].ano_populacao = Number(r.D3C) || null
    }
    if (anoPib) {
      for (const r of await sidra(`/t/6579${t}/v/9324/p/${anoPib}`)) {
        const k = chaveDe(ls, r.D1C); if (!k || !out[k].pib || !num(r.V)) continue
        out[k].pib_per_capita = Math.round(out[k].pib / num(r.V))
      }
    }
  } catch (x) { falhas.push(`População: ${x.message}`) }

  try {
    for (const r of await sidra(`/t/10295${t}/v/13431/p/2022/c2/6794/c86/95251/c58/95253`)) {
      const k = chaveDe(ls, r.D1C); if (k) out[k].renda_media = num(r.V)
    }
  } catch (x) { falhas.push(`Renda: ${x.message}`) }

  try {
    const NIVEIS = { 120704: 'total', 9493: 'sem_fundamental', 9494: 'fundamental', 9495: 'medio', 99713: 'superior' }
    const bruto = {}
    for (const r of await sidra(`/t/10061${t}/v/2667/p/2022/c1568/120704,9493,9494,9495,99713/c58/108866/c2/6794/c86/95251`)) {
      const k = chaveDe(ls, r.D1C); const nv = NIVEIS[r.D4C] // D4 = nível de instrução (ordem das classificações no endereço)
      if (!k || !nv) continue
      ;(bruto[k] ||= {})[nv] = num(r.V)
    }
    for (const [k, b] of Object.entries(bruto)) {
      if (!b.total) continue
      const p = (v) => (v == null ? null : Math.round((v / b.total) * 1000) / 10)
      out[k].escolaridade = { sem_fundamental: p(b.sem_fundamental), fundamental: p(b.fundamental), medio: p(b.medio), superior: p(b.superior) }
    }
  } catch (x) { falhas.push(`Escolaridade: ${x.message}`) }

  // parte que falhou: fica o número da coleta anterior
  if (antigo) for (const x of ls) for (const [c, v] of Object.entries((antigo[x.chave]) || {})) if (out[x.chave][c] == null) out[x.chave][c] = v
  const loc = out.local
  if (loc.populacao == null && loc.pib == null && loc.renda_media == null && !loc.escolaridade) throw new Error(`IBGE fora do ar (${falhas.join('; ')})`)
  return {
    valor: loc.populacao, unidade: 'pessoas', fonte: 'IBGE (SIDRA)', ano_pib: anoPib,
    ...out, ...(falhas.length ? { aviso: `Parte não atualizou: ${falhas.join('; ')}` } : {}),
  }
}

module.exports = { coletarPerfil, lugares }
