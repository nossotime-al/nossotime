// sonda temporária: estrutura da tela nova do SISCAN e respostas do webtabx
const { lerFormulario, latin1, TABNET } = require('./sih')
const def = process.env.DEF || 'siscan/cito_colo_pacbr.def'
async function pegar(url, corpo, ms = 170000) {
  const t = Date.now()
  try {
    const r = await fetch(url, { method: corpo ? 'POST' : 'GET', body: corpo, headers: corpo ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}, signal: AbortSignal.timeout(ms) })
    const b = Buffer.from(await r.arrayBuffer()).toString('latin1')
    console.log(`  << ${r.status} ${b.length}B em ${Math.round((Date.now() - t) / 1000)}s`)
    return b
  } catch (x) { console.log(`  << FALHOU em ${Math.round((Date.now() - t) / 1000)}s: ${x.message}`); return '' }
}
;(async () => {
  const html = await pegar(`${TABNET}/cgi/dhdat.exe?${def}`)
  const scripts = [...html.matchAll(/<script[\s\S]*?<\/script>/gi)].map((m) => m[0])
  
  const form = html.slice(html.search(/<form/i), html.search(/<\/form>/i) + 7)
  console.log('FORM (sem listas):', form.replace(/<option[^>]*>[^<]*/gi, '').replace(/\s+/g, ' ').slice(0, 5000))
  const f = lerFormulario(html)
  for (const [k, ops] of Object.entries(f.campos)) console.log('CAMPO', k, ops.length, JSON.stringify(ops.slice(0, 14).map((o) => o.texto)))
  const c = f.campos
  const mun = Object.keys(c).find((k) => /munic/i.test(k))
  process.exit(0)
  const linha = c.Linha.find((o) => /^mes\/ano/i.test(o.texto.normalize('NFD').replace(/[̀-ͯ]/g, ''))) || c.Linha[0]
  const ano = c.PAno.filter((o) => /^\d{4}/.test(o.valor)).sort((a, b) => b.valor.localeCompare(a.valor))[0]
  const todas = (k) => (c[k].find((o) => /TODAS_AS_CATEGORIAS/.test(o.valor)) || c[k][0]).valor
  const base = [['Linha', linha.valor], ['Coluna', '--Não-Ativa--'], ['Incremento', c.Incremento[0].valor], ['PAno', ano.valor]]
  const filtros = Object.keys(c).filter((k) => /^[SX]/.test(k)).map((k) => [k, k === mun ? maceio.valor : todas(k)])
  const variantes = {
    A_tudo_1ano: [...base, ...filtros, ['nomedef', def], ['grafico', '']],
    B_so_cidade: [...base, [mun, maceio.valor], ['nomedef', def], ['grafico', '']],
    C_sem_filtro: [...base, ['nomedef', def], ['grafico', '']],
  }
  for (const [n, partes] of []) {
    console.log('\n==== ', n)
    const corpo = partes.map(([k, v]) => latin1(`${k}=${v}`)).join('&')
    console.log('  corpo:', corpo.slice(0, 600))
    const r = await pegar(`${TABNET}/cgi/webtabx.exe?${def}`, corpo)
    if (r) console.log('  resp:', r.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/\s+/g, ' ').slice(0, 2500))
  }
  process.exit(0)
})()
