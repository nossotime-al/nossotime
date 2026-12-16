/*
 * Item 3 da varredura de dados públicos (dono aprovou em 16/12): emendas PIX (transferências especiais) que chegaram à
 * cidade (ou ao estado), com o plano de ação, o que já foi pago e a prestação de contas (relatório de gestão).
 * Fonte: Transferegov.br (Ministério da Gestão), módulo Transferências Especiais, API pública sem chave.
 * Conferido em 16/12/2026 com os dados reais (api-publica.transferegov.gestao.gov.br/especiais, openapi.json):
 *   /beneficiarios-especiais?uf_beneficiario=AL     id_beneficiario, nome_beneficiario, cnpj_beneficiario
 *                                                    (Maceió 3932 = CNPJ 12200135000180; Estado de Alagoas 10290)
 *   /planos-acao-especiais?id_beneficiario=         plano de ação: código, ano, situação (CIENTE, IMPEDIDO...), parlamentar,
 *                                                    custeio, investimento, área (função "10-Saúde / 302-..."), objeto, motivo
 *   /executores-especiais?id_plano_acao=            quem executa (id_executor, nome, objeto_executor)
 *   /empenhos-especiais?id_plano_acao=              valor_empenho (reservado no orçamento)
 *   /documentos-habeis-especiais?id_empenho=        valor_dh (o dinheiro a transferir)
 *   /ordens-pagamentos-ordens-bancarias-especiais?id_dh=   ordem bancária emitida = pago (data_emissao_ob)
 *   /relatorios-gestao-novos-especiais?id_executor= relatório de gestão: tipo, situação, valor executado e pendente
 * Paginação: pagina e tamanho_da_pagina (até 200); resposta { data, total_pages, total_items, page_number, page_size }.
 * Maceió em 16/12/2026: 23 planos (2020 a 2026), 6 impedidos.
 *
 * Separado por área pela função do plano (regra do dono: dado que não vem por área ganha um robô que separa); plano sem
 * função usa o objeto ("Piso da Atenção Primária" = Saúde).
 * Travas (regra do Bloco 1: o último dado bom fica): API fora do ar, formato mudado ou cliente que não aparece como
 * beneficiário = erro claro. Detalhe de pagamento que não deu tempo fica com o valor da rodada anterior.
 */
const API = 'https://api-publica.transferegov.gestao.gov.br/especiais'
const LINK = 'https://www.gov.br/transferegov/pt-br/sobre/transferencias-especiais'
const POR_PAGINA = 200
const ESPACO_MS = 150
const FUNCOES = ['Legislativa', 'Judiciária', 'Essencial à Justiça', 'Administração', 'Defesa Nacional', 'Segurança Pública', 'Relações Exteriores',
  'Assistência Social', 'Previdência Social', 'Saúde', 'Trabalho', 'Educação', 'Cultura', 'Direitos da Cidadania', 'Urbanismo', 'Habitação',
  'Saneamento', 'Gestão Ambiental', 'Ciência e Tecnologia', 'Agricultura', 'Organização Agrária', 'Indústria', 'Comércio e Serviços',
  'Comunicações', 'Energia', 'Transporte', 'Desporto e Lazer', 'Encargos Especiais']

let buscar = (url, op) => fetch(url, op)
let esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))
let hoje = () => new Date()
/** Só para os testes: troca a internet e o relógio por versões falsas. */
function _paraTeste({ fetch: f, espera: e, agora } = {}) { if (f) buscar = f; if (e) esperar = e; if (agora) hoje = () => new Date(agora) }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const soNum = (t) => String(t || '').replace(/\D/g, '')
const num = (v) => { const n = typeof v === 'number' ? v : Number(v); return Number.isFinite(n) ? n : 0 }
/** Mesma chave de área das emendas do Portal (federal.js): "Assistência Social" → assistencia-social. */
const chaveArea = (nome) => sem(nome).replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/\s+/g, '-').slice(0, 40) || 'outras'

