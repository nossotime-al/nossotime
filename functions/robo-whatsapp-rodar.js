/*
 * Dono 11/12: "Eles tem trabalhar sem a gente está mandando". Pega o resultado da última rodada do robô de telas
 * (Time ADM, a cada 5 minutos) e manda ao dono, no WhatsApp e no celular, cada problema que ainda não foi avisado.
 * O mesmo problema só volta a avisar depois de 24 horas. Roda pelo GitHub Actions (.github/workflows/robo-whatsapp.yml).
 */
const admin = require('firebase-admin')
const { readFileSync, existsSync } = require('fs')
const conta = process.env.FIREBASE_CONTA
// 11/12: no Google Cloud (gcp/robo-job.sh) entra com a própria conta-robô do job, sem chave
if (!conta && !process.env.ROBO_NA_NUVEM) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: conta ? admin.credential.cert(JSON.parse(conta)) : admin.credential.applicationDefault(), projectId: 'timeoperacao-eb6d2', databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { avisarDono, explicar } = require('./dono-aviso')
const ARQ = process.env.ROBO_RESULTADO || 'resultado.json'
const DIA = 864e5

async function main() {
  if (!existsSync(ARQ)) { console.log('sem resultado do robô'); return }
  const { falhas = [] } = JSON.parse(readFileSync(ARQ, 'utf8'))
  const agora = Date.now()
  const ref = admin.database().ref('robo_avisados')
  const ja = (await ref.get()).val() || {}
  // o mesmo problema em várias contas ou telas vira uma linha só (app + código + detalhe)
  const grupos = new Map()
  for (const f of falhas) {
    const k = require('crypto').createHash('sha1').update(`${f.app}|${f.codigo}|${f.detalhe}`).digest('hex').slice(0, 16)
    const g = grupos.get(k) || { ...f, telas: new Set() }
    g.telas.add(`${f.perfil} › ${f.tela}`)
    grupos.set(k, g)
  }
  const novos = [...grupos].filter(([k]) => !ja[k] || agora - ja[k] > DIA)
  console.log(`problemas na última rodada: ${grupos.size}; para avisar agora: ${novos.length}`)
  if (!novos.length) return
  const apps = [...new Set(novos.map(([, g]) => g.app))]
  const titulo = novos.length === 1 ? `Erro no ${apps[0]}` : `Robô de telas: ${novos.length} erros novos${apps.length === 1 ? ` no ${apps[0]}` : ''}`
  // "ADM › Entrada, Servidor › Entrada" vira "tela Entrada (3 perfis)"
  const ondeDe = (g) => {
    const telas = [...new Set([...g.telas].map((x) => x.split(' › ').slice(1).join(' › ')))]
    const perfis = new Set([...g.telas].map((x) => x.split(' › ')[0])).size
    return `${telas.length === 1 ? `tela ${telas[0]}` : `telas ${telas.slice(0, 3).join(', ')}${telas.length > 3 ? ` e mais ${telas.length - 3}` : ''}`}${perfis > 1 ? ` (${perfis} perfis)` : ''}`
  }
  const detalhes = novos.slice(0, 5).map(([, g]) => `${apps.length > 1 ? `${g.app}, ` : ''}${ondeDe(g)}: ${explicar(g.codigo, g.detalhe)}.`).join(' ')
  if (await avisarDono(titulo, detalhes, 'robo-telas')) await ref.update(Object.fromEntries(novos.map(([k]) => [k, agora])))
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
