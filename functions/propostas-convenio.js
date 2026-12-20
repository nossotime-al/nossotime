/*
 * Mapa da gestão, Dinheiro que chega (20/12): propostas de convênio e contrato de repasse do próprio governo no Transferegov
 * (api-publica.transferegov.gestao.gov.br/discricionarias/propostas, sem chave), dos últimos 3 anos.
 * Mostra o que está em análise no ministério, o que está parado esperando o próprio governo complementar, o que foi
 * aprovado e o que foi rejeitado, com valor do repasse e da contrapartida.
 * Prefeitura: proponente "Administração Pública Municipal" da cidade. Governo: "Administração Pública Estadual" do estado.
 */
const API = 'https://api-publica.transferegov.gestao.gov.br/discricionarias'
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
// grupos do Transferegov → o que o chefe precisa saber
const GRUPO = (g) => {
  const s = String(g || '').toLowerCase()
  if (s.includes('complementa')) return 'complementar'
  if (s.includes('análise') || s.includes('analise')) return 'analise'
  if (s.includes('aprovad')) return 'aprovada'
  if (s.includes('rejeitad')) return 'rejeitada'
  if (s.includes('cancelad')) return 'cancelada'
  return 'cadastrada'
}
const ROTULO = { complementar: 'Esperando o governo complementar', analise: 'Em análise no ministério', aprovada: 'Aprovadas', rejeitada: 'Rejeitadas', cancelada: 'Canceladas', cadastrada: 'Só cadastradas (não enviadas)' }

async function pegar(caminho, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}${caminho}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(120000) })
      if (r.ok) return await r.json()
      erro = new Error(`Transferegov respondeu ${r.status}`)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 3000 + 3000 * i))
  }
  throw erro
}