async function pedir(caminho, params, tentativas = 3) {
  const url = `${API}${caminho}?${new URLSearchParams(params)}`
  for (let k = 1; ; k++) {
    await esperar(ESPACO_MS)
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.status === 429 || r.status >= 500) throw new Error(`Transferegov respondeu ${r.status}`)
      if (!r.ok) throw Object.assign(new Error(`Transferegov respondeu ${r.status}`), { final: true })
      const j = await r.json()
      if (!j || !Array.isArray(j.data)) throw Object.assign(new Error('O Transferegov mudou o formato da resposta (sem a lista "data")'), { final: true })
      return j
    } catch (x) {
      if (x.final || k >= tentativas) throw x
      await esperar(2000 * k)
    }
  }
}
async function todas(caminho, params) {
  const out = []
  for (let pagina = 1; pagina <= 50; pagina++) {
    const j = await pedir(caminho, { ...params, pagina, tamanho_da_pagina: POR_PAGINA })
    out.push(...j.data)
    if (pagina >= (Number(j.total_pages) || 1) || !j.data.length) break
  }
  return out
}

/** Área do plano: a função de governo do texto ("10-Saúde / 302-...") ou, sem função, o objeto. */
function areaDoPlano(p) {
  const t = String(p.codigo_descricao_areas_politicas_publicas_plano_acao || '')
  const m = t.match(/(?:^|[^\d])(\d{1,2})\s*-\s*[^\d/;]/)
  const cod = m ? Number(m[1]) : 0
  if (cod >= 1 && cod <= FUNCOES.length) return { area: chaveArea(FUNCOES[cod - 1]), area_nome: FUNCOES[cod - 1] }
  const o = sem([p.nome_objeto, p.detalhamento_objeto, p.descricao_programacao_orcamentaria_plano_acao].join(' '))
  const por = [
    [/saude|atencao primaria|hospital|\bubs\b|ambulatori/, 'Saúde'], [/escola|educa|ensino|creche/, 'Educação'],
    [/assistencia social|\bcras\b|\bcreas\b/, 'Assistência Social'], [/seguranca|guarda municipal/, 'Segurança Pública'],
    [/agricult|rural/, 'Agricultura'], [/cultura/, 'Cultura'], [/esporte|lazer/, 'Desporto e Lazer'], [/turis/, 'Comércio e Serviços'],
    [/paviment|urban|praca|via[s]? /, 'Urbanismo'], [/saneamento|esgot|agua/, 'Saneamento'],
  ]
  for (const [re, nome] of por) if (re.test(o)) return { area: chaveArea(nome), area_nome: nome }
  return { area: 'outras', area_nome: 'Outras áreas' }
}

/** Situação do plano: ciente = liberado para pagar; impedido = travado (com o motivo). */
function situacaoDo(p) {
  const s = String(p.situacao_plano_acao || '').trim()
  return { situacao: /impedid/i.test(s) ? 'impedido' : /cient/i.test(s) ? 'ciente' : 'outra', situacao_texto: s || 'Sem situação' }
}

/** Prestação de contas: só pede relatório de plano que já recebeu dinheiro. */
function prestacaoDe(pago, rel) {
  if (!pago) return 'aguardando_dinheiro'
  if (!rel) return 'falta'
  if (/elabora|pendente|aberto|rascunho/i.test(rel.situacao || '')) return 'em_elaboracao'
  return 'enviada'
}

/** Pagamento e relatório de um plano (várias consultas pequenas). */
async function detalhes(p) {
  const id = p.id_plano_acao
  const [exec, emp] = await Promise.all([todas('/executores-especiais', { id_plano_acao: id }), todas('/empenhos-especiais', { id_plano_acao: id })])
  let empenhado = 0, pago = 0, pago_em = null
  for (const e of emp) {
    empenhado += num(e.valor_empenho)
    for (const d of await todas('/documentos-habeis-especiais', { id_empenho: e.id_empenho })) {
      const obs = await todas('/ordens-pagamentos-ordens-bancarias-especiais', { id_dh: d.id_dh })
      const ob = obs.find((o) => o.numero_ordem_bancaria || o.data_emissao_ob)
      if (ob) { pago += num(d.valor_dh); const dt = String(ob.data_emissao_ob || '').slice(0, 10); if (dt && (!pago_em || dt > pago_em)) pago_em = dt }
    }
  }
  let relatorio = null
  for (const x of exec) {
    const rs = await todas('/relatorios-gestao-novos-especiais', { id_executor: x.id_executor })
    for (const r of rs) {
      const dt = String(r.data_relatorio_gestao_novo || '').slice(0, 10)
      if (!relatorio || dt > relatorio.data) relatorio = { data: dt, tipo: r.tipo_relatorio_gestao_novo || '', situacao: r.situacao_relatorio_gestao_novo || '',
        executado: num(r.valor_executado_relatorio_gestao_novo), pendente: num(r.valor_pendente_relatorio_gestao_novo) }
    }
  }
  const e0 = exec[0] || {}
  return { executor: e0.nome_executor || '', objeto_executor: String(e0.objeto_executor || '').slice(0, 400), empenhado, pago, pago_em, relatorio }
}

