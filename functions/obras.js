/*
 * Item 2 da varredura de dados públicos (dono aprovou em 16/12): obras com dinheiro federal na cidade (ou no estado),
 * com as paradas e inacabadas em destaque. Fonte: Obrasgov.br (Ministério da Gestão), cadastro integrado de projetos de
 * investimento (CIPI), API pública sem chave (documentação conferida em 16/12/2026: api-publica.obrasgov.gestao.gov.br/obras,
 * openapi sem "securitySchemes").
 *   /projeto-investimento?uf_principal=AL   nome, situação (Cadastrada, Em execução, Paralisada, Inacabada, Concluída,
 *                                            Cancelada), espécie, datas previstas e efetivas, repassador, tomador, executor,
 *                                            valor previsto por fonte, eixo/tipo/subtipo, pontos no mapa
 *   /geometria?sg_uf=AL                      em qual cidade (cod_ibge) fica cada projeto
 *   /execucao-fisica?id_projeto_investimento  % da obra feito, data da última atualização e motivos (paralisação)
 * Paginação: pagina e tamanho_da_pagina (até 200); resposta { data, total_pages, total_items, page_number, page_size }.
 *
 * Prefeitura: os projetos que ficam na cidade (mapa) ou que a própria prefeitura toma ou executa (CNPJ do ente).
 * Governo do Estado: todos os projetos do estado, com o resumo de cada cidade.
 * Separado por área (regra do dono: dado que não vem por área ganha um robô que separa): Saúde, Educação, Assistência,
 * Esporte, Saneamento, Habitação, Transporte e mobilidade, Urbanismo e Outras, pelo eixo/tipo, pelo nome e por quem repassou.
 * Travas (regra do Bloco 1: o último dado bom fica): API fora do ar, formato mudado ou nenhuma obra no estado = erro claro.
 */
const API = 'https://api-publica.obrasgov.gestao.gov.br/obras'
const LINK = 'https://www.gov.br/obrasgov/pt-br'
const POR_PAGINA = 200
const ESPACO_MS = 150
const ABERTAS = new Set(['Em execução', 'Paralisada', 'Inacabada', 'Cadastrada'])
const PARADAS = new Set(['Paralisada', 'Inacabada'])
const MAX_LISTA = 600

let buscar = (url, op) => fetch(url, op)
let esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))
let hoje = () => new Date()
/** Só para os testes: troca a internet e o relógio por versões falsas. */
function _paraTeste({ fetch: f, espera: e, agora } = {}) { if (f) buscar = f; if (e) esperar = e; if (agora) hoje = () => new Date(agora) }

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const soNum = (t) => String(t || '').replace(/\D/g, '')
const num = (v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/\./g, '').replace(',', '.')); return Number.isFinite(n) ? n : 0 }
/** 17/12 (dono: "Pode consertar"): o Obrasgov às vezes manda a coordenada como texto ("-35,7353", com espaço, com grau
 * ou quebrada). Number() dava NaN e o banco recusava a obra inteira ("value argument contains NaN"). Agora a coordenada
 * só entra se for um número de verdade dentro do Brasil; senão a obra fica sem ponto no mapa e o resto da coleta segue. */
const BRASIL = { lat: [-34, 6], lng: [-74.5, -28] }
function coord(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  const m = String(v ?? '').trim().match(/^-?\d{1,3}(?:[.,]\d+)?/)
  if (!m) return null
  const n = Number(m[0].replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
const dentro = (n, [a, b]) => n != null && n >= a && n <= b && n !== 0
function pontoDaObra(pins) {
  for (const x of pins || []) {
    if (!x) continue
    const lat = coord(x.latitude), lng = coord(x.longitude)
    if (dentro(lat, BRASIL.lat) && dentro(lng, BRASIL.lng)) return { lat, lng }
    if (dentro(lng, BRASIL.lat) && dentro(lat, BRASIL.lng)) return { lat: lng, lng: lat } // vieram trocadas
  }
  return null
}

async function pedir(caminho, params, tentativas = 3) {
  const url = `${API}${caminho}?${new URLSearchParams(params)}`
  for (let k = 1; ; k++) {
    await esperar(ESPACO_MS)
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.status === 429 || r.status >= 500) throw new Error(`Obrasgov respondeu ${r.status}`)
      if (!r.ok) throw Object.assign(new Error(`Obrasgov respondeu ${r.status}`), { final: true })
      const j = await r.json()
      if (Array.isArray(j)) return { data: j, total_pages: 1 }
      if (!j || !Array.isArray(j.data)) throw Object.assign(new Error('O Obrasgov mudou o formato da resposta (sem a lista "data")'), { final: true })
      return j
    } catch (x) {
      if (x.final || k >= tentativas) throw x
      await esperar(2000 * k)
    }
  }
}
/** Todas as páginas de uma consulta (até o prazo). */
async function todas(caminho, params, prazo) {
  const out = []
  for (let pagina = 1; ; pagina++) {
    const j = await pedir(caminho, { ...params, pagina, tamanho_da_pagina: POR_PAGINA })
    out.push(...j.data)
    const total = Number(j.total_pages) || 1
    if (pagina >= total || !j.data.length) return { itens: out, completo: true }
    if (Date.now() > prazo) return { itens: out, completo: false }
  }
}

