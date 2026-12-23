/*
 * Pente-fino dos contratos (dono 21/12): página EXCLUSIVA dos chefes, aberta só com a senha de 6 dígitos.
 * "Verificar indícios de irregularidades, aprofundar se aquele contrato é necessário de fato, o impacto, e deixando
 * de contratar, o que daria pra fazer em outra área."
 * Governador vê o estado todo, Prefeito a prefeitura toda, super secretaria (governança) igual aos chefes,
 * Secretário só a pasta dele (só os contratos dele).
 *
 * De onde vem (tudo público, sem chave):
 *  - PNCP, contratações publicadas no lugar do cliente nos últimos 12 meses, todas as modalidades
 *    (/v1/contratacoes/publicacao, por UF no governo e por código IBGE na prefeitura), só órgãos do próprio cliente
 *    (mesma régua de functions/pncp.js: Executivo, esfera do cliente);
 *  - PNCP, itens e vencedores de cada compra direta (dispensa, inexigibilidade, credenciamento) e das 200 maiores;
 *  - CGU, CEIS e CNEP do dia (empresas punidas), lidos só para os CNPJs que venceram compras do cliente.
 *
 * Onde fica (EXCLUSIVO): o pente-fino inteiro fica em pentefino/{inst}, caminho que o banco NÃO deixa ninguém ler
 * pelo aparelho (sem regra = fechado). Quem abre a página chama a função penteFino (abaixo), que confere o crachá,
 * a senha de 6 dígitos e o cargo, e devolve só o que a pessoa pode ver. Em indicadores/pente_fino (que todo
 * logado lê) vai só a contagem de compras conferidas, sem nenhum alerta.
 * O que já foi lido fica em pentefino_cache/{inst} (também fechado): cada rodada só busca o que é novo.
 *
 * Os alertas são SINAIS para conferir, não acusação: cada um diz de onde saiu e o que a lei diz.
 */
const functions = require('@google-cloud/functions-framework')
const admin = require('firebase-admin')
const AdmZip = require('adm-zip')
const { doCliente, noLugar, secretariaDe, areaDoOrgao } = require('./pncp')
const { linhasCsv, dataDoArquivo } = require('./cgu-sancoes')
const { baixarLerApagar } = require('./robo-arquivos')
const { conferirPin, donoDaSenha } = require('./apagar')
const { coletarGastos, itemChamaAtencao } = require('./pente-fino-gastos')
const marcas = require('./pente-fino-marcas')
const portal = require('./pente-fino-portal')
const diario = require('./pente-fino-diario')
const sigpub = require('./pente-fino-sigpub')
const entradaPc = require('./pente-fino-entrada')
const tce = require('./pente-fino-tce')
const filtroMod = require('./pente-fino-filtro')
const curvaMod = require('./pente-fino-curva')
const pastasMod = require('./pente-fino-pastas')
const sinaisMod = require('./pente-fino-sinais')
const empresasMod = require('./pente-fino-empresas')

const BASE = 'https://pncp.gov.br/api'
const CGU = 'https://portaldatransparencia.gov.br/download-de-dados'
const DONO = 'bene.jr84@gmail.com'
const PRAZO_PADRAO = 18 * 60e3
const MODALIDADES = [6, 8, 9, 4, 12, 7, 5, 1, 13, 3, 2]
const DIRETAS = [8, 9, 12] // dispensa, inexigibilidade, credenciamento
const MAIORES_COM_VENCEDOR = 200
// o PNCP marca alguns órgãos de controle e da Justiça como Executivo: não são do governo nem da prefeitura
const NAO_EXECUTIVO = /ministerio publico|procuradoria geral de justica|defensoria|tribunal|assembleia|camara municipal/

/* Régua do "com esse dinheiro daria para", tipos de contrato, "É necessário?" e "Impacto": functions/pente-fino-comparar.js
   (dono 22/12: comparações realistas, contando o custo de manter, pensando na economia e não em mais despesa). */
const comparar = require('./pente-fino-comparar')
// dono 23/12: eram 600, e o Estado achava 1.442; o resto era contado, mas não abria na tela
const MAX_CASOS = 2500
/** Com a lista inteira a resposta passa de 1 MB: vai comprimida para abrir rápido no celular. */
function mandar(req, res, corpo) {
  if (!/\bgzip\b/.test(String(req.get('Accept-Encoding') || ''))) return res.json(corpo)
  res.set('Vary', 'Origin, Accept-Encoding')
  res.set('Content-Encoding', 'gzip')
  return res.type('application/json').send(require('zlib').gzipSync(JSON.stringify(corpo)))
}
const { REGUA } = comparar
/* Limites da dispensa por valor (Lei 14.133, art. 75, I e II), atualizados todo ano por decreto. */
const LIMITE_DISPENSA = { 2025: [125451.15, 62725.59], 2026: [130984.2, 65492.11] }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const so14 = (c) => String(c || '').replace(/\D/g, '')
const curto = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase()).trim()
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }
const chave = (id) => String(id).replace(/[./#$[\]]/g, '_')
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '')
const reais = (v) => (v >= 1e9 ? `R$ ${(v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} bi` : v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v).toLocaleString('pt-BR')}`)
const diaBr = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')

/** Primeiro domingo de outubro do ano: dia da eleição (1º turno). */
function diaEleicao(ano) {
  const d = new Date(Date.UTC(ano, 9, 1))
  while (d.getUTCDay() !== 0) d.setUTCDate(d.getUTCDate() + 1)
  return d
}
/** Ano de eleição do cliente: governo (geral) em 2026, 2030...; prefeitura (municipal) em 2028, 2032... */
const anoDeEleicao = (ano, tipo) => (tipo === 'estado' ? ano % 4 === 2 : ano % 4 === 0)

/* ---------- PNCP ---------- */
let buscar = (u, o) => fetch(u, o)
let esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))
let espaco = 400
let ultima = 0
function _paraTeste({ fetch: f, espera: e } = {}) { if (f) buscar = f; if (e) esperar = e; ultima = 0; espaco = 400 }
async function vez() { const agora = Date.now(); const w = Math.max(0, ultima + espaco - agora); ultima = agora + w; if (w) await esperar(w) }
/** GET no PNCP com a mesma paciência de functions/pncp.js: 429 espera e espaça; 4xx não repete; 5xx e rede repetem. */
async function api(caminho, params = {}) {
  const u = new URL(BASE + caminho)
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') u.searchParams.set(k, String(v))
  let erro
  for (let i = 0, limite = 3; i < limite; i++) {
    await vez()
    try {
      const r = await buscar(u.toString(), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.status === 204) return null
      if (r.status === 429) { limite = 5; espaco = Math.min(3000, espaco * 2); erro = new Error(`PNCP respondeu 429 em ${caminho}`); await esperar(20e3 * (i + 1)); continue }
      if (r.status >= 400 && r.status < 500) return null
      if (!r.ok) throw new Error(`PNCP respondeu ${r.status} em ${caminho}`)
      const t = await r.text()
      return t.trim() ? JSON.parse(t) : null
    } catch (x) { erro = x; await esperar(1500 * (i + 1)) }
  }
  throw erro
}

/** "EAL - Secretaria de Estado do Turismo" → "Secretaria de Estado do Turismo" (prefixo do sistema de AL). */
const nomeLimpo = (n) => String(n || '').replace(/^e\s?a\s?l\s*-\s*/i, '').replace(/^./, (x) => x.toUpperCase())
/** Compra do PNCP → o que o pente-fino guarda (pequeno). */
function compraDe(c) {
  const s = secretariaDe(c)
  const o = c.orgaoEntidade || {}
  return {
    id: String(c.numeroControlePNCP || ''), cnpj: so14(o.cnpj), ano: num(c.anoCompra), seq: num(c.sequencialCompra),
    sec: s.chave, sec_nome: nomeLimpo(s.nome), area: s.area || null,
    objeto: curto(c.objetoCompra || c.informacaoComplementar || '', 400),
    mod: num(c.modalidadeId), modalidade: curto(c.modalidadeNome || '', 40),
    amparo: curto(c.amparoLegal && c.amparoLegal.nome, 60), amparo_txt: curto(c.amparoLegal && c.amparoLegal.descricao, 160),
    estimado: num(c.valorTotalEstimado), homologado: num(c.valorTotalHomologado),
    dia: String(c.dataPublicacaoPncp || '').slice(0, 10), srp: c.srp === true,
  }
}
const valorDe = (c) => c.homologado || c.estimado || 0
const linkDe = (c) => (c.cnpj && c.ano && c.seq ? `https://pncp.gov.br/app/editais/${c.cnpj}/${c.ano}/${c.seq}` : '')

