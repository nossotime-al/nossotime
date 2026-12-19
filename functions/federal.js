/*
 * Recursos federais (pedido do dono 11/12): o dinheiro da União que chega à cidade (prefeitura) ou ao estado (governo),
 * separado por assunto como a Saúde: Emendas, Transferências por ministério (Saúde, Educação, Assistência Social, outras),
 * Convênios e Benefícios federais. Fonte única: API do Portal da Transparência (CGU), com a mesma chave do segredo
 * PORTAL_TRANSPARENCIA_CHAVE (nunca no código: os repositórios são públicos).
 *
 * Governo do Estado: cada assunto traz o que foi para o próprio Estado e, separado, para cada cidade do estado.
 *
 * Travas contra erro (regra do Bloco 1: o último dado bom nunca é apagado):
 *  - se o Portal devolver registros mas todos com valor zero, o formato mudou: a fonte falha e o dado antigo fica;
 *  - cada fonte tem um prazo (padrão 150 s). Passou do prazo, para e grava o que já tem, marcado "parcial";
 *    os meses e as cidades já lidos ficam guardados e a próxima rodada continua de onde parou;
 *  - o Portal aceita 400 consultas por minuto de dia: este arquivo faz no máximo uma a cada 350 ms (171 por minuto),
 *    para sobrar folga às outras fontes que usam a mesma chave (emendas antigas e CadÚnico).
 *
 * Ligação no motor (functions/coleta.js), depois do conserto da coleta: ver FONTES_FEDERAIS no fim deste arquivo.
 */
const PORTAL = 'https://api.portaldatransparencia.gov.br/api-de-dados'
const IBGE = 'https://servicodados.ibge.gov.br/api'
const ESPACO_MS = 350
const PRAZO_PADRAO = 150000

let buscar = (url, op) => fetch(url, op)
let esperaReal = (ms) => new Promise((ok) => setTimeout(ok, ms))
/** Só para os testes: troca a internet e o relógio por versões falsas. */
function _paraTeste({ fetch: f, espera: e } = {}) { if (f) buscar = f; if (e) esperaReal = e; ultima = 0 }

let ultima = 0
async function vez() {
  const agora = Date.now()
  const esperar = Math.max(0, ultima + ESPACO_MS - agora)
  ultima = agora + esperar
  if (esperar) await esperaReal(esperar)
}