/** Área da obra pelo eixo/tipo, pelo nome e por quem repassou (robô que separa por área). */
function areaDaObra(p) {
  // primeiro o que a obra é (nome, descrição, eixo/tipo); quem repassou só desempata (o FNDE também paga quadra e esgoto escolar)
  const oQue = sem([p.desc_nome, p.desc_projeto, p.desc_funcao_social, ...(p.eixos_tipos || []).flatMap((e) => [e.eixo, e.tipo, e.subtipo])].join(' | '))
  const quem = sem((p.repassadores || []).map((r) => r.organizacao_repassador).join(' | '))
  return areaDoTexto(oQue) || areaDoTexto(quem) || 'outros'
}
function areaDoTexto(t) {
  if (!t) return null
  if (/saude|hospital|\bubs\b|unidade basica|\bupa\b|policlinica|\bcaps\b|fundo nacional de saude/.test(t)) return 'saude'
  if (/escola|creche|educa|ensino|\bfnde\b|proinfancia|universidade|instituto federal/.test(t)) return 'educacao'
  if (/\bcras\b|\bcreas\b|assistencia social|centro pop|desenvolvimento social/.test(t)) return 'assistencia-social'
  if (/saneamento|esgot|abastecimento de agua|agua potavel|residuos|aterro|drenagem|adutora|barragem|cisterna/.test(t)) return 'saneamento'
  if (/esporte|ginasio|quadra|campo de futebol|estadio/.test(t)) return 'desporto-e-lazer'
  if (/habitac|moradia|minha casa|unidades habitacionais/.test(t)) return 'habitacao'
  if (/rodovia|estrada|ponte|viaduto|mobilidade|transporte|\bvlt\b|onibus|aeroporto|porto|\bdnit\b/.test(t)) return 'transporte'
  if (/paviment|urbaniz|calcad|praca|orla|iluminacao|encosta|contencao/.test(t)) return 'urbanismo'
  if (/seguranca|delegacia|presidio|policia|bombeiro/.test(t)) return 'seguranca-publica'
  return null
}
const NOME_AREA = { saude: 'Saúde', educacao: 'Educação', 'assistencia-social': 'Assistência Social', 'desporto-e-lazer': 'Esporte e Lazer', saneamento: 'Saneamento',
  habitacao: 'Habitação', transporte: 'Transporte e mobilidade', urbanismo: 'Infraestrutura e Urbanismo', 'seguranca-publica': 'Segurança Pública', outros: 'Outras áreas' }

/** Dono 23/12 (20h11): para o Governo do Estado, obra federal com um município só vira alerta quando tem relação com o Estado:
 *  dinheiro do Estado nela, ou o próprio Estado repassa, recebe ou executa. Sem isso ela fica só nos Dados públicos. */
const { doGoverno, ehDoMunicipio } = require('./federal')
function temEstado(p) {
  return [...(p.repassadores || []).map((r) => r.organizacao_repassador), ...(p.tomadores || []).map((r) => r.organizacao_tomador),
    ...(p.executores || []).map((r) => r.organizacao_executor), ...(p.investimentos_previstos || []).map((i) => i.desc_nome_fonte_recurso)].some((n) => doGoverno(n) || /^estadual$/i.test(String(n || '').trim()))
}
/** Dono 24/12: na prefeitura, obra que outro governo recebe e executa (Estado, universidade, DNIT) não é aviso do prefeito.
 *  Sem o nome de quem recebe ou executa não dá para dizer que é de fora: ela continua com a prefeitura. */
function deFora(p, lugar) {
  const quem = [...(p.tomadores || []).map((r) => r.organizacao_tomador), ...(p.executores || []).map((r) => r.organizacao_executor)].filter(Boolean)
  const daCidade = (n) => ehDoMunicipio(n) || sem(n) === sem(lugar.nome)
  return quem.length > 0 && !quem.some(daCidade)
}

