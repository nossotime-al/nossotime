/*
 * Mapa da gestão, Pessoas (20/12): servidores por vínculo (estatutários, celetistas, só comissionados, estagiários, sem
 * vínculo permanente), da MUNIC (Prefeitura, pesquisa 1) e da ESTADIC (Governo, pesquisa 10072) do IBGE, bloco
 * "Recursos humanos por vínculo" (sai todo ano). As perguntas são achadas pelo NOME (o número muda a cada edição).
 * Lê as últimas edições para mostrar a evolução do quadro.
 */
const API = 'https://servicodados.ibge.gov.br/api/v1/pesquisas'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const VINCULOS = [['estatutarios', 'Estatutários', 'estatutarios'], ['celetistas', 'Celetistas (CLT)', 'celetistas'], ['comissionados', 'Só comissionados', 'somente comissionados'],
  ['estagiarios', 'Estagiários', 'estagiarios'], ['sem_vinculo', 'Sem vínculo permanente (temporários e outros)', 'sem vinculo permanente']]

async function pegar(url, buscar) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(60000) })
      if (r.ok) return await r.json()
      erro = new Error(`IBGE respondeu ${r.status}`)
    } catch (x) { erro = x }
    await new Promise((ok) => setTimeout(ok, 2000 + 2000 * i))
  }
  throw erro
}

/** No bloco de RH de uma edição, os ids de cada vínculo da administração direta e o total da direta e da indireta. */
function mapearRh(indicadores) {
  const rh = (indicadores || []).find((x) => sem(x.indicador).startsWith('recursos humanos por vinculo'))
  if (!rh) return null
  const filhos = rh.children || []
  const direta = filhos.find((x) => sem(x.indicador).includes('administracao direta'))
  const indireta = filhos.find((x) => sem(x.indicador).includes('administracao indireta'))
  if (!direta) return null
  // o "Total" da direta às vezes fica dentro do grupo, às vezes logo depois dele (ESTADIC 2024)
  const todos = (x) => [x, ...(x.children || []).flatMap(todos)]
  const daDireta = todos(direta)
  const ids = {}
  for (const [k, , nome] of VINCULOS) { const o = daDireta.find((x) => sem(x.indicador) === nome); if (o) ids[k] = o.id }
  const total = daDireta.find((x) => sem(x.indicador) === 'total') || filhos[filhos.indexOf(direta) + 1]
  if (total && sem(total.indicador) === 'total') ids.total = total.id
  const totInd = indireta && todos(indireta).filter((x) => sem(x.indicador) === 'total').pop()
  if (totInd) ids.indireta = totInd.id
  return ids.total ? ids : null
}
const numero = (v) => { const n = Number(String(v ?? '').replace(/\./g, '')); return Number.isFinite(n) ? n : null }

async function coletarServidores(lugar, { buscar = fetch } = {}) {
  const estado = lugar.tipo === 'estado'
  const pesquisa = estado ? 10072 : 1
  const local = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const lista = await pegar(API, buscar)
  const p = (lista || []).find((x) => x.id === pesquisa)
  const anos = (p?.periodos || []).map((x) => String(x.periodo)).sort().reverse().slice(0, 5)
  const serie = []
  for (const ano of anos) {
    const ind = await pegar(`${API}/${pesquisa}/periodos/${ano}/indicadores`, buscar).catch(() => [])
    const ids = mapearRh(ind)
    if (!ids) continue
    const r = await pegar(`${API}/${pesquisa}/periodos/${ano}/indicadores/${Object.values(ids).join('|')}/resultados/${local}`, buscar)
    const v = {}
    for (const i of r || []) { const k = Object.keys(ids).find((x) => ids[x] === i.id); const res = (i.res || [])[0]; if (k && res) v[k] = numero(Object.values(res.res || {})[0]) }
    if (v.total == null) continue
    serie.push({ ano: Number(ano), ...v })
    if (serie.length >= 4) break
  }
  if (!serie.length) throw new Error(`O IBGE não trouxe servidores por vínculo (${estado ? 'ESTADIC' : 'MUNIC'})`)
  const ult = serie[0]
  const precarios = (ult.comissionados || 0) + (ult.sem_vinculo || 0)
  return {
    valor: ult.total, unidade: 'servidores na administração direta', fonte: `IBGE · ${estado ? 'ESTADIC (Perfil dos Estados)' : 'MUNIC (Perfil dos Municípios)'}`, local: estado ? 'estado' : 'cidade',
    edicao: ult.ano, total: ult.total, indireta: ult.indireta ?? null,
    vinculos: VINCULOS.map(([k, nome]) => ({ id: k, nome, n: ult[k] ?? null, pct: ult[k] != null && ult.total ? Math.round((ult[k] / ult.total) * 1000) / 10 : null })),
    pct_sem_concurso: ult.total ? Math.round((precarios / ult.total) * 1000) / 10 : null,
    serie: serie.slice().reverse(),
    periodo_rotulo: `${estado ? 'ESTADIC' : 'MUNIC'} ${ult.ano} · ${lugar.nome}`,
    aviso: 'Pessoas trabalhando na administração direta, informadas pelo próprio governo ao IBGE. "Sem concurso" soma os só comissionados e os sem vínculo permanente (temporários, prestadores). A administração indireta (autarquias, fundações, empresas) vem à parte.',
  }
}

module.exports = { coletarServidores, mapearRh, VINCULOS }