/** Compras de um mês, todas as modalidades, só do cliente. */
async function comprasDoMes(lugar, ini, fim, ate) {
  const filtro = lugar.tipo === 'estado' ? { uf: lugar.uf } : { codigoMunicipioIbge: lugar.codigo }
  const out = []
  for (const m of MODALIDADES) {
    for (let p = 1; p <= 60; p++) {
      if (Date.now() > ate) return { itens: out, parcial: true }
      const j = await api('/consulta/v1/contratacoes/publicacao', { dataInicial: ymd(ini), dataFinal: ymd(fim), codigoModalidadeContratacao: m, ...filtro, pagina: p, tamanhoPagina: 50 })
      const data = (j && Array.isArray(j.data)) ? j.data : []
      for (const c of data) if (c && doCliente(c.orgaoEntidade, lugar) && noLugar(c.unidadeOrgao, lugar) && !NAO_EXECUTIVO.test(sem(c.orgaoEntidade.razaoSocial))) out.push(compraDe(c))
      if (!data.length || p >= num(j && j.totalPaginas)) break
    }
  }
  return { itens: out, parcial: false }
}

/**
 * Itens e vencedores de uma compra. 22/12 (dono: "de cada área", "comparar preços de mercado"): todos os itens da compra (até 50),
 * com a unidade, se é material ou serviço e o código do catálogo do governo; os vencedores continuam lidos dos 4 primeiros com resultado.
 */
const VERSAO_ITENS = 2
async function vencedoresDe(c) {
  const base = `/pncp/v1/orgaos/${c.cnpj}/compras/${c.ano}/${c.seq}/itens`
  const itens = (await api(base, { pagina: 1, tamanhoPagina: 50 })) || []
  const out = { v: VERSAO_ITENS, itens: [], res: [] }
  let comResultado = 0
  for (const it of (Array.isArray(itens) ? itens : []).slice(0, 50)) {
    const item = { n: num(it.numeroItem), q: num(it.quantidade), vu: num(it.valorUnitarioEstimado), vt: num(it.valorTotal), d: curto(it.descricao, 120), un: curto(it.unidadeMedida, 30), ms: it.materialOuServico === 'S' ? 'S' : it.materialOuServico === 'M' ? 'M' : '' }
    const cat = num(it.catalogoCodigoItem); if (cat) item.cat = cat
    out.itens.push(item)
    if (!it.temResultado || comResultado >= 4) continue
    comResultado++
    const rs = (await api(`${base}/${num(it.numeroItem)}/resultados`)) || []
    for (const r of (Array.isArray(rs) ? rs : [])) {
      const cnpj = so14(r.niFornecedor)
      if (cnpj) out.res.push({ cnpj, nome: curto(titulo(r.nomeRazaoSocialFornecedor), 90), valor: num(r.valorTotalHomologado), n: item.n, vuh: num(r.valorUnitarioHomologado) || undefined })
    }
  }
  return out
}

/* ---------- CGU (CEIS e CNEP) ---------- */
/** Do arquivo da CGU, só as sanções dos CNPJs pedidos (o resto não é guardado). */
function sancoesDosCnpjs(buf, cnpjs) {
  const zip = new AdmZip(buf)
  const e = zip.getEntries().find((x) => /\.csv$/i.test(x.entryName))
  if (!e) throw new Error('o arquivo da CGU veio sem o CSV')
  const linhas = linhasCsv(e.getData().toString('latin1'))
  const cab = (linhas.shift() || []).map((c) => sem(c).toUpperCase())
  const col = (re) => cab.findIndex((c) => re.test(c))
  const ix = { doc: col(/^CPF OU CNPJ DO SANCIONADO/), cad: col(/^CADASTRO$/), cat: col(/^CATEGORIA DA SANCAO/), ini: col(/^DATA INICIO SANCAO/), fim: col(/^DATA FINAL SANCAO/),
    orgao: col(/^ORGAO SANCIONADOR/), uf: col(/^UF ORGAO SANCIONADOR/), esfera: col(/^ESFERA ORGAO SANCIONADOR/), abr: col(/^ABRAGENCIA|^ABRANGENCIA/) }
  if ([ix.doc, ix.cat, ix.ini, ix.orgao].some((i) => i < 0)) throw new Error('o arquivo da CGU mudou de formato')
  const out = {}
  for (const l of linhas) {
    const d = so14(l[ix.doc])
    if (d.length !== 14 || !cnpjs.has(d)) continue
    ;(out[d] ||= []).push({ cad: String(l[ix.cad] || '').trim(), tipo: String(l[ix.cat] || '').trim(), ini: String(l[ix.ini] || '').trim(), fim: String(l[ix.fim] || '').trim(),
      quem: curto(titulo(l[ix.orgao]), 80), uf: String(l[ix.uf] || '').trim().toUpperCase(), esfera: String(l[ix.esfera] || '').trim().toUpperCase(), abr: String(l[ix.abr] || '').trim() })
  }
  return out
}
const dataBr = (s) => { const m = String(s || '').match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : '' }
/**
 * A punição impede contratar com o cliente? Lei 14.133, art. 156: impedimento vale na esfera de quem puniu
 * (§4º); declaração de inidoneidade vale em todas as esferas (§5º). Suspensão "no órgão sancionador" só lá.
 */
function valeParaCliente(s, lugar) {
  const abr = sem(s.abr)
  if (/todas as esferas/.test(abr) || /inidoneidade/.test(sem(s.tipo))) return true
  if (/no orgao sancionador/.test(abr)) return false
  if (lugar.tipo === 'estado') return s.esfera === 'ESTADUAL' && s.uf === lugar.uf
  return s.esfera === 'MUNICIPAL' && s.uf === lugar.uf && sem(s.quem).includes(sem(lugar.nome))
}

/* ---------- Análise ---------- */
const FESTA = /\bshows?\b|apresentac[a-z]* artist|artistas?\b|festiv|\bfesta|festejo|patrocin|camarote|\bbanda\b|cantor|carnaval|reveillon|emancipac/
const PUBLI = /publicidade|propaganda|divulgac|visibilidade|marca do (estado|municipio)/
/** Grupo do contrato (essencial, meio ou adiável), pelo tipo de functions/pente-fino-comparar.js. */
function classe(objeto, secNome, area) { return comparar.CLASSE[comparar.categoria(objeto, secNome, area)] }
/** "Com esse dinheiro daria para": até 3 usos que economizam ou zeram fila, com conta, período e fonte. */
function equivalencias(v, cat = 'a_conferir', op = {}) { return comparar.comparar(v, cat, op) }
const PESO = { item_festa: 15, item_propaganda: 22, item_propaganda_eleicao: 40, valor_errado: 45, punida_vale: 60, punida_outra: 18, show_eleicao: 50, show: 25, publicidade_eleicao: 40, publicidade: 20, emergencia: 18, emergencia_repetida: 35, sem_desconto: 25, ata_gigante: 20, fracionada: 30 }