/** Uma obra pronta para a tela. cidades = nomes das cidades do mapa; ex = execução física (pode faltar). */
function montarObra(p, cidades, ex, lugar) {
  const valor = (p.investimentos_previstos || []).reduce((t, i) => t + num(i.vl_investimento_previsto), 0)
  const fim = p.dt_final_efetiva || p.dt_final_prevista || null
  const agora = hoje().toISOString().slice(0, 10)
  const atrasada = ABERTAS.has(p.situacao) && p.situacao !== 'Cadastrada' && !!p.dt_final_prevista && p.dt_final_prevista.slice(0, 10) < agora
  const pin = pontoDaObra(p.pins)
  const o = {
    id: String(p.id_projeto_investimento), nome: String(p.desc_nome || 'Obra sem nome').trim().slice(0, 200), situacao: p.situacao || 'Sem situação',
    especie: p.especie_intervencao || '', area: areaDaObra(p), valor,
    fontes: [...new Set((p.investimentos_previstos || []).map((i) => i.desc_nome_fonte_recurso).filter(Boolean))].slice(0, 4),
    repassador: (p.repassadores || []).map((r) => r.organizacao_repassador).filter(Boolean).slice(0, 2).join(', '),
    tomador: (p.tomadores || []).map((r) => r.organizacao_tomador).filter(Boolean).slice(0, 2).join(', '),
    executor: (p.executores || []).map((r) => r.organizacao_executor).filter(Boolean).slice(0, 2).join(', '),
    inicio: (p.dt_inicial_efetiva || p.dt_inicial_prevista || '').slice(0, 10) || null, fim_previsto: (p.dt_final_prevista || '').slice(0, 10) || null,
    fim_efetivo: (p.dt_final_efetiva || '').slice(0, 10) || null, atrasada, cidades: cidades.slice(0, 5),
    populacao: num(p.populacao_beneficiada) || null, empregos: num(p.qtd_empregos_gerados) || null,
    ...(temEstado(p) ? { do_estado: true } : {}), ...(lugar && lugar.tipo !== 'estado' && deFora(p, lugar) ? { de_fora: true } : {}), ...(pin || {}),
  }
  if (!fim) delete o.fim_efetivo
  if (ex) {
    o.percentual = ex.percentual_execucao_fisica != null ? Math.max(0, Math.min(100, num(ex.percentual_execucao_fisica))) : null
    o.atualizado = (ex.dt_atualizacao_execucao || ex.dt_cadastro_execucao || '').slice(0, 10) || null
    const m = (ex.motivos || []).map((x) => x.descricao_motivo).filter(Boolean)
    if (m.length) o.motivos = m.slice(0, 4)
  }
  return o
}

function somar(obras) {
  const s = { quantas: obras.length, valor: 0, por_situacao: {}, por_area: {} }
  for (const o of obras) {
    s.valor += o.valor
    const a = (s.por_situacao[o.situacao] ||= { quantas: 0, valor: 0 }); a.quantas++; a.valor += o.valor
    const b = (s.por_area[o.area] ||= { nome: NOME_AREA[o.area], quantas: 0, valor: 0, paradas: 0 }); b.quantas++; b.valor += o.valor; if (PARADAS.has(o.situacao)) b.paradas++
  }
  s.paradas = obras.filter((o) => PARADAS.has(o.situacao)).length
  s.valor_parado = obras.filter((o) => PARADAS.has(o.situacao)).reduce((t, o) => t + o.valor, 0)
  s.atrasadas = obras.filter((o) => o.atrasada).length
  s.em_execucao = (s.por_situacao['Em execução'] || {}).quantas || 0
  return s
}
/** Só as obras paradas do próprio governo (é o que chama a atenção do chefe), no todo e por área. */
function paradasMinhas(obras, estado) {
  const l = obras.filter((o) => PARADAS.has(o.situacao) && (estado ? o.do_estado : !o.de_fora)), por = {}
  for (const o of l) por[o.area] = (por[o.area] || 0) + 1
  return { paradas_minhas: l.length, paradas_minhas_area: por }
}
/** Ordem da lista: paradas primeiro, depois atrasadas, em execução, a começar, concluídas; dentro, o maior valor primeiro. */
const PESO = { Paralisada: 0, Inacabada: 1, 'Em execução': 3, Cadastrada: 4, 'Concluída': 5, Cancelada: 6 }
const ordem = (a, b) => ((PESO[a.situacao] ?? 7) + (a.atrasada ? -0.5 : 0)) - ((PESO[b.situacao] ?? 7) + (b.atrasada ? -0.5 : 0)) || b.valor - a.valor

/**
 * lugar = { tipo: 'municipio' | 'estado', codigo, nome, uf }. cnpjEnte = CNPJ da prefeitura/estado (Tesouro), para achar
 * projetos sem ponto no mapa que o próprio cliente toma ou executa. antigo = dado salvo (para os avisos de obra que parou).
 */
