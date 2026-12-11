/*
 * Robô genérico do TABNET (DATASUS) para o raio-x da saúde (dono 11/12). Usa as mesmas peças do robô do SIH
 * (functions/sih.js: ler o formulário, achar opções pelo NOME, pedir em latin1, ler a tabela em texto), mas deixa
 * cada pedido ser descrito em poucas linhas: formulário, Linha, Coluna, Conteúdo, quantos períodos e filtros pelo nome.
 *
 * Cidade = filtro Município (código IBGE de 6 números). Governo = o estado inteiro (sem filtro de município).
 * Se uma opção não existir, o erro diz quais opções o formulário tem, para o conserto ser rápido.
 * Só dados agregados e públicos: nada de paciente.
 */
const { lerFormulario, lerTabela, pegar, TABNET, decod, sem, latin1, mesDe } = require('./sih')

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms))
const UFS = { AC: 'Acre', AL: 'Alagoas', AP: 'Amapá', AM: 'Amazonas', BA: 'Bahia', CE: 'Ceará', DF: 'Distrito Federal', ES: 'Espírito Santo', GO: 'Goiás', MA: 'Maranhão', MT: 'Mato Grosso', MS: 'Mato Grosso do Sul', MG: 'Minas Gerais', PA: 'Pará', PB: 'Paraíba', PR: 'Paraná', PE: 'Pernambuco', PI: 'Piauí', RJ: 'Rio de Janeiro', RN: 'Rio Grande do Norte', RS: 'Rio Grande do Sul', RO: 'Rondônia', RR: 'Roraima', SC: 'Santa Catarina', SP: 'São Paulo', SE: 'Sergipe', TO: 'Tocantins' }
const cache = new Map() // def -> formulário (a coleta de um lugar faz vários pedidos no mesmo formulário)

/** Ano do arquivo anual: obtAL22.dbf → 2022, nval99.dbf → 1999. */
const anoArquivo = (v) => { const m = String(v).match(/(\d{2,4})\.dbf/i); if (!m) return null; const n = Number(m[1]); if (n >= 1900) return n; if (n >= 100) return null; return n <= (new Date().getFullYear() % 100) + 1 ? 2000 + n : 1900 + n }
/** Mês do arquivo mensal: qaAL2410.dbf → 2024-10. */
const mesArquivo = (v) => { const m = String(v).match(/(\d{2})(\d{2})\.dbf/i); if (!m) return null; const mm = Number(m[2]); if (mm < 1 || mm > 12) return null; const aa = Number(m[1]); return `${aa <= (new Date().getFullYear() % 100) + 1 ? 20 : 19}${m[1]}-${m[2]}` }

/** Campo do formulário pelo nome (sem acento, sem maiúscula, "_" = espaço). Aceita o começo do nome. */
function chave(c, ...nomes) {
  const ks = Object.keys(c)
  for (const n of nomes) {
    const alvo = sem(n)
    const k = ks.find((x) => sem(decod(x)) === alvo) || ks.find((x) => sem(decod(x)).startsWith(alvo))
    if (k) return k
  }
  return null
}
/** Opção pelo nome; sem ela, erro com a lista do que existe. */
function achar(ops, rotulo, ...nomes) {
  for (const n of nomes) {
    const alvo = sem(n)
    const o = (ops || []).find((x) => sem(x.texto) === alvo) || (ops || []).find((x) => sem(x.texto).startsWith(alvo)) || (ops || []).find((x) => sem(x.texto).includes(alvo))
    if (o) return o
  }
  throw new Error(`TABNET sem "${nomes[0]}" em ${rotulo}. Tem: ${(ops || []).slice(0, 40).map((x) => x.texto).join(' | ')}`)
}
const talvez = (ops, rotulo, ...nomes) => { try { return achar(ops, rotulo, ...nomes) } catch { return null } }

