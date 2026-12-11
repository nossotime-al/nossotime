// Sonda temporária (11/12): roda os robôs do raio-x para Maceió e Alagoas e imprime um resumo. Não grava nada.
const rx = require('../functions/raiox')
const corta = (v, d = 0) => {
  if (Array.isArray(v)) return v.slice(0, 6).map((x) => corta(x, d + 1)).concat(v.length > 6 ? [`…+${v.length - 6}`] : [])
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, d > 4 ? '…' : corta(x, d + 1)]))
  return v
}
;(async () => {
  const so = process.argv[3] ? process.argv[3].split(',') : null
  const lugares = [{ tipo: 'municipio', codigo: '2704302', uf: 'AL', nome: 'Maceió' }, { tipo: 'estado', codigo: '27', uf: 'AL', nome: 'Alagoas' }]
  for (const f of rx.FONTES_RAIOX) {
    if (so && !so.includes(f.id)) continue
    for (const l of lugares) {
      const t0 = Date.now()
      try { const d = await f.coletar(l); console.log(`\n=== ${f.id} ${l.nome} OK ${Math.round((Date.now() - t0) / 1000)}s\n${JSON.stringify(corta(d)).slice(0, 1500)}`) }
      catch (x) { console.log(`\n=== ${f.id} ${l.nome} ERRO ${Math.round((Date.now() - t0) / 1000)}s ${x.message}`) }
    }
  }
})()
