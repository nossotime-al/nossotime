// TEMPORÁRIO: só lê o Painel de Preços (dados abertos de compras do governo federal) para 3 itens.
const base = 'https://dadosabertos.compras.gov.br'
const get = async (p) => { const r = await fetch(base + p, { headers: { accept: 'application/json' } }); return r.ok ? r.json() : { erro: r.status } }
const med = (a) => { const s = [...a].sort((x, y) => x - y); const n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0 }
for (const [nome, busca, filtro] of [['cateter hemodiálise longa permanência', 'CATETER', /hemodi|duplo l|longa perman/i], ['colchão hospitalar', 'COLCHAO', /hospital/i], ['dieta enteral', 'DIETA ENTERAL', /enteral/i]]) {
  const m = await get(`/modulo-material/4_consultarItemMaterial?pagina=1&tamanhoPagina=500&descricaoItem=${encodeURIComponent(busca)}`)
  const itens = (m.resultado || []).filter((x) => filtro.test(x.descricaoItem || ''))
  console.log(`\n${nome}: ${(m.resultado || []).length} itens no catálogo, ${itens.length} parecidos ${m.erro || ''}`)
  for (const it of itens.slice(0, 4)) {
    const p = await get(`/modulo-pesquisa-preco/1_consultarMaterial?pagina=1&tamanhoPagina=500&codigoItemCatalogo=${it.codigoItem}&dataResultado=true`)
    const pr = (p.resultado || []).map((x) => Number(x.precoUnitario)).filter((v) => v > 0)
    console.log(`  CATMAT ${it.codigoItem} ${String(it.descricaoItem).slice(0, 110)} | ${pr.length} compras | mediana R$ ${med(pr).toFixed(2)} | min ${Math.min(...pr).toFixed(2)} max ${Math.max(...pr).toFixed(2)} | un ${(p.resultado || [])[0]?.siglaUnidadeFornecimento || ''} ${p.erro || ''}`)
  }
}