/** Junta tudo e devolve o pente-fino. Função pura (testável com dados de teste). */
function analisar(compras, vencedores, sancoes, lugar, { agora = Date.now() } = {}) {
  const hoje = new Date(agora).toISOString().slice(0, 10)
  const itens = []
  const pregoes = compras.filter((c) => [4, 5, 6, 7].includes(c.mod) && c.homologado && c.estimado)
  const somaE = pregoes.reduce((t, c) => t + c.estimado, 0)
  const descontoMedio = somaE ? Math.round((1 - pregoes.reduce((t, c) => t + c.homologado, 0) / somaE) * 100) : null
  for (const c of compras) {
    const v = valorDe(c)
    const o = sem(c.objeto)
    const fl = []
    const add = (peso, nivel, nome, texto) => fl.push({ peso: PESO[peso], nivel, nome, texto })
    // Grave (dono 23/12: "quando o cara vê um processo que está lá grave, ele é realmente grave"): vem só dos 13 sinais
    // (pente-fino-sinais.js marcarGrave). Fora deles, só o que já é decisão de fora: empresa proibida de contratar e decisão do TCE.
    // alertas que já vêm prontos (contratos e pagamentos do portal do próprio cliente: pente-fino-portal.js)
    for (const f of c.extra || []) fl.push({ peso: f.peso, nivel: f.nivel, nome: f.nome, texto: f.texto })
    const ano = Number(c.dia.slice(0, 4))
    const eleicao = anoDeEleicao(ano, lugar.tipo) ? diaEleicao(ano).toISOString().slice(0, 10) : null
    const perto = eleicao && c.dia >= new Date(Date.parse(eleicao) - 92 * 864e5).toISOString().slice(0, 10) && c.dia <= eleicao
    const vc = vencedores[chave(c.id)] || null
    // 1) valor fora do normal (erro de cadastro): compra acima de R$ 1 bi, ou item com preço unitário absurdo
    if (v >= 1e9) add('valor_errado', 'atencao', 'Valor fora do normal', `Publicado com ${reais(v)}. Para o tipo de serviço parece erro de cadastro no PNCP, mas é o número que o cidadão e os órgãos de controle veem: precisa ser corrigido e conferido.`)
    else if (vc) for (const it of (vc.itens || []).slice(0, 4)) if (it.vt > 5e8 && it.q > 100 && it.vt > 50 * Math.max(v, 1)) { add('valor_errado', 'atencao', 'Valor fora do normal', `O item ${it.n} está publicado com ${reais(it.vt)} (${Math.round(it.q).toLocaleString('pt-BR')} × ${reais(it.vu)}), muito acima do total da compra (${reais(v)}). Parece erro de digitação: precisa ser corrigido.`); break }
    // 2) shows, festas e patrocínios sem licitação; publicidade
    const direta = [8, 9].includes(c.mod)
    if (direta && FESTA.test(o)) {
      if (perto) add('show_eleicao', 'atencao', 'Show ou patrocínio perto da eleição', `Sem licitação (${c.modalidade.toLowerCase()}), publicado a menos de 3 meses da eleição de ${diaBr(eleicao)}. A Lei 9.504/97 (arts. 73 e 75) limita gastos de promoção nesse período.`)
      else add('show', 'atencao', 'Show, festa ou patrocínio sem licitação', `Contratado por ${c.modalidade.toLowerCase()}${eleicao ? ' em ano de eleição' : ''}. Pedir o público e o retorno medido.`)
    } else if (direta && PUBLI.test(o)) {
      if (perto) add('publicidade_eleicao', 'atencao', 'Publicidade perto da eleição', 'Publicidade de governo é proibida nos 3 meses antes do voto (Lei 9.504/97, art. 73, VI, b).')
      else add('publicidade', 'atencao', 'Publicidade sem licitação', 'Divulgação contratada sem disputa de preço.')
    }
    // 3) emergência
    if (c.mod === 8 && /75, ?viii$/i.test(c.amparo)) add('emergencia', 'atencao', 'Compra de emergência', 'Sem licitação, por emergência (Lei 14.133, art. 75, VIII). Só vale por até 1 ano e não pode ser renovada; emergência que se repete indica falta de planejamento.')
    // 4) licitação sem desconto
    if ([4, 5, 6, 7].includes(c.mod) && c.estimado > 1e6 && c.homologado >= 0.98 * c.estimado) add('sem_desconto', 'atencao', 'Licitação sem desconto', `Fechou em ${Math.round((c.homologado / c.estimado) * 100)}% do preço estimado.${descontoMedio != null ? ` A média das licitações foi ${descontoMedio}% de desconto.` : ''} Pode indicar pouca disputa ou preço estimado alto.`)
    // 5) ata de registro de preço gigante
    if (c.srp && v > 1e8) add('ata_gigante', 'atencao', 'Registro de preço muito grande', `Ata de ${reais(v)}. Pedir quanto de fato vai ser usado e com base em quê foi calculada a quantidade.`)
    // 6) itens comprados que chamam atenção (festa, propaganda, brinde), pela descrição do item no PNCP
    // os sinais da Mesa continuam olhando os 4 primeiros itens, como antes de ler todos (22/12)
    const chamam = ((vc && vc.itens) || []).slice(0, 4).map((it) => ({ it, tipo: itemChamaAtencao(it.d) })).filter((x) => x.tipo)
    if (chamam.length) {
      const lista = chamam.slice(0, 3).map((x) => `${x.it.d} (${reais(x.it.vt)})`).join('; ')
      const prop = chamam.some((x) => x.tipo === 'propaganda')
      if (prop && perto) add('item_propaganda_eleicao', 'atencao', 'Item de propaganda perto da eleição', `Comprou ${lista}. Material de divulgação a menos de 3 meses da eleição (Lei 9.504/97, art. 73, VI, b).`)
      else if (prop) add('item_propaganda', 'atencao', 'Item de propaganda ou brinde', `Comprou ${lista}. Pedir para que serve e quem recebe.`)
      else add('item_festa', 'atencao', 'Item de festa ou luxo', `Comprou ${lista}. Não é material do dia a dia do serviço: pedir a justificativa.`)
    }
    // 7) empresa punida
    const fornecedores = []
    for (const r of (vc && vc.res) || []) {
      const ja = fornecedores.find((f) => f.cnpj === r.cnpj)
      if (ja) { ja.valor += r.valor; continue }
      fornecedores.push({ cnpj: r.cnpj, nome: r.nome, valor: r.valor })
      // 22/12: contrato sem data (muitos do portal do Estado) compara com hoje; antes, qualquer punição antiga contava
      const diaRef = c.dia || hoje
      const sc = (sancoes[r.cnpj] || []).filter((s) => { const ini = dataBr(s.ini); const fim = dataBr(s.fim); return ini && ini <= hoje && (!fim || fim >= diaRef) })
      if (!sc.length) continue
      const noDia = sc.filter((s) => dataBr(s.ini) <= diaRef)
      const vale = noDia.some((s) => valeParaCliente(s, lugar))
      const desc = sc.slice(0, 2).map((s) => `${s.tipo.toLowerCase()} por ${s.quem} (${s.ini} a ${s.fim || 'sem prazo'})`).join('; ')
      if (vale) add('punida_vale', 'grave', 'Empresa impedida de contratar', `${r.nome}: ${desc}. A punição já valia para ${lugar.tipo === 'estado' ? 'o Governo' : 'a Prefeitura'} no dia da compra (Lei 14.133, art. 156).`)
      else add('punida_outra', 'atencao', 'Empresa punida por outro órgão', `${r.nome}: ${desc}. A punição não impede esta compra, mas é histórico ruim: conferir a entrega com cuidado.`)
    }
    const { extra: _x, ...semExtra } = c
    // dono 23/12: só os casos do portal mais gritantes; ficam aqui (o secretário vê os da pasta dele) e a tela mostra em Gastos absurdos
    const absurdo = c.origem === 'portal' || c.origem === 'pagamentos' ? sinaisMod.motivoAbsurdo(c.extra) : null
    if (absurdo) semExtra.absurdo = absurdo
    itens.push({ ...semExtra, valor: v, link: c.link || linkDe(c), categoria: comparar.categoria(c.objeto, c.sec_nome, c.area), classe: classe(c.objeto, c.sec_nome, c.area), flags: fl, fornecedores: fornecedores.slice(0, 3) })
  }
  // 8) emergência repetida e possível fracionamento (mesmo órgão, mesmo assunto)
  const STOP = new Set(['contratacao', 'emergencial', 'emergencia', 'empresa', 'especializada', 'prestacao', 'servicos', 'servico', 'continuos', 'aquisicao', 'terceirizada', 'unidades', 'termos', 'anexos', 'destinados', 'atender', 'referencia', 'conforme', 'execucao', 'material', 'materiais', 'equipamentos', 'hospitalares', 'estado', 'municipio', 'secretaria', 'complexo', 'postos', 'atividades', 'objeto', 'presente', 'necessidade', 'demanda'])
  const assunto = (t) => (sem(t).match(/[a-z]{5,}/g) || []).find((w) => !STOP.has(w)) || ''
  const grupos = new Map()
  for (const it of itens) {
    let tipo = null
    if (it.flags.some((f) => f.nome === 'Compra de emergência')) tipo = 'emerg'
    else if (it.mod === 8 && /75, ?(i|ii)$/i.test(it.amparo)) tipo = 'disp'
    if (!tipo) continue
    const k = `${tipo}|${it.sec}|${assunto(it.objeto)}`
    if (!grupos.has(k)) grupos.set(k, [])
    grupos.get(k).push(it)
  }
  for (const [k, g] of grupos) {
    if (g.length < 2) continue
    const soma = g.reduce((t, x) => t + x.valor, 0)
    if (k.startsWith('emerg')) for (const it of g) it.flags.push({ peso: PESO.emergencia_repetida, nivel: 'atencao', nome: 'Emergência repetida', texto: `${g.length} compras de emergência parecidas no mesmo órgão em 12 meses (${reais(soma)} no total). Emergência que volta é falta de planejamento.` })
    else {
      const ano = Number(g[0].dia.slice(0, 4))
      const lim = (LIMITE_DISPENSA[ano] || LIMITE_DISPENSA[2026])[/75, ?i$/i.test(g[0].amparo) ? 0 : 1]
      // dono 23/12: grave só com 3 compras ou mais e o dobro do limite somado
      if (soma > lim) for (const it of g) it.flags.push({ peso: PESO.fracionada, nivel: g.length >= portal.PICADA_FORTE.contratos && soma >= portal.PICADA_FORTE.vezes * lim ? 'grave' : 'atencao', nome: 'Possível compra picada', texto: `${g.length} dispensas parecidas no mesmo órgão somam ${reais(soma)}, acima do limite de ${reais(lim)} da dispensa por valor. Dividir para fugir da licitação é proibido (Lei 14.133, art. 75, §1º).` })
    }
  }
  // nota de risco (0 a 100) e o que acompanha cada alerta. O mesmo alerta duas vezes (ex.: 2 empresas punidas) vira um só.
  for (const it of itens) {
    const unicos = []
    for (const f of it.flags) {
      const ja = unicos.find((x) => x.nome === f.nome)
      if (ja) ja.texto = `${ja.texto} ${f.texto}`.slice(0, 900)
      else unicos.push({ ...f })
    }
    it.flags = unicos
    const soma = it.flags.reduce((t, f) => t + f.peso, 0)
    it.risco = it.flags.length ? Math.min(100, Math.round(soma + Math.min(15, Math.max(0, Math.log10(Math.max(it.valor, 1)) - 4) * 4))) : 0
    it.nivel = it.flags.some((f) => f.nivel === 'grave') ? 'grave' : it.flags.length ? 'atencao' : 'ok'
    const tx = comparar.TEXTOS[it.categoria]
    it.necessidade = { rotulo: tx.rotulo, texto: tx.texto }
    it.impacto = tx.impacto
    it.daria = it.valor < 1e9 ? equivalencias(it.valor, it.categoria, { objeto: `${it.objeto} ${it.fornecedor || ''}`, lugar }) : []
    it.flags = it.flags.map(({ peso: _p, ...f }) => f)
  }
  return itens
}

