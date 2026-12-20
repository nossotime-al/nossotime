/*
 * Mapa da gestão, Pessoas (dono 20/12): empregos públicos por cidade e por esfera, ao longo dos anos. IPEA, Atlas do
 * Estado Brasileiro (a partir da RAIS). O Atlas não tem API de dados: cada série tem uma lista de arquivos CSV
 * (get-opcoes-download-serie/{id}), e o nome do arquivo muda a cada atualização. O robô pergunta a lista e baixa:
 *  - série 85 (UF): vínculos públicos por Poder e nível federativo, 1985 até o último ano;
 *  - série 117 (UF): remuneração média por Poder e nível federativo;
 *  - série 220: total de pessoas no setor público em cada cidade, por nível e Poder (último ano publicado).
 * Prefeitura: a cidade (com posição no estado e por mil habitantes) e o estado para comparar. Governo: o estado.
 * Só contagens e médias; nada de pessoa.
 */
const BASE = 'https://www.ipea.gov.br/atlasestado'
const SERIES = { uf: 85, remuneracao: 117, cidades: 220 }
const num = (v) => {
  const t = String(v ?? '').trim()
  if (!t) return null
  // o Atlas mistura "5439,31" e "2920.43" na mesma tabela; milhar não aparece
  const n = Number(t.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}
const sem = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

async function texto(url, buscar = fetch) {
  let erro = null
  for (let i = 0; i < 3; i++) {
    try {
      const r = await buscar(url, { signal: AbortSignal.timeout(90000) })
      if (!r.ok) throw new Error(`o Atlas do Estado (IPEA) respondeu ${r.status}`)
      return await r.text()
    } catch (x) { erro = x; await new Promise((ok) => setTimeout(ok, 3000 * (i + 1))) }
  }
  throw erro
}

/** Arquivo CSV de uma série; `escolher` separa quando a série tem vários (Brasil, região, UF). */
async function arquivoDaSerie(id, escolher, buscar) {
  const j = JSON.parse(await texto(`${BASE}/get-opcoes-download-serie/${id}`, buscar))
  const lista = (j.downloadsExtras || []).filter((x) => /\.csv$/i.test(x.arquivo || ''))
  const a = (escolher ? lista.find((x) => escolher(sem(`${x.arquivo} ${x.titulo}`))) : null) || (lista.length === 1 ? lista[0] : null)
  if (!a) throw new Error(`a série ${id} do Atlas do Estado não trouxe o arquivo esperado (${lista.map((x) => x.arquivo).join(', ') || 'nenhum'})`)
  return { url: `${BASE}/arquivos/downloads/${a.arquivo}`, arquivo: a.arquivo, serie: j.serie }
}

/** CSV com ";" em lista de objetos (cabeçalho em minúsculas). */
function tabela(csv) {
  const linhas = String(csv).replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  const cab = linhas.shift().split(';').map((c) => sem(c))
  return linhas.map((l) => { const c = l.split(';'); return Object.fromEntries(cab.map((k, i) => [k, (c[i] ?? '').trim()])) })
}

const NIVEIS = ['federal', 'estadual', 'municipal']
const PODERES = ['executivo', 'legislativo', 'judiciario']
/** Uma linha da série 85 em totais por nível, por Poder e geral. */
function somarUf(l) {
  const v = {}
  for (const p of PODERES) for (const n of NIVEIS) v[`${p}_${n}`] = num(l[`vinculos_${p}_${n}`]) || 0
  const por = (lista, campo) => Object.fromEntries(lista.map((x) => [x, Object.entries(v).filter(([k]) => k.split('_')[campo] === x).reduce((s, [, n]) => s + n, 0)]))
  const nivel = por(NIVEIS, 1), poder = por(PODERES, 0)
  return { total: NIVEIS.reduce((s, n) => s + nivel[n], 0), nivel, poder, detalhe: v }
}

/** Estado (e Brasil somando as UFs): último ano, 10 anos antes, série por nível e posição entre os estados. */
function resumirEstado(linhasUf, uf) {
  const porAno = {}
  for (const l of linhasUf) { const ano = Number(l.ano); if (ano) (porAno[ano] ||= []).push(l) }
  const anos = Object.keys(porAno).map(Number).sort((a, b) => a - b)
  const ultimo = anos[anos.length - 1]
  const doEstado = (ano) => { const l = (porAno[ano] || []).find((x) => String(x.uf).toUpperCase() === uf); return l ? somarUf(l) : null }
  const atual = doEstado(ultimo)
  if (!atual) throw new Error(`o Atlas do Estado não trouxe ${uf} em ${ultimo}`)
  const antes = doEstado(ultimo - 10)
  const brasil = (porAno[ultimo] || []).map(somarUf).reduce((s, x) => ({ total: s.total + x.total, municipal: s.municipal + x.nivel.municipal }), { total: 0, municipal: 0 })
  const ranking = (porAno[ultimo] || []).map((l) => ({ uf: String(l.uf).toUpperCase(), total: somarUf(l).total })).sort((a, b) => b.total - a.total)
  return {
    ano: ultimo, ...atual, ano_comparar: antes ? ultimo - 10 : null, total_antes: antes ? antes.total : null, nivel_antes: antes ? antes.nivel : null,
    municipal_pct: atual.total ? Math.round((atual.nivel.municipal / atual.total) * 1000) / 10 : null,
    brasil_municipal_pct: brasil.total ? Math.round((brasil.municipal / brasil.total) * 1000) / 10 : null,
    posicao: ranking.findIndex((x) => x.uf === uf) + 1 || null, estados: ranking.length,
    serie: anos.filter((a) => a >= ultimo - 20).map((a) => { const x = doEstado(a); return x ? { ano: a, total: x.total, ...x.nivel } : null }).filter(Boolean),
  }
}

/** Remuneração média do último ano no estado, por Poder e nível (série 117). */
function resumirRemuneracao(linhas, uf) {
  const doUf = linhas.filter((l) => String(l.uf).toUpperCase() === uf)
  const ano = Math.max(...doUf.map((l) => Number(l.ano) || 0))
  const l = doUf.find((x) => Number(x.ano) === ano)
  if (!l) return null
  const out = { ano }
  for (const p of PODERES) for (const n of NIVEIS) { const v = num(l[`rem_media_vinculos_${p}_${n}`]); if (v != null && v > 0) out[`${p}_${n}`] = Math.round(v) }
  return out
}

/** Cidades do estado (série 220), com população do mesmo ano (IBGE) para o "por mil habitantes". */
function resumirCidades(linhas, codUf, codCidade, pop) {
  const cidades = linhas.filter((l) => String(l.codigo).slice(0, 2) === codUf).map((l) => {
    const total = num(l.publico) || 0
    const p = pop[String(l.codigo).slice(0, 6)] || null
    return { codigo: String(l.codigo), nome: l.nome_municipio, ano: Number(l.ano) || null, total, federal: num(l.federal) || 0, estadual: num(l.estadual) || 0, municipal: num(l.municipal) || 0,
      legislativo: num(l.legislativo) || 0, executivo: num(l.executivo) || 0, judiciario: num(l.judiciario) || 0, por_mil: p ? Math.round((total / p) * 10000) / 10 : null, municipal_por_mil: p ? Math.round(((num(l.municipal) || 0) / p) * 10000) / 10 : null }
  })
  if (!cidades.length) return null
  const porMil = cidades.filter((c) => c.municipal_por_mil != null).sort((a, b) => b.municipal_por_mil - a.municipal_por_mil)
  const c = codCidade ? cidades.find((x) => x.codigo.slice(0, 6) === String(codCidade).slice(0, 6)) : null
  return {
    ano: cidades[0].ano, cidades_estado: cidades.length,
    cidade: c ? { ...c, posicao_total: [...cidades].sort((a, b) => b.total - a.total).findIndex((x) => x.codigo === c.codigo) + 1, posicao_municipal_por_mil: porMil.findIndex((x) => x.codigo === c.codigo) + 1 || null } : null,
    maiores: [...cidades].sort((a, b) => b.total - a.total).slice(0, 10).map(({ codigo, nome, total, municipal, municipal_por_mil }) => ({ codigo, nome, total, municipal, municipal_por_mil })),
    mais_por_mil: porMil.slice(0, 10).map(({ codigo, nome, municipal, municipal_por_mil }) => ({ codigo, nome, municipal, municipal_por_mil })),
  }
}

async function populacao(codUf, ano, buscar) {
  try {
    const j = JSON.parse(await texto(`https://apisidra.ibge.gov.br/values/t/6579/n6/in%20n3%20${codUf}/v/9324/p/${ano}`, buscar))
    return Object.fromEntries(j.slice(1).map((x) => [String(x.D1C).slice(0, 6), Number(x.V)]).filter(([, v]) => v > 0))
  } catch { return {} } // sem população, só não mostra o "por mil habitantes"
}

const lidos = new Map() // um download serve os clientes da rodada
function lerUmaVez(chave, f) {
  if (!lidos.has(chave)) { lidos.set(chave, f().catch((x) => { lidos.delete(chave); throw x })); setTimeout(() => lidos.delete(chave), 30 * 60e3).unref() }
  return lidos.get(chave)
}

async function coletarEmpregosPublicos(lugar, { buscar = fetch } = {}) {
  if (!lugar || !lugar.uf) throw new Error('lugar sem estado')
  const uf = String(lugar.uf).toUpperCase()
  const codUf = String(lugar.codigo || '').slice(0, 2)
  const [aUf, aRem, aCid] = await Promise.all([
    arquivoDaSerie(SERIES.uf, (t) => /dadosuf/.test(t), buscar),
    arquivoDaSerie(SERIES.remuneracao, (t) => /dadosuf/.test(t), buscar),
    arquivoDaSerie(SERIES.cidades, (t) => /municip/.test(t), buscar),
  ])
  const [tUf, tRem, tCid] = await Promise.all([aUf, aRem, aCid].map((a) => lerUmaVez(a.url, async () => tabela(await texto(a.url, buscar)))))
  const estado = resumirEstado(tUf, uf)
  const remuneracao = resumirRemuneracao(tRem, uf)
  const anoCid = Number((tCid[0] || {}).ano) || null
  const pop = codUf && anoCid ? await lerUmaVez(`pop|${codUf}|${anoCid}`, () => populacao(codUf, anoCid, buscar)) : {}
  const cidades = codUf ? resumirCidades(tCid, codUf, lugar.tipo === 'municipio' ? lugar.codigo : null, pop) : null
  if (lugar.tipo === 'municipio' && !(cidades && cidades.cidade)) throw new Error('o Atlas do Estado não trouxe esta cidade')
  const c = cidades && cidades.cidade
  // 20/12: Maceió aparece com 4,4 mil vínculos municipais em 2021 (prefeitura que não entregou a RAIS completa)
  const incompleto = c && c.municipal_por_mil != null && c.municipal_por_mil < 10 && c.posicao_municipal_por_mil === cidades.cidades_estado
  return {
    uf, estado, remuneracao, cidades,
    periodo_rotulo: `${estado.ano} (RAIS; estado desde 1985${cidades ? `, cidades em ${cidades.ano}` : ''})`,
    fonte: 'IPEA, Atlas do Estado Brasileiro (RAIS)', arquivos: [aUf.arquivo, aRem.arquivo, aCid.arquivo],
    alerta_rais: incompleto ? `A prefeitura aparece com só ${c.municipal.toLocaleString('pt-BR')} vínculos na RAIS de ${cidades.ano}, a menor proporção do estado: o número parece incompleto. Compare com a página Servidores por vínculo (IBGE).` : null,
    aviso: 'Conta os vínculos pelo lugar do órgão empregador na RAIS: na capital entram servidores estaduais e federais lotados lá; e prefeitura que não entrega a RAIS completa aparece com menos gente.',
  }
}

module.exports = { coletarEmpregosPublicos, tabela, resumirEstado, resumirRemuneracao, resumirCidades, num }
