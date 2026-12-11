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
const { tokensDe } = require('./aparelhos')
const DONO = 'bene.jr84@gmail.com'
const APPS = { NT: 'Nosso Time', OP: 'Time em Campo', ADM: 'Time ADM' }
// A Meta não aceita quebra de linha nem tabulação dentro dos campos do modelo.
const limpo = (t) => String(t || '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, ' ').trim()

async function main() {
  const dono = await admin.auth().getUserByEmail(DONO)
  const desde = Date.now() - 864e5
  const resumo = Object.values((await admin.database().ref('erros_resumo').get()).val() || {})
    .filter((r) => r && r.ultimo >= desde).sort((a, b) => (b.n || 0) - (a.n || 0))
  const partes = resumo.slice(0, 5).map((r) => `${APPS[r.app] || r.app} (${r.n}x, ${r.tela || 'tela'}): ${limpo(r.msg).slice(0, 120)}`)
  if (process.env.ROBO_ACHADO) partes.unshift(`Robô de telas: ${limpo(process.env.ROBO_ACHADO).slice(0, 220)}`)
  const total = resumo.length + (process.env.ROBO_ACHADO ? 1 : 0)
  console.log(`erros do vigia nas últimas 24h: ${resumo.length}; achado do robô: ${process.env.ROBO_ACHADO ? 'sim' : 'não'}`)
  const titulo = total ? `Vigias: ${total} erro${total > 1 ? 's' : ''} achado${total > 1 ? 's' : ''}` : 'Vigias: nenhum erro achado'
  const detalhes = (partes.join(' · ') || 'Nenhum erro nas últimas 24 horas.').slice(0, 900)

  // celular (mesmo canal dos outros avisos de segurança)
  const lista = Object.entries(await tokensDe(dono.uid)).filter(([, t]) => t && t.token)
  if (lista.length) {
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token), data: { titulo: '🤖 ' + titulo, texto: detalhes.slice(0, 300), url: './', tag: 'erros-resumo' },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    }).catch(() => null)
    console.log(`celular: ${r ? r.successCount : 0} de ${lista.length} aparelhos`)
  } else console.log('celular: nenhum aparelho com aviso ligado')

  // WhatsApp do dono
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  if (!WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) { console.log('WhatsApp: faltam as chaves do WhatsApp nos segredos'); return }
  const fone = ((dono.multiFactor && dono.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber)?.phoneNumber || dono.phoneNumber || ''
  if (!fone) { console.log('WhatsApp: a conta do dono não tem celular cadastrado'); return }
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
      template: { name: process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: [titulo, detalhes].map((text) => ({ type: 'text', text })) }] } }),
  })
  const j = await r.json().catch(() => ({}))
  if (r.ok) console.log(`WhatsApp: aceito pela Meta (celular terminado em ${fone.slice(-4)})`)
  else console.log(`WhatsApp: recusado pela Meta, código ${j.error?.code ?? r.status}${j.error?.error_data?.details ? ` (${j.error.error_data.details})` : ''}`)
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
