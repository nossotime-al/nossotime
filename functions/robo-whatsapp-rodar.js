/*
 * Dono 11/12: "Eles tem trabalhar sem a gente está mandando". Pega o resultado da última rodada do robô de telas
 * (Time ADM, a cada 5 minutos) e manda ao dono, no WhatsApp e no celular, cada problema que ainda não foi avisado.
 * O mesmo problema só volta a avisar depois de 24 horas. Roda pelo GitHub Actions (.github/workflows/robo-whatsapp.yml).
 */
const admin = require('firebase-admin')
const { readFileSync, existsSync } = require('fs')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { avisarDono, limpo } = require('./dono-aviso')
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
  const detalhes = novos.slice(0, 5).map(([, g]) => {
    const t = [...g.telas]
    return `${apps.length > 1 ? `${g.app}, ` : ''}${t.slice(0, 2).join(', ')}${t.length > 2 ? ` e mais ${t.length - 2}` : ''}: ${limpo(g.detalhe).slice(0, 140)}`
  }).join(' · ')
  if (await avisarDono(titulo, detalhes, 'robo-telas')) await ref.update(Object.fromEntries(novos.map(([k]) => [k, agora])))
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
