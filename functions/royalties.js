/*
 * Mapa da gestão, Dinheiro que chega (20/12): royalties e compensações financeiras (petróleo e gás, minérios, água das
 * hidrelétricas) que a cidade ou o estado recebeu, pelo balanço anual que o próprio ente manda ao Tesouro (Siconfi,
 * DCA Anexo I-C, apidatalake.tesouro.gov.br, sem chave), coluna "Receitas Brutas Realizadas":
 *   1.7.1.2.50 hídricos, 1.7.1.2.51 minerais (CFEM), 1.7.1.2.52 petróleo (royalties, excedente, Fundo Especial do
 *   Petróleo), 1.7.2.2.52 royalties de petróleo repassados pelo Estado à cidade; 1.7.1.2.00 + 1.7.2.2.00 = total.
 * Últimos 6 anos e o peso no total das receitas correntes. A ANP divulga por mês, mas o site dela não é liberado aqui.
 */
const API = 'https://apidatalake.tesouro.gov.br/ords/siconfi/tt/dca'
const ANOS = 6
const TIPOS = [
  // plano de contas até 2021: 1.7.x.8.02.1 hídricos, .2 CFEM, .3 a .6 petróleo (royalties, excedente, participação, FEP)
  ['petroleo', 'Petróleo e gás (royalties, excedente e Fundo Especial)', [/^RO1\.7\.[12]\.2\.52\.0\.0$/, /^RO1\.7\.[12]\.8\.02\.[3-6]\.0$/]],
  ['minerais', 'Minérios (CFEM)', [/^RO1\.7\.[12]\.2\.51\.0\.0$/, /^RO1\.7\.[12]\.8\.02\.2\.0$/]],
  ['hidricos', 'Água das hidrelétricas', [/^RO1\.7\.[12]\.2\.50\.0\.0$/, /^RO1\.7\.[12]\.8\.02\.1\.0$/]],
  ['outras', 'Outras compensações', [/^RO1\.7\.[12]\.2\.99\.0\.0$/]],
]
const DETALHE = [
  ['Royalties do petróleo (Lei 7.990/89)', /^RO1\.7\.1\.(2\.52\.1|8\.02\.3)\.0$/],
  ['Excedente da produção (Lei 9.478/97)', /^RO1\.7\.1\.(2\.52\.2|8\.02\.4)\.0$/],
  ['Fundo Especial do Petróleo (FEP)', /^RO1\.7\.1\.(2\.52\.4|8\.02\.6)\.0$/],
  ['Royalties repassados pelo Estado', /^RO1\.7\.2\.(2\.52\.0|8\.02\.3)\.0$/],
]
const TOTAL = [/^RO1\.7\.[12]\.2\.00\.0\.0$/, /^RO1\.7\.[12]\.8\.02\.0\.0$/]
const CORRENTES = /^RO1\.0\.0\.0\.00\.0\.0$/

async function anexoIC(ente, ano, buscar) {
  const q = new URLSearchParams({ an_exercicio: String(ano), no_anexo: 'DCA-Anexo I-C', id_ente: String(ente) })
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

const r2 = (v) => Math.round(v * 100) / 100
/** Soma as contas (uma vez cada código) na coluna de receita bruta. */
function somar(itens, res) {
  const vistos = new Set()
  let t = 0, achou = false
  for (const x of itens) {
    const c = String(x.cod_conta || '')
    if (!/Brutas/i.test(String(x.coluna || '')) || vistos.has(c) || !res.some((re) => re.test(c))) continue
    vistos.add(c); achou = true; t += Number(x.valor) || 0
  }
  return achou ? r2(t) : 0
}

/** Itens do I-C de um ano → { total, petroleo, minerais, hidricos, detalhe, correntes, pct } ou null se o anexo veio vazio. */
function lerAno(itens) {
  if (!itens.length) return null
  const out = { total: somar(itens, TOTAL) }
  for (const [k, , res] of TIPOS) out[k] = somar(itens, res)
  if (!out.total) out.total = r2(TIPOS.reduce((n, [k]) => n + out[k], 0))
  out.detalhe = DETALHE.map(([nome, re]) => ({ nome, valor: somar(itens, [re]) })).filter((d) => d.valor > 0)
  const correntes = somar(itens, [CORRENTES])
  out.correntes = correntes || null
  out.pct = correntes ? Math.round((out.total / correntes) * 10000) / 100 : null
  return out
}

async function coletarRoyalties(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const estado = lugar.tipo === 'estado'
  const ente = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const serie = []
  for (let ano = hoje.getFullYear(); ano >= hoje.getFullYear() - ANOS && serie.length < ANOS; ano--) {
    const l = lerAno(await anexoIC(ente, ano, buscar))
    if (l) serie.push({ ano, ...l })
  }
  if (!serie.length) throw new Error('O Siconfi ainda não tem o balanço anual (DCA) deste ente')
  serie.sort((a, b) => a.ano - b.ano)
  const u = serie[serie.length - 1]
  const a = serie.length > 1 ? serie[serie.length - 2] : null
  return {
    valor: u.total, unidade: 'reais de royalties e compensações no ano', ano: u.ano, fonte: 'Siconfi · balanço anual (DCA Anexo I-C)', local: estado ? 'estado' : 'cidade',
    ...u, tipos: TIPOS.map(([k, nome]) => ({ id: k, nome, valor: u[k] })).filter((t) => t.valor > 0),
    ano_anterior: a ? a.ano : null, total_anterior: a ? a.total : null, variacao: a && a.total ? Math.round(((u.total - a.total) / a.total) * 1000) / 10 : null,
    serie: serie.map((s) => ({ ano: s.ano, total: s.total, petroleo: s.petroleo, minerais: s.minerais, hidricos: s.hidricos, outras: s.outras })),
    periodo_rotulo: `ano de ${u.ano} (balanço anual enviado ao Tesouro) · ${lugar.nome}`,
    aviso: 'Royalties e compensações são o que a União paga a estados e cidades pela exploração de petróleo e gás, minérios e água das hidrelétricas. O Fundo Especial do Petróleo é dividido entre todos, mesmo sem produção local. O valor é o recebido no ano, informado pelo próprio governo no balanço.',
  }
}

module.exports = { coletarRoyalties, lerAno }