/** Abre o formulário do estado: { def, c, acao, k: {linha, coluna, inc, arq} }. */
async function abrir(def) {
  if (cache.has(def)) return cache.get(def)
  const form = lerFormulario(await pegar(`${TABNET}/cgi/deftohtm.exe?${def}`))
  const c = form.campos
  const acao = form.acao ? (form.acao.startsWith('http') ? form.acao : TABNET + (form.acao.startsWith('/') ? '' : '/cgi/') + form.acao) : `${TABNET}/cgi/tabcgi.exe?${def}`
  const k = { linha: chave(c, 'Linha'), coluna: chave(c, 'Coluna'), inc: chave(c, 'Incremento'), arq: chave(c, 'Arquivos') }
  if (!k.linha || !k.inc || !k.arq) throw new Error(`O formulário ${def} mudou (sem Linha, Conteúdo ou Períodos)`)
  const f = { def, c, acao, k }
  cache.set(def, f)
  return f
}

/** Os n períodos mais novos. tipo 'mes' (arquivo por mês) ou 'ano' (arquivo por ano). */
function periodos(f, n, tipo = 'mes') {
  const de = tipo === 'ano' ? anoArquivo : mesArquivo
  const lista = f.c[f.k.arq].filter((o) => de(o.valor)).sort((a, b) => String(de(b.valor)).localeCompare(String(de(a.valor))))
  if (!lista.length) throw new Error(`TABNET sem períodos em ${f.def}`)
  return lista.slice(0, n)
}
const rotuloPeriodo = (arqs, tipo = 'mes') => { const de = tipo === 'ano' ? anoArquivo : mesArquivo; const v = arqs.map((a) => de(a.valor)).sort(); return { de: v[0], ate: v[v.length - 1] } }

/** Filtro do lugar: cidade = campo Município (o primeiro, ou o que tiver a palavra preferida). Estado = nada. */
function filtroLugar(f, lugar, preferir) {
  if (lugar.tipo !== 'municipio') {
    // formulário do Brasil inteiro (…br.def) no governo: filtra a UF
    if (!/br\.def$/i.test(f.def)) return {}
    const ks = Object.keys(f.c).filter((k) => /^suf/.test(sem(decod(k))))
    if (!ks.length) throw new Error(`${f.def} não tem filtro de estado`)
    const k = (preferir && ks.find((x) => sem(decod(x)).includes(sem(preferir)))) || ks[0]
    const nome = sem(UFS[String(lugar.uf).toUpperCase()] || lugar.nome || '')
    const o = f.c[k].find((x) => x.texto.startsWith(String(lugar.codigo).slice(0, 2)) || sem(x.texto).replace(/^\d+\s*/, '') === nome)
    if (!o) throw new Error(`Estado ${lugar.uf} não está na lista do TABNET (${f.def})`)
    return { [k]: [o] }
  }
  const ks = Object.keys(f.c).filter((k) => sem(decod(k)).startsWith('smunic'))
  if (!ks.length) throw new Error(`${f.def} não tem filtro de município`)
  const k = (preferir && ks.find((x) => sem(decod(x)).includes(sem(preferir)))) || ks[0]
  const cod6 = String(lugar.codigo).slice(0, 6)
  const o = f.c[k].find((x) => x.texto.startsWith(cod6))
  if (!o) throw new Error(`Município ${cod6} não está na lista do TABNET (${f.def})`)
  return { [k]: [o] }
}
/** Filtro pelo nome do campo e das opções: { 'Grupo procedimento': ['04'] } (código ou nome). */
function filtro(f, campoNome, ...nomes) {
  const k = chave(f.c, 'S' + campoNome)
  if (!k) throw new Error(`TABNET sem o filtro "${campoNome}" em ${f.def}. Tem: ${Object.keys(f.c).filter((x) => /^S/.test(x)).map(decod).join(' | ')}`)
  return { [k]: nomes.map((n) => achar(f.c[k], campoNome, n)) }
}

