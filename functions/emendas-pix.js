/*
 * Item 3 da varredura de dados públicos (dono aprovou em 16/12): emendas PIX (transferências especiais) com o plano de
 * ação e a prestação de contas. Na emenda PIX o dinheiro cai direto no caixa da prefeitura (ou do estado); o que ela faz
 * com ele fica no Transferegov, onde é obrigada a registrar o plano de ação (objeto, quem executa, metas) e, todo ano,
 * o relatório de gestão (quanto já executou). O Portal da Transparência (página Emendas) só mostra o valor.
 *
 * Fonte: API pública do Transferegov, módulo Transferências Especiais, sem chave
 * (api-publica.transferegov.gestao.gov.br/especiais). Mesmo formato do Obrasgov: pagina, tamanho_da_pagina (até 200),
 * resposta { data, total_items, total_pages }. A API ignora em silêncio um filtro que não conhece, então todo filtro é
 * conferido aqui de novo (só fica o que é do cliente).
 *   /beneficiarios-especiais        id_beneficiario, cnpj_beneficiario, nome_beneficiario, uf_beneficiario
 *   /planos-acao-especiais          id_plano_acao, codigo_plano_acao, situacao_plano_acao, ano_emenda_parlamentar_plano_acao,
 *                                   nome_parlamentar_emenda_plano_acao, codigo_emenda_parlamentar_formatado_plano_acao,
 *                                   valor_custeio_plano_acao, valor_investimento_plano_acao, id_beneficiario, nome_objeto,
 *                                   detalhamento_objeto, codigo_descricao_areas_politicas_publicas_plano_acao, motivo_impedimento_plano_acao
 *   /executores-especiais           id_executor, id_plano_acao, nome_executor, objeto_executor, vl_custeio_executor, vl_investimento_executor
 *   /relatorios-gestao-novos-especiais  id_relatorio_gestao_novo, id_plano_acao, id_executor, data_relatorio_gestao_novo,
 *                                   situacao_relatorio_gestao_novo, valor_executado_relatorio_gestao_novo, valor_pendente_relatorio_gestao_novo
 *   /meta-especiais                 id_executor, id_meta, sequencial_meta, nome_meta, un_medida_meta, qt_unidade_meta
 *
 * Prestação de contas: a Instrução Normativa TCU 93/2024 manda pôr o relatório de gestão no Transferegov até 30 de junho
 * do ano seguinte ao do recebimento, e de novo todo 30 de junho até a execução acabar. Aqui o prazo é contado pelo ano
 * da emenda (o dinheiro da emenda PIX costuma cair no mesmo ano). Situação de cada plano:
 *   atrasado  = passou do 30/06 e não há relatório de gestão desse ano
 *   vence_logo = faltam até 60 dias para o 30/06 e ainda não há relatório
 *   em_dia    = tem relatório do ano (ou ainda não chegou a hora)
 *   impedido  = o plano tem "motivo de impedimento" (o dinheiro não sai enquanto não resolver)
 * Separado por área (regra do dono): pela área de política pública do plano, pelo objeto e pelo nome do executor.
 * Travas: API fora do ar, formato mudado ou cliente sem nenhum cadastro = erro claro (o último dado bom fica).
 */
const API = 'https://api-publica.transferegov.gestao.gov.br/especiais'
const LINK = 'https://especiais.transferegov.sistema.gov.br/transferencia-especial/plano-acao/consulta'
const POR_PAGINA = 200
const LOTE = 100 // identificadores por pedido nos filtros que aceitam vários
const ESPACO_MS = 150
const ANOS = 4 // emendas dos últimos 4 anos (o relatório de gestão segue até a execução acabar)
const DIAS_AVISO = 60
const MAX_PLANOS = 400

