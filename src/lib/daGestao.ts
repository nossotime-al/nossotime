/*
 * De quem é o número (dono 24/12 9h48): "os números têm que aparecer quando for ruim, mas referente à gestão do chefe. Se for governo, do
 * governo, não de outro município; prefeito, a ele; secretários, a eles". Número de outro lugar (Brasil, outra capital, outro estado; para o
 * Governador, os de prefeitura; para o Prefeito, os do Estado) continua na tela para comparar, mas não acende. O secretário já vê só as
 * páginas da área dele. Nada fixo de cliente: o lugar vem de instituicoes_extensoes/{inst}/lugar. Sem imports: a trava roda direto.
 */
export type Gestao = { tipo?: string; nome?: string }
const limpo = (t = '') => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()
const ESTADOS = 'acre alagoas amapa amazonas bahia ceara distrito federal|espirito santo|goias maranhao mato grosso|mato grosso do sul|minas gerais|para|paraiba parana pernambuco piaui rio de janeiro|rio grande do norte|rio grande do sul|rondonia roraima santa catarina|sao paulo|sergipe tocantins'
const CAPITAIS = 'aracaju belem belo horizonte|boa vista|brasilia campo grande|cuiaba curitiba florianopolis fortaleza goiania joao pessoa|macapa maceio manaus natal palmas porto alegre|porto velho|recife rio branco|rio de janeiro|salvador sao luis|sao paulo|teresina vitoria'
const COMPOSTOS = /distrito federal|espirito santo|mato grosso do sul|mato grosso|minas gerais|rio de janeiro|rio grande do norte|rio grande do sul|santa catarina|sao paulo|belo horizonte|boa vista|campo grande|joao pessoa|porto alegre|porto velho|rio branco|sao luis/g
const nomes = (t: string) => new Set([...(t.match(COMPOSTOS) ?? []), ...t.replace(COMPOSTOS, ' ').split(/[|\s]+/).filter(Boolean)])
const LUGARES = new Set([...nomes(ESTADOS), ...nomes(CAPITAIS)])
/** cabeçalho ou título que avisa: aqui cada linha é um lugar */
const LISTA_DE_LUGARES = /^(municipios?|cidades?|capita(l|is)|estados?|uf|prefeituras?)$|^(cidades|capitais|estados|municipios|prefeituras|governos)\b|\b(maiores partes|melhores|piores) do (estado|brasil|nordeste)\b|\b(por|entre|outr[oa]s|demais) (os |as )?(municipios?|cidades?|capita(l|is)|estados?|prefeituras?)\b/

export function foraDaGestao(l: { nome: string; secao?: string; /** cabeçalho da primeira coluna, quando é tabela */ coluna?: string }, g?: Gestao | null): boolean {
  if (!g?.nome) return false
  const n = limpo(l.nome).replace(/\s*[(/-]\s*[a-z]{2}\)?$/, ''), meu = limpo(g.nome), estado = g.tipo === 'estado'
  if (n === meu || n === `prefeitura de ${meu}` || n === `governo de ${meu}` || n === `estado de ${meu}`) return false
  if (/^(brasil|nordeste|sudeste|centro-oeste|regiao (norte|sul|nordeste|sudeste|centro-oeste))\b|\bmedia (nacional|do brasil|do nordeste|das capitais|dos estados)\b/.test(n)) return true
  if (LUGARES.has(n.replace(/^(prefeitura|governo|estado) d[aeo] /, ''))) return true
  if (LISTA_DE_LUGARES.test(limpo(l.coluna)) || LISTA_DE_LUGARES.test(limpo(l.secao))) return !n.includes(meu)
  return estado ? /\b(prefeituras?|rede municipal|municipal|municipais)\b/.test(n) : /\b(governo do estado|rede estadual|estadual|estaduais)\b/.test(n)
}
