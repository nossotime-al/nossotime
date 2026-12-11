/* Dono 11/12: manda um aviso ao dono no celular e no WhatsApp do Nosso Time (modelo aviso_trabalho: "Sua tarefa {título}
   foi atualizada. Status atual: {detalhes}"). Usado pelos rodar.js do GitHub Actions. O registro do Actions é público:
   só escreve contagens e o código de erro da Meta, nunca telefone ou texto. */
const admin = require('firebase-admin')
const { tokensDe } = require('./aparelhos')
const DONO = 'bene.jr84@gmail.com'
// A Meta não aceita quebra de linha nem tabulação dentro dos campos do modelo.
const limpo = (t) => String(t || '').replace(/[\r\n\t]+/g, ' ').replace(/ {4,}/g, ' ').trim()

async function avisarDono(titulo, detalhes, tag = 'erros-resumo') {
  const dono = await admin.auth().getUserByEmail(DONO)
  titulo = limpo(titulo).slice(0, 200)
  detalhes = limpo(detalhes).slice(0, 900) || '-'
  const lista = Object.entries(await tokensDe(dono.uid)).filter(([, t]) => t && t.token)
  if (lista.length) {
    const r = await admin.messaging().sendEachForMulticast({
      tokens: lista.map(([, t]) => t.token), data: { titulo: '🤖 ' + titulo, texto: detalhes.slice(0, 300), url: './', tag },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    }).catch(() => null)
    console.log(`celular: ${r ? r.successCount : 0} de ${lista.length} aparelhos`)
  } else console.log('celular: nenhum aparelho com aviso ligado')
  const { WHATSAPP_TOKEN, WHATSAPP_NUMERO_ID } = process.env
  if (!WHATSAPP_TOKEN || !WHATSAPP_NUMERO_ID) { console.log('WhatsApp: faltam as chaves do WhatsApp nos segredos'); return false }
  const fone = ((dono.multiFactor && dono.multiFactor.enrolledFactors) || []).find((f) => f.phoneNumber)?.phoneNumber || dono.phoneNumber || ''
  if (!fone) { console.log('WhatsApp: a conta do dono não tem celular cadastrado'); return false }
  const r = await fetch(`https://graph.facebook.com/v21.0/${WHATSAPP_NUMERO_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WHATSAPP_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to: fone.replace(/\D/g, ''), type: 'template',
      template: { name: process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho', language: { code: 'pt_BR' },
        components: [{ type: 'body', parameters: [titulo, detalhes].map((text) => ({ type: 'text', text })) }] } }),
  })
  const j = await r.json().catch(() => ({}))
  if (r.ok) console.log(`WhatsApp: aceito pela Meta (celular terminado em ${fone.slice(-4)})`)
  else console.log(`WhatsApp: recusado pela Meta, código ${j.error?.code ?? r.status}${j.error?.error_data?.details ? ` (${j.error.error_data.details})` : ''}`)
  return r.ok
}
module.exports = { avisarDono, limpo }