let buscar = (url, op) => fetch(url, op)
let esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))
let hoje = () => new Date()
/** Só para os testes: troca a internet e o relógio por versões falsas. */
function _paraTeste({ fetch: f, espera: e, agora } = {}) { if (f) buscar = f; if (e) esperar = e; if (agora) hoje = () => new Date(agora) }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const soNum = (t) => String(t || '').replace(/\D/g, '')
const num = (v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
const texto = (...xs) => { for (const x of xs) if (typeof x === 'string' && x.trim()) return x.replace(/\s+/g, ' ').trim(); return '' }
const r2 = (v) => Math.round(v * 100) / 100

async function pedir(caminho, params, tentativas = 3) {
  const url = `${API}${caminho}?${new URLSearchParams(params)}`
  for (let k = 1; ; k++) {
    await esperar(ESPACO_MS)
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(90000) })
      if (r.status === 429 || r.status >= 500) throw new Error(`Transferegov respondeu ${r.status}`)
      if (!r.ok) throw Object.assign(new Error(`Transferegov respondeu ${r.status} em ${caminho}`), { final: true })
      const j = await r.json()
      if (Array.isArray(j)) return { data: j, total_pages: 1 }
      if (!j || !Array.isArray(j.data)) throw Object.assign(new Error('O Transferegov mudou o formato da resposta (sem a lista "data")'), { final: true })
      return j
    } catch (x) {
      if (x.final || k >= tentativas) throw x
      await esperar(2000 * k)
    }
  }
}
/** Todas as páginas de uma consulta (até o prazo). manter = confere de novo o filtro (a API ignora o que não conhece). */
async function todas(caminho, params, prazo, manter = () => true) {
  const out = []
  for (let pagina = 1; ; pagina++) {
    const j = await pedir(caminho, { ...params, pagina, tamanho_da_pagina: POR_PAGINA })
    out.push(...j.data.filter(manter))
    const total = Number(j.total_pages) || (j.total_items ? Math.ceil(Number(j.total_items) / POR_PAGINA) : 1)
    if (pagina >= total || !j.data.length) return { itens: out, completo: true }
    if (Date.now() > prazo) return { itens: out, completo: false }
  }
}
/** Mesma consulta em lotes de até 100 identificadores (campo=1,2,3). */
async function emLotes(caminho, campo, ids, prazo) {
  const out = []
  let completo = true
  const quero = new Set(ids.map(String))
  for (let i = 0; i < ids.length; i += LOTE) {
    if (Date.now() > prazo) { completo = false; break }
    const r = await todas(caminho, { [campo]: ids.slice(i, i + LOTE).join(',') }, prazo, (x) => quero.has(String(x[campo])))
    out.push(...r.itens)
    if (!r.completo) completo = false
  }
  return { itens: out, completo }
}

/** Área do plano: área de política pública informada, depois o objeto e quem executa (robô que separa por área). */
function areaDoPlano(p, executores = []) {
  const declarada = sem(p.codigo_descricao_areas_politicas_publicas_plano_acao)
  const objeto = sem([p.nome_objeto, p.detalhamento_objeto, ...executores.map((e) => e.objeto_executor)].join(' | '))
  const quem = sem(executores.map((e) => e.nome_executor).join(' | '))
  return areaDoTexto(declarada) || areaDoTexto(objeto) || areaDoTexto(quem) || 'outros'
}
function areaDoTexto(t) {
  if (!t) return null
  if (/saude|hospital|\bubs\b|unidade basica|\bupa\b|policlinica|\bcaps\b|ambulancia|fundo municipal de saude/.test(t)) return 'saude'
  if (/educa|escola|creche|ensino|merenda|transporte escolar/.test(t)) return 'educacao'
  if (/assistencia social|\bcras\b|\bcreas\b|centro pop|desenvolvimento social|idoso/.test(t)) return 'assistencia-social'
  if (/saneamento|esgot|abastecimento de agua|residuos|drenagem|cisterna/.test(t)) return 'saneamento'
  if (/esporte|lazer|ginasio|quadra|estadio/.test(t)) return 'desporto-e-lazer'
  if (/cultura|turismo|museu|teatro/.test(t)) return 'cultura'
  if (/agricult|agropec|rural|pesca/.test(t)) return 'agricultura'
  if (/habitac|moradia/.test(t)) return 'habitacao'
  if (/transporte|mobilidade|estrada|rodovia|ponte/.test(t)) return 'transporte'
  if (/urban|paviment|infraestrutura|praca|iluminacao|calcad|encosta/.test(t)) return 'urbanismo'
  if (/seguranca|guarda municipal|policia|defesa civil/.test(t)) return 'seguranca-publica'
  return null
}
const NOME_AREA = { saude: 'Saúde', educacao: 'Educação', 'assistencia-social': 'Assistência Social', saneamento: 'Saneamento', 'desporto-e-lazer': 'Esporte e Lazer',
  cultura: 'Cultura e Turismo', agricultura: 'Agricultura', habitacao: 'Habitação', transporte: 'Transporte e mobilidade', urbanismo: 'Infraestrutura e Urbanismo',
  'seguranca-publica': 'Segurança Pública', outros: 'Outras áreas' }

