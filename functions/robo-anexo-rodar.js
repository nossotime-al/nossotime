/*
 * Robô do anexo (dono 27/12: "Publicar e corrigir"). Roda contra o servidor de verdade, só no cliente de teste do robô
 * (robo-teste), nunca com dado de cliente real:
 *  1. guarda um arquivo de teste em nossotime/robo-teste/… e em orgaos/robo-teste/…;
 *  2. a conta de teste do cliente abre pelo servidor (anexoSeguro) e recebe o arquivo certo;
 *  3. uma conta de teste de OUTRO cliente tenta abrir e tem que ser barrada (403); sem crachá também (401);
 *  4. o endereço direto do Storage, sem passar pelo servidor, não abre.
 * Se qualquer passo falhar, sai com erro: o passo de fechar os links antigos não roda e a publicação fica vermelha.
 * Registro só com ok/falhou. Precisa de FIREBASE_CONTA. Uso: node functions/robo-anexo-rodar.js
 */
const admin = require('firebase-admin')
const conta = JSON.parse(process.env.FIREBASE_CONTA || '{}')
if (!conta.project_id) { console.error('Falta o segredo FIREBASE_CONTA.'); process.exit(1) }
const BUCKET = 'timeoperacao-eb6d2.firebasestorage.app'
admin.initializeApp({ credential: admin.credential.cert(conta), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com', storageBucket: BUCKET })
const CHAVE_WEB = require('../src/firebase.config.json').apiKey // chave pública do app (a mesma do site)
const FUNCAO = process.env.URL_ANEXO || 'https://us-central1-timeoperacao-eb6d2.cloudfunctions.net/anexoSeguro'
const ID = 'robo-teste'
const OUTRO = { email: 'robo.outro-cliente@teste.nossotime.site', nome: 'Robô de outro cliente (teste)', inst: 'robo-teste-outro' }
const CONTEUDO = Buffer.from('teste do robo do anexo ' + new Date().toISOString())

async function cracha(uid) {
  const t = await admin.auth().createCustomToken(uid, { robo_anexo: true })
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=${CHAVE_WEB}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Referer: 'https://nossotime.site/' }, body: JSON.stringify({ token: t, returnSecureToken: true }),
  })
  const j = await r.json()
  if (!j.idToken) throw new Error('não consegui o crachá de teste')
  return j.idToken
}
const pedir = (caminho, t) => fetch(`${FUNCAO}?p=${encodeURIComponent(caminho)}`, { headers: { Origin: 'https://nossotime.site', ...(t ? { Authorization: `Bearer ${t}` } : {}) } })

;(async () => {
  const db = admin.database()
  // conta do cliente de teste (criada pelo robô de telas) e uma conta de teste de outro cliente
  const servidor = await admin.auth().getUserByEmail('robo.servidor@teste.nossotime.site').catch(() => null)
  if (!servidor) throw new Error('falta a conta de teste do robô (rode o robô de telas uma vez)')
  let outro = await admin.auth().getUserByEmail(OUTRO.email).catch(() => null)
  if (!outro) outro = await admin.auth().createUser({ email: OUTRO.email, displayName: OUTRO.nome, emailVerified: true, disabled: false })
  await db.ref().update({
    [`instituicoes/${OUTRO.inst}/orgaos/${OUTRO.inst}/membros/${outro.uid}`]: { nome: OUTRO.nome, tipo: 'setor', ativo: true, teste_robo: true },
    [`nossotime_orgaos/${outro.uid}/${OUTRO.inst}/${OUTRO.inst}`]: true,
  })
  const caminhos = [`nossotime/${ID}/${ID}/teste-anexo/robo.txt`, `orgaos/${ID}/teste-anexo/robo.txt`]
  const b = admin.storage().bucket(BUCKET)
  for (const c of caminhos) await b.file(c).save(CONTEUDO, { contentType: 'text/plain', resumable: false })

  const tServ = await cracha(servidor.uid), tOutro = await cracha(outro.uid)
  const falhas = []
  const conferir = (nome, ok) => { console.log(`${ok ? 'ok    ' : 'FALHOU'} ${nome}`); if (!ok) falhas.push(nome) }
  for (const c of caminhos) {
    const onde = c.startsWith('orgaos') ? 'Time em Campo' : 'Nosso Time'
    const r1 = await pedir(c, tServ); const corpo = r1.ok ? Buffer.from(await r1.arrayBuffer()) : null
    conferir(`${onde}: pessoa do cliente abre o anexo`, r1.status === 200 && corpo && corpo.equals(CONTEUDO))
    conferir(`${onde}: pessoa de outro cliente é barrada`, (await pedir(c, tOutro)).status === 403)
    conferir(`${onde}: sem entrar no app é barrado`, (await pedir(c, null)).status === 401)
    const direto = await fetch(`https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(c)}?alt=media`)
    conferir(`${onde}: o endereço direto, sem o servidor, não abre`, direto.status === 401 || direto.status === 403)
  }
  if (falhas.length) { console.error(`\nRobô do anexo: ${falhas.length} passo(s) falharam.`); process.exit(1) }
  console.log('\nRobô do anexo: tudo certo.')
  process.exit(0) // a conexão com o banco deixava o robô parado depois de terminar
})().catch((e) => { console.error('Robô do anexo falhou:', e.message); process.exit(1) })