async function coletarPropostas(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const natureza = estado ? 'Administração Pública Estadual ou do Distrito Federal' : 'Administração Pública Municipal'
  const onde = estado ? `uf_proponente=${encodeURIComponent(lugar.uf)}` : `cod_munic_ibge=${encodeURIComponent(lugar.codigo)}`
  const ano = hoje.getFullYear()
  const todas = []
  for (const a of [ano, ano - 1, ano - 2]) {
    for (let pagina = 1; pagina <= 20; pagina++) {
      const j = await pegar(`/propostas?${onde}&natureza_juridica=${encodeURIComponent(natureza)}&ano_prop=${a}&pagina=${pagina}&tamanho_da_pagina=200`, buscar)
      todas.push(...(j.data || []))
      if (!j.total_pages || pagina >= j.total_pages) break
    }
  }
  const lista = todas.filter((p) => !/^x+$/i.test(String(p.objeto_proposta || '').trim())).map((p) => ({
    numero: p.nr_proposta, grupo: GRUPO(p.sit_proposta_grupo), situacao: p.sit_proposta, orgao: String(p.desc_orgao_sup || p.desc_orgao || '').trim(),
    quem: String(p.nm_proponente || '').trim(), modalidade: p.modalidade, data: p.dia_proposta,
    repasse: num(p.vl_repasse_prop), contrapartida: num(p.vl_contrapartida_prop), objeto: String(p.objeto_proposta || '').replace(/\s+/g, ' ').trim().slice(0, 180),
  }))
  const grupos = {}
  for (const p of lista) { const g = (grupos[p.grupo] ??= { grupo: p.grupo, nome: ROTULO[p.grupo], n: 0, repasse: 0, contrapartida: 0 }); g.n += 1; g.repasse += p.repasse; g.contrapartida += p.contrapartida }
  const ordem = ['complementar', 'analise', 'aprovada', 'rejeitada', 'cadastrada', 'cancelada']
  const porMinisterio = {}
  for (const p of lista.filter((x) => ['analise', 'complementar', 'aprovada'].includes(x.grupo))) porMinisterio[p.orgao] = (porMinisterio[p.orgao] || 0) + p.repasse
  const destaque = (g) => lista.filter((p) => p.grupo === g).sort((a, b) => b.repasse - a.repasse).slice(0, 10)
  const pend = (grupos.complementar?.repasse || 0) + (grupos.analise?.repasse || 0)
  // Novo PAC (seleções): propostas do governo nos editais do PAC, pelo cadastro de proponentes
  let pac = null
  try {
    const ids = []
    for (let pagina = 1; pagina <= 10; pagina++) {
      const j = await pegar(`/proponentes?${estado ? `uf_proponente=${encodeURIComponent(lugar.uf)}` : `cod_municipio_ibge=${encodeURIComponent(lugar.codigo)}`}&natureza_juridica_proponente=${encodeURIComponent(natureza)}&pagina=${pagina}&tamanho_da_pagina=200`, buscar)
      ids.push(...(j.data || []).map((x) => x.id_proponente))
      if (!j.total_pages || pagina >= j.total_pages) break
    }
    const sel = []
    for (const id of ids) {
      const j = await pegar(`/propostas-selecao-pac?id_proponente=${id}&tamanho_da_pagina=200`, buscar).catch(() => null)
      sel.push(...(j?.data || []))
    }
    const SIT = { SELECIONADA: 'Selecionadas', HABILITADA: 'Habilitadas (esperando seleção)', NAO_HABILITADA: 'Não habilitadas', ENVIADA: 'Enviadas', EM_ANALISE: 'Em análise', CADASTRADA: 'Só cadastradas', EM_COMPLEMENTACAO: 'Esperando o governo complementar', COMPLEMENTADA_ENVIADA: 'Complementadas e reenviadas' }
    const cont = {}
    for (const x of sel) { const k = x.situacao_proposta_selecao_pac || 'OUTRA'; const c = (cont[k] ??= { situacao: SIT[k] || k, n: 0, valor: 0 }); c.n += 1; c.valor += num(x.valor_total_proposta_selecao_pac) }
    const item = (x) => ({ numero: x.nr_proposta_selecao_pac, ano: x.ano_prop_selecao_pac, valor: num(x.valor_total_proposta_selecao_pac), situacao: SIT[x.situacao_proposta_selecao_pac] || x.situacao_proposta_selecao_pac, objeto: String(x.objeto_proposta_selecao_pac || '').replace(/\s+/g, ' ').trim().slice(0, 160) })
    const top = (k, n) => sel.filter((x) => x.situacao_proposta_selecao_pac === k).sort((a, b) => num(b.valor_total_proposta_selecao_pac) - num(a.valor_total_proposta_selecao_pac)).slice(0, n).map(item)
    if (sel.length) pac = { total: sel.length, situacoes: Object.values(cont).sort((a, b) => b.valor - a.valor), selecionadas: top('SELECIONADA', 10), nao_habilitadas: top('NAO_HABILITADA', 5) }
  } catch { /* o PAC é extra: se falhar, as propostas seguem */ }
  return {
    pac,
    valor: pend, unidade: 'R$ de repasse em análise ou esperando complementação',
    total: lista.length, anos: [ano - 2, ano],
    grupos: ordem.filter((g) => grupos[g]).map((g) => grupos[g]),
    ministerios: Object.entries(porMinisterio).map(([nome, repasse]) => ({ nome, repasse })).sort((a, b) => b.repasse - a.repasse).slice(0, 8),
    complementar: destaque('complementar'), analise: destaque('analise'), rejeitadas: destaque('rejeitada').slice(0, 5),
    local: estado ? 'estado' : 'cidade',
    fonte: 'Transferegov · propostas de convênio e contrato de repasse',
    periodo_rotulo: `propostas de ${ano - 2} a ${ano} · ${lugar.nome}`,
    aviso: `Só as propostas do próprio ${estado ? 'Governo (secretarias e órgãos estaduais)' : 'município'}; ONGs ficam de fora. "Esperando o governo complementar" é dinheiro parado por pendência do próprio governo. Os convênios já assinados estão na página Convênios federais.`,
  }
}

module.exports = { coletarPropostas, GRUPO }
