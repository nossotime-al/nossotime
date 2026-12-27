/*
 * Dono 27/12: "escolher mais clientes na opção de receber API, dizer para onde vai aquela informação". Aqui ficam as contas puras
 * (sem banco e sem internet) da entrada de dados da Central de conexões:
 *  - quais páginas do painel cada cliente tem (a mesma regra vePara de src/telas/DadosTela.tsx; a lista vem de paginas-dados.json,
 *    gerada por scripts/paginas-dados.mjs);
 *  - o endereço com {ibge} e {uf}, trocados pelo código e pela sigla do lugar de cada cliente;
 *  - o quadro que aparece na página: uma tabela curta, sem dado pessoal.
 */
const PAGINAS = require('./paginas-dados.json')

const NOVA = 'nova'
const MAX_LINHAS = 200
const MAX_COLUNAS = 8
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

/* ------------------------------------------------------------------ páginas de cada cliente */
/** Área da secretaria pelo nome: igual a areaDoOrgao (src/telas/DadosTela.tsx). */
function areaDoOrgao(nome = '') {
  const n = sem(nome)
  if (/saude|\bsms\b|sesau|semsa/.test(n)) return 'saude'
  if (/educa|semed|seduc/.test(n)) return 'educacao'
  if (/assist|social/.test(n)) return 'assistencia-social'
  if (/cultura/.test(n)) return 'cultura'
  if (/esporte|lazer/.test(n)) return 'desporto-e-lazer'
  if (/agricult/.test(n)) return 'agricultura'
  if (/trabalho|emprego|desenvolvimento econ/.test(n)) return 'trabalho'
  if (/ambient/.test(n)) return 'gestao-ambiental'
  if (/seguranca/.test(n)) return 'seguranca-publica'
  if (/transporte|mobilidade/.test(n)) return 'transporte'
  if (/saneamento/.test(n)) return 'saneamento'
  if (/infraestrutura|obras|urban/.test(n)) return 'urbanismo'
  return null
}
const doTopo = (c) => Boolean(c.gabinete || c.governanca)
const DAS_CONTAS_NOME = /fazenda|sefaz|financ|planej|seplag|orcament|\beconomia\b/
/** As páginas que o painel deste cliente tem. Gabinete e super secretaria: todas. Secretaria: as da área dela. */
function paginasDe(cli) {
  if (doTopo(cli)) return PAGINAS.paginas.map((p) => p.id)
  const area = areaDoOrgao(cli.nome)
  return PAGINAS.paginas.filter((p) => (area
    ? (p.areas || []).includes(area) || PAGINAS.por_area.includes(p.id) || (p.id === 'cauc' && PAGINAS.cauc_de.includes(area))
    : DAS_CONTAS_NOME.test(sem(cli.nome)) && PAGINAS.das_contas.includes(p.id))).map((p) => p.id)
}

/* ------------------------------------------------------------------ endereço por lugar */
const UF = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const temLugar = (url) => /\{(ibge|uf)\}/i.test(String(url))
/** Troca {ibge} e {uf} pelo lugar do cliente. null = o endereço pede o código e o cliente não tem. */
function enderecoDe(url, codigo) {
  if (!temLugar(url)) return String(url)
  const c = String(codigo || '').replace(/\D/g, '')
  if (!UF[c.slice(0, 2)] || (c.length !== 2 && c.length !== 7)) return null
  return String(url).replace(/\{ibge\}/gi, c).replace(/\{uf\}/gi, UF[c.slice(0, 2)])
}