function montarPlano(p, det) {
  const custeio = num(p.valor_custeio_plano_acao), investimento = num(p.valor_investimento_plano_acao)
  const d = det || {}
  const pago = num(d.pago)
  const pl = {
    id: String(p.id_plano_acao), codigo: String(p.codigo_plano_acao || p.id_plano_acao), ano: Number(p.ano_plano_acao) || null,
    ...situacaoDo(p), parlamentar: String(p.nome_parlamentar_emenda_plano_acao || 'Sem nome'), emenda: String(p.numero_emenda_parlamentar_plano_acao || ''),
    valor: custeio + investimento, custeio, investimento, ...areaDoPlano(p),
    objeto: String(p.nome_objeto || p.detalhamento_objeto || d.objeto_executor || p.descricao_programacao_orcamentaria_plano_acao || '').trim().slice(0, 400),
    motivo: p.motivo_impedimento_plano_acao ? String(p.motivo_impedimento_plano_acao).slice(0, 300) : null,
    aceite: String(p.data_aceite_plano_acao || '').slice(0, 10) || null,
    executor: d.executor || '', empenhado: num(d.empenhado), pago, pago_em: d.pago_em || null, relatorio: d.relatorio || null,
  }
  pl.prestacao = prestacaoDe(pago, pl.relatorio)
  return pl
}

