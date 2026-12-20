/*
 * Processo separado de UMA fonte de arquivo grande (20/12, dono: "não deixe nenhuma coleta derrubar o resto da coleta
 * inteira durante a coleta"). coleta.js (noFilho) abre este processo no job de São Paulo e manda os pedidos de cada
 * instituição; aqui a fonte roda como sempre e devolve o dado. Se a fonte estourar a memória, só este processo morre:
 * o principal marca o erro daquela fonte (fica o último dado bom) e as outras fontes continuam.
 * Uso interno: node coleta-filho.js <fonte>   (sempre aberto por coleta.js, com canal IPC)
 */
const fs = require('fs')
// Se faltar memória no contêiner, o sistema mata primeiro este processo, nunca o principal (aumentar é permitido sem root)
try { fs.writeFileSync('/proc/self/oom_score_adj', '1000') } catch { /* fora do Linux */ }
// COLETA_FILHO_FONTES: só na trava (testar-dados-publicos.js), fontes de mentira sem banco
const TESTE = process.env.COLETA_FILHO_FONTES
const admin = TESTE ? null : require('firebase-admin')
const URL_BANCO = 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com'
if (admin && !admin.apps.length) {
  if (process.env.FIREBASE_CONTA) admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_CONTA)), databaseURL: URL_BANCO })
  else admin.initializeApp({ credential: admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: URL_BANCO })
}
const id = process.argv[2]
const FONTES = TESTE ? require(TESTE) : require('./coleta').FONTES
const fonte = FONTES.find((f) => f.id === id)
const db = () => admin && admin.database()
// erro solto de um download (stream sem tratamento) não derruba o processo: o pedido termina pelo limite de tempo
process.on('uncaughtException', (x) => console.error(`[${id}] erro solto: ${x && x.message}`))
process.on('unhandledRejection', (x) => console.error(`[${id}] promessa sem tratamento: ${x && x.message}`))
process.on('disconnect', () => process.exit(0))
process.on('message', async (m) => {
  if (!m || !m.n) return
  try {
    if (!fonte) throw new Error(`fonte ${id} não existe`)
    const dado = await fonte.coletar(m.lugar, { grupo: m.grupo, antigo: m.antigo, base: m.base, db, limiteMs: m.limiteMs })
    process.send({ n: m.n, dado })
  } catch (x) {
    try { process.send({ n: m.n, erro: String((x && x.message) || x).slice(0, 300) }) } catch { /* principal fechou */ }
  }
})
