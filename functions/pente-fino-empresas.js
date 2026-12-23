/*
 * Sinais do cadastro da empresa (dono 23/12), pela base pública do CNPJ (BrasilAPI e, se ela não abrir, Minha Receita):
 *  - empresa nova: contrato de R$ 1 milhão ou mais com empresa aberta há menos de 2 anos na assinatura (vale a data da matriz);
 *  - capital pequeno demais: contrato de R$ 1 milhão ou mais e 10 vezes o capital social;
 *  - CNPJ fechado: baixado, inapto ou suspenso antes do fim do contrato;
 *  - empresas do mesmo dono: sócio em comum entre duas contratadas (consórcio não conta, ele é formado pelas próprias sócias).
 * O nome do sócio não é guardado nem mostrado: só um código dele, para comparar.
 */
const crypto = require('crypto')
const FONTES = ['https://brasilapi.com.br/api/cnpj/v1/', 'https://minhareceita.org/']
const VALE = 90 * 864e5
const TENTA_DE_NOVO = 20 * 3600e3 // cadastro que não abriu espera e deixa a vez para o próximo
const MIN_CONTRATO = 1e6
const IDADE_MINIMA = 24 // meses
const VEZES_CAPITAL = 10
const MES = 30.44 * 864e5
const reais = (v) => (v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v).toLocaleString('pt-BR')}`)
const diaBr = (d) => String(d || '').slice(0, 10).split('-').reverse().join('/')
const codigo = (t) => crypto.createHash('sha256').update(String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16)

/** CNPJ da matriz (final 0001 com os dígitos certos) de qualquer CNPJ da empresa. */
function matrizDe(cnpj) {
  const base = String(cnpj).slice(0, 8) + '0001'
  const digito = (t) => { let p = t.length - 7, s = 0; for (const c of t) { s += Number(c) * p--; if (p < 2) p = 9 } const r = s % 11; return r < 2 ? 0 : 11 - r }
  const a = digito(base)
  return `${base}${a}${digito(`${base}${a}`)}`
}

/** O cadastro, 'nada' (todas as fontes responderam que o CNPJ não existe) ou null (não abriu agora). */
async function lerCnpj(cnpj, buscar) {
  let naoAchou = 0
  for (const f of FONTES) {
    try {
      const r = await buscar(f + cnpj, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (painel de gestao)' }, signal: AbortSignal.timeout(20e3) })
      const j = r.ok ? await r.json() : null
      if (j && j.razao_social) return j
      if (r.status === 404 || r.status === 400) naoAchou++
    } catch { /* tenta a próxima fonte */ }
  }
  return naoAchou === FONTES.length ? 'nada' : null
}

/** Lê o cadastro das empresas que faltam no cache, dentro do prazo e do limite da rodada; o que não der fica para a próxima. */
async function coletarEmpresas(cnpjs, { buscar = fetch, cache = {}, agora = Date.now(), ate = Infinity, maximo = 400 } = {}) {
  const out = { ...cache }
  let lidos = 0, falhas = 0
  for (const cnpj of new Set(cnpjs)) {
    if (!/^\d{14}$/.test(cnpj) || (out[cnpj] && agora - out[cnpj].em < (out[cnpj].falhou ? TENTA_DE_NOVO : VALE))) continue
    if (lidos >= maximo || falhas >= 5 || Date.now() > ate) break
    const j = await lerCnpj(cnpj, buscar)
    // dono 23/12: 5 CNPJs que nunca abrem no começo da fila paravam a leitura do Estado inteiro (0 lidas em toda rodada)
    if (j === 'nada') { out[cnpj] = { em: agora, nada: true }; continue }
    if (!j) { falhas++; if (!out[cnpj] || out[cnpj].falhou) out[cnpj] = { em: agora, falhou: true }; continue }
    falhas = 0; lidos++
    const matriz = matrizDe(cnpj)
    const lida = cnpj === matriz ? j : await lerCnpj(matriz, buscar)
    const m = lida === 'nada' ? null : lida
    out[cnpj] = {
      em: agora, nome: String(j.razao_social).slice(0, 120), aberta: (m && m.data_inicio_atividade) || null, capital: Number(j.capital_social) || 0,
      situacao: String(j.descricao_situacao_cadastral || ''), situacao_em: j.data_situacao_cadastral || '',
      socios: (j.qsa || []).filter((s) => s.nome_socio).map((s) => codigo(`${s.nome_socio}|${s.cnpj_cpf_do_socio || ''}`)),
    }
  }
  return { empresas: out, lidos, guardadas: Object.values(out).filter((e) => !e.nada && !e.falhou).length, nao_abriram: Object.values(out).filter((e) => e.falhou).length }
}

/**
 * @param {{ cnpj: string, id: string, nome: string, valor: number, dia?: string, fim?: string, orgao?: string }[]} contratos
 * @returns {{ id: string, nome: string, flag: object }[]} sinais por contrato
 */
function sinaisDasEmpresas(contratos, empresas) {
  const out = []
  const add = (c, flag) => out.push({ id: c.id, nome: c.nome, flag })
  const donos = new Map()
  for (const c of contratos) {
    const e = empresas[c.cnpj]
    if (!e || e.nada || e.falhou) continue
    const dia = String(c.dia || '').slice(0, 10)
    if (c.valor >= MIN_CONTRATO && c.valor < 1e9) {
      const idade = e.aberta && dia ? (Date.parse(dia) - Date.parse(e.aberta)) / MES : null
      if (idade != null && idade < IDADE_MINIMA) add(c, { tipo: 'empresa', peso: 25, nivel: 'atencao', nome: 'Empresa nova com contrato grande', texto: `A empresa abriu em ${diaBr(e.aberta)}, ${idade < 1 ? 'no mesmo mês ou depois da assinatura' : `${Math.floor(idade)} meses antes da assinatura`}, e fechou contrato de ${reais(c.valor)}. Conferir se ela já fez serviço desse tamanho.` })
      if (e.capital > 0 && c.valor >= VEZES_CAPITAL * e.capital) add(c, { tipo: 'empresa', peso: 20, nivel: 'atencao', nome: 'Empresa pequena demais para o contrato', texto: `O capital da empresa é ${reais(e.capital)} e o contrato é de ${reais(c.valor)}. Conferir se ela tem estrutura para entregar.` })
    }
    if (e.situacao && !/^ativa$/i.test(e.situacao) && e.situacao_em && c.fim && e.situacao_em.slice(0, 10) < c.fim) add(c, { tipo: 'empresa', peso: 35, nivel: 'grave', nome: 'Empresa com CNPJ fechado', texto: `O CNPJ está como "${e.situacao.toLowerCase()}" desde ${diaBr(e.situacao_em)}, e o contrato vale até ${diaBr(c.fim)}. Não pagar antes de conferir a situação na Receita Federal.` })
    if (!/consorcio/i.test(e.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) for (const s of e.socios || []) { const l = donos.get(s) || new Map(); l.set(c.cnpj.slice(0, 8), e.nome); donos.set(s, l) }
  }
  const pares = new Map() // raiz do CNPJ → nomes das outras empresas do mesmo dono
  for (const l of donos.values()) if (l.size >= 2) for (const [raiz] of l) for (const [outra, nome] of l) if (outra !== raiz) { const p = pares.get(raiz) || new Set(); p.add(nome); pares.set(raiz, p) }
  for (const c of contratos) {
    const p = pares.get(c.cnpj.slice(0, 8))
    if (p) add(c, { tipo: 'dono', peso: 18, nivel: 'atencao', nome: 'Empresas do mesmo dono', texto: `Tem sócio em comum com ${[...p].slice(0, 3).join(', ')}, que também ${p.size > 1 ? 'têm' : 'tem'} contrato aqui. Conferir se as duas disputaram a mesma compra.` })
  }
  return out
}

module.exports = { coletarEmpresas, sinaisDasEmpresas, matrizDe, codigo, IDADE_MINIMA, VEZES_CAPITAL, MIN_CONTRATO }
