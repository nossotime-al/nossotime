/*
 * A parte de cada pasta no pente-fino (dono 23/12: "Sim" para cada secretário ver o Fora da curva e os Gastos absurdos só da
 * pasta dele). O Fora da curva soma por empresa em todos os órgãos juntos; para o secretário a conta é refeita só com os pagamentos
 * da pasta dele, senão ele veria o dinheiro das outras (os estagiários da Educação são 21% do total da prefeitura).
 * Pasta sem área conhecida (Fazenda, Gestão, Turismo) é achada pelo nome da secretaria.
 */
const { secretariaDe, areaDoOrgao } = require('./pncp')
const { sem, UG_DE_FORA } = require('./pente-fino-sinais')

const memo = new Map()
/** Órgão do portal → a pasta dele: a área (saude, educacao...) ou, sem área conhecida, o próprio órgão. */
function pastaDoOrgao(nome) {
  const n = String(nome || '')
  if (!memo.has(n)) { const s = secretariaDe({ unidadeOrgao: { nomeUnidade: n }, orgaoEntidade: { razaoSocial: n } }); memo.set(n, { chave: s.area || s.chave, area: s.area || null, nome: s.nome }) }
  return memo.get(n)
}

const COMUM = new Set('secretaria secretario estado estadual municipal municipio extraordinaria especial executiva fundo prefeitura de da do das dos e a o para'.split(' '))
const palavras = (t) => sem(t).split(/[^a-z0-9]+/).filter((w) => w && !COMUM.has(w))

/**
 * O órgão é da pasta desta pessoa? Órgão com área conhecida só entra na pasta da mesma área; sem área, vale o nome da secretaria
 * (todas as palavras dele têm que estar no nome do órgão, inteiro ou uma das partes separadas por traço, como a sigla).
 * @param {{ area: string | null, nome?: string }} quem area do cargo ('org:...' quando o nome não diz a área) e o nome da secretaria
 */
function daPasta(quem) {
  const partes = String(quem.nome || '').split(/\s[-–|/]\s|[()]/)
  const opcoes = [palavras(quem.nome), ...(partes.length > 1 ? partes.map(palavras) : [])].filter((l) => l.length)
  return (nomeDoOrgao, area) => {
    if (area) return area === quem.area
    const a = areaDoOrgao(nomeDoOrgao || '')
    if (a) return a === quem.area
    if (!/^org:/.test(quem.area || '')) return false
    const o = new Set(palavras(nomeDoOrgao))
    return opcoes.some((l) => l.every((w) => o.has(w)))
  }
}

/**
 * O Fora da curva de cada pasta, só com os pagamentos dela.
 * @param {{ pagos: object, antes?: object, itensMesa?: { fornecedor?: string, sec_nome?: string, area?: string | null, flags?: unknown[] }[], lugar: object, agora?: number }} d
 * @param {(itens: object[]) => object[]} [ajustar] calendário e código único, igual ao da lista do chefe
 */
function curvaDasPastas({ pagos, antes = {}, itensMesa = [], lugar, agora = Date.now() }, ajustar = (l) => l) {
  const { foraDaCurva } = require('./pente-fino-curva')
  const pastas = new Map()
  const separar = (meses, onde) => {
    for (const [m, x] of Object.entries(meses || {})) for (const l of (x && x.linhas) || []) {
      if (!l.ug || UG_DE_FORA.test(sem(l.ug))) continue
      const s = pastaDoOrgao(l.ug)
      if (!pastas.has(s.chave)) pastas.set(s.chave, { ...s, pagos: {}, antes: {} })
      const p = pastas.get(s.chave)[onde]
      ;(p[m] ||= { linhas: [] }).linhas.push(l)
    }
  }
  separar(pagos, 'pagos'); separar(antes, 'antes')
  const out = {}
  // os meses são os mesmos para todas: mês sem pagamento da pasta conta como zero (é o atraso)
  const cheios = (x, todos) => Object.fromEntries(Object.keys(todos || {}).map((m) => [m, x[m] || { linhas: [] }]))
  for (const [k, p] of pastas) {
    const mesa = itensMesa.filter((i) => (i.area || pastaDoOrgao(i.sec_nome).chave) === k)
    const { itens } = foraDaCurva(cheios(p.pagos, pagos), mesa, lugar, { agora, antes: cheios(p.antes, antes) })
    if (itens.length) out[k] = { nome: p.nome, area: p.area, itens: ajustar(itens) }
  }
  return out
}

module.exports = { pastaDoOrgao, daPasta, curvaDasPastas }
