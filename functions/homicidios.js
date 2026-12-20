/*
 * Mapa da gestão, Segurança (20/12): série longa de homicídios e taxa por 100 mil habitantes, como o Atlas da Violência
 * (IPEA) calcula: óbitos por agressão (CID-10 X85 a Y09) mais intervenção legal (Y35 e Y36), pela cidade onde a pessoa
 * morava. Óbitos do SIM no TABNET do DATASUS (functions/tabnet.js) e população das estimativas do IBGE (SIDRA 6579).
 * Também: homicídios de mulheres por ano (feminicídio só a polícia classifica; aqui é toda morte de mulher por agressão),
 * e o perfil do último ano (idade e cor/raça). O Ministério fecha cada ano com 1 a 2 anos de atraso.
 */
const { tabular, linhas, totalDe, sem, UFS } = require('./tabnet')

// Cada nome de filtro muda entre versões do TABNET: tenta um por vez (como as mortes por aids em raiox.js).
const FILTROS = [['Grupo CID-10', 'Agressões', 'Intervenções legais'], ['Grupo CID-10', 'Agressoes', 'Intervencoes legais'], ['Grupo CID-10', 'Agress']]
const OBITOS = ['Óbitos p/Residênc', 'Obitos p/Residenc', 'Óbitos']
const SIDRA = 'https://apisidra.ibge.gov.br/values'

const anoDe = (t) => Number((String(t).match(/(?:19|20)\d\d/) || [])[0]) || null

/** População de cada ano (estimativas do IBGE); ano que falta (censo, 2007, 2010, 2022, 2023) = reta entre os vizinhos. */
async function populacoes(lugar, buscar = fetch) {
  const nivel = lugar.tipo === 'estado' ? 'n3' : 'n6'
  const cod = lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const r = await buscar(`${SIDRA}/t/6579/${nivel}/${cod}/v/9324/p/all/f/n`, { signal: AbortSignal.timeout(30000) })
  if (!r.ok) throw new Error(`IBGE (população) respondeu ${r.status}`)
  const pop = {}
  for (const x of (await r.json()).slice(1)) { const a = anoDe(x.D3N), v = Number(x.V); if (a && v > 0) pop[a] = v }
  return pop
}
function popDoAno(pop, ano) {
  if (pop[ano]) return pop[ano]
  const anos = Object.keys(pop).map(Number).sort((a, b) => a - b)
  const antes = anos.filter((a) => a < ano).pop(), depois = anos.find((a) => a > ano)
  if (antes && depois) return Math.round(pop[antes] + ((pop[depois] - pop[antes]) * (ano - antes)) / (depois - antes))
  return pop[antes || depois] || null
}
const taxa = (n, p) => (p ? Math.round((n / p) * 1000000) / 10 : null)

/** Tabela Ano × Sexo → [{ ano, total, mulheres, homens }]. */
function serieDaTabela(t) {
  const cab = t[0].map((c) => sem(c))
  const iF = cab.findIndex((c) => c.startsWith('fem')), iM = cab.findIndex((c) => c.startsWith('masc'))
  const iT = cab.findIndex((c) => c.startsWith('total'))
  return t.slice(1).filter((l) => anoDe(l[0])).map((l) => {
    const v = (i) => (i > 0 && typeof l[i] === 'number' ? l[i] : 0)
    const total = iT > 0 ? v(iT) : l.slice(1).reduce((s, x) => s + (typeof x === 'number' ? x : 0), 0)
    return { ano: anoDe(l[0]), total, mulheres: v(iF), homens: v(iM) }
  }).sort((a, b) => a.ano - b.ano)
}

/** Linhas de um perfil (idade, cor) com a parte de cada uma. */
function perfil(t) {
  const ls = linhas(t, { codigo: false }).map((l) => ({ nome: l.nome, n: l.valores[0] || 0 })).filter((x) => x.n > 0)
  const tot = (totalDe(t) || [])[0] || ls.reduce((s, x) => s + x.n, 0)
  return ls.map((x) => ({ ...x, pct: tot ? Math.round((x.n / tot) * 1000) / 10 : null }))
}
/** Jovens de 15 a 29 anos (o Atlas da Violência destaca essa faixa): soma das faixas que cabem nela. */
function jovens(idades) {
  let n = 0
  for (const x of idades) { const m = sem(x.nome).match(/(\d+)\s*a\s*(\d+)/); if (m && Number(m[1]) >= 15 && Number(m[2]) <= 29) n += x.n }
  return n
}

/* Mapa da gestão, Mobilidade (20/12): mortes no trânsito pelo mesmo caminho (acidentes de transporte, CID-10 V01 a V99).
 * O TABNET não tem um grupo só para V01-V99: tenta o "Grande Grupo" e, se não houver, junta os grupos de cada vítima. */
const GRUPOS_TRANSPORTE = ['Pedestre', 'Ciclista', 'Motociclista', 'triciclo', 'automóvel', 'caminhonete', 'transporte pesado', 'ônibus',
  'Outros acidentes de transporte terrestre', 'transporte por água', 'transporte aéreo', 'Outros acidentes de transporte e']
