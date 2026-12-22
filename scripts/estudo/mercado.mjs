const base = 'https://dadosabertos.compras.gov.br'
for (const p of ['/modulo-material/4_consultarItemMaterial?pagina=1&tamanhoPagina=10&descricaoItem=CATETER', '/modulo-material/4_consultarItemMaterial?pagina=1&tamanhoPagina=10&codigoPdm=12345', '/modulo-pesquisa-preco/1_consultarMaterial?pagina=1&tamanhoPagina=10&codigoItemCatalogo=269959', '/modulo-material/3_consultarPdmMaterial?pagina=1&tamanhoPagina=10&nomePdm=CATETER']) {
  try { const r = await fetch(base + p, { headers: { accept: 'application/json' } }); console.log('URL', p.split('?')[0], r.status, (await r.text()).slice(0, 700).replace(/\s+/g, ' ')) } catch (x) { console.log('URL', p, 'erro', x.message) }
}
