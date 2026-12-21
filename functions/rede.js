/*
 * Downloads de sites do governo que mandam o certificado sem o "intermediário" (11/12: download.inep.gov.br).
 * O navegador completa a cadeia sozinho; o Node não, e recusava com UNABLE_TO_VERIFY_LEAF_SIGNATURE.
 * Aqui o robô faz o que o navegador faz: lê no próprio certificado o endereço do intermediário (campo
 * "CA Issuers" do AIA), baixa esse intermediário e confere a cadeia contra as autoridades confiáveis de sempre.
 * A verificação continua ligada: nada de aceitar certificado inválido.
 */
const https = require('https')
const http = require('http')
const tls = require('tls')
const { X509Certificate } = require('crypto')

const intermediarios = new Map() // host -> [pem]
const ERROS_CADEIA = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY', 'UNABLE_TO_GET_ISSUER_CERT'])

function pegarBruto(url, { ca, timeout = 180000, max = 5 } = {}) {
  return new Promise((ok, falha) => {
    const u = new URL(url)
    const mod = u.protocol === 'http:' ? http : https
    const op = { timeout, headers: { 'User-Agent': 'Mozilla/5.0 (robo de dados publicos)' } }
    if (ca && u.protocol === 'https:') op.agent = new https.Agent({ ca })
    const req = mod.get(u, op, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && max > 0) {
        r.resume()
        return ok(pegarBruto(new URL(r.headers.location, u).toString(), { ca, timeout, max: max - 1 }))
      }
      const partes = []
      r.on('data', (d) => partes.push(d))
      r.on('end', () => ok({ status: r.statusCode, corpo: Buffer.concat(partes) }))
      r.on('error', falha)
    })
    req.on('timeout', () => req.destroy(new Error('demorou demais')))
    req.on('error', falha)
  })
}

/** Endereços "CA Issuers" do certificado do site. */
function enderecosAia(host) {
  return new Promise((ok) => {
    const s = tls.connect({ host, port: 443, servername: host, rejectUnauthorized: false, timeout: 20000 }, () => {
      const c = s.getPeerCertificate()
      s.end()
      const aia = (c && c.infoAccess && c.infoAccess['CA Issuers - URI']) || []
      ok(aia.filter((x) => /^https?:\/\//.test(x)))
    })
    s.on('error', () => ok([]))
    s.on('timeout', () => { s.destroy(); ok([]) })
  })
}

async function completarCadeia(host) {
  if (intermediarios.has(host)) return intermediarios.get(host)
  const pems = []
  // 21/12: no job de São Paulo o ENEM falhou com "unable to verify the first certificate": uma falha passageira
  // aqui guardava a lista vazia para sempre. Agora tenta 3 vezes e só guarda quando achou o intermediário.
  for (let t = 1; t <= 3 && !pems.length; t++) {
    for (const a of await enderecosAia(host)) {
      try {
        const r = await pegarBruto(a, { timeout: 30000 })
        if (r.status !== 200) continue
        const txt = r.corpo.toString('latin1')
        const pem = txt.includes('BEGIN CERTIFICATE') ? txt : new X509Certificate(r.corpo).toString()
        pems.push(pem)
      } catch { /* tenta o próximo */ }
    }
    if (!pems.length && t < 3) await new Promise((ok) => setTimeout(ok, 3000 * t))
  }
  if (pems.length) intermediarios.set(host, pems)
  return pems
}

/** Baixa a URL (segue redirecionamento). Se a cadeia vier incompleta, completa pelo AIA e tenta de novo. Devolve Buffer ou null. */
async function baixar(url, { timeout = 180000 } = {}) {
  const host = new URL(url).hostname
  const tentar = async (ca) => {
    const r = await pegarBruto(url, { ca, timeout })
    return r.status === 200 ? r.corpo : null
  }
  if (intermediarios.has(host) && intermediarios.get(host).length) return tentar([...tls.rootCertificates, ...intermediarios.get(host)]).catch(() => null)
  try { return await tentar() } catch (x) {
    if (!ERROS_CADEIA.has(x.code)) return null
    const pems = await completarCadeia(host)
    if (!pems.length) return null
    return tentar([...tls.rootCertificates, ...pems]).catch(() => null)
  }
}

module.exports = { baixar, completarCadeia }
