/*
 * Sugestão 26 (dono escolheu a opção A, 15/12): emprego com carteira assinada, Novo Caged (Ministério do Trabalho).
 *
 * O Ministério só publica os números por cidade nos microdados, um arquivo por mês para o Brasil inteiro, no FTP do PDET:
 *   ftp://ftp.mtps.gov.br/pdet/microdados/NOVO CAGED/{AAAA}/{AAAAMM}/CAGEDMOV{AAAAMM}.7z  (uns 55 MB; ~600 MB de texto)
 *   CAGEDFOR = declarado fora do prazo (vale para meses anteriores); CAGEDEXC = movimentos cancelados (conta ao contrário).
 * A planilha "Tabelas" do Ministério só tem região e setor, e o painel (Power BI) não tem acesso de robô.
 *
 * Como roda (só na coleta diária das 6h, em São Paulo; o botão "Atualizar agora" não baixa):
 *  - cada publicação nova é baixada UMA vez e contada para todas as cidades e estados; todos os clientes usam a mesma conta;
 *  - o que é do cliente fica guardado por publicação em .../indicadores/caged_pub/{AAAAMM}: no dia seguinte não baixa de novo;
 *  - a soma de todas as publicações guardadas dá os 12 meses (com o que chegou fora do prazo e sem o que foi cancelado).
 * Travas: arquivo do mês com menos de 1 milhão de linhas, ou colunas diferentes = o Ministério mudou algo; a fonte falha e o
 * último dado bom continua.
 */
const { spawn, execFile } = require('child_process')
const fs = require('fs')
const os = require('os')
const path = require('path')
const readline = require('readline')

const FTP = 'ftp://ftp.mtps.gov.br/pdet/microdados/NOVO%20CAGED'
const TIPOS = [['MOV', 1], ['FOR', 1], ['EXC', -1]]
const MESES = 12
const MIN_LINHAS_MOV = 1e6
// grupamentos de atividade do próprio Ministério, pela seção da CNAE
const SETORES = ['servicos', 'comercio', 'construcao', 'industria', 'agro']
function setorDaSecao(s) {
  const c = String(s || '').trim().toUpperCase()
  if (c === 'A') return 'agro'
  if (/^[B-E]$/.test(c)) return 'industria'
  if (c === 'F') return 'construcao'
  if (c === 'G') return 'comercio'
  if (/^[H-U]$/.test(c)) return 'servicos'
  return null
}
// posições no vetor de cada cidade e mês: contratados, desligados, soma e quantidade dos salários de contratação, e 2 por setor
const ADM = 0, DES = 1, SS = 2, SN = 3, SET0 = 4, TAM = SET0 + SETORES.length * 2

const limpo = (t) => String(t || '').normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase()
const COLUNAS = { comp: 'competenciamov', uf: 'uf', mun: 'municipio', secao: 'secao', saldo: 'saldomovimentacao', salario: 'salario' }
function colunas(cabecalho) {
  const nomes = cabecalho.replace(/^﻿/, '').split(';').map(limpo)
  const idx = {}
  for (const [k, nome] of Object.entries(COLUNAS)) {
    idx[k] = nomes.indexOf(nome)
    if (idx[k] < 0) throw new Error(`O Ministério do Trabalho mudou o formato do Novo Caged (sem a coluna ${nome}). O último dado bom continua.`)
  }
  return idx
}
const numBR = (t) => Number(String(t || '').replace(/\./g, '').replace(',', '.'))

/** Conta um arquivo do Novo Caged (linhas de texto) para todas as cidades ("m:270430") e estados ("uf:27").
 *  sinal = -1 para o arquivo de cancelados. Só entram os meses a partir de desde (AAAAMM). */
async function contarTexto(linhas, sinal = 1, desde = '000000', soma = new Map()) {
  let idx = null, n = 0
  const vetor = (chave, comp) => {
    let m = soma.get(chave)
    if (!m) soma.set(chave, (m = new Map()))
    let v = m.get(comp)
    if (!v) m.set(comp, (v = new Float64Array(TAM)))
    return v
  }
  for await (const linha of linhas) {
    if (!idx) { if (linha.trim()) idx = colunas(linha); continue }
    if (!linha) continue
    const c = linha.split(';')
    const comp = String(c[idx.comp] || '').trim()
    if (comp.length !== 6 || comp < desde) { n++; continue }
    const mov = Number(c[idx.saldo])
    if (mov !== 1 && mov !== -1) { n++; continue }
    const setor = SETORES.indexOf(setorDaSecao(c[idx.secao]))
    const sal = mov === 1 && sinal === 1 ? numBR(c[idx.salario]) : 0
    for (const chave of [`m:${String(c[idx.mun]).trim()}`, `uf:${String(c[idx.uf]).trim()}`]) {
      const v = vetor(chave, comp)
      v[mov === 1 ? ADM : DES] += sinal
      if (setor >= 0) v[SET0 + setor * 2 + (mov === 1 ? 0 : 1)] += sinal
      // salário de contratação: só o que faz sentido (fora zero e valores absurdos de digitação)
      if (sal > 0 && sal < 100000) { v[SS] += sal; v[SN] += 1 }
    }
    n++
  }
  if (!idx) throw new Error('O arquivo do Novo Caged veio vazio. O último dado bom continua.')
  return { soma, linhas: n }
}

