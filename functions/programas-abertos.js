/*
 * Mapa da gestão, Dinheiro que chega (20/12): programas federais abertos agora para a prefeitura (ou o governo do
 * estado) mandar proposta no Transferegov (api-publica.transferegov.gestao.gov.br/discricionarias/todos-programas,
 * sem chave). O programa vem uma linha por estado e tipo de órgão; vale o que está DISPONIBILIZADO e com a janela
 * aberta hoje: proposta voluntária (qualquer um do tipo pode mandar), emenda parlamentar (precisa de emenda) ou
 * proponente específico (só quem o ministério indicou).
 */
const API = 'https://api-publica.transferegov.gestao.gov.br/discricionarias/todos-programas'
const NATUREZA = { municipio: 'Administração Pública Municipal', estado: 'Administração Pública Estadual ou do Distrito Federal' }
const JANELAS = [
  ['voluntaria', 'Proposta voluntária', 'dt_prog_ini_receb_prop', 'dt_prog_fim_receb_prop'],
  ['emenda', 'Com emenda parlamentar', 'dt_prog_ini_emenda_par', 'dt_prog_fim_emenda_par'],
  ['especifico', 'Proponente indicado pelo ministério', 'dt_prog_ini_benef_esp', 'dt_prog_fim_benef_esp'],
]
const MAX_PAGINAS = 10

async function pagina(q, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}?${q}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Transferegov respondeu ${r.status}`)
      return await r.json()
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** Linhas do Transferegov → programas abertos hoje (um por programa, com as janelas abertas). */
function abertos(linhas, hoje) {
  const dia = hoje.toISOString().slice(0, 10)
  const por = new Map()
  for (const x of linhas) {
    if (x.sit_programa !== 'DISPONIBILIZADO') continue
    const janelas = JANELAS.filter(([, , ini, fim]) => x[ini] && x[fim] && x[ini] <= dia && dia <= x[fim]).map(([k, nome, , fim]) => ({ tipo: k, nome, ate: x[fim] }))
    if (!janelas.length) continue
    const p = por.get(x.id_programa) || { id: x.id_programa, codigo: x.cod_programa, nome: String(x.nome_programa || '').trim(), orgao: x.desc_orgao_sup_programa, executor: x.orgao_executor,
      modalidade: x.modalidade_programa, descricao: String(x.descricao || '').slice(0, 400), janelas: [] }
    for (const j of janelas) if (!p.janelas.some((k) => k.tipo === j.tipo)) p.janelas.push(j)
    por.set(x.id_programa, p)
  }
  const ordem = (p) => (p.janelas.some((j) => j.tipo === 'voluntaria') ? 0 : p.janelas.some((j) => j.tipo === 'emenda') ? 1 : 2)
  const fim = (p) => p.janelas.map((j) => j.ate).sort()[0]
  return [...por.values()].sort((a, b) => ordem(a) - ordem(b) || fim(a).localeCompare(fim(b)))
}

async function coletarProgramasAbertos(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const tipo = lugar.tipo === 'estado' ? 'estado' : 'municipio'
  const linhas = []
  for (const ano of [hoje.getFullYear(), hoje.getFullYear() - 1]) {
    for (let p = 1; p <= MAX_PAGINAS; p++) {
      const q = new URLSearchParams({ uf_programa: lugar.uf, ano_programa: String(ano), sit_programa: 'DISPONIBILIZADO', natureza_juridica_programa: NATUREZA[tipo], tamanho_da_pagina: '200', pagina: String(p) })
      const j = await pagina(q, buscar)
      const dados = Array.isArray(j.data) ? j.data : []
      linhas.push(...dados)
      if (!dados.length || p >= (Number(j.total_pages) || 1)) break
    }
  }
  const lista = abertos(linhas, hoje)
  const conta = (t) => lista.filter((p) => p.janelas.some((j) => j.tipo === t)).length
  const porOrgao = {}
  for (const p of lista) porOrgao[p.orgao] = (porOrgao[p.orgao] || 0) + 1
  return {
    valor: lista.length, unidade: 'programas federais abertos para proposta', fonte: 'Transferegov · programas (discricionárias)', local: tipo === 'estado' ? 'estado' : 'cidade',
    total: lista.length, voluntaria: conta('voluntaria'), emenda: conta('emenda'), especifico: conta('especifico'),
    por_orgao: Object.entries(porOrgao).map(([orgao, n]) => ({ orgao, n })).sort((a, b) => b.n - a.n),
    programas: lista,
    periodo_rotulo: `abertos em ${hoje.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })} · ${tipo === 'estado' ? 'governo do estado' : 'prefeituras'} de ${lugar.uf}`,
    aviso: 'Programas com prazo aberto hoje no Transferegov para este tipo de órgão no estado. "Proposta voluntária": qualquer prefeitura (ou o governo) pode mandar. "Com emenda parlamentar": só entra com emenda de deputado ou senador. "Proponente indicado": só quem o ministério escolheu.',
  }
}

module.exports = { coletarProgramasAbertos, abertos }
