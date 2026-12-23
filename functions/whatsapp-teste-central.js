/*
 * Dono 23/12 (13h57): "o WhatsApp só liberou mensagens de tarefa... vamos testar antes com uma mensagem de teste".
 * Manda SÓ ao dono, no modelo de tarefa aprovado (aviso_trabalho), a pergunta da Central com um projeto de exemplo, pelo mesmo
 * texto que a equipe vai receber (pergunta-projeto.js). Antes, mostra a situação do modelo na Meta.
 * Roda à mão: .github/workflows/erros-whatsapp.yml, caixa "teste_central". Falha quando a Meta recusa.
 */
const admin = require('firebase-admin')
const conta = process.env.FIREBASE_CONTA
if (!conta) { console.log('Falta o segredo FIREBASE_CONTA: nada rodou.'); process.exit(1) }
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(conta)), databaseURL: 'https://timeoperacao-eb6d2-default-rtdb.firebaseio.com' })
const { avisarDono } = require('./dono-aviso')
const { avisoPergunta } = require('./pergunta-projeto')
const CONTA_WHATS = '29982606974679994' // conta "Nosso Time" na Meta (não é segredo)

async function situacaoDoModelo() {
  const nome = process.env.WHATSAPP_MODELO_AVISO || 'aviso_trabalho'
  const r = await fetch(`https://graph.facebook.com/v21.0/${CONTA_WHATS}/message_templates?name=${nome}&fields=name,status,category`, { headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` } }).catch(() => null)
  const j = r ? await r.json().catch(() => ({})) : {}
  if (!j.data) { console.log(`modelo ${nome}: a Meta não respondeu (código ${(j.error && j.error.code) || (r && r.status) || 'sem conexão'})`); return }
  for (const m of j.data) console.log(`modelo ${m.name}: ${m.status}, categoria ${m.category}`)
}

async function main() {
  await situacaoDoModelo()
  const a = avisoPergunta({ titulo: 'Reforma da Escola Pontal (teste)' }, 'teste', { em: Date.now(), dias: 9, etapa: { texto: 'Elétrica' } })
  if (!(await avisarDono(a.titulo, a.texto, 'teste-central'))) throw new Error('a mensagem não foi aceita')
}
main().then(() => process.exit(0), (e) => { console.error('falhou:', e.message); process.exit(1) })
