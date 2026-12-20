/*
 * Mapa da gestão, Mobilidade (20/12): frota de veículos por cidade (Senatran, planilha mensal "Frota por município e
 * tipo"). Página de cada ano: www.gov.br/transportes/.../conteudo-Senatran/frota-de-veiculos-{ANO}; o robô de arquivos
 * baixa a planilha do mês mais novo, lê e apaga (functions/robo-arquivos.js). Também a do mesmo mês do ano anterior,
 * para dizer quanto a frota cresceu. Nome da cidade na planilha: maiúsculo e sem acento ("MACEIO").
 * Prefeitura: a cidade. Governo: soma das cidades do estado, com a lista.
 */
const { baixarLerApagar } = require('./robo-arquivos')
const { lerXlsx } = require('./inep')

const BASE = 'https://www.gov.br/transportes/pt-br/assuntos/transito/conteudo-Senatran'
const pagina = (ano) => `${BASE}/frota-de-veiculos-${ano}`
const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
// Grupos mostrados na tela (as colunas da planilha que entram em cada um)
const GRUPOS = { carros: ['AUTOMOVEL', 'CAMINHONETE', 'CAMIONETA', 'UTILITARIO'], motos: ['MOTOCICLETA', 'MOTONETA', 'CICLOMOTOR', 'TRICICLO', 'QUADRICICLO', 'SIDE CAR'],
  onibus: ['ONIBUS', 'MICRO ONIBUS'], caminhoes: ['CAMINHAO', 'CAMINHAO TRATOR', 'REBOQUE', 'SEMI REBOQUE', 'CHASSI PLATAF'] }

/** Links das planilhas "Frota por município e tipo" de um mês de uma página, com o mês. "Maro" (março sem ç) também vale. */
function acharPlanilhas(html, ano) {
  const vistos = new Map()
  // o nome muda de ano para ano: Frota_por_municipio_e_tipo_Outubro_2026, FrotaporMunicipioetipoOUTUBRO2025, copy_of_FrotaporMunicpioeTipoSETEMBRO2025
  for (const m of String(html).matchAll(/href="([^"]*Frota_?por_?Munic[a-z]*pio_?e_?tipo_?([A-Za-zçÇ]+?)_?(\d{4})\.xlsx[^"]*)"/gi)) {
    if (Number(m[3]) !== ano) continue
    const nome = sem(m[2]).toLowerCase()
    const mes = nome === 'maro' ? 3 : MESES.indexOf(nome) + 1
    if (mes < 1) continue
    const url = new URL(m[1].replace(/&amp;/g, '&'), 'https://www.gov.br').toString()
    vistos.set(mes, url)
  }
  return [...vistos.entries()].map(([mes, url]) => ({ ano, mes, url })).sort((a, b) => b.mes - a.mes)
}

/** Linhas da planilha → [{ uf, cidade, total, tipos: { AUTOMOVEL: n, ... } }]. Acha o cabeçalho pela coluna "MUNICIPIO". */
function lerFrota(linhas) {
  const i = linhas.findIndex((l) => l && l.some((c) => sem(c) === 'MUNICIPIO') && l.some((c) => sem(c) === 'TOTAL'))
  if (i < 0) throw new Error('A planilha da frota mudou (sem as colunas MUNICIPIO e TOTAL)')
  const cab = linhas[i].map(sem)
  const iUf = cab.indexOf('UF'), iMun = cab.indexOf('MUNICIPIO'), iTot = cab.indexOf('TOTAL')
  const saida = []
  for (const l of linhas.slice(i + 1)) {
    if (!l || sem(l[iMun]) === 'MUNICIPIO' || !l[iUf] || !l[iMun]) continue
    const total = Number(l[iTot])
    if (!Number.isFinite(total)) continue
    const tipos = {}
    cab.forEach((c, k) => { if (k !== iUf && k !== iMun && k !== iTot && c) tipos[c] = Number(l[k]) || 0 })
    saida.push({ uf: sem(l[iUf]), cidade: sem(l[iMun]), total, tipos })
  }
  if (saida.length < 1000) throw new Error(`A planilha da frota veio curta (${saida.length} cidades)`)
  return saida
}
function agrupar(tipos) {
  const g = {}
  for (const [k, cols] of Object.entries(GRUPOS)) g[k] = cols.reduce((s, c) => s + (tipos[c] || 0), 0)
  return g
}
function somarTipos(ls) {
  const t = {}
  for (const l of ls) for (const [k, v] of Object.entries(l.tipos)) t[k] = (t[k] || 0) + v
  return t
}

