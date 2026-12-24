/*
 * 23/12 (terceira leva): o que existe em cada bairro, das planilhas do Observatório da Cidade de Maceió (IPLAM, Prefeitura):
 * escolas, unidades de saúde, CRAS e outros da assistência, praças, areninhas, pontos de ônibus e projetos com a fase.
 * As planilhas não têm data: a tela avisa. Guarda também o resumo por bairro (campo `bairros`), para cruzar com outros dados.
 * Uma planilha fora do ar não derruba as outras; só falha se faltarem escolas ou saúde.
 */
const { br, sem, maiores, umaVez, pegar } = require('./painel-oficial')
const { chave } = require('./bairros-populacao')

const G = 'https://docs.google.com/spreadsheets/d/'
const CIDADES = {
  2704302: { nome: 'Maceió', link: 'https://observatoriodacidade.maceio.al.gov.br/', abas: {
    escolas: ['1RxZer8J5EGiD36fy6PfA3YTuxzYT2dmT', 2118711417], saude: ['1zEBvc-3unlsfgEhArWUm2nXSTGx_bIEw', 1892473997], assistencia: ['1d0AThlySUUsm0wYNqMFnOttaiJG2VBWZ', 76334251],
    pracas: ['1I_7VmAU-3MtiuWJDsOGSANn5B3K2OSiv', 144429974], areninhas: ['1-Qwq-1hT3bvZQyTmKb1h5q1ObU_grlZI', 132474675], onibus: ['1PHEvkxevz7he7MTXt8AxaZDwJaHvXlOD', 2018950390], projetos: ['1hJtKhaPfLPQUkU12hPnT5pu4eRNtjGRK', 2072502705] } },
}
const doLugar = (lugar) => CIDADES[lugar.codigo] || (lugar.tipo === 'estado' ? Object.entries(CIDADES).filter(([c]) => c.startsWith(String(lugar.codigo).slice(0, 2))).map(([, v]) => v)[0] : null) || null
let baixarTexto = async (url) => (await pegar(url)).text()
function _paraTeste({ texto } = {}) { if (texto) baixarTexto = texto }

/** CSV do Google → [{ coluna sem acento: valor }] */
function lerCsv(texto) {
  const ls = texto.replace(/"((?:[^"]|"")*)"/g, (t) => t.replace(/\s*\r?\n\s*/g, ' ')).split(/\r?\n/).filter(Boolean).map((l) => [...l.matchAll(/"((?:[^"]|"")*)"/g)].map((m) => m[1].trim()))
  const cab = (ls[0] || []).map(sem)
  if (!cab.includes('bairro')) throw new Error('A planilha do Observatório da Cidade mudou de formato (sem a coluna de bairro). O último dado bom continua.')
  return ls.slice(1).map((l) => Object.fromEntries(cab.map((c, i) => [c, l[i] || '']))).filter((x) => x.bairro && x.bairro !== '-' && !/^n[aã]o informado$/i.test(x.bairro))
}
async function ler(c) {
  const out = {}
  await Promise.all(Object.entries(c.abas).map(async ([k, [id, gid]]) => { try { out[k] = lerCsv(await baixarTexto(`${G}${id}/gviz/tq?tqx=out:csv&gid=${gid}`)) } catch (x) { out[k] = null; console.log(`[bairros_estrutura] ${k}: ${x.message}`) } }))
  if (!out.escolas || !out.saude) throw new Error('As planilhas de escolas e de saúde da Prefeitura não abriram. O último dado bom continua.')
  return out
}
const GRUPOS = [['escolas', 'escolas'], ['saude', 'unidades de saúde'], ['assistencia', 'da assistência'], ['pracas', 'praças'], ['areninhas', 'areninhas'], ['onibus', 'pontos de ônibus'], ['projetos', 'projetos']]
const areninhaPronta = (x) => /inaugurada|concluida/.test(sem(x['status de execucao da obra']))

async function coletarBairrosEstrutura(lugar) {
  const c = doLugar(lugar)
  if (!c) return { valor: null, so_outro: true, aviso: 'Esta cidade ainda não tem planilha aberta da estrutura por bairro que o robô saiba ler.', fonte: 'Prefeitura' }
  const d = await umaVez(`estrutura ${c.nome}`, () => ler(c)), q = (k) => (d[k] || []).length
  const m = new Map()
  for (const [k] of GRUPOS) for (const x of d[k] || []) { const id = chave(x.bairro), b = m.get(id) || { nome: x.bairro, chave: id }; b[k] = (b[k] || 0) + 1; m.set(id, b) }
  const bairros = [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome)), conta = (k, valor, n = 12) => maiores(d[k] || [], valor, () => 1, n)
  const feitas = (d.areninhas || []).filter(areninhaPronta).length, obras = (d.projetos || []).filter((x) => /execucao/.test(sem(x.fase)) && /^em /.test(sem(x.fase)))
  const semSaude = bairros.filter((b) => !b.saude && b.escolas)
  const lista = (k) => conta(k, (x) => m.get(chave(x.bairro)).nome)
  const blocos = [
    { kpis: [{ v: br(q('escolas')), r: 'escolas públicas' }, { v: br(q('saude')), r: 'unidades de saúde' }, d.pracas && { v: br(q('pracas')), r: 'praças' }, d.areninhas && { v: `${feitas} de ${q('areninhas')}`, r: 'areninhas prontas' }].filter(Boolean) },
    { titulo: 'PROJETOS DA PREFEITURA, POR FASE', barras: conta('projetos', (x) => x.fase) },
    { titulo: 'BAIRROS COM MAIS PROJETOS', barras: lista('projetos') },
    { titulo: 'BAIRROS COM OBRA EM EXECUÇÃO', barras: maiores(obras, (x) => m.get(chave(x.bairro)).nome, () => 1, 12) },
    { titulo: 'BAIRROS COM MAIS ESCOLAS', barras: lista('escolas') },
    { titulo: 'BAIRROS COM MAIS UNIDADES DE SAÚDE', barras: lista('saude') },
    { titulo: 'BAIRROS COM ESCOLA E SEM UNIDADE DE SAÚDE NA LISTA', nota: 'O número é a quantidade de escolas do bairro. O morador pode ser atendido no bairro ao lado.', barras: semSaude.sort((a, b) => b.escolas - a.escolas).slice(0, 12).map((b) => ({ nome: b.nome, n: b.escolas })) },
    { titulo: 'ASSISTÊNCIA SOCIAL, POR TIPO', barras: conta('assistencia', (x) => ({ acolhimento: 'Acolhimento', pop: 'Centro POP' })[sem(x['classific.'])] || x['classific.']) },
    { titulo: 'BAIRROS COM MAIS PRAÇAS', barras: lista('pracas') },
    { titulo: 'BAIRROS COM MAIS PONTOS DE ÔNIBUS', barras: lista('onibus') },
  ].filter((b) => b.kpis || b.barras.length)
  return {
    valor: q('escolas') + q('saude'), unidade: 'escolas e unidades de saúde', fonte: `Observatório da Cidade · Prefeitura de ${c.nome}`, link: c.link, periodo_rotulo: `planilhas sem data no site${lugar.tipo === 'estado' ? `, só ${c.nome}` : ''}`,
    bairros, blocos,
    aviso: 'A Prefeitura não informa a data das planilhas. Uma fase pode já ter mudado: confirme antes de cobrar.',
  }
}
module.exports = { coletarBairrosEstrutura, lerCsv, _paraTeste }