/** Parte de um lugar numa contagem: { AAAAMM: { a, d, ss, sn, s: { setor: [a, d] } } } (só números inteiros e somas). */
function doLugar(soma, chave) {
  const out = {}
  for (const [comp, v] of (soma.get(chave) || new Map())) {
    const s = {}
    SETORES.forEach((id, k) => { if (v[SET0 + k * 2] || v[SET0 + k * 2 + 1]) s[id] = [v[SET0 + k * 2], v[SET0 + k * 2 + 1]] })
    out[comp] = { a: v[ADM], d: v[DES], ss: Math.round(v[SS] * 100) / 100, sn: v[SN], s }
  }
  return out
}
const chaveDe = (lugar) => (lugar.tipo === 'estado' ? `uf:${lugar.uf_codigo || String(lugar.codigo).slice(0, 2)}` : `m:${String(lugar.codigo).slice(0, 6)}`)

/* ------------------------------------------------------------------ download (curl e 7z do sistema) */
function rodar(cmd, args, ms) {
  return new Promise((ok, falha) => execFile(cmd, args, { timeout: ms, maxBuffer: 4 << 20 }, (e, saida, erro) => {
    if (!e) return ok(String(saida))
    const x = new Error(String(erro || e.message).trim().slice(0, 200)); x.codigo = e.code; falha(x)
  }))
}
const p7 = () => ['7z', '7za'].find((c) => { try { require('child_process').execFileSync(c, ['i'], { stdio: 'ignore' }); return true } catch { return false } })
/** Publicações que existem no FTP (AAAAMM), da mais nova para a mais antiga. */
async function listarPublicacoes(agora = new Date()) {
  const ano = agora.getUTCFullYear()
  const nomes = []
  for (const a of [ano, ano - 1]) {
    const t = await rodar('curl', ['-sS', '--fail', '--max-time', '60', '--list-only', `${FTP}/${a}/`], 70e3).catch(() => '')
    nomes.push(...t.split(/\s+/).filter((x) => /^\d{6}$/.test(x) && x.startsWith(String(a))))
  }
  if (!nomes.length) throw new Error('Não consegui ler a lista de meses do Novo Caged no site do Ministério do Trabalho. O último dado bom continua.')
  return [...new Set(nomes)].sort().reverse()
}
/** Baixa e conta uma publicação inteira (os 3 arquivos). */
async function contarPublicacao(pub, desde, limiteMs = 30 * 60e3) {
  const z = p7()
  if (!z) throw new Error('Falta o programa 7z na coleta para abrir o arquivo do Novo Caged')
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'caged-'))
  const soma = new Map()
  try {
    for (const [tipo, sinal] of TIPOS) {
      const arq = path.join(pasta, `${tipo}.7z`)
      const url = `${FTP}/${pub.slice(0, 4)}/${pub}/CAGED${tipo}${pub}.7z`
      try {
        await rodar('curl', ['-sS', '--fail', '--retry', '2', '--max-time', String(Math.round(limiteMs / 1000)), '-o', arq, url], limiteMs + 5e3)
      } catch (x) {
        // nem todo mês tem arquivo de fora do prazo ou de cancelados (o FTP responde "arquivo não existe", código 78 do curl);
        // qualquer outra falha conta como falha: somar sem ele daria número errado
        if (tipo !== 'MOV' && x.codigo === 78) continue
        throw new Error(`não baixou o arquivo ${tipo} de ${pub} do Novo Caged (${x.message})`)
      }
      const p = spawn(z, ['e', '-so', arq], { stdio: ['ignore', 'pipe', 'ignore'] })
      const fim = new Promise((ok) => p.on('close', ok))
      const { linhas } = await contarTexto(readline.createInterface({ input: p.stdout, crlfDelay: Infinity }), sinal, desde, soma)
      const codigo = await fim
      if (codigo) throw new Error(`o arquivo ${tipo} de ${pub} do Novo Caged veio quebrado (7z saiu com ${codigo})`)
      if (tipo === 'MOV' && linhas < MIN_LINHAS_MOV) throw new Error(`o arquivo de ${pub} do Novo Caged veio incompleto (${linhas} linhas). O último dado bom continua.`)
      fs.rmSync(arq, { force: true })
    }
  } finally { fs.rmSync(pasta, { recursive: true, force: true }) }
  return soma
}
// a mesma publicação serve a todos os clientes da coleta (baixa uma vez só)
const contas = new Map()
function contarUmaVez(pub, desde, limiteMs, contar = contarPublicacao) {
  if (!contas.has(pub)) contas.set(pub, contar(pub, desde, limiteMs).catch((x) => { contas.delete(pub); throw x }))
  return contas.get(pub)
}