const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
const titulo = (t) => String(t || '').toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos|E)\s/g, (m) => m.toLowerCase())
/** Nome que vira chave no Realtime Database: troca . e / por sinais parecidos e tira # $ [ ] (o banco recusa esses). */
const chaveSegura = (t) => (String(t).replace(/\./g, '\u2024').replace(/\//g, '\u2215').replace(/[#$[\]\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200)) || 'Outros'
/** "1.234.567,89", "1234567.89" ou número → 1234567.89 */
function valor(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const t = String(v || '').replace(/[^\d,.-]/g, '')
  const n = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t)
  return Number.isFinite(n) ? n : 0
}
/** Primeiro valor que existe entre vários caminhos ("a.b.c"). O Portal muda nomes de campo de um endpoint para outro. */
function pega(o, ...caminhos) {
  for (const c of caminhos) {
    const v = c.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o)
    if (v != null && v !== '') return v
  }
  return undefined
}
/** Texto de um campo que pode vir como texto ou como objeto { descricao | nome | ... }. */
function txt(v) {
  if (v == null) return ''
  if (typeof v !== 'object') return String(v).trim()
  return String(v.descricao || v.nome || v.descricaoFuncao || v.descricaoSubfuncao || v.nomeIBGE || v.sigla || v.codigo || '').trim()
}
/** "2025-03-31", "31/03/2025" ou "2025-03-31T00:00:00" → "2025-03-31" (ou ""). */
function diaIso(v) {
  const t = String(v || '').trim()
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
  return m ? `${m[3]}-${m[2]}-${m[1]}` : ''
}
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const mesRotulo = (m) => `${MES[Number(String(m).slice(4)) - 1]} de ${String(m).slice(0, 4)}`
/** Meses AAAAMM, do mais novo para o mais velho, começando `pular` meses antes do atual. */
function mesesAtras(n, pular = 0, hoje = new Date()) {
  const out = []
  for (let i = pular; i < pular + n; i++) {
    const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1)
    out.push(`${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

const UFS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }

/* ------------------------------------------------------------------ Portal */
function chave() {
  const c = process.env.PORTAL_TRANSPARENCIA_CHAVE
  if (!c) throw new Error('Falta a chave do Portal da Transparência (segredo PORTAL_TRANSPARENCIA_CHAVE).')
  return c
}
class SemEndpoint extends Error {}
/** Uma consulta ao Portal. Devolve a lista (array). 401/403 = chave recusada; 404 = consulta não existe no Portal. */
async function portal(caminho, params) {
  const url = `${PORTAL}/${caminho}?${new URLSearchParams(params)}`
  for (let i = 0; i < 3; i++) {
    await vez()
    const r = await buscar(url, { headers: { Accept: 'application/json', 'chave-api-dados': chave() }, signal: AbortSignal.timeout(30000) }).catch(() => null)
    if (r && r.ok) { const j = await r.json().catch(() => null); if (Array.isArray(j)) return j; if (j && Array.isArray(j.dados)) return j.dados; return [] }
    if (r && (r.status === 401 || r.status === 403)) throw new Error('O Portal recusou a chave (confira o segredo PORTAL_TRANSPARENCIA_CHAVE).')
    if (r && r.status === 404) throw new SemEndpoint(`O Portal não tem a consulta ${caminho}.`)
    await esperaReal(r && r.status === 429 ? 15000 : 4000 * (i + 1))
  }
  throw new Error('Portal da Transparência fora do ar.')
}
/** Todas as páginas (15 por página), até `max` páginas ou até o prazo. */
async function paginas(caminho, params, { max = 40, ate = Infinity } = {}) {
  const itens = []
  for (let p = 1; p <= max; p++) {
    if (Date.now() > ate) return { itens, completo: false }
    const l = await portal(caminho, { ...params, pagina: p })
    itens.push(...l)
    if (l.length < 15) return { itens, completo: true }
  }
  return { itens, completo: false }
}

/* ------------------------------------------------------------------ cidades do estado (IBGE) */
let cacheCidades = {}
async function cidadesDaUf(uf) {
  if (cacheCidades[uf]) return cacheCidades[uf]
  for (let i = 0; i < 3; i++) {
    const r = await buscar(`${IBGE}/v1/localidades/estados/${uf}/municipios`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }).catch(() => null)
    if (r && r.ok) {
      const l = await r.json().catch(() => [])
      if (Array.isArray(l) && l.length) return (cacheCidades[uf] = l.map((m) => ({ codigo: String(m.id), nome: m.nome })))
    }
    await esperaReal(3000)
  }
  throw new Error('IBGE fora do ar (lista de cidades do estado).')
}
/** Acha a cidade de um registro: código IBGE do próprio registro ou nome da cidade. */
function cidadeDe(reg, cidades, ...caminhosCodigo) {
  const cod = String(pega(reg, ...caminhosCodigo) || '').replace(/\D/g, '')
  if (cod.length >= 6) { const c = cidades.find((x) => x.codigo === cod || x.codigo.slice(0, 6) === cod.slice(0, 6)); if (c) return c }
  return null
}

/* ------------------------------------------------------------------ ministérios (assuntos) */
const MINISTERIOS = {
  saude: { nome: 'Saúde', origem: 'Ministério da Saúde', area: 'saude', area_nome: 'Saúde' },
  educacao: { nome: 'Educação', origem: 'Ministério da Educação (MEC/FNDE)', area: 'educacao', area_nome: 'Educação' },
  assistencia: { nome: 'Assistência Social', origem: 'Ministério do Desenvolvimento e Assistência Social', area: 'assistencia-social', area_nome: 'Assistência Social' },
  outras: { nome: 'Outros repasses', origem: 'Governo Federal', area: 'todas', area_nome: 'Todas as áreas' },
}
/** Assunto de um registro: pelo órgão (ministério) e, se não der, pela função de governo (10 Saúde, 12 Educação, 08 Assistência). */
function ministerioDe(reg) {
  const org = sem([txt(pega(reg, 'orgaoSuperior', 'orgaoMaximo')), txt(pega(reg, 'orgao', 'orgaoVinculado', 'unidadeGestora'))].join(' '))
  if (/\bsaude\b|fundo nacional de saude/.test(org)) return 'saude'
  if (/educacao|fnde|fundeb/.test(org)) return 'educacao'
  // "cidadania" só o antigo Ministério da Cidadania; o de Direitos Humanos e Cidadania não é Assistência Social (12/12)
  if (/assistencia social|desenvolvimento social|desenvolvimento e assistencia|ministerio da cidadania|fundo nacional de assistencia|\bfnas\b/.test(org)) return 'assistencia'
  const fn = pega(reg, 'funcao.codigo', 'codigoFuncao')
  const fnome = sem(txt(pega(reg, 'funcao', 'nomeFuncao')))
  if (String(fn) === '10' || fnome === 'saude') return 'saude'
  if (String(fn) === '12' || fnome === 'educacao') return 'educacao'
  if (String(fn) === '8' || String(fn) === '08' || fnome === 'assistencia social') return 'assistencia'
  return 'outras'
}
/** Registro do próprio Estado (não de uma cidade): favorecido estadual ou sem cidade. */
const ehDoEstado = (nome) => /\bestado\b|estadual|governo do|secretaria de estado/.test(sem(nome))
/** Registro da própria prefeitura: município, prefeitura, secretaria ou fundo municipal (não ONG, universidade ou consórcio).
 *  Dono 12/12: "não quero saber de outras informações a não ser dos clientes". */
const ehDoMunicipio = (nome) => /\bmunicipio\b|prefeitura|\bmunicipal\b/.test(sem(nome))
/** Entidade privada (associação, instituto, fundação, empresa...): nunca conta como dinheiro do cliente. */
const ehPrivado = (nome) => /\b(associacao|instituto|fundacao|universidade|faculdade|centro universitario|sociedade|cooperativa|sindicato|federacao|confederacao|igreja|paroquia|ltda|eireli|ong|oscip|consorcio|intermunicipal)\b/.test(sem(nome)) && !ehDoEstado(nome) && !ehDoMunicipio(nome)
/** Dinheiro do próprio cliente (dono 12/12 e 14/12): lista do que ENTRA, não do que sai. A conferência de 14/12 achou em
 *  Maceió repasses para a FAPEAL (fundação do Estado), um hospital de fundação privada e um centro social: a regra antiga só
 *  tirava nomes de uma lista de entidades privadas, e quem não estava nela contava como da prefeitura.
 *  Prefeitura: município, prefeitura, secretaria ou fundo municipal (não a Câmara, não órgão do Estado, não consórcio).
 *  Governo: estado, governo, secretaria ou fundo estadual (não prefeitura). */
const daPrefeitura = (nome, cidade) => {
  const s = sem(nome)
  if (!s || /\bcamara\b/.test(s) || ehDoEstado(nome)) return false
  const c = sem(cidade)
  return ehDoMunicipio(nome) || (!!c && (s === c || (/\bsecretaria\b/.test(s) && s.endsWith(' ' + c))))
}
const doGoverno = (nome) => !!sem(nome) && ehDoEstado(nome) && !ehDoMunicipio(nome)
/** Versão da leitura guardada de cada mês: mês guardado com a regra antiga é lido de novo (tira os repasses de terceiros). */
const VERSAO_TRANSF = 2

/* ------------------------------------------------------------------ 1) transferências da União, por ministério */
/** Resume os registros de um mês: { ministério: { total, acoes: { nome: valor } } }, do Estado e de cada cidade. */
function resumoMes(itens, lugar, cidades) {
  const vazio = () => ({ saude: 0, educacao: 0, assistencia: 0, outras: 0 })
  const proprio = { ...vazio(), acoes: {}, quem: {} }
  const porCidade = {}
  // quem recebeu o dinheiro que conta como do cliente: a conferência depois da coleta confere se é mesmo o cliente
  const favs = {}
  let soma = 0
  for (const t of itens) {
    const v = valor(pega(t, 'valor', 'valorTransferido', 'valorTotal'))
    soma += Math.abs(v)
    if (!v) continue
    const k = ministerioDe(t)
    // o nome da ação vira chave no banco, que não aceita . # $ / [ ] (ex.: "Lei N. 10.973/2004" derrubava a gravação)
    const acao = chaveSegura(titulo(txt(pega(t, 'acao', 'nomeAcao', 'programa', 'tipoTransferencia')) || 'Outros'))
    let destino = 'proprio'
    const fav = txt(pega(t, 'favorecido', 'nomeFavorecido'))
    // só o dinheiro do cliente (dono 12/12 e 14/12): quem não é o próprio cliente (ou a prefeitura de uma cidade, no Estado) fica de fora
    if (lugar.tipo === 'estado') {
      const c = cidadeDe(t, cidades, 'municipio.codigoIBGE', 'municipio.codigoIbge', 'codigoIBGE', 'codigoIbge', 'municipio.codigo')
      if (fav && doGoverno(fav)) destino = 'proprio'
      else if (fav && !daPrefeitura(fav)) continue // fundação, hospital, ONG, universidade federal, Câmara: não é o governo nem uma prefeitura
      else if (c) destino = c.codigo
      else if (fav) {
        // sem código da cidade: tenta pelo nome do favorecido ("FUNDO MUNICIPAL DE SAUDE DE ARAPIRACA")
        const f = sem(fav)
        const porNome = cidades.find((x) => f.endsWith(' ' + sem(x.nome)) || f.includes(` de ${sem(x.nome)}`))
        if (!porNome) continue
        destino = porNome.codigo
      }
    } else if (fav && !daPrefeitura(fav, lugar.nome)) continue
    if (destino === 'proprio') {
      proprio[k] += v; (proprio.acoes[k] ||= {})[acao] = (proprio.acoes[k]?.[acao] || 0) + v
      const nome = titulo(fav || '') || 'Sem nome no Portal'
      favs[nome] = (favs[nome] || 0) + v
      // quem recebeu, por ministério (dono 15/12: o aviso tem que dizer para onde foi o dinheiro)
      const chq = chaveSegura(nome)
      ;(proprio.quem[k] ||= {})[chq] = (proprio.quem[k]?.[chq] || 0) + v
    }
    else (porCidade[destino] ||= vazio())[k] += v
  }
  proprio.favorecidos = Object.entries(favs).map(([nome, v]) => ({ nome, valor: Math.round(v * 100) / 100 })).sort((a, b) => b.valor - a.valor).slice(0, 15)
  return { proprio, cidades: porCidade, registros: itens.length, soma }
}

/** Os 3 maiores de um { nome: valor } do mês, como lista { nome, valor } (vazio quando não há nada). */
function maiores(campo, obj) {
  const l = Object.entries(obj).filter(([, v]) => v > 0.5).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([nome, v]) => ({ nome, valor: Math.round(v * 100) / 100 }))
  return l.length ? { [campo]: l } : {}
}

/** Ação da merenda escolar (PNAE) no Portal: "Apoio à Alimentação Escolar na Educação Básica". */
const ehMerenda = (acao) => /alimentacao escolar|\bpnae\b/.test(sem(acao))
/** Merenda (PNAE) de cada mês lido, do mais velho para o mais novo; total dos 12 meses mais recentes. Sem merenda: null. */
function merendaDosMeses(comDado, resumos) {
  const serie = [...comDado].reverse().map((mes) => {
    const acoes = ((resumos[mes] && resumos[mes].proprio && resumos[mes].proprio.acoes) || {}).educacao || {}
    const v = Object.entries(acoes).filter(([a]) => ehMerenda(a)).reduce((t, [, x]) => t + (Number(x) || 0), 0)
    return { mes, mes_rotulo: mesRotulo(mes), valor: Math.round(v * 100) / 100 }
  })
  if (!serie.some((x) => x.valor > 0)) return null
  const doze = serie.slice(-12)
  const ultimo = [...serie].reverse().find((x) => x.valor > 0)
  return { serie, total: Math.round(doze.reduce((t, x) => t + x.valor, 0) * 100) / 100, meses: doze.length, ultimo, fonte: 'Portal da Transparência (CGU) · PNAE' }
}

/* Mapa da gestão (17/12): o dinheiro da Saúde separado pelos blocos do SUS, pelo nome da ação no Portal
 * (regra do dono: dado que não vem por área ganha um robô que separa). Sem consulta nova: usa as ações já lidas. */
// a ordem importa: obra e remédio da atenção primária contam como obra e remédio
const BLOCOS_SAUDE = [
  ['estruturacao', 'Obras e equipamentos (estruturação da rede)', /estrutura[cç]ao|construcao|ampliacao|reforma|aquisicao de equipamento|equipamentos? e material permanente|investimento/],
  ['farmacia', 'Remédios (assistência farmacêutica)', /farmaceutic|medicament|insumos estrategicos/],
  ['vigilancia', 'Vigilância em saúde', /vigilancia|epidemiolog|imuniza|vacina|combate.*(dengue|arbovir)|endemias/],
  ['gestao', 'Gestão do SUS', /gestao do sus|qualificacao da gestao|educacao permanente|regulacao|auditoria/],
  ['primaria', 'Atenção primária', /aten[cç]ao primaria|atencao basica|piso da atencao|saude da familia|agentes? comunitari|mais medicos|provimento|saude bucal|equipes? multiprofission/],
  ['mac', 'Média e alta complexidade (hospitais, UPA, SAMU)', /media e alta complexidade|\bmac\b|assistencia hospitalar|ambulatorial e hospitalar|hospita|samu|atendimento movel|upa\b|pronto atendimento|urgencia|teto/],
]
function blocoSaudeDe(acao) { return blocoDe(BLOCOS_SAUDE, acao) }
/* Mapa da gestão (19/12): dinheiro da Educação por programa do FNDE, pelo nome da ação (mesma leitura, sem consulta nova).
 * A ordem importa: o primeiro que bater leva. PNLD (livros) é pago às editoras e quase nunca aparece como repasse. */
const PROGRAMAS_EDUCACAO = [
  ['fundeb', 'Complementação da União ao Fundeb', /fundeb|complementacao da uniao/],
  ['salario_educacao', 'Salário-educação (cota do município ou do estado)', /salario.?educacao/],
  ['pnae', 'Merenda escolar (PNAE)', /alimentacao escolar|\bpnae\b/],
  ['pnate', 'Transporte escolar (PNATE)', /transporte (do )?escolar|\bpnate\b|caminho da escola/],
  ['pdde', 'Dinheiro Direto na Escola (PDDE)', /dinheiro direto|\bpdde\b/],
  ['pnld', 'Livros didáticos (PNLD)', /livro|material didatico|\bpnld\b/],
  ['integral', 'Escola em tempo integral', /tempo integral/],
  ['obras', 'Creches, escolas e quadras (obras e equipamentos)', /proinfancia|infraestrutura|construcao|reforma|ampliacao|equipamento|mobiliario|quadra/],
]
function blocoDe(regras, acao) {
  const a = sem(acao)
  const b = regras.find(([, , re]) => re.test(a))
  return b ? b[0] : 'outros'
}
/** Total de cada bloco de uma área nos meses lidos, a fatia de cada um e as ações que caíram em "outros". */
function blocosDosMeses(area, regras, nomeOutros, fonte, comDado, resumos) {
  const tot = {}, outrasAcoes = {}
  for (const mes of comDado) {
    for (const [acao, v] of Object.entries(((resumos[mes] && resumos[mes].proprio && resumos[mes].proprio.acoes) || {})[area] || {})) {
      const b = blocoDe(regras, acao)
      tot[b] = (tot[b] || 0) + (Number(v) || 0)
      if (b === 'outros') outrasAcoes[acao] = (outrasAcoes[acao] || 0) + (Number(v) || 0)
    }
  }
  const soma = Object.values(tot).reduce((t, v) => t + v, 0)
  if (!(soma > 0)) return null
  const nomes = Object.fromEntries([...regras.map(([id, nome]) => [id, nome]), ['outros', nomeOutros]])
  const blocos = Object.entries(tot).filter(([, v]) => v > 0.5).map(([id, v]) => ({ id, nome: nomes[id], valor: Math.round(v * 100) / 100, pct: Math.round((v / soma) * 1000) / 10 })).sort((x, y) => y.valor - x.valor)
  const outros = Object.entries(outrasAcoes).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([nome, v]) => ({ nome, valor: Math.round(v * 100) / 100 }))
  return { blocos, total: Math.round(soma * 100) / 100, meses: comDado.length, ...(outros.length ? { outros } : {}), fonte }
}
/** Saúde por bloco nos meses lidos. */
const blocosSaudeDosMeses = (comDado, resumos) => blocosDosMeses('saude', BLOCOS_SAUDE, 'Outros repasses da Saúde', 'Portal da Transparência (CGU) · ações do Fundo Nacional de Saúde', comDado, resumos)
/** Educação por programa do FNDE nos meses lidos. */
const programasEducacaoDosMeses = (comDado, resumos) => blocosDosMeses('educacao', PROGRAMAS_EDUCACAO, 'Outros repasses da Educação', 'Portal da Transparência (CGU) · ações do FNDE', comDado, resumos)

async function coletarTransferencias(lugar, { base, db, limiteMs } = {}) {
  chave()
  const estado = lugar.tipo === 'estado'
  // o estado inteiro passa de 3 mil registros por mês: prazo maior, e os meses recentes são relidos a cada 3 dias, não todo dia
  // 15/12: o prazo daqui tem que acabar antes do limite da coleta (8 min), senão a coleta corta sem gravar nada
  // ("demorou mais de 8 minutos" em Alagoas). Com folga de 25%, para a tempo, grava os meses lidos e o resto vem na próxima.
  const ate = Date.now() + (limiteMs ? Math.max(60e3, Math.round(limiteMs * 0.75)) : (estado ? 300000 : PRAZO_PADRAO))
  const cidades = estado ? await cidadesDaUf(lugar.uf) : []
  const meses = mesesAtras(13) // mês atual + 12 anteriores
  const guardados = base && db ? ((await db().ref(`${base}/federal_transf_meses`).get()).val() || {}) : {}
  const resumos = {}
  let parcial = false
  for (const mes of meses) {
    // mês fechado e já lido fica guardado; o atual e o anterior são relidos (o Portal publica com atraso)
    const recente = meses.indexOf(mes) < 2
    const g = guardados[mes]
    if (g && g.v === VERSAO_TRANSF && (!recente || (estado && Date.now() - (g.lido_em || 0) < 3 * 864e5))) { resumos[mes] = g; continue }
    // no Estado (mais de 3 mil registros por mês), mês antigo que ainda não deu tempo de reler fica até a releitura, para o gráfico não ficar com buraco
    if (Date.now() > ate) { parcial = true; if (g && estado) resumos[mes] = g; continue }
    const params = estado ? { mesAno: mes, uf: lugar.uf } : { mesAno: mes, codigoIbge: lugar.codigo }
    const { itens, completo } = await paginas('despesas/transferencias', params, { max: estado ? 400 : 60, ate })
    const r = resumoMes(itens, lugar, cidades)
    if (r.registros && !r.soma) throw new Error('O Portal mudou o formato das transferências (valores vieram vazios). O último dado bom continua.')
    if (!completo) { parcial = true; continue }
    resumos[mes] = { proprio: r.proprio, cidades: r.cidades, registros: r.registros, lido_em: Date.now(), v: VERSAO_TRANSF }
    if (base && db && (!recente || estado)) await db().ref(`${base}/federal_transf_meses/${mes}`).set(resumos[mes])
  }
  const comDado = meses.filter((m) => resumos[m] && resumos[m].registros)
  if (!comDado.length) throw new Error(parcial ? 'O Portal demorou e nenhum mês foi lido até o fim; tento de novo na próxima rodada.' : 'O Portal não tem transferências da União para este lugar nos últimos 12 meses.')
  const ministerios = {}
  for (const [k, m] of Object.entries(MINISTERIOS)) {
    const serie = [...comDado].reverse().map((mes) => ({
      mes, mes_rotulo: mesRotulo(mes), valor: Math.round(resumos[mes].proprio[k] * 100) / 100,
      // dono 15/12 ("de onde foi e para onde é"): quem recebeu e para qual programa, no próprio mês, para o aviso
      ...maiores('quem', ((resumos[mes].proprio.quem || {})[k]) || {}), ...maiores('acoes', ((resumos[mes].proprio.acoes || {})[k]) || {}),
    }))
    const acoes = {}
    for (const mes of comDado) for (const [a, v] of Object.entries((resumos[mes].proprio.acoes || {})[k] || {})) acoes[a] = (acoes[a] || 0) + v
    const item = {
      nome: m.nome, origem: m.origem, total: serie.reduce((t, x) => t + x.valor, 0), serie,
      acoes: Object.entries(acoes).map(([nome, v]) => ({ nome, valor: Math.round(v * 100) / 100 })).sort((a, b) => b.valor - a.valor).slice(0, 15),
    }
    if (estado) {
      const por = {}
      for (const mes of comDado) for (const [cod, c] of Object.entries(resumos[mes].cidades || {})) por[cod] = (por[cod] || 0) + (c[k] || 0)
      item.cidades = cidades.map((c) => ({ codigo: c.codigo, nome: c.nome, valor: Math.round((por[c.codigo] || 0) * 100) / 100 })).filter((c) => c.valor > 0).sort((a, b) => b.valor - a.valor)
      item.cidades_total = item.cidades.reduce((t, c) => t + c.valor, 0)
    }
    ministerios[k] = item
  }
  const total = Object.values(ministerios).reduce((t, m) => t + m.total, 0)
  // Sugestão 25 (dono 15/12): merenda escolar (PNAE) mês a mês, tirada das ações da Educação já lidas (sem consulta nova)
  const merenda = merendaDosMeses(comDado, resumos)
  const educProgramas = programasEducacaoDosMeses(comDado, resumos)
  const saudeBlocos = blocosSaudeDosMeses(comDado, resumos)
  // quem recebeu, somado nos meses lidos (só para a conferência depois da coleta; a tela não mostra)
  const porFav = {}
  for (const mes of comDado) for (const f of resumos[mes].proprio.favorecidos || []) porFav[f.nome] = (porFav[f.nome] || 0) + (f.valor || 0)
  const favorecidos = Object.entries(porFav).map(([nome, v]) => ({ nome, valor: Math.round(v * 100) / 100 })).sort((a, b) => b.valor - a.valor).slice(0, 20)
  return {
    valor: total, unidade: 'R$', fonte: 'Portal da Transparência (CGU) · transferências da União',
    rotulo: estado ? `Transferências da União para o ${lugar.nome}` : `Transferências da União para ${lugar.nome}`,
    de_mes: comDado[comDado.length - 1], ate_mes: comDado[0], ate_mes_rotulo: mesRotulo(comDado[0]), meses: comDado.length,
    total, ministerios, favorecidos, ...(merenda ? { merenda } : {}), ...(saudeBlocos ? { saude_blocos: saudeBlocos } : {}), ...(educProgramas ? { educacao_programas: educProgramas } : {}), ...(parcial ? { parcial: true, aviso: 'Parte dos meses ainda está sendo lida; completa nas próximas rodadas.' } : {}),
  }
}

/* ------------------------------------------------------------------ 2) convênios federais */
function lerConvenio(c, cidades) {
  const fim = diaIso(pega(c, 'dataFinalVigencia', 'dimConvenio.dataFinalVigencia', 'dataFimVigencia'))
  const m = ministerioDe(c)
  const cid = cidades.length ? cidadeDe(c, cidades, 'municipioConvenente.codigoIBGE', 'municipioConvenente.codigoIbge', 'municipio.codigoIBGE', 'convenente.municipio.codigoIBGE') : null
  return {
    numero: String(pega(c, 'dimConvenio.numero', 'numero', 'numeroConvenio', 'id') || ''),
    objeto: String(pega(c, 'dimConvenio.objeto', 'objeto') || '').slice(0, 300),
    situacao: titulo(txt(pega(c, 'situacao', 'situacaoConvenio'))),
    orgao: titulo(txt(pega(c, 'orgao', 'orgaoConcedente', 'orgaoSuperior'))).replace(/\s*-\s*unidades com v[ií]nculo direto\s*$/i, ''),
    onde: ondeDe(c),
    convenente: titulo(txt(pega(c, 'convenente', 'nomeConvenente'))),
    ministerio: m,
    valor: valor(pega(c, 'valor', 'valorTotal', 'valorConvenio')),
    liberado: valor(pega(c, 'valorLiberado', 'valorTotalLiberado')),
    contrapartida: valor(pega(c, 'valorContrapartida')),
    inicio: diaIso(pega(c, 'dataInicioVigencia', 'dimConvenio.dataInicioVigencia')),
    fim, ultima_liberacao: diaIso(pega(c, 'dataUltimaLiberacao')),
    cidade: cid ? cid.codigo : null,
  }
}
/** Cidade e estado de quem recebe, como o Portal dá ("Maceió (AL)"); sem cidade, o estado. */
function ondeDe(c) {
  const cid = txt(pega(c, 'municipioConvenente.nomeIBGE', 'municipioConvenente.nome', 'convenente.municipio.nomeIBGE', 'municipio.nomeIBGE'))
  const uf = txt(pega(c, 'municipioConvenente.uf.sigla', 'convenente.municipio.uf.sigla', 'municipio.uf.sigla', 'uf.sigla', 'uf'))
  if (cid) return `${titulo(cid)}${uf ? ` (${String(uf).toUpperCase()})` : ''}`
  const ufNome = UFS[String(uf || '').toUpperCase()]
  return ufNome ? `Estado de ${ufNome}` : ''
}
const encerrado = (s) => /conclu|encerr|cancel|extint|rescind|anulad|arquiv|baixad/.test(sem(s))

async function coletarConvenios(lugar, { limiteMs = PRAZO_PADRAO, hoje = new Date() } = {}) {
  chave()
  const ate = Date.now() + limiteMs
  const estado = lugar.tipo === 'estado'
  const cidades = estado ? await cidadesDaUf(lugar.uf) : []
  const ano = hoje.getFullYear()
  const d2 = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
  // Estado: só os que tiveram dinheiro liberado nos últimos 3 anos (o estado inteiro passa de mil convênios).
  const params = estado
    ? { uf: lugar.uf, dataUltimaLiberacaoInicial: `01/01/${ano - 2}`, dataUltimaLiberacaoFinal: d2(hoje) }
    : { codigoIBGE: lugar.codigo }
  const { itens, completo } = await paginas('convenios', params, { max: estado ? 120 : 60, ate })
  if (!itens.length) throw new Error(completo ? 'O Portal não tem convênios federais para este lugar.' : 'O Portal demorou para responder; tento de novo na próxima rodada.')
  const todos = itens.map((c) => lerConvenio(c, cidades))
  if (todos.every((c) => !c.valor)) throw new Error('O Portal mudou o formato dos convênios (valores vieram vazios). O último dado bom continua.')
  const hojeIso = hoje.toISOString().slice(0, 10)
  const dias = (iso) => (iso ? Math.round((Date.parse(iso) - Date.parse(hojeIso)) / 864e5) : null)
  const doisAnos = `${ano - 2}-01-01`
  // o que importa: em vigor, ou que terminou há pouco (prestação de contas)
  const vistos = new Set()
  const recentes = todos.filter((c) => {
    const k = c.numero || JSON.stringify(c)
    if (vistos.has(k)) return false
    vistos.add(k)
    return !c.fim || c.fim >= doisAnos
  })
  const somar = (l) => l.reduce((t, c) => ({ valor: t.valor + c.valor, liberado: t.liberado + c.liberado, quantos: t.quantos + 1 }), { valor: 0, liberado: 0, quantos: 0 })
  const resumir = (l) => {
    const vig = l.filter((c) => !encerrado(c.situacao) && (!c.fim || c.fim >= hojeIso))
    const terminando = vig.filter((c) => c.fim && dias(c.fim) <= 90).sort((a, b) => a.fim.localeCompare(b.fim)).map((c) => ({ ...c, dias: dias(c.fim) }))
    const porMin = {}
    for (const c of l) { const s = (porMin[c.ministerio] ||= { nome: MINISTERIOS[c.ministerio].nome, valor: 0, liberado: 0, quantos: 0 }); s.valor += c.valor; s.liberado += c.liberado; s.quantos++ }
    return {
      total: somar(l), vigentes: somar(vig), terminando: terminando.slice(0, 30), por_ministerio: porMin,
      lista: [...vig.sort((a, b) => (a.fim || '9').localeCompare(b.fim || '9')), ...l.filter((c) => !vig.includes(c)).sort((a, b) => (b.fim || '').localeCompare(a.fim || ''))].slice(0, 60),
    }
  }
  // só os convênios do próprio cliente (dono 12/12): no Estado, o governo; na cidade, a prefeitura (não ONG nem universidade)
  if (recentes.length && recentes.every((c) => !c.convenente)) throw new Error('O Portal mudou o formato dos convênios (sem quem recebe). O último dado bom continua.')
  const proprios = estado ? recentes.filter((c) => !c.cidade && ehDoEstado(c.convenente)) : recentes.filter((c) => ehDoMunicipio(c.convenente) || sem(c.convenente) === sem(lugar.nome))
  for (const c of proprios) if (!c.onde) c.onde = estado ? `Estado de ${UFS[lugar.uf] || lugar.nome}` : `${lugar.nome}${lugar.uf ? ` (${lugar.uf})` : ''}`
  const out = {
    valor: somar(proprios).valor, unidade: 'R$', fonte: 'Portal da Transparência (CGU) · convênios',
    rotulo: estado ? `Convênios federais do ${lugar.nome}` : `Convênios federais de ${lugar.nome}`,
    ...resumir(proprios), dia: hojeIso,
    ...(completo ? {} : { parcial: true, aviso: 'O Portal demorou; a lista pode estar incompleta e completa na próxima rodada.' }),
  }
  if (estado) {
    const por = {}
    for (const c of recentes) if (c.cidade) { const s = (por[c.cidade] ||= { valor: 0, liberado: 0, quantos: 0, terminando: 0 }); s.valor += c.valor; s.liberado += c.liberado; s.quantos++; if (!encerrado(c.situacao) && c.fim && c.fim >= hojeIso && dias(c.fim) <= 90) s.terminando++ }
    out.cidades = cidades.filter((c) => por[c.codigo]).map((c) => ({ codigo: c.codigo, nome: c.nome, ...por[c.codigo] })).sort((a, b) => b.valor - a.valor)
  }
  return out
}

/* ------------------------------------------------------------------ 3) benefícios federais por cidade */
const PROGRAMAS = [
  { id: 'bolsa_familia', caminho: 'novo-bolsa-familia-por-municipio', nome: 'Bolsa Família', quem: 'famílias' },
  { id: 'bpc', caminho: 'bpc-por-municipio', nome: 'BPC (idosos e pessoas com deficiência)', quem: 'pessoas' },
  { id: 'pe_de_meia', caminho: 'pe-de-meia-por-municipio', nome: 'Pé-de-Meia (estudantes do ensino médio)', quem: 'estudantes' },
  { id: 'gas_do_povo', caminho: 'gas-do-povo-por-municipio', nome: 'Gás do Povo', quem: 'famílias' },
  { id: 'garantia_safra', caminho: 'safra-por-municipio', nome: 'Garantia-Safra (agricultores)', quem: 'agricultores' },
  { id: 'seguro_defeso', caminho: 'seguro-defeso-por-municipio', nome: 'Seguro-Defeso (pescadores)', quem: 'pescadores' },
]
async function beneficioDoMes(prog, codigo, mes) {
  const l = await portal(prog.caminho, { mesAno: mes, codigoIbge: codigo, pagina: 1 })
  if (!l.length) return null
  let pessoas = 0, v = 0
  for (const x of l) { pessoas += valor(pega(x, 'quantidadeBeneficiados', 'quantidade')); v += valor(pega(x, 'valor', 'valorTotal')) }
  return { beneficiados: pessoas, valor: Math.round(v * 100) / 100 }
}

async function coletarBeneficios(lugar, { base, db, limiteMs = PRAZO_PADRAO, hoje = new Date() } = {}) {
  chave()
  const ate = Date.now() + limiteMs
  const estado = lugar.tipo === 'estado'
  const cidades = estado ? await cidadesDaUf(lugar.uf) : [{ codigo: String(lugar.codigo), nome: lugar.nome }]
  // cidade de referência para achar o mês mais novo publicado: a própria cidade ou, no estado, a capital (a maior)
  const refCod = estado ? (cidades.find((c) => c.codigo.slice(2, 7) === '04302' || /maceio/.test(sem(c.nome))) || cidades[0]).codigo : String(lugar.codigo)
  const programas = {}
  const faltando = []
  for (const prog of PROGRAMAS) {
    let mes = null, ref = null
    try {
      for (const m of mesesAtras(4, 1, hoje)) { ref = await beneficioDoMes(prog, refCod, m); if (ref) { mes = m; break } }
    } catch (x) { if (x instanceof SemEndpoint) { faltando.push(prog.nome); continue } throw x }
    if (!mes) { programas[prog.id] = { nome: prog.nome, quem: prog.quem, sem_dado: true }; continue }
    if (ref.beneficiados === 0 && ref.valor === 0) throw new Error('O Portal mudou o formato dos benefícios (valores vieram vazios). O último dado bom continua.')
    const p = { nome: prog.nome, quem: prog.quem, mes, mes_rotulo: mesRotulo(mes), beneficiados: ref.beneficiados, valor: ref.valor }
    if (estado) {
      // cada cidade, guardada aos poucos: se o prazo acabar, a próxima rodada continua de onde parou
      const no = base && db ? db().ref(`${base}/federal_benef_cidades/${prog.id}_${mes}`) : null
      const feitas = no ? ((await no.get()).val() || {}) : {}
      feitas[refCod] = ref
      for (const c of cidades) {
        if (feitas[c.codigo] !== undefined) continue
        if (Date.now() > ate) break
        const r = await beneficioDoMes(prog, c.codigo, mes).catch((x) => { if (x instanceof SemEndpoint) return null; throw x })
        feitas[c.codigo] = r || { beneficiados: 0, valor: 0 }
        if (no) await no.child(c.codigo).set(feitas[c.codigo])
      }
      const lidas = cidades.filter((c) => feitas[c.codigo])
      p.cidades = lidas.map((c) => ({ codigo: c.codigo, nome: c.nome, ...feitas[c.codigo] })).filter((c) => c.beneficiados || c.valor).sort((a, b) => b.beneficiados - a.beneficiados)
      p.beneficiados = p.cidades.reduce((t, c) => t + c.beneficiados, 0)
      p.valor = Math.round(p.cidades.reduce((t, c) => t + c.valor, 0) * 100) / 100
      p.cidades_lidas = lidas.length
      p.cidades_total = cidades.length
      if (lidas.length < cidades.length) p.parcial = true
    }
    programas[prog.id] = p
  }
  const comDado = Object.values(programas).filter((p) => !p.sem_dado)
  if (!comDado.length) throw new Error('O Portal não devolveu nenhum benefício federal para este lugar.')
  const parcial = comDado.some((p) => p.parcial)
  return {
    valor: comDado.reduce((t, p) => t + p.valor, 0), unidade: 'R$ no mês', fonte: 'Portal da Transparência (CGU) · benefícios ao cidadão',
    rotulo: estado ? 'Benefícios federais pagos no estado' : `Benefícios federais pagos em ${lugar.nome}`,
    programas, ...(faltando.length ? { indisponiveis: faltando } : {}),
    ...(parcial ? { parcial: true, aviso: 'Parte das cidades ainda está sendo lida; o mapa completa nas próximas rodadas.' } : {}),
  }
}

/* ------------------------------------------------------------------ 4) emendas (deputados federais, senadores e bancada) */
/** "MACEIÓ - AL" → { cidade: 'maceio', uf: 'AL' }; "ALAGOAS (UF)" → { estado: 'alagoas' }; resto (NACIONAL, NORDESTE...) → null. */
function destinoDe(local) {
  const t = String(local || '').trim()
  let m = t.match(/^(.+?)\s*-\s*([A-Z]{2})$/)
  if (m) return { cidade: sem(m[1]), uf: m[2] }
  m = t.match(/^(.+?)\s*\(UF\)$/i)
  if (m) return { estado: sem(m[1]) }
  return null
}
/**
 * Emendas dos parlamentares do estado (autores) e da bancada do estado.
 * Cidade: só as que vão para a cidade. Governo: as que vão para o Estado (em `areas`, como antes) e,
 * separado, as que vão para cada cidade do estado (`cidades`). Mesmo formato do quadro de emendas que já existe.
 */
async function coletarEmendas(lugar, { autores = [], limiteMs = 240000, anos } = {}) {
  chave()
  const ate = Date.now() + limiteMs
  const estado = lugar.tipo === 'estado'
  const ano = new Date().getFullYear()
  anos = anos || [ano, ano - 1]
  const ufNome = UFS[lugar.uf] || lugar.nome
  const lista = [...autores, { nome: `BANCADA DE ${ufNome.toUpperCase()}`, cargo: 'Bancada do estado' }]
  const cidades = estado ? await cidadesDaUf(lugar.uf) : []
  const nomeCidade = new Map(cidades.map((c) => [sem(c.nome), c]))
  const vistas = new Map()
  const paraCidades = new Map()
  let parcial = false
  for (const a of anos) for (const autor of lista) {
    for (let pagina = 1; pagina <= 30; pagina++) {
      if (Date.now() > ate) { parcial = true; break }
      const l = await portal('emendas', { nomeAutor: autor.nome, ano: a, pagina })
      for (const e of l) {
        if (!e || !e.codigoEmenda || vistas.has(e.codigoEmenda) || paraCidades.has(e.codigoEmenda)) continue
        const d = destinoDe(e.localidadeDoGasto)
        if (!d) continue
        const item = {
          codigo: String(e.codigoEmenda), ano: Number(e.ano) || a, numero: String(e.numeroEmenda || ''),
          autor: titulo(e.nomeAutor || e.autor || autor.nome), cargo: autor.cargo, tipo: String(e.tipoEmenda || ''),
          area: titulo(e.funcao || 'Outras'), subarea: titulo(e.subfuncao || ''), destino: String(e.localidadeDoGasto || ''),
          empenhado: valor(e.valorEmpenhado), liquidado: valor(e.valorLiquidado), pago: valor(e.valorPago),
        }
        if (estado) {
          if (d.estado && d.estado === sem(lugar.nome)) vistas.set(item.codigo, item)
          else if (d.cidade && d.uf === lugar.uf && nomeCidade.has(d.cidade)) paraCidades.set(item.codigo, { ...item, cidade: nomeCidade.get(d.cidade).codigo })
        } else if (d.cidade && d.cidade === sem(lugar.nome) && (!d.uf || d.uf === lugar.uf)) vistas.set(item.codigo, item)
      }
      if (l.length < 15) break
    }
  }
  const emendas = [...vistas.values()].sort((x, y) => y.empenhado - x.empenhado)
  const todas = [...emendas, ...paraCidades.values()]
  if (todas.length && todas.every((e) => !e.empenhado && !e.pago)) throw new Error('O Portal mudou o formato das emendas (valores vieram vazios). O último dado bom continua.')
  const somar = (l) => l.reduce((t, e) => ({ empenhado: t.empenhado + e.empenhado, liquidado: t.liquidado + e.liquidado, pago: t.pago + e.pago, quantidade: t.quantidade + 1 }), { empenhado: 0, liquidado: 0, pago: 0, quantidade: 0 })
  const chaveArea = (t) => sem(t).replace(/ /g, '-').slice(0, 40) || 'outras'
  const porArea = {}
  for (const e of emendas) (porArea[chaveArea(e.area)] ||= { nome: e.area, lista: [] }).lista.push(e)
  const areas = {}
  for (const [k, v] of Object.entries(porArea)) areas[k] = { nome: v.nome, ...somar(v.lista), emendas: v.lista.slice(0, 100) }
  const porAutor = {}
  for (const e of todas) (porAutor[e.autor] ||= { autor: e.autor, cargo: e.cargo, lista: [], cidades: 0 }).lista.push(e)
  const out = {
    valor: somar(emendas).empenhado, unidade: 'R$', anos, fonte: 'Portal da Transparência (CGU)',
    rotulo: `Emendas enviadas para ${lugar.nome}`,
    total: somar(emendas), areas,
    autores: Object.values(porAutor).map((x) => ({ autor: x.autor, cargo: x.cargo, ...somar(x.lista), para_o_estado: estado ? somar(x.lista.filter((e) => !e.cidade)).empenhado : undefined, cidades: estado ? new Set(x.lista.filter((e) => e.cidade).map((e) => e.cidade)).size : undefined })).sort((a, b) => b.empenhado - a.empenhado),
    parlamentares_conferidos: autores.length, com_bancada: true,
    ...(parcial ? { parcial: true, aviso: 'O Portal demorou; parte das emendas fica para a próxima rodada.' } : {}),
  }
  if (estado) {
    const por = {}
    for (const e of paraCidades.values()) (por[e.cidade] ||= []).push(e)
    out.cidades = cidades.filter((c) => por[c.codigo]).map((c) => ({
      codigo: c.codigo, nome: c.nome, ...somar(por[c.codigo]),
      autores: [...new Set(por[c.codigo].map((e) => e.autor))].slice(0, 12),
    })).sort((a, b) => b.empenhado - a.empenhado)
    out.cidades_total = somar([...paraCidades.values()])
  }
  return JSON.parse(JSON.stringify(out)) // tira os undefined (o banco não aceita)
}

/*
 * Ligação no motor (coleta.js): FONTES inclui ...FONTES_FEDERAIS; a fonte 'emendas' chama coletarEmendas; LIMITE_MIN dá
 * 8/5/5 minutos às três fontes novas (cada coletor para antes, pelo próprio prazo); QUADROS liga o "Atualizar agora".
 */
const FONTES_FEDERAIS = [
  { id: 'transferencias_federais', nome: 'Transferências da União', coletar: (lugar, ctx) => coletarTransferencias(lugar, ctx) },
  { id: 'convenios_federais', nome: 'Convênios federais', coletar: (lugar) => coletarConvenios(lugar) },
  { id: 'beneficios_federais', nome: 'Benefícios federais', intervaloDias: 7, coletar: (lugar, ctx) => coletarBeneficios(lugar, ctx) },
]

module.exports = { blocoSaudeDe, blocosSaudeDosMeses,
  FONTES_FEDERAIS, MINISTERIOS, coletarTransferencias, coletarConvenios, coletarBeneficios, coletarEmendas,
  cidadesDaUf, ministerioDe, destinoDe, resumoMes, ehMerenda, merendaDosMeses, programasEducacaoDosMeses, PROGRAMAS_EDUCACAO, chaveSegura, ehDoMunicipio, ehDoEstado, ehPrivado, daPrefeitura, doGoverno, VERSAO_TRANSF, valor, diaIso, mesesAtras, _paraTeste,
}
