/*
 * Nível do comando em texto, para mensagens fora do app (WhatsApp).
 * O app usa normal, media e urgente (src/lib/modelo.ts, NIVEIS). Até 14/12 a mensagem só traduzia
 * "alta" e "baixa", que o app não usa, e o comando de nível Média chegava sem o nível.
 * Trava em scripts/travas.mjs: todo nível do app tem de ter texto aqui.
 */
const NOMES = { normal: 'normal', media: 'prioridade média', urgente: 'urgente', alta: 'prioridade alta', baixa: 'prioridade baixa' }
function textoNivel(n) {
  const k = String(n || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()
  return NOMES[k] || ''
}
module.exports = { textoNivel }