/* ------------------------------------------------------------------ soma das publicações guardadas */
const mesAntes = (comp, n) => { const d = new Date(Date.UTC(Number(comp.slice(0, 4)), Number(comp.slice(4)) - 1 - n, 1)); return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, '0')}` }
/** Junta as publicações guardadas do cliente nos últimos 12 meses (só os meses cuja publicação já foi lida). */
function montar(guardadas) {
  const pubs = Object.keys(guardadas || {}).filter((p) => /^\d{6}$/.test(p)).sort()
  if (!pubs.length) return null
  const tot = {}
  for (const p of pubs) for (const [comp, x] of Object.entries((guardadas[p] && guardadas[p].meses) || {})) {
    const t = (tot[comp] ||= { a: 0, d: 0, ss: 0, sn: 0, s: {} })
    t.a += x.a || 0; t.d += x.d || 0; t.ss += x.ss || 0; t.sn += x.sn || 0
    for (const [id, [a, d]] of Object.entries(x.s || {})) { const s = (t.s[id] ||= [0, 0]); s[0] += a || 0; s[1] += d || 0 }
  }
  const meses = pubs.slice(-MESES).map((comp) => {
    const t = tot[comp] || { a: 0, d: 0, ss: 0, sn: 0, s: {} }
    const setores = {}
    for (const id of SETORES) { const s = t.s[id] || [0, 0]; setores[id] = { adm: s[0], des: s[1], saldo: s[0] - s[1] } }
    return { comp: `${comp.slice(0, 4)}-${comp.slice(4)}`, adm: t.a, des: t.d, saldo: t.a - t.d, salario: t.sn ? Math.round(t.ss / t.sn) : null, setores }
  })
  const ult = meses[meses.length - 1], ano = ult.comp.slice(0, 4)
  const doAno = meses.filter((m) => m.comp.startsWith(ano))
  const somar = (k) => doAno.reduce((n, m) => n + m[k], 0)
  return { mes_mais_novo: ult.comp, meses, ano: { ano: Number(ano), meses: doAno.length, adm: somar('adm'), des: somar('des'), saldo: somar('saldo') } }
}

/**
 * Coleta do cliente. guardadas = o que já está em caged_pub; gravar(pub, v) / apagar(pub) mexem nesse nó.
 * listar e contar podem ser trocados nos testes.
 */
async function coletarCaged(lugar, { guardadas = {}, gravar, apagar, limiteMs = 40 * 60e3, listar = listarPublicacoes, contar = contarPublicacao, agora = new Date() }) {
  const t0 = Date.now()
  const todas = await listar(agora)
  const nova = todas[0]
  const janela = todas.filter((p) => p >= mesAntes(nova, MESES + 1)).slice(0, MESES + 1)
  const desde = janela[janela.length - 1]
  const ja = { ...guardadas }
  // publicações que saíram da janela: apaga do banco
  for (const p of Object.keys(ja)) if (!janela.includes(p)) { delete ja[p]; if (apagar) await apagar(p) }
  const faltam = janela.filter((p) => !ja[p])
  let lidas = 0
  for (const p of faltam) {
    // cabe mais uma? (cada publicação leva uns 2 minutos em São Paulo; deixa folga para gravar)
    if (lidas && Date.now() - t0 > limiteMs * 0.6) break
    const soma = await contarUmaVez(p, desde, limiteMs * 0.5, contar)
    const v = { meses: doLugar(soma, chaveDe(lugar)), lido_em: Date.now() }
    ja[p] = v
    if (gravar) await gravar(p, v)
    lidas++
  }
  const m = montar(ja)
  if (!m) throw new Error('Nenhum mês do Novo Caged foi lido ainda. O último dado bom continua.')
  const pend = janela.filter((p) => !ja[p]).length
  return { ...m, fonte: 'Novo Caged, Ministério do Trabalho e Emprego (microdados do PDET)', publicacoes_lidas: Object.keys(ja).length, faltam_ler: pend, ...(pend ? { aviso: `Ainda faltam ${pend} mês(es) antigos; chegam nas próximas coletas.` } : {}) }
}

module.exports = { coletarCaged, contarTexto, doLugar, montar, setorDaSecao, colunas, chaveDe, mesAntes, listarPublicacoes, contarPublicacao, contarUmaVez, SETORES, FTP }