/** Texto sem acento e minúsculo (sem() do tabnet.js) de um grupo V01-V99; sequela de acidente (Y85) fica de fora. */
const GRUPO_TRANSPORTE = /^(?!.*seq)(?=.*(transp|pedestre|ciclista|motocic|tricic|automov|caminhon|onibus|veic))/
const HOMICIDIOS = {
  filtros: FILTROS, unidade: 'homicídios por 100 mil habitantes', fonte: 'DATASUS · TABNET (SIM) e IBGE (população)',
  criterio: 'Óbitos por agressão (CID-10 X85 a Y09) e por intervenção legal (Y35 e Y36), pela cidade onde a pessoa morava. Mesmo critério do Atlas da Violência (IPEA).',
}
const TRANSITO = {
  // 20/12: o TABNET real não tinha um dos nomes da lista ("transporte pesado") e a fonte caiu; agora, depois do
  // grande grupo, pega TODO grupo de acidente de transporte pelo texto (V01 a V99), fora as sequelas (Y85).
  filtros: [['Grande Grupo CID10', 'Acidentes de transporte'], ['Grande Grupo CID-10', 'Acidentes de transporte'],
    ['Grupo CID-10', GRUPO_TRANSPORTE], ['Grupo CID10', GRUPO_TRANSPORTE], ['Grupo CID-10', ...GRUPOS_TRANSPORTE]],
  unidade: 'mortes no trânsito por 100 mil habitantes', fonte: 'DATASUS · TABNET (SIM) e IBGE (população)', porVitima: true,
  criterio: 'Óbitos por acidente de transporte (CID-10 V01 a V99: pedestre, ciclista, motociclista, carro, ônibus e outros), pela cidade onde a pessoa morava.',
}
const coletarHomicidios = (lugar, deps) => coletarObitosPorCausa(lugar, HOMICIDIOS, deps)
const coletarTransito = (lugar, deps) => coletarObitosPorCausa(lugar, TRANSITO, deps)

async function coletarObitosPorCausa(lugar, cfg, { buscar = fetch, tab = tabular } = {}) {
  const u = String(lugar.uf || '').toLowerCase()
  if (!u) throw new Error('Sem estado para o TABNET')
  const def = `sim/cnv/obt10${u}.def`
  let filtro = null, base = null, erro = null
  for (const f of cfg.filtros) {
    try {
      base = await tab({ def, lugar, linha: ['Ano do Óbito', 'Ano do Obito'], coluna: ['Sexo'], anos: 30, conteudos: [OBITOS], filtros: [f], preferirMunicipio: 'resid' })
      filtro = f
      break
    } catch (x) { erro = x }
  }
  if (!base) throw erro
  const serie = serieDaTabela(base.tabela)
  if (serie.length < 3) throw new Error('TABNET devolveu menos de 3 anos de óbitos')
  const pop = await populacoes(lugar, buscar)
  for (const s of serie) { s.populacao = popDoAno(pop, s.ano); s.taxa = taxa(s.total, s.populacao) }
  const ult = serie[serie.length - 1]
  const ant = serie[serie.length - 2]
  const dez = serie.find((s) => s.ano === ult.ano - 10)
  const pico = serie.reduce((m, s) => ((s.taxa ?? 0) > (m.taxa ?? 0) ? s : m), serie[0])
  // Perfil do último ano (idade e cor). Se o TABNET recusar, a série fica e o perfil sai sem.
  const perfis = {}
  const perfisPedidos = [['idade', ['Faixa Etária', 'Faixa Etaria']], ['cor', ['Cor/raça', 'Cor/raca']]]
  if (cfg.porVitima) perfisPedidos.push(['vitima', ['Grupo CID-10']])
  for (const [k, nomes] of perfisPedidos) {
    try {
      const t = await tab({ def, lugar, linha: nomes, anos: 1, conteudos: [OBITOS], filtros: [filtro], preferirMunicipio: 'resid' })
      perfis[k] = perfil(t.tabela)
    } catch { /* perfil é extra */ }
  }
  const nomeLugar = lugar.tipo === 'estado' ? (UFS[String(lugar.uf).toUpperCase()] || lugar.nome) : lugar.nome
  return {
    valor: ult.taxa, unidade: cfg.unidade, fonte: cfg.fonte,
    local: lugar.tipo === 'estado' ? 'estado' : 'cidade',
    ano: ult.ano, total: ult.total, taxa: ult.taxa, mulheres: ult.mulheres,
    ano_anterior: ant ? { ano: ant.ano, total: ant.total, taxa: ant.taxa } : null,
    dez_anos: dez ? { ano: dez.ano, total: dez.total, taxa: dez.taxa } : null,
    pico: { ano: pico.ano, total: pico.total, taxa: pico.taxa },
    serie,
    ...(perfis.idade ? { idades: perfis.idade, jovens_15_29: jovens(perfis.idade), pct_jovens: ult.total ? Math.round((jovens(perfis.idade) / ult.total) * 1000) / 10 : null } : {}),
    ...(perfis.cor ? { cores: perfis.cor } : {}),
    ...(perfis.vitima ? { vitimas: perfis.vitima.map((v) => ({ ...v, nome: v.nome.replace(/\s*traumatizado.*$/i, '').replace(/^Ocupante\s+/i, 'Ocupante de ') })) } : {}),
    periodo_rotulo: `${serie[0].ano} a ${ult.ano} · ${nomeLugar}`,
    criterio: cfg.criterio,
    aviso: `O Ministério da Saúde fecha os óbitos de cada ano com 1 a 2 anos de atraso. O último ano disponível é ${ult.ano}${ult.ano >= new Date().getFullYear() - 1 ? ' (ainda preliminar)' : ''}.`,
  }
}

module.exports = { coletarHomicidios, coletarTransito, GRUPO_TRANSPORTE, coletarObitosPorCausa, TRANSITO, serieDaTabela, popDoAno, taxa, perfil, jovens, populacoes }