/* ------------------------------------------------------------------ o quadro da página */
/** Colunas que identificam uma pessoa: nunca vão para a página. */
const PESSOAL = /(^|_)(cpf|rg|cns|cartao_sus|cartao_nacional|pis|nis|senha|password|token|email|e_mail|telefone|celular|fone|whatsapp|endereco|logradouro|cep|nascimento|data_nasc|dt_nasc|mae|pai|filiacao|paciente|beneficiario|aluno|cidadao|usuario|titular)(_|$)/
const DE_PESSOA = /(^|_)(cpf|cns|cartao_sus|nis|nascimento|data_nasc|dt_nasc|mae|filiacao|paciente|beneficiario|aluno|cidadao|titular)(_|$)/
const chaveDe = (k) => sem(String(k).replace(/([a-z0-9])([A-Z])/g, '$1_$2')).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
const simples = (v) => v === null || ['string', 'number', 'boolean'].includes(typeof v)
const titulo = (k) => { const t = String(k).replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_.]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60); return t.charAt(0).toUpperCase() + t.slice(1) }
const celula = (v) => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return Number.isFinite(v) ? v : ''
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  return String(v).replace(/[\u0000-\u001f]/g, ' ').replace(/\d{3}\.?\d{3}\.?\d{3}-\d{2}/g, '•••').replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '•••').trim().slice(0, 140)
}
/** A lista principal da resposta: na raiz ou na primeira lista de dentro (até 3 níveis). */
function acharLista(j, nivel = 0) {
  if (Array.isArray(j)) return j
  if (!j || typeof j !== 'object' || nivel > 2) return null
  for (const v of Object.values(j)) if (Array.isArray(v)) return v
  for (const v of Object.values(j)) { const l = acharLista(v, nivel + 1); if (l) return l }
  return null
}
/** Um nível de grupo vira coluna: { cidade: { nome: 'X' } } → cidade_nome. */
function plano(o) {
  const r = {}
  for (const [k, v] of Object.entries(o)) {
    if (simples(v)) r[k] = v
    else if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k2, v2] of Object.entries(v)) if (simples(v2)) r[`${k}_${k2}`] = v2
  }
  return r
}
/** Tabela curta para a página: { colunas, linhas, total, tirou } (tirou = colunas pessoais que ficaram de fora). */
function montarQuadro(j) {
  const l = acharLista(j)
  if (l && l.length && l.every(simples)) return { colunas: ['Valor'], linhas: l.slice(0, MAX_LINHAS).map((v) => [celula(v)]), total: l.length, tirou: 0 }
  const objetos = l ? l.filter((x) => x && typeof x === 'object' && !Array.isArray(x)).slice(0, MAX_LINHAS).map(plano) : null
  if (objetos && objetos.length) {
    const chaves = [...new Set(objetos.slice(0, 50).flatMap((o) => Object.keys(o)))]
    const temPessoa = chaves.some((k) => DE_PESSOA.test(chaveDe(k)))
    const boas = chaves.filter((k) => !PESSOAL.test(chaveDe(k)) && !(temPessoa && /(^|_)nome(_|$)/.test(chaveDe(k))))
    const cols = boas.filter((k) => objetos.some((o) => celula(o[k]) !== '')).slice(0, MAX_COLUNAS)
    return { colunas: cols.map(titulo), linhas: cols.length ? objetos.map((o) => cols.map((k) => celula(o[k]))) : [], total: l.length, tirou: chaves.length - boas.length }
  }
  if (l) return { colunas: [], linhas: [], total: l.length, tirou: 0 }
  if (j && typeof j === 'object') {
    const p = Object.entries(plano(j)), boas = p.filter(([k]) => !PESSOAL.test(chaveDe(k)))
    return { colunas: ['Informação', 'Valor'], linhas: boas.slice(0, 60).map(([k, v]) => [titulo(k), celula(v)]), total: p.length ? 1 : 0, tirou: p.length - boas.length }
  }
  return simples(j) && j !== null ? { colunas: ['Valor'], linhas: [[celula(j)]], total: 1, tirou: 0 } : { colunas: [], linhas: [], total: 0, tirou: 0 }
}
/** O banco não aceita . # $ / [ ] nem nome vazio: a resposta deles é guardada com esses sinais trocados. */
function paraBanco(v) {
  if (Array.isArray(v)) return v.map(paraBanco)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k.replace(/[.#$/[\]\u0000-\u001f\u007f]/g, '_').slice(0, 200) || '_', paraBanco(x)]))
  return v === undefined ? null : v
}

module.exports = { NOVA, PAGINAS, areaDoOrgao, paginasDe, temLugar, enderecoDe, montarQuadro, paraBanco }