/**
 * Situação da prestação de contas de um plano em "agora" (ISO), pelo ano da emenda e os relatórios de gestão.
 * Prazo N = 30/06 de cada ano a partir do ano seguinte ao da emenda; o relatório desse prazo é o entregue de 1º/07 do
 * ano anterior em diante. Plano já todo executado com relatório entregue = em dia (o relatório final já foi).
 */
function prestacao(ano, relatorios, agora, concluido = false) {
  const dia = agora.slice(0, 10)
  const Y = Number(dia.slice(0, 4))
  const datas = relatorios.map((r) => String(r.data_relatorio_gestao_novo || '').slice(0, 10)).filter(Boolean)
  const entregueDesde = (N) => datas.some((d) => d >= `${N - 1}-07-01`)
  if (!ano) return { situacao: 'em_dia', prazo: null }
  if (concluido && datas.length) return { situacao: 'em_dia', prazo: null }
  const passado = dia > `${Y}-06-30` ? Y : Y - 1 // último 30/06 que já passou
  if (passado >= ano + 1 && !entregueDesde(passado)) return { situacao: 'atrasado', prazo: `${passado}-06-30` }
  const proximo = passado + 1
  if (proximo >= ano + 1 && !entregueDesde(proximo)) {
    const dias = Math.round((Date.parse(`${proximo}-06-30`) - Date.parse(dia)) / 864e5)
    if (dias <= DIAS_AVISO) return { situacao: 'vence_logo', prazo: `${proximo}-06-30`, dias }
  }
  return { situacao: 'em_dia', prazo: proximo >= ano + 1 ? `${proximo}-06-30` : `${ano + 1}-06-30` }
}

/** Um plano pronto para a tela. */
function montarPlano(p, execs, rels, metas, agora) {
  const ano = Number(p.ano_emenda_parlamentar_plano_acao) || null
  const valor = r2(num(p.valor_custeio_plano_acao) + num(p.valor_investimento_plano_acao))
  // último relatório de cada executor diz quanto já foi executado
  const ultimo = new Map()
  for (const r of rels) { const k = String(r.id_executor); if (!ultimo.has(k) || String(r.data_relatorio_gestao_novo || '') > String(ultimo.get(k).data_relatorio_gestao_novo || '')) ultimo.set(k, r) }
  const executores = execs.map((e) => {
    const r = ultimo.get(String(e.id_executor)) || {}
    return {
      nome: texto(e.nome_executor) || 'Executor sem nome', objeto: texto(e.objeto_executor).slice(0, 300),
      valor: r2(num(e.vl_custeio_executor) + num(e.vl_investimento_executor)),
      executado: r2(num(r.valor_executado_relatorio_gestao_novo)), relatorio: String(r.data_relatorio_gestao_novo || '').slice(0, 10) || null,
      situacao_relatorio: texto(r.situacao_relatorio_gestao_novo) || null,
      metas: (metas.get(String(e.id_executor)) || []).sort((a, b) => (a.sequencial_meta || 0) - (b.sequencial_meta || 0)).slice(0, 8)
        .map((m) => ({ nome: texto(m.nome_meta, m.desc_meta).slice(0, 200), quantidade: num(m.qt_unidade_meta) || null, unidade: texto(m.un_medida_meta) || null })),
    }
  })
  const executado = r2(executores.reduce((t, e) => t + e.executado, 0))
  const pc = prestacao(ano, rels, agora, valor > 0 && executado >= valor - 0.5)
  const impedimento = texto(p.motivo_impedimento_plano_acao)
  const m = String(p.codigo_emenda_parlamentar_formatado_plano_acao || '').match(/^\s*([\d.\s/-]*\d)/)
  const o = {
    id: String(p.id_plano_acao), plano: texto(p.codigo_plano_acao), emenda: m ? soNum(m[1]) : soNum(p.numero_emenda_parlamentar_plano_acao),
    ano, parlamentar: texto(p.nome_parlamentar_emenda_plano_acao) || 'Não informado', situacao_plano: texto(p.situacao_plano_acao) || 'Sem situação',
    objeto: texto(p.detalhamento_objeto, p.nome_objeto).slice(0, 400) || 'Objeto não informado', area: areaDoPlano(p, execs),
    valor, custeio: r2(num(p.valor_custeio_plano_acao)), investimento: r2(num(p.valor_investimento_plano_acao)),
    executado, pct_executado: valor > 0 ? Math.min(100, Math.round((executado / valor) * 1000) / 10) : null,
    relatorios: rels.length, ultimo_relatorio: rels.map((r) => String(r.data_relatorio_gestao_novo || '').slice(0, 10)).filter(Boolean).sort().pop() || null,
    prestacao: impedimento ? 'impedido' : pc.situacao, prazo_relatorio: pc.prazo || null, executores: executores.slice(0, 6),
  }
  if (pc.dias != null) o.dias_prazo = pc.dias
  if (impedimento) o.impedimento = impedimento.slice(0, 300)
  return o
}

