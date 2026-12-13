/*
 * Dono 11/12: "Já peça agora para os vigias mandar pro meu WhatsApp os erros que encontraram".
 * Manda de uma vez, pelo WhatsApp do Nosso Time (modelo aviso_trabalho), o resumo dos erros que os vigias já acharam
 * (erros_resumo das últimas 24 horas + o achado do robô de telas, se vier em ROBO_ACHADO) e o mesmo aviso no celular.
 * Roda à mão pelo GitHub Actions (.github/workflows/erros-whatsapp.yml). O registro do Actions é público:
 * só mostra contagens e o código de erro da Meta, nunca telefone ou texto de erro.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(0) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })

const { avisarDono, limpo, explicar, ondeErro } = require('./dono-aviso')
const APPS = { NT: 'Nosso Time', OP: 'Time em Campo', ADM: 'Time ADM' }

async function main() {
  const desde = Date.now() - 864e5
  const resumo = Object.values((await admin.database().ref('erros_resumo').get()).val() || {})
    .filter((r) => r && r.ultimo >= desde).sort((a, b) => (b.n || 0) - (a.n || 0))
  const partes = resumo.slice(0, 5).map((r) => `${APPS[r.app] || r.app}, ${ondeErro(r.tela)} (${r.n} vez${r.n > 1 ? 'es' : ''}): ${explicar(r.tipo, r.msg)}.`)
  if (process.env.ROBO_ACHADO) partes.unshift(`Robô de telas: ${limpo(process.env.ROBO_ACHADO).slice(0, 220)}.`)
  const total = resumo.length + (process.env.ROBO_ACHADO ? 1 : 0)
  console.log(`erros do vigia nas últimas 24h: ${resumo.length}; achado do robô: ${process.env.ROBO_ACHADO ? 'sim' : 'não'}`)
  const titulo = total ? `Vigias: ${total} erro${total > 1 ? 's' : ''} achado${total > 1 ? 's' : ''}` : 'Vigias: nenhum erro achado'
  await avisarDono(titulo, partes.join(' ') || 'Nenhum erro nas últimas 24 horas.')
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