async function coletarObras(lugar, { cnpjEnte, prazoMs = 6 * 60e3 } = {}) {
  const uf = String(lugar.uf || '').toUpperCase()
  if (!/^[A-Z]{2}$/.test(uf)) throw new Error('Sem estado para buscar as obras no Obrasgov')
  const prazo = Date.now() + prazoMs
  const [proj, geo] = await Promise.all([todas('/projeto-investimento', { uf_principal: uf }, prazo), todas('/geometria', { sg_uf: uf }, prazo)])
  if (!proj.itens.length) throw new Error(`O Obrasgov não trouxe nenhuma obra de ${uf}`)
  if (proj.itens[0] && proj.itens[0].id_projeto_investimento === undefined) throw new Error('O Obrasgov mudou o formato (sem id_projeto_investimento)')
  // em quais cidades fica cada projeto
  const cidadesDe = new Map()
  for (const g of geo.itens) {
    if (!g || !g.id_projeto_investimento) continue
    const l = cidadesDe.get(String(g.id_projeto_investimento)) || []
    if (g.cod_ibge && !l.some((c) => c.codigo === String(g.cod_ibge))) l.push({ codigo: String(g.cod_ibge), nome: g.no_municipio || '' })
    cidadesDe.set(String(g.id_projeto_investimento), l)
  }
  const cnpj = soNum(cnpjEnte).slice(0, 8)
  const doCliente = (p) => {
    if (lugar.tipo === 'estado') return true
    const cs = cidadesDe.get(String(p.id_projeto_investimento)) || []
    if (cs.some((c) => c.codigo.slice(0, 6) === String(lugar.codigo).slice(0, 6))) return true
    // sem ponto no mapa: a prefeitura é a tomadora ou a executora
    return !!cnpj && [...(p.tomadores || []).map((t) => t.cnpj_tomador), ...(p.executores || []).map((e) => e.cnpj_executor)].some((c) => soNum(c).slice(0, 8) === cnpj)
  }
  const meus = proj.itens.filter(doCliente)
  // % feito só das obras que ainda andam (as concluídas e canceladas não precisam)
  const exec = new Map()
  let semExec = 0
  for (const p of meus.filter((x) => ABERTAS.has(x.situacao) && x.situacao !== 'Cadastrada').sort((a, b) => (PARADAS.has(b.situacao) ? 1 : 0) - (PARADAS.has(a.situacao) ? 1 : 0))) {
    if (Date.now() > prazo) { semExec++; continue }
    try {
      const j = await pedir('/execucao-fisica', { id_projeto_investimento: p.id_projeto_investimento, tamanho_da_pagina: 50 }, 2)
      const ult = j.data.slice().sort((a, b) => String(b.dt_atualizacao_execucao || b.dt_cadastro_execucao || '').localeCompare(String(a.dt_atualizacao_execucao || a.dt_cadastro_execucao || '')))[0]
      if (ult) exec.set(String(p.id_projeto_investimento), ult)
    } catch { semExec++ }
  }
  const obras = meus.map((p) => montarObra(p, (cidadesDe.get(String(p.id_projeto_investimento)) || []).map((c) => c.nome).filter(Boolean), exec.get(String(p.id_projeto_investimento)), lugar)).sort(ordem)
  const out = {
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    valor: obras.length, unidade: obras.length === 1 ? 'obra' : 'obras', total: { ...somar(obras), ...paradasMinhas(obras, lugar.tipo === 'estado') },
    obras: obras.slice(0, MAX_LISTA), cortadas: Math.max(0, obras.length - MAX_LISTA),
    fonte: 'Obrasgov.br (Ministério da Gestão)', link: LINK,
    aviso: 'Só obras com dinheiro federal cadastradas no Obrasgov.br. O valor é o investimento previsto. A situação e o % feito são os que o responsável informou ao governo federal.',
  }
  if (!proj.completo || !geo.completo || semExec) out.parcial = true
  if (lugar.tipo === 'estado') {
    const porCidade = new Map()
    for (const o of obras) for (const c of o.cidades) {
      const s = porCidade.get(c) || { nome: c, quantas: 0, valor: 0, paradas: 0 }
      s.quantas++; s.valor += o.valor; if (PARADAS.has(o.situacao)) s.paradas++
      porCidade.set(c, s)
    }
    out.cidades = [...porCidade.values()].sort((a, b) => b.paradas - a.paradas || b.valor - a.valor)
  }
  return out
}

module.exports = { coletarObras, temEstado, deFora, paradasMinhas, areaDaObra, montarObra, pontoDaObra, somar, NOME_AREA, PARADAS, LINK, _paraTeste }
