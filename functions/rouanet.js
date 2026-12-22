/*
 * Mapa da gestão, Cultura (20/12): projetos da Lei Rouanet (incentivo fiscal à cultura) na cidade e no estado, pela API
 * aberta do SALIC do Ministério da Cultura (api.salic.cultura.gov.br/api/v1/projetos, sem chave). A API filtra por UF;
 * a cidade é achada pelo nome. Por ano do projeto: quantos, valor aprovado para captar e valor já captado; situação,
 * segmentos e os maiores projetos (nome e valor; o proponente não é guardado, pode ser pessoa física).
 */
const API = 'https://api.salic.cultura.gov.br/api/v1/projetos'
const UF_SIGLA = { 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA',
  31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const sem = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()
const n = (v) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }
const r2 = (v) => Math.round(v * 100) / 100
const nomeCidade = (s) => { const t = String(s ?? '').trim(); return t && t === t.toUpperCase() ? t.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/\s(De|Da|Do|Das|Dos)\s/g, (m) => m.toLowerCase()) : t }
/** "26" → 2026 */
const anoCheio = (a) => { const x = Number(String(a ?? '').replace(/\D/g, '')); return !x ? null : x < 100 ? 2000 + x : x }

async function pagina(uf, offset, buscar) {
  let erro
  for (let i = 0; i < 4; i++) {
    try {
      const r = await buscar(`${API}?limit=100&offset=${offset}&UF=${uf}`, { signal: AbortSignal.timeout(90000), headers: { Accept: 'application/json' } })
      if (!r.ok) throw new Error(`O SALIC respondeu ${r.status}`)
      return await r.json()
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 2000 + 1500 * i)) }
  }
  throw erro
}

/** Todos os projetos da UF (a API devolve de 100 em 100). */
async function projetosDaUf(uf, buscar) {
  const primeira = await pagina(uf, 0, buscar)
  const total = n(primeira.total)
  const lista = [...(primeira._embedded?.projetos || [])]
  for (let off = 100; off < Math.min(total, 5000); off += 100) lista.push(...((await pagina(uf, off, buscar))._embedded?.projetos || []))
  return { total, lista }
}

/** Resumo do lugar. Função pura (testável). */
function resumir(lista, lugar, hoje = new Date()) {
  const estado = lugar.tipo === 'estado'
  const cid = sem(lugar.nome)
  const meus = estado ? lista : lista.filter((p) => sem(p.municipio) === cid)
  const anoAtual = hoje.getFullYear()
  const porAno = {}
  for (const p of meus) {
    const a = anoCheio(p.ano_projeto)
    if (!a) continue
    const x = (porAno[a] = porAno[a] || { ano: a, projetos: 0, aprovado: 0, captado: 0 })
    x.projetos++; x.aprovado += n(p.valor_aprovado); x.captado += n(p.valor_captado)
  }
  const serie = Object.values(porAno).filter((x) => x.ano >= anoAtual - 5 && x.ano <= anoAtual + 1).sort((a, b) => a.ano - b.ano).map((x) => ({ ...x, aprovado: r2(x.aprovado), captado: r2(x.captado) }))
  const recentes = meus.filter((p) => (anoCheio(p.ano_projeto) || 0) >= anoAtual - 1)
  const contar = (l, f) => { const c = {}; for (const p of l) { const k = String(f(p) || 'Não informado').trim(); c[k] = (c[k] || 0) + 1 } return Object.entries(c).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total) }
  const cidades = {}
  for (const p of lista) { const k = sem(p.municipio); if (!k) continue; cidades[k] = cidades[k] || { nome: nomeCidade(p.municipio), projetos: 0, aprovado: 0 }; cidades[k].projetos++; cidades[k].aprovado += n(p.valor_aprovado) }
  const ranking = Object.values(cidades).map((c) => ({ ...c, aprovado: r2(c.aprovado) })).sort((a, b) => b.projetos - a.projetos)
  const pos = ranking.findIndex((c) => sem(c.nome) === cid)
  const esteAno = porAno[anoAtual] || { projetos: 0, aprovado: 0, captado: 0 }
  const anoPassado = porAno[anoAtual - 1] || { projetos: 0, aprovado: 0, captado: 0 }
  return {
    projetos: meus.length,
    ano: anoAtual,
    projetos_ano: esteAno.projetos,
    aprovado_ano: r2(esteAno.aprovado),
    captado_ano: r2(esteAno.captado),
    projetos_ano_anterior: anoPassado.projetos,
    aprovado_ano_anterior: r2(anoPassado.aprovado),
    captado_ano_anterior: r2(anoPassado.captado),
    serie,
    situacoes: contar(recentes, (p) => p.situacao).slice(0, 6),
    segmentos: contar(recentes, (p) => p.segmento).slice(0, 8),
    maiores: recentes.slice().sort((a, b) => n(b.valor_aprovado) - n(a.valor_aprovado)).slice(0, 8).map((p) => ({
      pronac: String(p.PRONAC || ''), nome: String(p.nome || '').trim().slice(0, 140), cidade: nomeCidade(p.municipio), ano: anoCheio(p.ano_projeto),
      aprovado: r2(n(p.valor_aprovado)), captado: r2(n(p.valor_captado)), situacao: String(p.situacao || '').trim(),
    })),
    cidades: ranking, // dono 22/12: lista inteira, a tela abre todas
    posicao_no_estado: estado || pos < 0 ? null : pos + 1,
    cidades_no_estado: ranking.length,
  }
}

async function coletarRouanet(lugar, { buscar = fetch, hoje = new Date() } = {}) {
  const uf = UF_SIGLA[String(lugar.codigo).slice(0, 2)] || lugar.uf
  const { total, lista } = await projetosDaUf(uf, buscar)
  if (total && lista.length < total * 0.9) throw new Error(`O SALIC entregou ${lista.length} de ${total} projetos`)
  const r = resumir(lista, lugar, hoje)
  return {
    ...r,
    valor: r.projetos_ano,
    unidade: 'projetos',
    fonte: 'SALIC, Ministério da Cultura (Lei Rouanet)',
    periodo_rotulo: `projetos de ${hoje.getFullYear() - 5} a ${hoje.getFullYear()}`,
    aviso: 'A lista aberta do SALIC traz os projetos em andamento e os mais recentes; o valor captado só aparece depois que a empresa ou pessoa patrocina.',
  }
}

module.exports = { coletarRouanet, resumir, anoCheio }
