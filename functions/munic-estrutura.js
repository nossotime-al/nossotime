/*
 * Mapa da gestão (20/12): como o governo está organizado em cada área, pela MUNIC (Prefeitura, pesquisa 1) e ESTADIC
 * (Governo, pesquisa 10072) do IBGE. Cada área sai numa edição diferente (Habitação e Transporte em 2024, Cultura e
 * Esporte em 2021, Riscos e Meio Ambiente em 2025...): o robô pega a edição mais nova que tem o bloco e acha tudo pelo
 * NOME. Mostra plano, conselho, fundo, órgão, programas e o que existe na cidade; o perfil pessoal do gestor fica de fora.
 * A tela mostra cada bloco na página do seu assunto (src/telas/EstruturaMunic.tsx).
 */
const API = 'https://servicodados.ibge.gov.br/api/v1/pesquisas'
const sem = (t) => String(t || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()
const conserta = (v) => String(v ?? '').replace(/ă/g, 'ã').replace(/Ă/g, 'Ã').trim()
// chave → começo do nome do bloco na pesquisa (sem acento, minúsculo)
const BLOCOS = {
  habitacao: ['habitacao'], transporte: ['transporte'], riscos: ['gestao de riscos'], meio_ambiente: ['meio ambiente'],
  cultura: ['cultura'], esporte: ['esporte'], mulheres: ['politica para mulheres', 'politica para as mulheres'], direitos_humanos: ['direitos humanos'],
  primeira_infancia: ['primeira infancia'], governanca: ['governanca'], planejamento: ['legislacao e instrumento'], agropecuaria: ['agropecuaria'],
}
const PULAR = /^(perfil do gestor|perfil do\(a\) gestor|informacoes do atual|foi respondido pelo proprio)/
// dado pessoal de quem ocupa o cargo (sexo, idade, cor, escolaridade...) nunca vai para a tela
const PESSOAL = /^(sexo|idade|cor|raca|escolaridade|formacao|nome|e-mail|telefone)|((titular|gestor|responsavel).*(sexo|idade|cor\/raca|cor ou raca|raca|escolaridade|formacao|ensino superior|pos-graduacao|graduacao|nome|e-mail|telefone))/
const VAZIO = (a) => a == null || a === '' || a === '-' || /^nao se aplica/i.test(a)
const NENHUM = /^(nenhum|nenhuma|nao existe|nao sabe|nao possui|nao realiza|nao houve)/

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

/** Monta os grupos de um bloco: [{ titulo, itens: [{ q, a }] }]. respostas = { id: texto }. */
function montar(bloco, respostas) {
  const grupos = []
  let atual = null
  const r = (x) => conserta(respostas[x.id])
  const limpo = (t) => t.trim().replace(/ e perfil do(?:\(a\))? gestor(?:\(a\))?/i, '')
  const emitir = (q, a) => { if (!atual) { atual = { titulo: bloco.indicador.trim(), itens: [] }; grupos.push(atual) } atual.itens.push({ q: q.trim().replace(/:$/, ''), a }) }
  function andar(x, dep) {
    if (PULAR.test(sem(x.indicador)) || PESSOAL.test(sem(x.indicador))) return
    const filhos = x.children || []
    const a = r(x)
    if (dep === 1) { atual = { titulo: limpo(x.indicador), itens: [] }; grupos.push(atual) }
    if (!VAZIO(a) && dep > 0) {
      emitir(x.indicador, a)
      if (sem(a) === 'sim' || !/^(sim|nao)$/.test(sem(a))) for (const c of filhos) andar(c, dep + 1)
      return
    }
    // lista de Sim/Não ("Existem no município:"): vira uma linha só com o que tem Sim
    const respondidos = filhos.filter((c) => !VAZIO(r(c)) && !(c.children || []).length)
    if (dep > 0 && respondidos.length >= 2 && respondidos.length === filhos.length && respondidos.every((c) => /^(sim|nao)$/.test(sem(r(c))))) {
      const sims = respondidos.filter((c) => sem(r(c)) === 'sim')
      const nada = sims.find((c) => NENHUM.test(sem(c.indicador)))
      const lista = sims.filter((c) => !NENHUM.test(sem(c.indicador))).map((c) => c.indicador.trim())
      emitir(x.indicador, nada || !lista.length ? 'Nenhum' : lista.join(' · '))
      return
    }
    for (const c of filhos) andar(c, dep + 1)
  }
  andar(bloco, 0)
  return grupos.map((g) => ({ ...g, itens: g.itens.slice(0, 40) })).filter((g) => g.itens.length)
}
const ids = (x) => [x.id, ...(x.children || []).flatMap(ids)]

async function coletarEstrutura(lugar, { buscar = fetch } = {}) {
  const estado = lugar.tipo === 'estado'
  const pesquisa = estado ? 10072 : 1
  const local = estado ? String(lugar.codigo).slice(0, 2) : String(lugar.codigo)
  const lista = await pegar(API, buscar)
  const anos = ((lista || []).find((x) => x.id === pesquisa)?.periodos || []).map((x) => String(x.periodo)).sort().reverse().slice(0, 10)
  const faltam = new Set(Object.keys(BLOCOS))
  const blocos = {}
  for (const ano of anos) {
    if (!faltam.size) break
    const ind = await pegar(`${API}/${pesquisa}/periodos/${ano}/indicadores`, buscar).catch(() => [])
    for (const b of ind || []) {
      const k = [...faltam].find((c) => BLOCOS[c].some((n) => sem(b.indicador).startsWith(n)))
      if (!k) continue
      const todos = ids(b)
      const respostas = {}
      for (let i = 0; i < todos.length; i += 150) {
        const r = await pegar(`${API}/${pesquisa}/periodos/${ano}/indicadores/${todos.slice(i, i + 150).join('|')}/resultados/${local}`, buscar)
        for (const x of r || []) { const res = (x.res || [])[0]; if (res) respostas[x.id] = Object.values(res.res || {})[0] }
      }
      const grupos = montar(b, respostas)
      if (grupos.length) { blocos[k] = { edicao: Number(ano), titulo: b.indicador.trim(), grupos }; faltam.delete(k) }
    }
  }
  if (!Object.keys(blocos).length) throw new Error(`O IBGE não trouxe a ${estado ? 'ESTADIC' : 'MUNIC'} deste lugar`)
  return {
    valor: Object.keys(blocos).length, unidade: 'áreas descritas', fonte: `IBGE · ${estado ? 'ESTADIC (Perfil dos Estados)' : 'MUNIC (Perfil dos Municípios)'}`,
    local: estado ? 'estado' : 'cidade', blocos,
    periodo_rotulo: `${estado ? 'ESTADIC' : 'MUNIC'} ${Math.min(...Object.values(blocos).map((b) => b.edicao))} a ${Math.max(...Object.values(blocos).map((b) => b.edicao))} · ${lugar.nome}`,
    aviso: 'Respostas que o próprio governo deu ao IBGE. Cada área é perguntada em um ano diferente; o ano aparece em cada quadro.',
  }
}

module.exports = { coletarEstrutura, montar, BLOCOS, PESSOAL }
