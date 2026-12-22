/*
 * Amostra do portal do Estado (dono 22/12: "colete uma quantidade pequena de amostra só pra ver se funciona").
 * Roda no job de São Paulo com AMOSTRA_PORTAL=1 (functions/coleta-sp.sh): abre o portal (https e http, com espera),
 * lê 1 dia de pagamentos (ontem, uma página; dono: "monte um dia") e 1 página de contratos, e escreve no registro se abriu, quantos vieram, se os
 * valores vieram preenchidos e o motivo exato se falhar. Não grava nada no banco.
 */
const portal = require('./pente-fino-portal')
const reais = (v) => `R$ ${Math.round(v).toLocaleString('pt-BR')}`

async function rodarAmostra({ buscar = fetch, log = console.log } = {}) {
  const lugar = { tipo: 'estado', codigo: '27', uf: 'AL', nome: 'Alagoas' }
  const t0 = Date.now()
  const r = await portal.coletarPortal(lugar, { buscar, amostra: true, esperas: [10e3, 60e3], ate: Date.now() + 10 * 60e3 })
  const s = Math.round((Date.now() - t0) / 1000)
  if (!r || !r.ok) { log(`[amostra] portal do Estado NÃO abriu em ${s} s. Motivo: ${(r && (r.motivo || r.erro)) || 'sem resposta'}`); return { ok: false, motivo: r && r.motivo } }
  const linhas = Object.values(r.pagos || {}).flatMap((m) => m.linhas || [])
  const comValor = linhas.filter((l) => l.valor > 0).length
  const total = linhas.reduce((t, l) => t + (l.valor || 0), 0)
  const pagamentos = linhas.reduce((t, l) => t + (l.n || 0), 0)
  const cVal = (r.contratos || []).filter((c) => c.valor > 0).length
  log(`[amostra] portal do Estado ABRIU em ${s} s (campo do credor: ${r.campo_credor}).`)
  log(`[amostra] pagamentos (1 dia, ontem, 1 página): ${pagamentos} pagamentos em ${linhas.length} credores por órgão, ${comValor} com valor, total ${reais(total)}`)
  log(`[amostra] contratos (1 página): ${(r.contratos || []).length}, ${cVal} com valor${(r.contratos || []).length ? `, ${(r.contratos || []).filter((c) => c.fiscal).length} com fiscal` : ''}`)
  return { ok: true, pagamentos, credores: linhas.length, com_valor: comValor, total, contratos: (r.contratos || []).length }
}

if (require.main === module && !process.env.CLOUD_RUN_JOB) { console.log('[amostra] roda só no job de São Paulo (dentro do Brasil).'); process.exit(1) }
if (require.main === module) rodarAmostra().then((x) => process.exit(x.ok ? 0 : 1), (e) => { console.log(`[amostra] erro: ${String(e && e.message).slice(0, 200)}`); process.exit(1) })
module.exports = { rodarAmostra }
