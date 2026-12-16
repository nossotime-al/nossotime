// Sonda temporária (16/12): só abre os endereços públicos e mostra o código de resposta e o começo do conteúdo.
const urls = process.argv.slice(2)
;(async () => {
  for (const u of urls) {
    try {
      const r = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'Mozilla/5.0', Accept: '*/*' } })
      const t = (await r.text()).replace(/\s+/g, ' ').slice(0, 700)
      console.log(`== ${r.status} ${r.headers.get('location') || ''} ${u}\n${t}\n`)
    } catch (x) { console.log(`== ERRO ${u}: ${x.cause?.code || x.message}`) }
  }
})()