const PESO = { impedido: 0, atrasado: 1, vence_logo: 2, em_dia: 3 }
const ordem = (a, b) => (PESO[a.prestacao] ?? 4) - (PESO[b.prestacao] ?? 4) || (b.ano || 0) - (a.ano || 0) || b.valor - a.valor

function somar(planos) {
  const s = { quantos: planos.length, valor: 0, executado: 0, por_area: {}, por_ano: {}, atrasados: 0, vence_logo: 0, impedidos: 0, sem_relatorio: 0 }
  for (const p of planos) {
    s.valor += p.valor; s.executado += p.executado
    const a = (s.por_area[p.area] ||= { nome: NOME_AREA[p.area], quantos: 0, valor: 0, atrasados: 0 }); a.quantos++; a.valor += p.valor; if (p.prestacao === 'atrasado') a.atrasados++
    if (p.ano) { const y = (s.por_ano[p.ano] ||= { quantos: 0, valor: 0, executado: 0 }); y.quantos++; y.valor += p.valor; y.executado += p.executado }
    if (p.prestacao === 'atrasado') s.atrasados++
    if (p.prestacao === 'vence_logo') s.vence_logo++
    if (p.prestacao === 'impedido') s.impedidos++
    if (!p.relatorios) s.sem_relatorio++
  }
  s.valor = r2(s.valor); s.executado = r2(s.executado)
  return s
}

/**
 * lugar = { tipo: 'municipio' | 'estado', codigo, nome, uf }. cnpjEnte = CNPJ da prefeitura/estado (Tesouro).
 * Prefeitura: as emendas PIX que ela recebeu. Governo do Estado: as do estado + o resumo de cada cidade de AL.
 */