/** Resumo de um conjunto de itens (todo o cliente ou uma pasta). */
function resumir(itens, lugar = null) {
  const val = (l) => l.reduce((t, x) => t + (x.valor < 1e9 ? x.valor : 0), 0)
  const graves = itens.filter((i) => i.nivel === 'grave')
  const atencao = itens.filter((i) => i.nivel === 'atencao')
  // "dinheiro que pode esperar": shows, festas, patrocínios e publicidade sem licitação
  const adiavel = itens.filter((i) => (i.flags || []).some((f) => /^Show|^Publicidade/.test(f.nome)))
  const porAlerta = {}
  for (const i of itens) for (const f of new Set((i.flags || []).map((x) => x.nome))) { const a = (porAlerta[f] ||= { nome: f, n: 0, valor: 0 }); a.n++; a.valor += i.valor < 1e9 ? i.valor : 0 }
  const porSec = {}
  for (const i of itens) {
    const s = (porSec[i.sec] ||= { sec: i.sec, nome: i.sec_nome, area: i.area, n: 0, valor: 0, graves: 0, alertas: 0 })
    s.n++; s.valor += i.valor < 1e9 ? i.valor : 0
    if (i.nivel === 'grave') s.graves++
    if ((i.flags || []).length) s.alertas++
  }
  const vAdiavel = val(adiavel)
  return {
    compras: itens.length, valor: val(itens), graves: graves.length, atencao: atencao.length, sem_alerta: itens.length - graves.length - atencao.length,
    valor_graves: val(graves), pode_esperar: { n: adiavel.length, valor: vAdiavel, daria: equivalencias(vAdiavel, 'festa', { lugar }) },
    por_alerta: Object.values(porAlerta).sort((a, b) => b.n - a.n),
    secretarias: Object.values(porSec).filter((s) => s.alertas).sort((a, b) => b.graves - a.graves || b.alertas - a.alertas).slice(0, 40),
  }
}

/** Só o que o cargo pode ver: topo vê tudo; secretário só a pasta dele (area; sem área conhecida, o nome da secretaria). */
function recortar(pf, area, nome = '') {
  if (!pf || !Array.isArray(pf.itens)) return pf
  // contratado e pago: o chefe recebe o total; a pasta, só a parte dela (nunca a das outras)
  const { areas, ...total } = pf.dinheiro || {}
  const { curva_pastas: pastas, ...resto } = pf
  if (area === null) return pf.dinheiro ? { ...resto, dinheiro: total } : resto
  const minha = pastasMod.daPasta({ area, nome })
  const lista = (l) => (Array.isArray(l) ? l : Object.values(l || {})).filter(Boolean)
  // 22/12 (Saúde de Maceió pelo Time ADM não abria): o banco não guarda lista vazia, então item sem alerta chega sem "flags"
  const itens = pf.itens.filter((i) => i && minha(i.sec_nome, i.area)).map((i) => ({ ...i, flags: Array.isArray(i.flags) ? i.flags : [] }))
  // dono 23/12 ("Sim"): o secretário vê o Fora da curva (conta feita só com os pagamentos da pasta) e os Gastos absurdos da pasta dele
  const doOrgao = (x) => minha(x.orgao, pastasMod.pastaDoOrgao(x.orgao).area)
  const curva = pastas ? { itens: Object.values(pastas).filter((p) => p && minha(p.nome, p.area)).flatMap((p) => lista(p.itens)), fonte: (pf.curva && pf.curva.fonte) || '' } : null
  const filtro = pf.filtro ? { curva: lista(pf.filtro.curva).filter(doOrgao), absurdos: lista(pf.filtro.absurdos).filter(doOrgao) } : null
  // os gastos por tipo são do governo ou da prefeitura inteira: o secretário não vê (regra do dono: só a pasta dele)
  return { ...resto, itens, resumo: resumir(itens, pf.lugar || null), dinheiro: dinheiroDaPasta(areas, area, minha), gastos: null, filtro, curva, sem_regra: null, recorte: area } // balanço e lista sem regra: do governo inteiro, só o chefe
}

/** Contratos com o CNPJ da empresa (vencedores do PNCP e o CNPJ escrito no contrato do portal). */
function contratadasDe(compras, vencedores) {
  return compras.flatMap((c) => ((vencedores[chave(c.id)] || {}).res || []).filter((r) => /^\d{14}$/.test(String(r.cnpj || ''))).map((r) => ({ cnpj: r.cnpj, id: c.id, nome: r.nome, valor: Number(r.valor) || 0, dia: c.dia, fim: (c.vigencia || [])[1] || '' })))
}
/** Põe cada sinal do cadastro no caso de pagamentos da empresa, se houver; senão, no próprio contrato. O mesmo sinal entra uma vez só no caso. */
function juntarSinaisDasEmpresas(compras, sinais) {
  const porId = new Map(compras.map((c) => [c.id, c]))
  const pagamentos = new Map(compras.filter((c) => c.origem === 'pagamentos' && (c.extra || []).length).map((c) => [portal.chaveCredor(c.fornecedor), c]))
  let n = 0
  for (const s of sinais) {
    const c = pagamentos.get(portal.chaveCredor(s.nome)) || porId.get(s.id)
    if (!c || (c.extra || []).some((f) => f.nome === s.flag.nome)) continue
    c.extra = sinaisMod.marcarGrave([...(c.extra || []), { ...s.flag }])
    n++
  }
  return n
}

