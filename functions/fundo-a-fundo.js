/*
 * Mapa da gestão, Dinheiro que chega (20/12): transferências fundo a fundo do Transferegov (api-publica.transferegov.gestao.gov.br
 * /fundoafundo, sem chave). Planos de ação do governo (Prefeitura: "Ente Municipal" da cidade; Governo: "Ente Estadual" do
 * estado, com as secretarias), por programa: valor, situação, fim da vigência e saldo em conta quando o banco informa.
 * Traz Segurança (SENASP), Sistema prisional (DEPEN), Cultura (Aldir Blanc/PNAB), Trabalho, Cidades e FNDE. A Saúde não está lá.
 */
const API = 'https://api-publica.transferegov.gestao.gov.br/fundoafundo'
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const SITUACAO = { AUTORIZADO: 'Autorizado', ANALISE_CONCLUIDA: 'Análise concluída', ENVIADO_ANALISE: 'Em análise', EM_ELABORACAO: 'Em elaboração', EM_COMPLEMENTACAO: 'Em complementação', REJEITADO: 'Rejeitado', EM_ADITIVACAO: 'Em aditivo', CANCELADO: 'Cancelado' }
const bonito = (t) => SITUACAO[t] || String(t || '').toLowerCase().replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase())
const ehDoLugar = (lugar) => (p) => (lugar.tipo === 'estado'
  ? /estadual/i.test(p.descricao_tipo_unidade_ente_plano_acao || '')
  : /municipal/i.test(p.descricao_tipo_unidade_ente_plano_acao || '') && String(p.codigo_ibge_municipio_ente_recebedor_plano_acao) === String(lugar.codigo))

async function pegar(caminho, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}${caminho}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(90000) })
      if (r.ok) return await r.json()
      erro = new Error(`Transferegov respondeu ${r.status}`)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 3000 + 3000 * i))
  }
  throw erro
}

async function coletarFundoAFundo(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const uf = lugar.uf
  if (!uf) throw new Error('Falta a sigla do estado no lugar do cliente')
  const planos = []
  for (let pagina = 1; pagina <= 30; pagina++) {
    const j = await pegar(`/planos-acao?uf_ente_recebedor_plano_acao=${encodeURIComponent(uf)}&pagina=${pagina}&tamanho_da_pagina=100`, buscar)
    planos.push(...(j.data || []))
    if (!j.total_pages || pagina >= j.total_pages) break
  }
  const meus = planos.filter(ehDoLugar(lugar)).filter((p) => !/^teste$/i.test(String(p.objetivos_plano_acao || '').trim()))
  const nomes = {}
  for (const id of [...new Set(meus.map((p) => p.id_programa).filter(Boolean))]) {
    const j = await pegar(`/programas?id_programa=${id}`, buscar).catch(() => null)
    const p = j?.data?.[0]
    nomes[id] = p ? { nome: String(p.nome_programa || '').trim(), ano: p.ano_programa } : { nome: `Programa ${id}`, ano: null }
  }
  const dia = hoje.toISOString().slice(0, 10)
  const ativos = meus.filter((p) => p.situacao_plano_acao !== 'REJEITADO' && (p.data_fim_vigencia_plano_acao || '') >= dia)
  // saldo em conta: só dos planos em vigência (a conta dos antigos costuma estar fechada)
  for (const p of ativos) {
    const j = await pegar(`/planos-acao-dados-bancarios?id_plano_acao=${p.id_plano_acao}`, buscar).catch(() => null)
    const contas = (j?.data || []).filter((c) => c.saldo_final_dado_bancario != null)
    p.saldo_conta = contas.length ? contas.reduce((s, c) => s + num(c.saldo_final_dado_bancario), 0) : null
  }
  const porPrograma = {}
  for (const p of meus) {
    const k = p.id_programa || 0
    const g = (porPrograma[k] ??= { programa: nomes[k]?.nome || 'Sem programa', ano: nomes[k]?.ano ?? null, orgao: p.sigla_orgao_repassador_plano_acao || p.nome_orgao_repassador_plano_acao || '', planos: 0, valor: 0, ativos: 0, saldo_conta: null })
    g.planos += 1
    g.valor += num(p.valor_total_plano_acao)
    if (ativos.includes(p)) { g.ativos += 1; if (p.saldo_conta != null) g.saldo_conta = (g.saldo_conta || 0) + p.saldo_conta }
  }
  const programas = Object.values(porPrograma).sort((a, b) => (b.ano || 0) - (a.ano || 0) || b.valor - a.valor)
  const contar = {}
  for (const p of meus) contar[bonito(p.situacao_plano_acao)] = (contar[bonito(p.situacao_plano_acao)] || 0) + 1
  // banco que manda saldo zero em todas as contas não informou de fato: fica "sem informação" em vez de R$ 0
  if (ativos.every((p) => !p.saldo_conta)) { for (const p of ativos) p.saldo_conta = null; for (const g of Object.values(porPrograma)) g.saldo_conta = null }
  const saldos = ativos.filter((p) => p.saldo_conta != null)
  return {
    valor: meus.reduce((s, p) => s + num(p.valor_total_plano_acao), 0), unidade: 'R$ em planos fundo a fundo',
    planos: meus.length, ativos: ativos.length, valor_ativos: ativos.reduce((s, p) => s + num(p.valor_total_plano_acao), 0),
    saldo_conta: saldos.length ? saldos.reduce((s, p) => s + p.saldo_conta, 0) : null,
    situacoes: Object.entries(contar).map(([nome, n]) => ({ nome, n })).sort((a, b) => b.n - a.n),
    programas,
    em_vigencia: ativos.sort((a, b) => num(b.valor_total_plano_acao) - num(a.valor_total_plano_acao)).slice(0, 15).map((p) => ({
      codigo: p.codigo_plano_acao, programa: nomes[p.id_programa]?.nome || '', quem: String(p.nome_ente_recebedor_plano_acao || '').trim(),
      situacao: bonito(p.situacao_plano_acao), fim: p.data_fim_vigencia_plano_acao, valor: num(p.valor_total_plano_acao), saldo_conta: p.saldo_conta,
      objetivo: String(p.objetivos_plano_acao || '').replace(/\s+/g, ' ').trim().slice(0, 160),
    })),
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    fonte: 'Transferegov · Transferências Fundo a Fundo',
    periodo_rotulo: `planos desde 2020, situação em ${dia.split('-').reverse().join('/')} · ${lugar.nome}`,
    aviso: 'Fundo a fundo é o dinheiro federal que cai direto no fundo da área (segurança, sistema prisional, cultura, trabalho), por programa. A Saúde e a Assistência usam outro sistema e aparecem em Transferências da União. Saldo em conta só aparece quando o banco informa.',
  }
}

module.exports = { coletarFundoAFundo, ehDoLugar }
