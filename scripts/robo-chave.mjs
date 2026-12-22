// Lê a chave de assinatura do robô do computador do dono (segredo ROBO_ASSINATURA).
import { createPrivateKey, createPublicKey } from 'node:crypto'
// A chave vem do gerar-chave.bat do computador do dono no formato do Windows (<RSAKeyValue>…); aceita PEM também.
export function chavePrivada(texto) {
  if (!/<RSAKeyValue>/.test(texto)) return createPrivateKey(texto)
  const pega = (n) => { const m = texto.match(new RegExp(`<${n}>([^<]+)</${n}>`)); if (!m) throw new Error(`chave sem ${n}`); return Buffer.from(m[1].trim(), 'base64').toString('base64url') }
  return createPrivateKey({ format: 'jwk', key: { kty: 'RSA', n: pega('Modulus'), e: pega('Exponent'), d: pega('D'), p: pega('P'), q: pega('Q'), dp: pega('DP'), dq: pega('DQ'), qi: pega('InverseQ') } })
}
// A chave pública que o robô usa para conferir ($CHAVE_PUBLICA dentro do robo-portal-al.ps1).
export function chavePublicaDoRobo(robo) {
  const m = robo.match(/\$CHAVE_PUBLICA = '<RSAKeyValue><Modulus>([^<]+)<\/Modulus><Exponent>([^<]+)<\/Exponent><\/RSAKeyValue>'/)
  if (!m) throw new Error('o robô não tem a chave pública')
  const b = (x) => Buffer.from(x, 'base64').toString('base64url')
  return createPublicKey({ format: 'jwk', key: { kty: 'RSA', n: b(m[1]), e: b(m[2]) } })
}