/* ---------- Coleta (roda junto da coleta diária, fonte pente_fino) ---------- */
async function coletarPenteFino(lugar, { db, inst, prazoMs = PRAZO_PADRAO, agora = Date.now() }) {
  const ate = Date.now() + prazoMs
  // 22/12 (filtro forte): só as partes do cache que a rodada usa aqui; os itens por dia, as listas e o Diário são lidos por quem usa
  const cache = {}
  await Promise.all(['meses', 'compras', 'vencedores', 'portal_pagos', 'portal_pagos_antes', 'portal_credor', 'empresas'].map(async (k) => { cache[k] = (await db.ref(`pentefino_cache/${inst}/${k}`).get()).val() }))
  const meses = cache.meses || {}
  const compras = cache.compras || {}
  const vencedores = cache.vencedores || {}
  const hoje = new Date(agora)
  let parcial = false
  // 0) Diário Oficial do Estado (dono 21/12: "inclua o Diário Oficial"; "lê o que der para ler hoje"): extratos de
  // contratos e fiscais nomeados, lidos em partes pela coleta de São Paulo. Vai PRIMEIRO, com o prazo da rodada
  // (18 min), porque no fim só sobravam 5 min (21/12: 26 edições). Compras e portal guardam o que leram e continuam.
  let dio = null
  if (lugar.tipo === 'estado' && String(lugar.codigo).slice(0, 2) === '27') {
    const cacheD = (await db.ref(`pentefino_cache/${inst}/diario`).get()).val() || {}
    const guardarDiario = (x) => db.ref(`pentefino_cache/${inst}/diario`).set(JSON.parse(JSON.stringify({ mais_nova: x.mais_nova, mais_velha_janela: x.mais_velha_janela, janela_conferida: Boolean(x.janela_conferida), historico: x.historico || null, edicoes: x.edicoes })))
    // até 20 minutos por rodada, guardando a cada 10 edições
    // 22/12: até 12 minutos, para sobrar tempo às compras e ao portal (com 18, o portal ficou sem tempo)
    dio = await diario.coletarDiario({ buscar, cache: cacheD, agora, ate: Math.min(ate, Date.now() + 12 * 60e3), salvar: guardarDiario })
    if (dio.ok) await guardarDiario(dio)
  }
  // 0b) Diário Oficial do Município (dono 22/12: "Pode, nessa ordem", primeiro o Diário de Maceió): súmulas e extratos
  // de contratos e aditivos desde 01/12/2025, lidos em partes, com até 10 minutos por rodada
  const entidade = lugar.tipo !== 'estado' ? sigpub.ENTIDADE[String(lugar.codigo)] : null
  if (entidade) {
    const cacheM = (await db.ref(`pentefino_cache/${inst}/diario_municipio`).get()).val() || {}
    const guardarDom = (x) => db.ref(`pentefino_cache/${inst}/diario_municipio`).set(JSON.parse(JSON.stringify({ dias: x.dias })))
    dio = await sigpub.coletarSigpub(entidade, { buscar, cache: cacheM, agora, ate: Math.min(ate, Date.now() + 10 * 60e3), salvar: guardarDom })
    if (dio.ok) await guardarDom(dio)
  }
  // 0c) Diário do Tribunal de Contas de Alagoas (dono 22/12: "Só o 1"): decisões sobre o cliente, até 5 minutos por rodada
  let tceL = null
  if (String(lugar.codigo).slice(0, 2) === '27') {
    const cacheT = (await db.ref(`pentefino_cache/${inst}/tce`).get()).val() || {}
    const guardarTce = (x) => db.ref(`pentefino_cache/${inst}/tce`).set(JSON.parse(JSON.stringify({ mais_nova: x.mais_nova, mais_velha: x.mais_velha || 0, edicoes: x.edicoes })))
    tceL = await tce.coletarTce(lugar, { buscar, cache: cacheT, ate: Math.min(ate, Date.now() + 5 * 60e3), salvar: guardarTce })
    if (tceL.ok) await guardarTce(tceL)
  }
  // 1) compras desde dez/2025 (histórico, dono 22/12): os 2 meses mais novos sempre de novo; os outros só se faltam
  const validos = new Set()
  for (let m = 0, total = portal.mesesDoHistorico(hoje); m < total; m++) {
    const ini = new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m, 1))
    const fim = m === 0 ? hoje : new Date(Date.UTC(hoje.getUTCFullYear(), hoje.getUTCMonth() - m + 1, 0))
    const mes = ini.toISOString().slice(0, 7)
    validos.add(mes)
    if (m >= 2 && meses[mes]) continue
    if (Date.now() > ate) { parcial = true; continue }
    const r = await comprasDoMes(lugar, ini, fim, ate)
    for (const c of r.itens) if (c.id) compras[chave(c.id)] = c
    if (r.parcial) parcial = true
    else meses[mes] = Date.now()
  }
  for (const [k, c] of Object.entries(compras)) if (!validos.has(String(c.dia).slice(0, 7))) { delete compras[k]; delete vencedores[k] }
  for (const mes of Object.keys(meses)) if (!validos.has(mes)) delete meses[mes]
  const lista = Object.values(compras)
  if (!lista.length) throw new Error(`Não achei compras ${lugar.tipo === 'estado' ? 'do Governo' : 'da Prefeitura'} no PNCP desde dezembro de 2025. O último pente-fino continua.`)
  // 2) itens e vencedores: primeiro as compras diretas e as maiores; 22/12 (dono: "de cada área") depois todas as outras,
  // e as lidas antes sem a unidade e o código do item são lidas de novo (o prazo da rodada para e a próxima continua)
  const diretas = lista.filter((c) => DIRETAS.includes(c.mod)), outras = lista.filter((c) => !DIRETAS.includes(c.mod)).sort((a, b) => valorDe(b) - valorDe(a))
  const alvo = [...diretas, ...outras.slice(0, MAIORES_COM_VENCEDOR), ...outras.slice(MAIORES_COM_VENCEDOR)]
  for (const c of alvo) {
    const ja = vencedores[chave(c.id)]
    if (ja && ja.v === VERSAO_ITENS) continue
    if (Date.now() > ate) { parcial = true; break }
    try { vencedores[chave(c.id)] = await vencedoresDe(c) } catch { parcial = true; break }
  }
  // update e não set (22/12): o set apagava o Diário e o campo do credor guardados no começo da rodada (o Diário voltou de 590 para 207 edições)
  await db.ref(`pentefino_cache/${inst}`).update(JSON.parse(JSON.stringify({ meses, compras, vencedores, gravado_em: Date.now() })))
  // 3) portal da transparência do próprio cliente (dono 21/12: "estado do estado, prefeitura da prefeitura")
  // 22/12: o portal tem no mínimo 15 minutos e lembra o campo do credor da última leitura boa
  let pt = await portal.coletarPortal(lugar, { buscar, cachePagos: cache.portal_pagos || {}, cacheAntes: cache.portal_pagos_antes || {}, credorGuardado: cache.portal_credor || '', agora, ate: Math.max(ate, Date.now() + 15 * 60e3) })
  // 22/12 (dono: "Usa meu Chrome", "vai ser assim até quando eu quiser"): o portal do Estado não aceita a conexão de
  // São Paulo; quando não abre, vale a leitura que o robô do computador do dono mandou pela entrada protegida
  if (pt && !pt.ok) {
    const doPc = await entradaPc.leituraDoComputador(db, inst).catch(() => null)
    if (doPc && doPc.todos.length) {
      const antigos = doPc.todos.filter(portal.antigoAL)
      const pagos = (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
      console.log(`[pente_fino] portal ${pt.nome}: São Paulo não abriu (${pt.motivo || pt.erro}); vale a leitura do computador do dono de ${new Date(doPc.em).toISOString()} (${doPc.todos.length} contratos, ${Object.keys(pagos).length} meses de pagamentos)`)
      pt = { nome: pt.nome, link: pt.link, tentado_em: pt.tentado_em, ok: true, contratos: doPc.todos.filter((c) => !antigos.includes(c)), antigos, pagos, parcial: false, lidos_agora: 0, campo_credor: 'nome_favorecido', pago_lido: Math.round(Object.values(pagos).reduce((t, m) => t + (m.linhas || []).reduce((a, x) => a + (x.valor || 0), 0), 0)), por_computador_em: doPc.em, motivo_sp: pt.motivo || pt.erro }
    }
  }
  if (pt && pt.ok && pt.campo_credor && pt.campo_credor !== cache.portal_credor) await db.ref(`pentefino_cache/${inst}/portal_credor`).set(pt.campo_credor)
  // portal fora do ar hoje: os pagamentos da última leitura boa e os extratos do Diário continuam valendo (o vigia mostra o erro)
  // sem nenhuma leitura boa do portal, os extratos do Diário entram sozinhos (22/12: Alagoas ficou com 0 alertas do Diário)
  const ptUso = pt && pt.ok ? pt : { ok: true, link: (pt && pt.link) || '', contratos: [], antigos: [], pagos: cache.portal_pagos || {}, sem_contratos_no_portal: true }
  // 3b) o Diário já foi lido no começo da rodada; os contratos dele entram junto com os do portal
  // contrato que já está no portal (mesmo número e mesma empresa) não entra de novo pelo Diário (Maceió tem os dois)
  const numN = (c) => { const n = String(c.numero || '').replace(/\s+/g, '').replace(/^0+/, ''); return n.includes('/') || !c.ano ? n : `${n}/${c.ano}` }
  const noPortal = new Set(((pt && pt.ok && pt.contratos) || []).map((c) => `${numN(c)}|${portal.chaveCredor(c.credor)}`))
  const doDiario = dio ? diario.contratosDoDiario(dio).filter((c) => !noPortal.has(`${numN(c)}|${portal.chaveCredor(c.credor)}`)) : []
  const portalTemContratos = Boolean(pt && pt.ok && (pt.contratos || []).length)
  if (ptUso && doDiario.length) { ptUso.contratos = [...(ptUso.contratos || []), ...doDiario]; ptUso.somar_pncp = true; ptUso.fontes_contrato = 'no portal, no Diário Oficial nem no PNCP'; if (portalTemContratos) ptUso.conferido = 'contratos de 7 anos do portal e o Diário Oficial desde dezembro de 2025 conferidos' }
  const vigiaAntes = (await db.ref(`pentefino/${inst}/portal`).get()).val()
  const vigia = portal.vigia(pt, vigiaAntes)
  const vigiaDio = dio ? diario.vigiaDiario(dio, (await db.ref(`pentefino/${inst}/diario`).get()).val()) : null
  const eleicaoMun = anoDeEleicao(hoje.getUTCFullYear(), lugar.tipo) ? diaEleicao(hoje.getUTCFullYear()).toISOString().slice(0, 10) : null
  // 3c) robô de filtro (dono 22/12: "Pode montar"; filtro forte aprovado no mesmo dia): o que o portal mostra a mais (tipo de
  // despesa, pagamentos por empresa e subelemento, contratações diretas, usos de ata e o objeto dos contratos). Roda sobre tudo
  // o que está guardado desde dez/2025 a cada rodada (rever o passado). Cada caso fica numa aba só (pente-fino-filtro.js).
  let filtro = null
  let tiposPorEmpresa = {}
  try {
    const lf = await entradaPc.leituraDoFiltro(db, inst)
    tiposPorEmpresa = (lf && lf.itens) || {}
    // compra fora da escala (dono 22/12: "30 mil rosas por R$ 1 milhão"; "Segue assim"): os itens do PNCP deste cliente,
    // comparados com os de todos os clientes (pentefino_referencia), e o que foi pago à empresa vencedora (portal_pagos)
    const proprios = filtroMod.itensDoPncp(compras, vencedores, chave)
    await db.ref(`pentefino_referencia/${inst}`).set({ em: Date.now(), itens: proprios.map((x) => [x.k, x.q, Math.round(x.vu * 100) / 100]) })
    const refs = (await db.ref('pentefino_referencia').get()).val() || {}
    const referencia = Object.values(refs).flatMap((r) => ((r && r.itens) || []).map(([k, q, vu]) => ({ k, q, vu })))
    const pagosEscala = (ptUso && ptUso.pagos) || (await db.ref(`pentefino_cache/${inst}/portal_pagos`).get()).val() || {}
    filtro = { ...filtroMod.filtrar({ ...(lf || {}), contratos: ptUso.contratos || [], pncp: { proprios, referencia, pagos: pagosEscala, chaveCredor: portal.chaveCredor } }, lugar, { agora }), ...(lf ? { lido_em: lf.em, listas: lf.listas || {} } : {}) }
    console.log(`[pente_fino] robô de filtro de ${lugar.nome}: ${filtro.absurdos.length} gastos absurdos, ${filtro.curva.length} tipos de gasto fora da curva, ${filtro.mesa.length} para a Mesa (${filtro.meses} meses de tipos, ${filtro.meses_itens} de itens, ${filtro.contratos} contratos, ${filtro.diretas} contratações diretas, ${filtro.atas} usos de ata)`)
  } catch (x) { console.log(`[pente_fino] robô de filtro de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  // 3d) sinais de coisa errada nos pagamentos (dono 23/12), por empresa: vão no caso dela na Mesa ou, sem caso lá, no Fora da curva
  const antes = (pt && pt.pagos_antes) || cache.portal_pagos_antes || {}
  if (pt && pt.pagos_antes) await db.ref(`pentefino_cache/${inst}/portal_pagos_antes`).set(JSON.parse(JSON.stringify(pt.pagos_antes)))
  let sinais = null
  try { sinais = sinaisMod.sinaisDosPagamentos(ptUso.pagos || {}, { antes, agora, chaveCredor: portal.chaveCredor }) } catch (x) { console.log(`[pente_fino] sinais dos pagamentos de ${lugar.nome} não rodaram: ${curto(x.message, 160)}`) }
  const doPortal = portal.comprasDoPortal(ptUso, lugar, { sinais: sinais && sinais.empresas, agora, eleicao: eleicaoMun, contratadosPncp: Object.values(vencedores).flatMap((v) => v.res || []), filtroMesa: filtro ? filtro.mesa : [] })
  if (pt && pt.ok && pt.pagos) await db.ref(`pentefino_cache/${inst}/portal_pagos`).set(JSON.parse(JSON.stringify(pt.pagos)))
  // 3e) cadastro das empresas contratadas (dono 23/12): nova, pequena demais, CNPJ fechado e do mesmo dono
  try {
    const contratadas = contratadasDe([...lista, ...doPortal.compras], { ...vencedores, ...doPortal.vencedores })
    const ce = await empresasMod.coletarEmpresas([...contratadas].sort((a, b) => b.valor - a.valor).map((c) => c.cnpj), { buscar, cache: cache.empresas || {}, agora, ate: Date.now() + 4 * 60e3 })
    await db.ref(`pentefino_cache/${inst}/empresas`).set(ce.empresas)
    const n = juntarSinaisDasEmpresas([...lista, ...doPortal.compras], empresasMod.sinaisDasEmpresas(contratadas, ce.empresas))
    console.log(`[pente_fino] cadastro das empresas de ${lugar.nome}: ${ce.lidos} lidas agora, ${ce.guardadas} guardadas, ${ce.nao_abriram} não abriram, ${n} sinais`)
  } catch (x) { console.log(`[pente_fino] cadastro das empresas de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  // 3f) leitura completa (dono 23/12: os gastos da saúde do Estado têm "muita coisa errada e não tá pegando"): uma vez por semana, todas
  // as empresas de cada pasta são comparadas entre si com os 13 sinais e a despesa de anos anteriores. Ela só soma casos (pente-fino-ia.js)
  try {
    const analise = require('./pente-fino-ia')
    const ditos = new Map()
    for (const c of doPortal.compras) { const k = portal.chaveCredor(c.fornecedor); if (k && (c.extra || []).length) ditos.set(k, [...(ditos.get(k) || []), ...c.extra.map((f) => `${f.nome}: ${f.texto}`)].slice(0, 4)) }
    const r = await analise.leituraDaRodada({ guardada: (await db.ref(`pentefino_analise/${inst}`).get()).val(), agora, buscar,
      dados: { pagos: ptUso.pagos || {}, itens: tiposPorEmpresa, contratos: [...(ptUso.contratos || []), ...(ptUso.antigos || [])], sinais: ditos } })
    if (r.nova) await db.ref(`pentefino_analise/${inst}`).set(JSON.parse(JSON.stringify(r.leitura)))
    if (r.erro) console.log(`[pente_fino] leitura completa de ${lugar.nome} ficou a anterior: ${r.erro}`)
    if (r.leitura) {
      const n = analise.juntarAnalise(doPortal.compras, r.leitura.casos, { sinais: (sinais && sinais.empresas) || new Map(), link: ptUso.link, em: r.leitura.em, pasta: (org) => secretariaDe({ unidadeOrgao: { nomeUnidade: org }, orgaoEntidade: { razaoSocial: org } }) })
      console.log(`[pente_fino] leitura completa de ${lugar.nome}: ${r.nova ? `nova, ${r.leitura.fichas} empresas em ${r.leitura.segundos} s, R$ ${r.leitura.reais}` : 'a da semana'}, ${r.leitura.casos.length} casos (${r.leitura.casos.filter((c) => c.nivel === 'grave').length} graves), ${n.novos} entraram e ${n.somados} somaram num caso que já existia`)
    }
  } catch (x) { console.log(`[pente_fino] leitura completa de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  // 4) empresas punidas (CEIS e CNEP do dia), só dos CNPJs que venceram
  const cnpjs = new Set(Object.values({ ...vencedores, ...doPortal.vencedores }).flatMap((v) => (v.res || []).map((r) => r.cnpj)))
  const sancoes = {}
  let semCgu = null
  try {
    for (const tipo of ['ceis', 'cnep']) {
      const d = await dataDoArquivo(tipo, buscar)
      const s = await baixarLerApagar({ fonte: `pentefino_${tipo}`, url: `${CGU}/${tipo}/${d}`, buscar, tentativas: 4, ler: (buf) => sancoesDosCnpjs(buf, cnpjs), resumo: (x) => `${Object.keys(x).length} fornecedores com sanção` })
      for (const [k, l] of Object.entries(s)) (sancoes[k] ||= []).push(...l)
    }
  } catch (x) { semCgu = `Os cadastros de empresas punidas da CGU não abriram hoje (${curto(x.message, 120)}).` }
  // 5) gastos por tipo (balanço anual no Siconfi) comparados com os pares e com o ano anterior
  let gastos = null
  try { gastos = await coletarGastos(lugar, { buscar }) } catch (x) { gastos = { erro: `O balanço anual não abriu hoje (${curto(x.message, 120)}). Fica o último.` } }
  if (gastos.erro) { const velho = (await db.ref(`pentefino/${inst}/gastos`).get()).val(); if (velho && !velho.erro) gastos = { ...velho, aviso: gastos.erro } }
  // 6) análise
  const doTce = tce.comprasDoTce(tceL, secretariaDe)
  const itens = analisar([...lista, ...doPortal.compras, ...doTce], { ...vencedores, ...doPortal.vencedores }, sancoes, lugar, { agora })
  const comAlerta = itens.filter((i) => i.flags.length).sort((a, b) => (b.nivel === 'grave') - (a.nivel === 'grave') || b.risco - a.risco || b.valor - a.valor) // grave vem primeiro
  const maiores = itens.filter((i) => !i.flags.length).sort((a, b) => b.valor - a.valor).slice(0, 40)
  const guardar = [...comAlerta.slice(0, MAX_CASOS), ...maiores].map(({ cnpj: _c, ano: _a, seq: _s, estimado: _e, homologado: _h, amparo_txt: _t, ...i }) => i)
  // 6b) Fora da curva pelo portal (mês fora do ritmo, empresa que disparou, empresa nova grande; 2 vezes e R$ 50 mil) e o
  // cruzamento do calendário (dezembro e perto da eleição). Nada se repete: a Mesa ganha das outras abas.
  const pertoDaEleicao = (mes) => {
    const ano = Number(mes.slice(0, 4)), m = Number(mes.slice(5, 7))
    if (!anoDeEleicao(ano, lugar.tipo)) return false
    const dia = diaEleicao(ano).getTime()
    return Date.UTC(ano, m - 1, 1) <= dia && Date.UTC(ano, m, 0) >= dia - 92 * 864e5
  }
  const naMesa = portal.empresasComCaso(comAlerta.map((i) => i.fornecedor))
  const contratoNaMesa = new Set(comAlerta.filter((i) => /^portal-/.test(String(i.id))).flatMap((i) => [String(i.id).slice(7), ...(i.juntos || [])]))
  let curva = null
  try {
    const dePagamentos = comAlerta.filter((i) => i.origem === 'pagamentos')
    const fc = curvaMod.foraDaCurva(ptUso.pagos || {}, dePagamentos, lugar, { agora, antes, sinais })
    curva = { ...fc, itens: curvaMod.marcarCalendario(fc.itens, pertoDaEleicao) }
  } catch (x) { console.log(`[pente_fino] fora da curva de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  // o mesmo Fora da curva refeito para cada pasta, só com os pagamentos dela (é o que o secretário recebe)
  let curvaPastas = null
  try {
    curvaPastas = pastasMod.curvaDasPastas({ pagos: ptUso.pagos || {}, antes, itensMesa: comAlerta.filter((i) => i.origem === 'pagamentos'), lugar, agora }, (l) => { const r = curvaMod.marcarCalendario(l, pertoDaEleicao); filtroMod.codigosUnicos(r); return r })
    console.log(`[pente_fino] fora da curva por pasta de ${lugar.nome}: ${Object.values(curvaPastas).reduce((t, p) => t + p.itens.length, 0)} casos em ${Object.keys(curvaPastas).length} pastas`)
  } catch (x) { console.log(`[pente_fino] fora da curva por pasta de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  let semRegra = null
  if (filtro) {
    filtro.curva = curvaMod.marcarCalendario(filtro.curva, pertoDaEleicao)
    // gasto absurdo de empresa ou contrato que já está na Mesa não se repete (fornecedor que não combina: a empresa inteira)
    filtro.absurdos = filtro.absurdos.filter((a) => !(a.contrato && contratoNaMesa.has(String(a.contrato))) && !(a.regra === 'fornecedor' && naMesa(a.credor)))
  }
  try { semRegra = portal.semRegra(ptUso, { itensMesa: itens, curva: (curva && curva.itens) || [], absurdos: (filtro && filtro.absurdos) || [] }) } catch (x) { console.log(`[pente_fino] lista sem regra de ${lugar.nome} não rodou: ${curto(x.message, 160)}`) }
  // todo caso das abas novas com código estável e único no cliente
  { const vistos = new Set(); for (const l of [filtro && filtro.absurdos, filtro && filtro.curva, filtro && filtro.mesa, curva && curva.itens, semRegra && semRegra.itens]) if (l) filtroMod.codigosUnicos(l, vistos) }
  const pf = {
    lugar: { tipo: lugar.tipo, nome: lugar.nome, uf: lugar.uf },
    resumo: resumir(itens, lugar), dinheiro: portal.dinheiroDoPortal(ptUso), itens: guardar, gastos, portal: vigia, diario: vigiaDio, tce: tceL ? diario.vigiaDiario(tceL, (await db.ref(`pentefino/${inst}/tce`).get()).val()) : null,
    regua: REGUA.map(({ id, nome, valor, fonte, nota }) => ({ id, nome, valor, fonte, nota })),
    fonte: `Portal Nacional de Contratações Públicas (PNCP), CGU (CEIS e CNEP), Tesouro Nacional (Siconfi)${vigia ? ' e ' + vigia.nome : ''}`,
    periodo: 'desde dezembro de 2025', inicio: portal.INICIO_HISTORICO, coletado_em: Date.now(),
    aviso: 'Os alertas são sinais para conferir, não acusação. Cada um diz de onde saiu. O PNCP só mostra o que o órgão publicou lá.',
    ...(semCgu ? { aviso_cgu: semCgu } : {}), ...(parcial ? { parcial: true } : {}), ...(filtro ? { filtro } : {}), ...(curva ? { curva } : {}), ...(curvaPastas ? { curva_pastas: curvaPastas } : {}), ...(semRegra ? { sem_regra: semRegra } : {}),
  }
  await db.ref(`pentefino/${inst}`).set(JSON.parse(JSON.stringify(pf)))
  // resumo no fim do registro da coleta (22/12: as linhas do portal sumiam no meio do registro)
  const porOrigem = (o) => itens.filter((i) => i.flags.length && i.origem === o).length
  { const porNome = new Map(); for (const it of comAlerta) for (const f of it.flags) porNome.set(f.nome, (porNome.get(f.nome) || 0) + 1); console.log(`[pente_fino] alertas de ${lugar.nome} por tipo: ${[...porNome].sort((a, b) => b[1] - a[1]).slice(0, 10).map(([n, k]) => `${k} ${n}`).join('; ')}`) }
  console.log(`[pente_fino] resumo ${lugar.nome}: portal ${pt ? (pt.ok ? `ok, ${Object.keys(pt.pagos || {}).length} meses de pagamentos (${Math.round(Object.values(pt.pagos || {}).reduce((t, m) => t + (m.linhas || []).reduce((a, x) => a + (x.valor || 0), 0), 0) / 1e6)} mi, ${Object.values(pt.pagos || {}).reduce((t, m) => t + (m.linhas || []).reduce((a, x) => a + (x.n || 0), 0), 0)} pagamentos), ${(pt.contratos || []).length} contratos` : `falhou (${pt.erro})${ptUso ? ', ficou a última leitura boa' : ''}`) : 'sem portal'}; alertas: ${porOrigem('pagamentos')} de despesas, ${porOrigem('portal')} de contratos do portal, ${porOrigem('diario')} do Diário, ${porOrigem('tce')} do TCE-AL, ${comAlerta.length} no total`)
  // o que vai para indicadores (todo logado lê): só a contagem, nenhum alerta
  return { valor: itens.length, unidade: 'compras conferidas', fonte: pf.fonte, rotulo: 'Pente-fino dos contratos (exclusivo, com senha)', privado: true, ...(parcial ? { parcial: true } : {}) }
}

/* ---------- Função penteFino: entrega o pente-fino só para quem pode, depois da senha ---------- */
const ORIGENS = ['https://nossotime.site', 'https://www.nossotime.site']
/** Contratado e pago da pasta: soma os órgãos dela (dado de antes de 23/12 só tem a área, sem o nome). */
function dinheiroDaPasta(areas, area, minha) {
  const l = Object.entries(areas || {}).filter(([k, x]) => x && (x.nome ? minha(x.nome, x.area) : k === area)).map(([, x]) => x)
  if (!l.length) return null
  const soma = (g, ks) => Object.fromEntries(ks.map((k) => [k, l.reduce((t, x) => t + (Number(x[g] && x[g][k]) || 0), 0)]))
  return { contratado: soma('contratado', ['n', 'valor', 'novos', 'novos_valor', 'fora']), pago: soma('pago', ['n', 'valor', 'empresas', 'orgaos']) }
}

const idOk = (x) => typeof x === 'string' && /^[\w-]{1,128}$/.test(x)
const erro = (codigo, msg) => Object.assign(new Error(msg), { codigo })

/** Quem é a pessoa no cliente: 'topo' (vê tudo), 'pasta' (secretário, só a área) ou null (não vê). */
async function cargo(db, u, inst, org) {
  // Dono 22/12: o Time ADM dentro de uma secretaria vê só a pasta dela; topo só no gabinete ou na super secretaria
  const adm = await require('./ia').admNoCliente(db, u, inst, org)
  if (adm === true) return { quem: 'topo', area: null }
  if (adm === false) {
    const nome = (await db.ref(`instituicoes/${inst}/orgaos/${org}/config/nome`).get()).val() || ''
    return { quem: 'pasta', area: areaDoOrgao(nome) || `org:${org}`, nome }
  }
  if (u.email === DONO && u.email_verified) return { quem: 'topo', area: null }
  if ((await db.ref(`timeadm_admins/${u.uid}/ativo`).get()).val() === true) return { quem: 'topo', area: null }
  if ((await db.ref(`instituicoes/${inst}/gabinete/${u.uid}`).get()).val() === true) return { quem: 'topo', area: null }
  const m = (await db.ref(`instituicoes/${inst}/orgaos/${org}/membros/${u.uid}`).get()).val()
  if (!m || m.ativo !== true) return null
  if (['prefeito', 'vice_prefeito', 'gabinete_prefeito'].includes(m.tipo)) return { quem: 'topo', area: null }
  const gov = (await db.ref(`instituicoes/${inst}/config/governanca_org`).get()).val()
  if (!['secretario', 'gabinete_secretario', 'gabinete'].includes(m.tipo)) return null
  if (gov && gov === org) return { quem: 'topo', area: null } // super secretaria: igual aos chefes
  const nome = (await db.ref(`instituicoes/${inst}/orgaos/${org}/config/nome`).get()).val() || ''
  return { quem: 'pasta', area: areaDoOrgao(nome) || `org:${org}`, nome }
}

async function tratar(req, res) {
  // robô do computador do dono (pente-fino-entrada.js): só com a chave do robô, sem a senha do app
  if (req.get('X-Robo-Chave')) {
    if (req.method !== 'POST') return res.status(405).send('')
    try {
      const r = await entradaPc.entrada(admin.database(), req.get('X-Robo-Chave'), req.body || {})
      return res.status(r.status).json(r.corpo)
    } catch (e) { console.error('penteFino entrada', e.message); return res.status(500).json({ erro: 'não gravou agora' }) }
  }
  const o = req.get('Origin') || ''
  if (ORIGENS.includes(o) || /^http:\/\/localhost:\d+$/.test(o)) res.set('Access-Control-Allow-Origin', o)
  res.set('Vary', 'Origin')
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type')
  res.set('Access-Control-Allow-Methods', 'POST')
  res.set('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') return res.status(204).send('')
  if (req.method !== 'POST') return res.status(405).send('')
  try {
    const u = await admin.auth().verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true).catch(() => null)
    if (!u) return res.status(401).json({ erro: 'Entre de novo no app.' })
    const b = req.body || {}
    if (!idOk(b.inst) || !idOk(b.org)) return res.status(400).json({ erro: 'Pedido inválido.' })
    if ((typeof b.pin !== 'string' || !/^\d{6}$/.test(b.pin)) && !u.espelho) return res.status(400).json({ erro: 'Digite os 6 números da senha.' }) // dentro da entrada pelo Time ADM, sem senha
    const db = admin.database()
    const c = await cargo(db, u, b.inst, b.org)
    if (!c) throw erro(403, 'Esta página é exclusiva. Seu acesso não abre esta página.')
    await require('./apagar').conferirSenhaDe(db, u, b.pin)
    const pf = (await db.ref(`pentefino/${b.inst}`).get()).val()
    if (!pf) return res.json({ vazio: true, quem: c.quem })
    const v = recortar(pf, c.area, c.nome)
    // dono 22/12: "Mais explicação do Nosso Time" de um contrato ou despesa, só quando o chefe pede (recorte da pasta vale)
    if (b.explicar != null) return res.json(await explicar(db, b.inst, b.org, v, String(b.explicar), Boolean(b.nova)))
    // dono 22/12: salvar gasto para monitorar e marcar caso certo ou errado, só no cliente aberto e no recorte de quem pediu
    if (b.acao != null) return res.json(await marcas.acao(db, { u, inst: b.inst, org: b.org, quem: c.quem, v }, b))
    return mandar(req, res, { ...v, quem: c.quem, area: c.quem === 'pasta' ? c.area : null, ...(await marcas.lerDoCliente(db, b.inst, { quem: c.quem, uid: u.uid, v })) })
  } catch (e) {
    if (!e.codigo) console.error('penteFino', e.message)
    return res.status(e.codigo || 500).json({ erro: e.codigo ? e.message : 'Não deu para abrir agora. Tente de novo em instantes.', ...(e.semPin ? { codigo: 'sem-pin' } : {}) })
  }
}
/**
 * Dono 22/12: "em cada cartão... mais explicação do Nosso Time, isso vai ser a ia que vai fazer". Os alertas continuam
 * vindo das regras; a explicação só explica o que já está no item, nunca acusa sozinha. Só roda quando o chefe pede,
 * gasta do limite mensal do cliente (ia.js comLimite) e fica guardada no dia (pentefino_explicacoes, fechado no banco).
 */
const chaveExplicacao = (k) => String(k).replace(/[./#$[\]\s]/g, '_').slice(0, 120)
function textoParaExplicar(v, k) {
  const it = (v.itens || []).find((i) => i.id === k)
  if (it) {
    const tipo = it.origem === 'pagamentos' ? 'despesa (pagamentos do ano a uma empresa)' : 'contrato ou compra'
    return { tipo, dados: { objeto: it.objeto, secretaria: it.sec_nome, modalidade: it.modalidade, valor: it.valor, data: it.dia, fornecedor: it.fornecedor || (it.fornecedores || []).map((f) => f.nome).join(', '),
      vigencia: it.vigencia, fiscal: it.fiscal, nota_de_risco: it.risco, nivel: it.nivel, alertas: (it.flags || []).map((f) => `${f.nome}: ${f.texto}`),
      pagamentos: it.pagamentos, orgaos_que_pagaram: it.orgaos, contratado_publicado: it.contratado, e_necessario: it.necessidade, impacto: it.impacto,
      com_esse_dinheiro: (it.daria || []).map((e) => ({ quanto: e.n, o_que: e.n === 1 ? e.um : e.nome, conta: e.nota, fonte: e.fonte, aproximado: !!e.aprox })), fonte: it.origem === 'tce' ? 'Diário Oficial do Tribunal de Contas de Alagoas (TCE-AL)' : it.origem === 'diario' ? (v.diario && v.diario.fonte_nome) || 'Diário Oficial' : it.origem === 'pagamentos' ? 'portal da transparência (pagamentos)' : it.origem === 'portal' ? 'portal da transparência (contratos)' : 'PNCP' }, link: it.link || '' }
  }
  const g = String(k).startsWith('g:') && v.gastos ? (v.gastos.itens || []).find((x) => 'g:' + x.elemento === k) : null
  if (g) return { tipo: 'tipo de gasto do ano (balanço)', dados: { tipo_de_gasto: g.nome, nome_oficial: g.nome_oficial, valor: g.valor, por_habitante: g.por_habitante, comum_entre_os_pares: g.mediana, posicao: g.posicao, de: g.de, variacao_1_ano: g.variacao, sinais: g.sinais, explica: g.explica, ano: v.gastos.ano, comparado_com: v.gastos.grupo }, link: '' }
  return null
}
async function explicar(db, inst, org, v, k, nova) {
  const alvo = textoParaExplicar(v, k)
  if (!alvo) throw erro(404, 'Este item não está mais no pente-fino de hoje.')
  const ref = db.ref(`pentefino_explicacoes/${inst}/${chaveExplicacao(k)}`)
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
  const antes = (await ref.get()).val()
  if (antes && antes.dia === hoje && !nova) return { explicacao: antes.explicacao, em: antes.em, link: alvo.link }
  const ia = require('./ia')
  const prompt = `Você é o analista do Nosso Time, sistema de gestão pública. Explique para o chefe (governador, prefeito ou secretário), em português simples e direto, este ${alvo.tipo} que o pente-fino separou.
Regras: use só os dados abaixo; não invente número, nome, lei ou fato; quando faltar dado, diga o que falta. Um alerta é um ponto para conferir, nunca prova de irregularidade: não acuse ninguém. Não fale de inteligência artificial.
Se falar do que daria para fazer com o dinheiro, use só a lista com_esse_dinheiro (cada item já tem a conta e a fonte) e pense na economia, não em mais despesa: nunca sugira comprar ou construir algo que precise de equipe, combustível ou manutenção sem dizer quanto custa manter e por quanto tempo; prefira o que é gasto de uma vez e economiza ou zera fila, primeiro na mesma área do contrato. Diga "aproximado" quando o item for aproximado. Fale como gente, sem frase pronta.
Responda só com JSON, sem texto fora dele, neste formato:
{"resumo":"2 frases: o que é e por que vale olhar","o_que_e":"o objeto sem juridiquês","quem_recebe":"quem recebeu e quanto","por_que_atencao":["um item por alerta, com a regra em palavras simples"],"comparacao":"comparado com o normal, só se os dados permitirem; senão diga que não dá para comparar","o_que_pedir":["3 a 5 perguntas para a secretaria responder"],"o_que_fazer":[{"quem":"quem deve agir","oque":"ação concreta","ate":"prazo sugerido"}],"falta_saber":["o que os dados não mostram"]}
Dados: ${JSON.stringify(alvo.dados)}`
  const r = await ia.comLimite(inst, prompt, 1400, true, { org, parte: 'analise' })
  const e = ia.lerJson(r.texto)
  if (!e || typeof e !== 'object') throw erro(502, 'Não foi possível explicar agora. Tente de novo em instantes.')
  const em = Date.now()
  await ref.set(JSON.parse(JSON.stringify({ dia: hoje, em, explicacao: e })))
  return { explicacao: e, em, link: alvo.link }
}

functions.http('penteFino', tratar)

module.exports = { mandar, MAX_CASOS, contratadasDe, juntarSinaisDasEmpresas, explicar, textoParaExplicar, coletarPenteFino, analisar, resumir, recortar, sancoesDosCnpjs, valeParaCliente, classe, equivalencias, diaEleicao, anoDeEleicao, cargo, tratar, REGUA, _paraTeste }
