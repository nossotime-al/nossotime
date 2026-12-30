/* Leva o treino do dia para o banco (ver timi-treino-robo.js). O app não lê nem grava aqui: só o servidor.
 *  - node timi-treino-guardar.js usadas usadas.json        traz as frases já usadas, para não repetir (dono 27/12: "Não repita")
 *  - node timi-treino-guardar.js guardar resultado.json    soma a nota, as frases e os jeitos de pedir que ele acertou
 *  - node timi-treino-guardar.js hoje                       diz "sim" se a nota de hoje já está guardada: os horários de reserva não repetem a prova
 * Lugar: timi_treino/rodadas/{dia}, timi_treino/frases/{dia} e timi_treino/jeitos/{chave}, que valem para todos os clientes. */
const fs = require('node:fs')
const { valido, chave } = require('./timi-jeitos')
const GRUPOS = ['criar', 'agir', 'perguntar', 'conversar', 'ofensa']
const par = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger) && p[0] >= 0 && p[0] <= p[1]
const rodadaOk = (r) => Boolean(r && Date.parse(r.em) && GRUPOS.every((g) => par(r[g])) && par(r.juntos) && r.juntos[1] === GRUPOS.reduce((n, g) => n + r[g][1], 0) && r.juntos[1] >= 40)
const usadas = async (db) => Object.values((await db.ref('timi_treino/frases').get()).val() || {}).flatMap((l) => (Array.isArray(l) ? l : [])).filter((f) => typeof f === 'string')
const diaDe = (em) => new Date(em).toLocaleDateString('sv-SE', { timeZone: 'America/Maceio' })
const feitaHoje = async (db, agora = Date.now()) => (await db.ref(`timi_treino/rodadas/${diaDe(agora)}`).get()).exists()
async function guardar(db, { rodada, jeitos, frases }) {
  if (!rodadaOk(rodada)) throw new Error('a nota do treino veio errada')
  const dia = diaDe(rodada.em), raiz = db.ref('timi_treino'), bons = (jeitos || []).filter(valido)
  for (const { de, faz } of bons) { const n = raiz.child(`jeitos/${chave(de)}`); if (!(await n.get()).exists()) await n.set({ de, faz, em: Date.parse(rodada.em) }) }
  await raiz.child(`frases/${dia}`).set((frases || []).slice(0, 60)); await raiz.child(`rodadas/${dia}`).set(rodada)
  return bons.length
}
module.exports = { guardar, feitaHoje, usadas, rodadaOk }

if (require.main === module) (async () => {
  const conta = process.env.FIREBASE_CONTA, [, , faz, arq] = process.argv
  if (!conta) throw new Error('Falta o segredo FIREBASE_CONTA.')
  const admin = require('firebase-admin')
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
  if (faz === 'hoje') console.log(await feitaHoje(admin.database()) ? 'sim' : 'nao')
  else if (faz === 'usadas') { const l = await usadas(admin.database()); fs.writeFileSync(arq, JSON.stringify(l)); console.log(`${l.length} frases já usadas`) }
  else console.log(`guardado, com ${await guardar(admin.database(), JSON.parse(fs.readFileSync(arq, 'utf8')))} jeitos de pedir`)
  process.exit(0)
})().catch((e) => { console.error(String(e.message || e).slice(0, 300)); process.exit(1) })
