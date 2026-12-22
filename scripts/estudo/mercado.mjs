const show = async (u, n = 1500) => { try { const r = await fetch(u, { headers: { accept: 'application/json' } }); const t = await r.text(); console.log('URL', u.replace(/\?.*/, ''), r.status, t.slice(0, n).replace(/\s+/g, ' ')) ; return t } catch (x) { console.log('URL', u, 'erro', x.message) } }
const t = await show('https://pncp.gov.br/api/pncp/v1/orgaos/07424905000138/compras/2026/226/itens?pagina=1&tamanhoPagina=2', 2500)
for (const d of ['https://dadosabertos.compras.gov.br/v3/api-docs', 'https://dadosabertos.compras.gov.br/v3/api-docs/swagger-config']) {
  const x = await show(d, 200)
  if (x && x.includes('paths')) { try { const j = JSON.parse(x); console.log('PATHS', Object.keys(j.paths).filter((p) => /preco|material/i.test(p)).join(' ')); const p = Object.entries(j.paths).find(([k]) => /preco/i.test(k) && /material/i.test(k)); if (p) console.log('PARAMS', JSON.stringify(Object.values(p[1])[0].parameters.map((q) => q.name))) } catch (e) { console.log('json', e.message) } }
}