function somar(planos) {
  const s = { quantos: planos.length, valor: 0, pago: 0, impedidos: 0, valor_impedido: 0, falta_prestar: 0, valor_falta_prestar: 0, por_area: {}, por_parlamentar: {}, por_ano: {} }
  for (const p of planos) {
    s.valor += p.valor; s.pago += p.pago
    if (p.situacao === 'impedido') { s.impedidos++; s.valor_impedido += p.valor }
    if (p.prestacao === 'falta') { s.falta_prestar++; s.valor_falta_prestar += p.pago }
    const a = (s.por_area[p.area] ||= { nome: p.area_nome, quantos: 0, valor: 0, pago: 0 }); a.quantos++; a.valor += p.valor; a.pago += p.pago
    const k = p.parlamentar.slice(0, 80).replace(/[.#$/[\]]/g, ' ')
    const q = (s.por_parlamentar[k] ||= { nome: p.parlamentar, quantos: 0, valor: 0, pago: 0 }); q.quantos++; q.valor += p.valor; q.pago += p.pago
    const y = (s.por_ano[String(p.ano || 'sem')] ||= { quantos: 0, valor: 0, pago: 0 }); y.quantos++; y.valor += p.valor; y.pago += p.pago
  }
  return s
}
/** Ordem da tela: impedidos, falta prestar contas, mais novos e maiores primeiro. */
const peso = (p) => (p.situacao === 'impedido' ? 0 : p.prestacao === 'falta' ? 1 : 2)
const ordenar = (l) => l.sort((a, b) => peso(a) - peso(b) || (b.ano || 0) - (a.ano || 0) || b.valor - a.valor)

/**
 * Coleta do cliente. lugar = { tipo, codigo, nome, uf }; cnpjEnte = CNPJ do ente (Tesouro), que acha o beneficiário certo.
 * antigo = dado salvo (detalhe de plano que não deu tempo fica com o da rodada anterior).
 * cidadesIbge = [{ codigo, nome }] do IBGE (só no estado): o Transferegov escreve os nomes sem acento ("MACEIO").
 */
async function coletarEmendasPix(lugar, { cnpjEnte, antigo, prazoMs = 8 * 60e3, cidadesIbge = [] } = {}) {
  const ate = Date.now() + prazoMs
  const estado = lugar.tipo === 'estado'
  const benef = await todas('/beneficiarios-especiais', { uf_beneficiario: lugar.uf })
  if (!benef.length) throw new Error(`O Transferegov não trouxe nenhum beneficiário de ${lugar.uf}. O último dado bom continua.`)
  const raiz = soNum(cnpjEnte).slice(0, 8)
  const alvoNome = estado ? `estado de ${sem(lugar.nome).replace(/^estado de /, '')}` : `municipio de ${sem(lugar.nome).replace(/^prefeitura (municipal )?de /, '')}`
  const eu = benef.find((b) => raiz && soNum(b.cnpj_beneficiario).slice(0, 8) === raiz) || benef.find((b) => sem(b.nome_beneficiario) === alvoNome)
  if (!eu) throw new Error(`Não achei ${lugar.nome} entre os beneficiários de emendas PIX no Transferegov.`)
  const brutos = await todas('/planos-acao-especiais', { id_beneficiario: eu.id_beneficiario })
  const velhos = new Map(((antigo && antigo.planos) || []).map((p) => [p.id, p]))
  let parcial = false
  const planos = []
  for (const p of brutos) {
    const v = velhos.get(String(p.id_plano_acao))
    let det = null
    // plano impedido não recebe dinheiro: não gasta consulta de pagamento com ele
    if (situacaoDo(p).situacao !== 'impedido' && Date.now() < ate) {
      try { det = await detalhes(p) } catch (x) { if (x.final) throw x; parcial = true }
    } else if (situacaoDo(p).situacao !== 'impedido') parcial = true
    if (!det && v) det = { executor: v.executor, empenhado: v.empenhado, pago: v.pago, pago_em: v.pago_em, relatorio: v.relatorio }
    planos.push(montarPlano(p, det))
  }
  ordenar(planos)
  const out = {
    valor: planos.reduce((t, p) => t + p.valor, 0), unidade: 'R$', fonte: 'Transferegov.br (transferências especiais)', link: LINK,
    beneficiario: { id: eu.id_beneficiario, nome: eu.nome_beneficiario, cnpj: eu.cnpj_beneficiario, exibir: `${estado ? 'Estado de' : 'Município de'} ${String(lugar.nome).replace(/^(estado|governo|prefeitura( municipal)?) d[eoa] /i, '')}` },
    resumo: somar(planos), planos,
    // "Referente a" (dono 16/12): de que anos são os planos de ação
    ...(() => { const anos = planos.map((p) => p.ano).filter(Boolean); if (!anos.length) return {}; const de = Math.min(...anos), ate = Math.max(...anos); return { periodo_rotulo: de === ate ? `planos de ação de ${de}` : `planos de ação de ${de} a ${ate}` } })(),
    ...(parcial ? { parcial: true, aviso: 'Parte dos pagamentos fica para a próxima rodada (o Transferegov demorou). O que aparece é o último valor conferido.' } : {}),
  }
  if (estado && Date.now() < ate) {
    // Governador: quanto cada cidade recebeu (só os planos, sem o detalhe de pagamento, para caber no tempo)
    const cidades = []
    const doIbge = new Map(cidadesIbge.map((c) => [sem(c.nome), c]))
    for (const b of benef) {
      if (b.id_beneficiario === eu.id_beneficiario || !/^municipio /.test(sem(b.nome_beneficiario))) continue
      if (Date.now() > ate) { out.cidades_parcial = true; break }
      const ps = await todas('/planos-acao-especiais', { id_beneficiario: b.id_beneficiario })
      if (!ps.length) continue
      const valor = ps.reduce((t, p) => t + num(p.valor_custeio_plano_acao) + num(p.valor_investimento_plano_acao), 0)
      const impedidos = ps.filter((p) => situacaoDo(p).situacao === 'impedido').length
      const bruto = String(b.nome_beneficiario).replace(/^MUNICIPIO DE /i, '')
      const ibge = doIbge.get(sem(bruto))
      const nome = ibge ? ibge.nome : bruto.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, c) => a + c.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase())
      cidades.push({ nome, ...(ibge ? { codigo: ibge.codigo } : {}), quantos: ps.length, valor, impedidos })
    }
    out.cidades = cidades.sort((a, b) => b.valor - a.valor)
  }
  return JSON.parse(JSON.stringify(out)) // tira os undefined (o banco não aceita)
}

module.exports = { coletarEmendasPix, areaDoPlano, situacaoDo, prestacaoDe, montarPlano, somar, LINK, FUNCOES, _paraTeste }