async function populacao(lugar, buscar) {
  try {
    const nivel = lugar.tipo === 'estado' ? 'n3' : 'n6'
    const cod = lugar.tipo === 'estado' ? String(lugar.codigo).slice(0, 2) : lugar.codigo
    const r = await buscar(`https://apisidra.ibge.gov.br/values/t/6579/${nivel}/${cod}/v/9324/p/last/f/n`, { signal: AbortSignal.timeout(30000) })
    return r.ok ? Number((await r.json())[1]?.V) || null : null
  } catch { return null }
}

// As planilhas são as mesmas para todos os clientes: uma leitura por rodada (1 hora)
let cache = { em: 0, chave: '', dados: null }
async function planilhaDoMes(item, buscar) {
  const chave = item.url
  if (cache.chave === chave && Date.now() - cache.em < 3600000) return cache.dados
  const dados = await baixarLerApagar({ fonte: 'frota_veiculos', url: item.url, buscar, tentativas: 4, ler: (buf) => lerFrota(lerXlsx(buf)),
    resumo: (d) => `${d.length} cidades, frota de ${item.mes}/${item.ano}` })
  cache = { em: Date.now(), chave, dados }
  return dados
}
async function texto(url, buscar) {
  const r = await buscar(url, { headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' }, signal: AbortSignal.timeout(60000) })
  if (!r.ok) throw new Error(`Senatran respondeu ${r.status}`)
  return r.text()
}

async function coletarFrota(lugar, { buscar = fetch, antigo, cidadesDaUf } = {}) {
  const hoje = new Date()
  let lista = []
  for (const ano of [hoje.getFullYear(), hoje.getFullYear() - 1]) {
    lista = acharPlanilhas(await texto(pagina(ano), buscar).catch(() => ''), ano)
    if (lista.length) break
  }
  if (!lista.length) throw new Error('Não achei a planilha da frota na página da Senatran')
  const ult = lista[0]
  // nada novo: devolve o mesmo dado (sem baixar de novo)
  if (antigo && antigo.url === ult.url && antigo.total) return { ...antigo, reaproveitado: true }
  const linhas = await planilhaDoMes(ult, buscar)
  const anterior = acharPlanilhas(await texto(pagina(ult.ano - 1), buscar).catch(() => ''), ult.ano - 1).find((x) => x.mes === ult.mes)
  let linhasAnt = null
  if (anterior) { try { linhasAnt = await baixarLerApagar({ fonte: 'frota_veiculos', url: anterior.url, buscar, tentativas: 3, ler: (buf) => lerFrota(lerXlsx(buf)) }) } catch { linhasAnt = null } }
  const uf = sem(lugar.uf)
  const pop = await populacao(lugar, buscar)
  const rotuloMes = `${MESES[ult.mes - 1].replace('marco', 'março')} de ${ult.ano}`
  const base = { fonte: 'Senatran · frota por município e tipo', url: ult.url, unidade: 'veículos', periodo_rotulo: `${rotuloMes} · ${lugar.nome}`, mes: rotuloMes, ano: ult.ano, mes_num: ult.mes,
    aviso: 'Veículos com placa registrados no Detran, pela cidade do dono. Inclui carros, motos, ônibus, caminhões e reboques.' }
  const doLugar = (ls) => (lugar.tipo === 'estado' ? ls.filter((l) => l.uf === uf) : ls.filter((l) => l.uf === uf && l.cidade === sem(lugar.nome)))
  const meus = doLugar(linhas)
  if (!meus.length) throw new Error(`A planilha da frota não tem ${lugar.nome} (${lugar.uf})`)
  const tipos = somarTipos(meus)
  const total = meus.reduce((s, l) => s + l.total, 0)
  const antes = linhasAnt ? doLugar(linhasAnt).reduce((s, l) => s + l.total, 0) : null
  const grupos = agrupar(tipos)
  // nome com acento (a planilha vem "PALMEIRA DOS INDIOS")
  const nomes = {}
  if (lugar.tipo === 'estado') { try { for (const c of await (cidadesDaUf || require('./federal').cidadesDaUf)(lugar.uf)) nomes[sem(c.nome)] = c.nome } catch { /* fica o nome da planilha */ } }
  return {
    ...base, valor: total, total, grupos,
    pct_motos: total ? Math.round((grupos.motos / total) * 1000) / 10 : null,
    por_mil_habitantes: pop ? Math.round((total / pop) * 1000) : null, populacao: pop,
    ano_anterior: antes ? { total: antes, cresceu: total - antes, pct: Math.round(((total - antes) / antes) * 1000) / 10 } : null,
    ...(lugar.tipo === 'estado' ? { cidades: meus.sort((a, b) => b.total - a.total).map((l) => ({ nome: nomes[l.cidade] || l.cidade, total: l.total, motos: agrupar(l.tipos).motos })) } : {}),
  }
}

module.exports = { coletarFrota, acharPlanilhas, lerFrota, agrupar, GRUPOS }
