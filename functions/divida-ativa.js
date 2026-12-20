/*
 * Mapa da gestão, Arrecadação (20/12): estoque da dívida ativa (o que contribuintes devem ao governo e já foi inscrito
 * para cobrança), pelo balanço anual (DCA Anexo I-AB) que o próprio ente manda ao Tesouro (Siconfi,
 * apidatalake.tesouro.gov.br, sem chave). Soma curto e longo prazo, separa tributária e não tributária, mostra a
 * evolução ano a ano e compara com um ano de impostos e taxas (DCA Anexo I-C).
 * O quanto foi recuperado no ano não sai do DCA (a receita não vem separada por dívida ativa): fica de fora.
 */
const API = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca'
// Contas pelo código (o nome muda de grafia entre os anos: "Tributaria", "não Tributaria")
const CONTAS = {
  tributaria: [/^P1\.1\.2\.5\.0\.00\.00$/, /^P1\.2\.1\.1\.1\.04\.00$/],
  nao_tributaria: [/^P1\.1\.2\.6\.0\.00\.00$/, /^P1\.2\.1\.1\.1\.05\.00$/],
}
const IMPOSTOS = /^RO1\.1\.0\.0\.00\.0\.0$/ // Impostos, Taxas e Contribuições de Melhoria
const ANOS = 6

async function anexo(ente, ano, nome, buscar) {
  const q = new URLSearchParams({ an_exercicio: String(ano), no_anexo: nome, id_ente: String(ente) })
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(`${API}?${q}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (!r.ok) throw new Error(`Siconfi respondeu ${r.status}`)
      const j = await r.json()
      return Array.isArray(j.items) ? j.items : []
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

const soma = (itens, res) => {
  let achou = false, t = 0
  for (const re of res) for (const x of itens) if (re.test(String(x.cod_conta || ''))) { achou = true; t += Number(x.valor) || 0 }
  return achou ? Math.round(t * 100) / 100 : null
}

/** Itens dos anexos I-AB e I-C de um ano → { tributaria, nao_tributaria, total, impostos_ano }. */
function lerAno(ab, ic) {
  const tributaria = soma(ab, CONTAS.tributaria)
  const nao = soma(ab, CONTAS.nao_tributaria)
  if (tributaria == null && nao == null) return null
  const bruta = ic.filter((x) => IMPOSTOS.test(String(x.cod_conta || '')) && /Brutas/i.test(String(x.coluna || '')))
  const impostos = bruta.length ? Number(bruta[0].valor) || null : null
  return { tributaria: tributaria ?? 0, nao_tributaria: nao ?? 0, total: Math.round(((tributaria ?? 0) + (nao ?? 0)) * 100) / 100, impostos_ano: impostos }
}

async function coletarDividaAtiva(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const ente = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const serie = []
  for (let ano = hoje.getFullYear(); ano >= hoje.getFullYear() - ANOS && serie.length < ANOS; ano--) {
    const ab = await anexo(ente, ano, 'DCA-Anexo I-AB', buscar)
    if (!ab.length) continue
    let ic = []
    try { ic = await anexo(ente, ano, 'DCA-Anexo I-C', buscar) } catch { ic = [] }
    const l = lerAno(ab, ic)
    if (l) serie.push({ ano, ...l })
  }
  if (!serie.length) throw new Error('O Siconfi ainda não tem o balanço anual (DCA) deste ente')
  serie.sort((a, b) => a.ano - b.ano)
  const u = serie[serie.length - 1]
  const p = serie.length > 1 ? serie[serie.length - 2] : null
  const anosDeImposto = u.impostos_ano ? Math.round((u.total / u.impostos_ano) * 10) / 10 : null
  return {
    valor: u.total, unidade: 'reais em dívida ativa', fonte: 'Siconfi (Tesouro Nacional) · DCA Anexos I-AB e I-C', local: estado ? 'estado' : 'cidade',
    ano: u.ano, total: u.total, tributaria: u.tributaria, nao_tributaria: u.nao_tributaria, impostos_ano: u.impostos_ano,
    anos_de_imposto: anosDeImposto,
    variacao: p && p.total ? Math.round(((u.total - p.total) / p.total) * 1000) / 10 : null,
    ano_anterior: p ? p.ano : null, total_anterior: p ? p.total : null,
    serie,
    periodo_rotulo: `saldo em 31/12/${u.ano} (balanço anual de ${u.ano}) · ${lugar.nome}`,
    aviso: 'Dívida ativa é o que pessoas e empresas devem ao governo (impostos, multas e taxas não pagos) e já foi inscrito para cobrança. Soma o que o balanço classifica como de curto e de longo prazo. Parte desse valor é antiga e difícil de receber; o balanço não mostra quanto foi recuperado no ano.',
  }
}

module.exports = { coletarDividaAtiva, lerAno, CONTAS }
