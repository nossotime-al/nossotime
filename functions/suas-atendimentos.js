/*
 * Varredura 23/12: o que CRAS, CREAS e Centros POP atenderam (Registro Mensal de Atendimentos, RMA, do MDS). Uma planilha por
 * tipo de unidade e por ano, já tratada pelo MDS, na página da Vigilância Socioassistencial. Traz cada unidade, mês a mês.
 * O robô acha o ano mais novo na página, baixa (uns 50 MB), lê só as linhas do estado na aba "Base tratada" e apaga.
 */
const { MESES, num, br, sem, titulo, maiores, umaVez, pegar } = require('./painel-oficial')
const { baixarLerApagar } = require('./robo-arquivos')
const { linhasDaPlanilha } = require('./sinesp')

const PAGINA = 'https://aplicacoes.mds.gov.br/sagi/snas/vigilancia/index2.php'
const TIPOS = { cras: /RMA_CRAS_/i, creas: /RMA_CREAS_/i, pop: /RMA_Centro_POP_/i }
const LEITOR = 1

/** Planilha mais nova de cada tipo: { cras: { ano, url }, ... } */
function acharPlanilhas(html) {
  const links = [...String(html).matchAll(/href="([^"]+\.xlsx)"/gi)].map((m) => m[1].replace(/&amp;/g, '&'))
  const out = {}
  for (const [k, re] of Object.entries(TIPOS)) {
    const l = links.filter((u) => re.test(u)).map((u) => ({ url: u, ano: Number((u.match(/crit[eé]rios_(20\d{2})/i) || [])[1]) })).filter((x) => x.ano).sort((a, b) => b.ano - a.ano)
    if (l.length) out[k] = l[0]
  }
  if (!out.cras) throw new Error('A página do MDS não trouxe as planilhas do Registro Mensal de Atendimentos')
  return out
}
const limpo = (t) => String(t ?? '').replace(/^'|'$/g, '').trim()
/** "'CRAS Sônia Sampaio'" → "CRAS Sônia Sampaio"; tudo em maiúsculas vira título. */
const unidade = (t) => { const s = limpo(t); return s === s.toUpperCase() ? titulo(s).replace(/\b(Cras|Creas|Pop|I{1,3}|Ii|Iii|Iv)\b/g, (x) => x.toUpperCase()) : s }

let lerPlanilha = (url, uf) => baixarLerApagar({ fonte: 'suas_atendimentos', url, ler: async (buf) => {
  const re = new RegExp(`<v>${uf}\\d{4}</v>`), out = []
  for await (const r of linhasDaPlanilha(buf, { aba: /^base tratada$/i, filtro: (row) => re.test(row) })) {
    if (!String(r.IBGE || '').startsWith(uf)) continue // o filtro da linha pega também população "27xxxx" de cidade de outro estado
    if (r.Ind_duplicidade && !/principal/i.test(r.Ind_duplicidade)) continue
    out.push(r)
  }
  if (!out.some((r) => r.IBGE && num(r.a1) > 0)) throw new Error('O MDS mudou o formato do Registro Mensal de Atendimentos. O último dado bom continua.')
  return out
}, resumo: (l) => `${l.length} linhas do estado` })
let paginaHtml = async () => (await pegar(PAGINA)).text()
function _paraTeste({ planilha, pagina } = {}) { if (planilha) lerPlanilha = planilha; if (pagina) paginaHtml = pagina }