/** Monta o pedido. filtros: { campo: [opções] }; campo fora da lista vai em "todas as categorias". */
function pedido(f, { linha, coluna, conteudos, arquivos, filtros = {} }) {
  const partes = [`${f.k.linha}=${linha.valor}`, `${f.k.coluna || 'Coluna'}=${coluna ? coluna.valor : '--N%E3o-Ativa--'}`]
  for (const x of conteudos) partes.push(`${f.k.inc}=${x.valor}`)
  for (const a of arquivos) partes.push(`${f.k.arq}=${a.valor}`)
  for (const k of Object.keys(f.c)) {
    if (!/^S/.test(k) || f.c[k].length < 2) continue
    const escolha = filtros[k]
    if (escolha && escolha.length) for (const o of escolha) partes.push(`${k}=${o.valor}`)
    else partes.push(`${k}=${(f.c[k].find((o) => /TODAS_AS_CATEGORIAS/i.test(o.valor)) || f.c[k][0]).valor}`)
  }
  partes.push('formato=prn', 'mostre=Mostra')
  return partes.map(latin1).join('&')
}

/**
 * Faz um pedido descrito por nomes e devolve a tabela lida: [cabecalho, ...linhas].
 * q = { def, linha: [nomes], coluna?: [nomes], conteudos: [[nomes], ...], meses?: n, anos?: n, lugar, preferirMunicipio?, filtros?: [[campo, ...opções]] }
 */
async function tabular(q) {
  const f = await abrir(q.def)
  const linha = achar(f.c[f.k.linha], 'Linha', ...q.linha)
  const coluna = q.coluna ? achar(f.c[f.k.coluna], 'Coluna', ...q.coluna) : null
  const conteudos = q.conteudos.map((nomes) => achar(f.c[f.k.inc], 'Conteúdo', ...nomes))
  const tipo = q.anos ? 'ano' : 'mes'
  const arquivos = periodos(f, q.anos || q.meses || 12, tipo)
  const filtros = { ...filtroLugar(f, q.lugar, q.preferirMunicipio) }
  for (const [campoNome, ...nomes] of q.filtros || []) Object.assign(filtros, filtro(f, campoNome, ...nomes))
  const t = lerTabela(await pegar(f.acao, pedido(f, { linha, coluna, conteudos, arquivos, filtros })))
  await espera(800) // o TABNET é um só para o país inteiro: um pedido por vez, com folga
  return { tabela: t, periodo: rotuloPeriodo(arquivos, tipo) }
}

/** Linhas da tabela como objetos { nome, codigo, valores[] } (sem a linha Total). */
function linhas(t, { codigo = true } = {}) {
  return t.slice(1).filter((l) => !/^total/i.test(String(l[0]))).map((l) => {
    const txt = String(l[0]).trim().replace(/^[.\s]+/, '')
    // código = começa com número (CNES 2006510, CBO 225125, grupo 0304); "CENTRO DE SAUDE" não é código
    const m = codigo ? txt.match(/^(\d[0-9A-Z.]{1,13})\s+(.+)$/) : null
    return { codigo: m ? m[1] : null, nome: limpa(m ? m[2] : txt), valores: l.slice(1).map((v) => (typeof v === 'number' ? v : 0)) }
  })
}
const totalDe = (t) => { const l = t.find((x) => /^total/i.test(String(x[0]))); return l ? l.slice(1).map((v) => (typeof v === 'number' ? v : 0)) : null }
/** "HOSPITAL GERAL DO ESTADO" → "Hospital Geral do Estado" */
function limpa(t) {
  const baixa = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o', 'em', 'com', 'p/', 'para', 'por', 'na', 'no'])
  const s = String(t).replace(/\.\.+/g, '').replace(/\s+/g, ' ').trim()
  if (s !== s.toUpperCase()) return s
  return s.toLowerCase().split(' ').map((p, i) => (i && baixa.has(p) ? p : /^(ii|iii|iv|vi|vii|viii|ix|uti|upa|caps|samu|ubs|usf|sus|aps|ad|cer|hiv|aids|cid|ti|lt|lta|ltda|sa)$/.test(p) ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1))).join(' ')
}

module.exports = { abrir, tabular, linhas, totalDe, limpa, achar, talvez, chave, filtro, filtroLugar, periodos, pedido, anoArquivo, mesArquivo, mesDe, sem, decod }