async function coletarEmendasPix(lugar, { cnpjEnte, prazoMs = 8 * 60e3 } = {}) {
  const uf = String(lugar.uf || '').toUpperCase()
  if (!/^[A-Z]{2}$/.test(uf)) throw new Error('Sem estado para buscar as emendas PIX no Transferegov')
  const raiz = soNum(cnpjEnte).slice(0, 8)
  const prazo = Date.now() + prazoMs
  const agora = hoje().toISOString()
  const anoMin = Number(agora.slice(0, 4)) - (ANOS - 1)
  const benef = await todas('/beneficiarios-especiais', { uf_beneficiario: uf }, prazo, (b) => String(b.uf_beneficiario || '').toUpperCase() === uf)
  if (!benef.itens.length) throw new Error(`O Transferegov não trouxe nenhum beneficiário de emenda PIX em ${uf}`)
  if (benef.itens[0].id_beneficiario === undefined) throw new Error('O Transferegov mudou o formato (sem id_beneficiario)')
  // quem é o cliente: pelo CNPJ (raiz); sem CNPJ, pelo nome ("MUNICIPIO DE MACEIO" / "ESTADO DE ALAGOAS")
  const nome = sem(lugar.nome)
  const ehCliente = (b) => (raiz ? soNum(b.cnpj_beneficiario).slice(0, 8) === raiz
    : (lugar.tipo === 'estado' ? /^estado d/.test(sem(b.nome_beneficiario)) : new RegExp(`^municipio de ${nome}\\b`).test(sem(b.nome_beneficiario))))
  const meus = benef.itens.filter(ehCliente)
  if (!meus.length) throw new Error(`Não achei ${lugar.nome} entre os beneficiários de emenda PIX no Transferegov`)
  const idsMeus = new Set(meus.map((b) => String(b.id_beneficiario)))
  const idsBusca = lugar.tipo === 'estado' ? benef.itens.map((b) => b.id_beneficiario) : [...idsMeus]
  const doAno = (p) => (Number(p.ano_emenda_parlamentar_plano_acao) || 0) >= anoMin
  const planosR = await emLotes('/planos-acao-especiais', 'id_beneficiario', idsBusca, prazo)
  const planos = planosR.itens.filter(doAno)
  if (planos.length && planos[0].id_plano_acao === undefined) throw new Error('O Transferegov mudou o formato (sem id_plano_acao)')
  const proprios = planos.filter((p) => idsMeus.has(String(p.id_beneficiario)))
  const ids = proprios.map((p) => p.id_plano_acao)
  const [ex, rel] = await Promise.all([emLotes('/executores-especiais', 'id_plano_acao', ids, prazo), emLotes('/relatorios-gestao-novos-especiais', 'id_plano_acao', ids, prazo)])
  const metasR = await emLotes('/meta-especiais', 'id_executor', ex.itens.map((e) => e.id_executor), prazo)
  const agrupar = (l, k) => { const m = new Map(); for (const x of l) { const c = String(x[k]); (m.get(c) || m.set(c, []).get(c)).push(x) } return m }
  const exP = agrupar(ex.itens, 'id_plano_acao'), relP = agrupar(rel.itens, 'id_plano_acao'), metas = agrupar(metasR.itens, 'id_executor')
  const lista = proprios.map((p) => montarPlano(p, exP.get(String(p.id_plano_acao)) || [], relP.get(String(p.id_plano_acao)) || [], metas, agora)).sort(ordem)
  const anos = [...new Set(lista.map((p) => p.ano).filter(Boolean))].sort()
  const out = {
    valor: lista.length, unidade: lista.length === 1 ? 'emenda PIX' : 'emendas PIX', total: somar(lista),
    planos: lista.slice(0, MAX_PLANOS), cortados: Math.max(0, lista.length - MAX_PLANOS),
    beneficiario: texto(meus[0].nome_beneficiario), periodo_rotulo: anos.length ? `emendas de ${anos.length > 1 ? `${anos[0]} a ${anos[anos.length - 1]}` : anos[0]}` : `emendas desde ${anoMin}`,
    fonte: 'Transferegov (Ministério da Gestão), transferências especiais', link: LINK,
    aviso: 'Emenda PIX (transferência especial) é dinheiro que o parlamentar manda direto para o caixa, sem convênio. Quem recebe tem que pôr no Transferegov o plano de ação e, até 30 de junho do ano seguinte, o relatório de gestão (Instrução Normativa TCU 93/2024). O prazo aqui é contado pelo ano da emenda. "Executado" é o que o próprio cliente informou no relatório.',
  }
  if (!planosR.completo || !ex.completo || !rel.completo || !metasR.completo) out.parcial = true
  if (lugar.tipo === 'estado') {
    const nomeDe = new Map(benef.itens.map((b) => [String(b.id_beneficiario), texto(b.nome_beneficiario)]))
    const porCidade = new Map()
    for (const p of planos) {
      if (idsMeus.has(String(p.id_beneficiario))) continue
      const n = nomeDe.get(String(p.id_beneficiario)) || 'Sem nome'
      const c = porCidade.get(n) || { nome: n.replace(/^MUNICIPIO DE /i, ''), quantos: 0, valor: 0 }
      c.quantos++; c.valor = r2(c.valor + num(p.valor_custeio_plano_acao) + num(p.valor_investimento_plano_acao))
      porCidade.set(n, c)
    }
    out.cidades = [...porCidade.values()].sort((a, b) => b.valor - a.valor)
  }
  return out
}

module.exports = { coletarEmendasPix, areaDoPlano, montarPlano, prestacao, somar, NOME_AREA, LINK, _paraTeste }