const soma = (l, k) => l.reduce((t, r) => t + num(r[k]), 0)
/** Quem está em acompanhamento fica o mês todo: some os meses e divide (média por mês), senão conta a mesma família 12 vezes. */
const porMes = (l, k) => { const m = new Set(l.map((r) => r.mes)).size; return m ? Math.round(soma(l, k) / m) : 0 }
const barras = (l, itens) => itens.map(([nome, k]) => ({ nome, n: soma(l, k) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)

function resumir({ cras = [], creas = [], pop = [] }, lugar, ano) {
  const estado = lugar.tipo === 'estado', cod = String(lugar.codigo).slice(0, 6)
  const meu = (l) => l.filter((r) => (estado ? String(r.IBGE).startsWith(cod) : String(r.IBGE).slice(0, 6) === cod))
  const a = meu(cras), b = meu(creas), c = meu(pop)
  if (!a.length && !b.length) throw new Error(`O Registro Mensal de Atendimentos não trouxe unidades de ${lugar.nome}`)
  const un = (l) => new Set(l.map((r) => r.NU_IDENTIFICADOR)).size
  const lista = (l, k) => maiores(l, (r) => (estado ? limpo(r['Município']) || titulo(limpo(r.municipio)) : unidade(r.nome_unidade)), (r) => num(r[k]), 20)
  const blocos = []
  if (a.length) blocos.push(
    { titulo: `CRAS (${un(a)} UNIDADES)`, kpis: [{ v: br(soma(a, 'c1')), r: 'atendimentos individuais no ano' }, { v: br(porMes(a, 'a1')), r: 'famílias acompanhadas, em média, por mês' }, { v: br(soma(a, 'c6')), r: 'visitas às casas no ano' }] },
    { titulo: 'O QUE O CRAS ENCAMINHOU', barras: barras(a, [['Entrada no Cadastro Único', 'c2'], ['Atualização do Cadastro Único', 'c3'], ['Pedido de BPC', 'c4'], ['Encaminhado ao CREAS', 'c5'], ['Auxílio-natalidade', 'c7'], ['Auxílio-funeral', 'c8'], ['Outros benefícios eventuais', 'c9']]) },
    { titulo: estado ? 'ATENDIMENTOS DO CRAS POR CIDADE' : 'ATENDIMENTOS EM CADA CRAS', barras: lista(a, 'c1') })
  if (b.length) blocos.push(
    { titulo: `CREAS (${un(b)} UNIDADES)`, kpis: [{ v: br(porMes(b, 'a1')), r: 'casos acompanhados, em média, por mês' }, { v: br(soma(b, 'b6')), r: 'pessoas vítimas de violência que entraram no ano' }, { v: br(soma(b, 'm1')), r: 'atendimentos individuais no ano' }] },
    { titulo: 'QUEM CHEGOU AO CREAS POR VIOLÊNCIA', barras: barras(b, [['Criança ou adolescente: violência em casa', 'c1'], ['Criança ou adolescente: abuso sexual', 'c2'], ['Criança ou adolescente: exploração sexual', 'c3'], ['Criança ou adolescente: abandono', 'c4'], ['Trabalho infantil', 'c5'], ['Idoso: violência em casa', 'd1'], ['Idoso: abandono', 'd2'], ['Pessoa com deficiência: violência em casa', 'e1'], ['Mulher: violência em casa', 'f1'], ['Discriminação por orientação sexual', 'h1']]) },
    { titulo: estado ? 'ATENDIMENTOS DO CREAS POR CIDADE' : 'ATENDIMENTOS EM CADA CREAS', barras: lista(b, 'm1') })
  if (c.length) blocos.push(
    { titulo: `CENTRO POP, POPULAÇÃO DE RUA (${un(c)} ${un(c) === 1 ? 'UNIDADE' : 'UNIDADES'})`, kpis: [{ v: br(porMes(c, 'a1')), r: 'pessoas em situação de rua atendidas, em média, por mês' }, { v: br(soma(c, 'd1')), r: 'atendimentos no ano' }, { v: br(soma(c, 'c1') + soma(c, 'c2')), r: 'incluídas ou atualizadas no Cadastro Único' }] },
    { titulo: 'SITUAÇÃO DE QUEM O CENTRO POP ATENDEU (SOMA DOS MESES)', barras: barras(c, [['Uso de crack ou outras drogas', 'b1'], ['Migrantes', 'b2'], ['Doença ou transtorno mental', 'b3']]) },
    { titulo: estado ? 'ATENDIMENTOS DO CENTRO POP POR CIDADE' : 'ATENDIMENTOS EM CADA CENTRO POP', barras: lista(c, 'd1') })
  const meses = Math.max(...[...a, ...b, ...c].map((r) => num(r.mes)))
  return {
    valor: soma(a, 'c1'), unidade: 'atendimentos nos CRAS no ano', ano, leitor: LEITOR, fonte: 'Registro Mensal de Atendimentos · MDS', link: PAGINA,
    periodo_rotulo: meses >= 12 ? `ano de ${ano}` : `janeiro a ${MESES[meses - 1]} de ${ano}`, blocos: blocos.filter((x) => x.kpis || x.barras.length),
    aviso: 'É o que cada unidade informou ao Ministério, já com a limpeza que o próprio Ministério faz. A mesma pessoa pode aparecer em mais de um mês. O Ministério publica o ano fechado, no ano seguinte.',
  }
}

async function coletarSuasAtendimentos(lugar, { antigo } = {}) {
  const p = acharPlanilhas(await paginaHtml())
  const arquivos = Object.values(p).map((x) => x.url).join(' ')
  if (antigo && antigo.arquivos === arquivos && antigo.leitor === LEITOR && Array.isArray(antigo.blocos)) {
    const { coletado_em, tentativa_em, erro, falhas_seguidas, falhou_desde, ...resto } = antigo
    return resto
  }
  const uf = String(lugar.codigo).slice(0, 2), dados = {}
  // uma de cada vez: são planilhas grandes. Só entram as do mesmo ano do CRAS (não mistura anos na mesma página)
  for (const [k, x] of Object.entries(p)) if (x.ano === p.cras.ano) dados[k] = await umaVez(`rma ${x.url} ${uf}`, () => lerPlanilha(x.url, uf))
  return { ...resumir(dados, lugar, p.cras.ano), arquivos }
}
module.exports = { coletarSuasAtendimentos, acharPlanilhas, resumir, unidade, _paraTeste, sem }
