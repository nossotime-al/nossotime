// Assina o robô do computador do dono e deixa a versão nova para ele baixar sozinho (dono 22/12: "Faz assim").
// Roda no GitHub quando robo-computador/robo-portal-al.ps1 muda no main (.github/workflows/robo-assinar.yml).
// A chave privada fica só no segredo ROBO_ASSINATURA; o computador tem só a chave pública (dentro do robô).
import { readFileSync } from 'node:fs'
import { createHash, sign, verify } from 'node:crypto'
import { createRequire } from 'node:module'
import { chavePrivada, chavePublicaDoRobo } from './robo-chave.mjs'
const require = createRequire(new URL('../functions/package.json', import.meta.url))
const chave = (process.env.ROBO_ASSINATURA || '').trim(), conta = process.env.FIREBASE_CONTA
if (!chave || !conta) { console.log('::warning::Falta o segredo ROBO_ASSINATURA (criado pelo gerar-chave.bat do dono) ou FIREBASE_CONTA: o robô não foi assinado.'); process.exit(0) }

const arquivo = readFileSync(new URL('../robo-computador/robo-portal-al.ps1', import.meta.url))
const versao = createHash('sha256').update(arquivo).digest('hex')
const assinatura = sign('sha256', arquivo, chavePrivada(chave)).toString('base64')
// trava: a assinatura tem que bater com a chave pública que está dentro do robô (a que o computador do dono confere)
if (!verify('sha256', arquivo, chavePublicaDoRobo(arquivo.toString('utf8')), Buffer.from(assinatura, 'base64'))) {
  console.log('::error::A assinatura do segredo ROBO_ASSINATURA não bate com a chave pública do robô: nada foi publicado.'); process.exit(1)
}
const admin = require('firebase-admin')
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
await admin.database().ref('pentefino_robo/versao').set({ versao, arquivo: arquivo.toString('base64'), assinatura, em: Date.now() })
console.log(`robô assinado e no ar para o computador do dono: versão ${versao.slice(0, 12)}`)
process.exit(0)
